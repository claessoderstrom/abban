-- =====================================================================
--  Stugan i Abborrberg – databasschema för Supabase
--  Kör hela filen i Supabase: SQL Editor → New query → Run.
--  Filen går att köra flera gånger (idempotent).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Admins (delägare). Den som finns här får logga in i admin-gränssnittet.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  email       text primary key,
  name        text,
  phone       text,
  added_by    text,
  created_at  timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------------------------------------------------------------------
-- Bokningar
--   start_date = incheckningsdag, end_date = utcheckningsdag
--   kind: guest = gäst, owner = egen vecka (delägare), blocked = spärrad (t.ex. underhåll)
-- ---------------------------------------------------------------------
create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  token        uuid not null unique default gen_random_uuid(),
  start_date   date not null,
  end_date     date not null,
  name         text not null,
  email        text,
  phone        text,
  guests       int  not null default 1,
  message      text,
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  kind         text not null default 'guest'
               check (kind in ('guest', 'owner', 'blocked')),
  admin_note   text,
  decided_by   text,
  decided_at   timestamptz,
  notified_at  timestamptz,
  created_by   text,
  created_at   timestamptz not null default now(),
  constraint bookings_dates_ok check (end_date > start_date)
);

alter table public.bookings add column if not exists reminder_sent_at timestamptz;
-- Vill sällskapet ha hela stugan för sig själva? (egna veckor brukar vilja det)
alter table public.bookings add column if not exists whole_cabin boolean not null default false;

-- ---------------------------------------------------------------------
-- Kapacitet: godkända bokningar får dela stugan så länge summan av
-- platser per natt inte överstiger kapaciteten. "Hela stugan" och
-- spärrade perioder tar alla platser. Byte samma dag är ok.
-- Ändra antalet här (och maxGuests i assets/js/content.js).  ✏️
-- ---------------------------------------------------------------------
alter table public.bookings drop constraint if exists bookings_no_overlap;

create or replace function public.cabin_capacity()
returns int language sql immutable as $$ select 6 $$;

-- Hur många platser en bokning tar.
create or replace function public.booking_beds(p_kind text, p_whole boolean, p_guests int)
returns int language sql immutable set search_path = public as $$
  select case when p_kind = 'blocked' or p_whole then public.cabin_capacity()
              else least(greatest(coalesce(p_guests, 1), 1), public.cabin_capacity()) end
$$;

-- Högsta antal upptagna platser någon natt i perioden (godkända bokningar).
create or replace function public.max_occupancy(p_start date, p_end date, p_exclude uuid default null)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(occ), 0)::int from (
    select sum(public.booking_beds(b.kind, b.whole_cabin, b.guests)) as occ
    from generate_series(p_start, p_end - 1, interval '1 day') as g(d)
    join public.bookings b
      on b.status = 'approved' and b.start_date <= g.d::date and g.d::date < b.end_date
     and (p_exclude is null or b.id <> p_exclude)
    group by g.d
  ) x;
$$;

create or replace function public.check_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_used int; v_need int;
begin
  if new.status <> 'approved' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('stugan_bookings'));
  v_need := public.booking_beds(new.kind, new.whole_cabin, new.guests);
  v_used := public.max_occupancy(new.start_date, new.end_date, new.id);
  if v_used + v_need > public.cabin_capacity() then
    raise exception 'Platserna räcker inte: % av % platser är redan bokade någon natt i perioden (den här bokningen behöver %)',
      v_used, public.cabin_capacity(), v_need using errcode = '23P01';
  end if;
  return new;
end $$;

drop trigger if exists bookings_capacity on public.bookings;
create trigger bookings_capacity before insert or update on public.bookings
  for each row execute function public.check_capacity();

create index if not exists bookings_dates_idx on public.bookings (start_date, end_date);

-- ---------------------------------------------------------------------
-- Privat stuginfo (dörrkod, wifi m.m.). Visas bara för gäster med
-- godkänd bokning via deras personliga länk – aldrig publikt.
-- ---------------------------------------------------------------------
create table if not exists public.private_info (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.private_info (id, data) values (1, '{}'::jsonb) on conflict do nothing;

-- ---------------------------------------------------------------------
-- Stuglogg: felanmälningar, utcheckningar, städning och anteckningar.
--   kind:   issue = något behöver fixas, checkout = gäst har checkat ut,
--           cleaning = städat/fixat, note = övrig anteckning
--   public: visas för gäster som "Bra att veta just nu" tills den är åtgärdad
-- ---------------------------------------------------------------------
create table if not exists public.cabin_log (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  booking_id   uuid references public.bookings (id) on delete set null,
  author       text,
  source       text not null default 'admin' check (source in ('admin', 'guest')),
  kind         text not null default 'note' check (kind in ('issue', 'checkout', 'cleaning', 'note')),
  text         text not null,
  public       boolean not null default false,
  resolved_at  timestamptz,
  resolved_by  text,
  notified_at  timestamptz
);
create index if not exists cabin_log_created_idx on public.cabin_log (created_at desc);

-- ---------------------------------------------------------------------
-- Gästbok. Inlägg kan döljas av admins.
-- ---------------------------------------------------------------------
create table if not exists public.guestbook (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  booking_id  uuid references public.bookings (id) on delete set null,
  name        text not null,
  text        text not null,
  hidden      boolean not null default false
);

-- ---------------------------------------------------------------------
-- Tabellbehörigheter. Nyare Supabase-projekt ger inte detta automatiskt.
-- Allmänheten (anon) får inget direkt – den går via funktionerna nedan.
-- Inloggade får bara det som RLS-reglerna tillåter (= admins).
-- service_role används av e-postfunktionen.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete
  on public.admins, public.bookings, public.private_info, public.cabin_log, public.guestbook
  to authenticated;
grant all
  on public.admins, public.bookings, public.private_info, public.cabin_log, public.guestbook
  to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security: bara admins kommer åt tabellerna direkt.
-- Allmänheten går via funktionerna längre ner.
-- ---------------------------------------------------------------------
alter table public.admins       enable row level security;
alter table public.bookings     enable row level security;
alter table public.private_info enable row level security;
alter table public.cabin_log    enable row level security;
alter table public.guestbook    enable row level security;

drop policy if exists admins_rw on public.admins;
create policy admins_rw on public.admins
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists bookings_rw on public.bookings;
create policy bookings_rw on public.bookings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists private_rw on public.private_info;
create policy private_rw on public.private_info
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists cabin_log_rw on public.cabin_log;
create policy cabin_log_rw on public.cabin_log
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists guestbook_rw on public.guestbook;
create policy guestbook_rw on public.guestbook
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Sista admin får inte tas bort (så ni inte låser ute er själva).
create or replace function public.protect_last_admin()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.admins) <= 1 then
    raise exception 'Det måste finnas minst en admin kvar';
  end if;
  return old;
end $$;
drop trigger if exists protect_last_admin on public.admins;
create trigger protect_last_admin before delete on public.admins
  for each row execute function public.protect_last_admin();

-- ---------------------------------------------------------------------
-- Publika funktioner
-- ---------------------------------------------------------------------

-- Kalender: bara datum och status – inga namn eller kontaktuppgifter.
-- För besökare är en natt med en godkänd bokning helt upptagen; att dela
-- stugan på lediga platser kan bara admins göra.
create or replace function public.get_calendar(p_from date, p_to date)
returns table (start_date date, end_date date, status text)
language sql stable security definer set search_path = public
as $$
  select b.start_date, b.end_date,
         case when b.status = 'approved' then 'busy' else 'pending' end
  from public.bookings b
  where b.status in ('approved', 'pending')
    and daterange(b.start_date, b.end_date) && daterange(p_from, p_to);
$$;

-- Bokningsförfrågan från besökare. Returnerar den hemliga token som
-- ger tillgång till gästsidan. Är den som bokar inloggad admin blir
-- bokningen godkänd direkt (egen vecka) och får dela lediga platser.
create or replace function public.request_booking(
  p_start date, p_end date, p_name text, p_email text,
  p_phone text default null, p_guests int default 1, p_message text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_token uuid;
  v_admin boolean := public.is_admin();
  v_me    text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_alone boolean;
begin
  if p_start < current_date then
    raise exception 'Incheckningsdatumet har redan passerat';
  end if;
  if p_end <= p_start then
    raise exception 'Utcheckning måste vara efter incheckning';
  end if;
  if p_end - p_start > 30 then
    raise exception 'Max 30 nätter per bokning';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Namn saknas';
  end if;
  if coalesce(trim(p_email), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Ange en giltig e-postadress';
  end if;
  v_alone := public.max_occupancy(p_start, p_end) = 0;
  if not v_alone and not v_admin then
    raise exception 'Datumen är tyvärr redan bokade';
  end if;
  if not v_admin and (select count(*) from public.bookings
      where lower(email) = lower(trim(p_email))
        and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'För många förfrågningar – försök igen om en stund';
  end if;

  -- (för admins kontrollerar triggern check_capacity att platserna räcker)
  insert into public.bookings (start_date, end_date, name, email, phone, guests, message,
                               status, kind, whole_cabin, decided_by, decided_at, created_by)
  values (p_start, p_end,
          left(trim(p_name), 100),
          left(lower(trim(p_email)), 200),
          left(nullif(trim(p_phone), ''), 40),
          greatest(1, least(coalesce(p_guests, 1), public.cabin_capacity())),
          left(nullif(trim(p_message), ''), 2000),
          case when v_admin then 'approved' else 'pending' end,
          case when v_admin then 'owner' else 'guest' end,
          v_admin and v_alone,
          case when v_admin then v_me end,
          case when v_admin then now() end,
          case when v_admin then v_me end)
  returning token into v_token;

  return v_token;
end $$;

-- Gästsidan: hämtar en bokning via token. Privat info följer bara med
-- för godkända bokningar som inte är för länge sedan avslutade.
create or replace function public.get_guest_booking(p_token uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'name',       b.name,
    'start_date', b.start_date,
    'end_date',   b.end_date,
    'guests',     b.guests,
    'status',     b.status,
    'kind',       b.kind,
    'admin_note', case when b.status in ('approved','rejected') then b.admin_note end,
    'contacts',   (select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'phone', a.phone)
                                             order by a.name), '[]'::jsonb)
                   from public.admins a where a.phone is not null and a.phone <> ''),
    'private',    case when b.status = 'approved'
                        and b.end_date >= current_date - 2
                       then (select p.data from public.private_info p where p.id = 1)
                  end,
    'notices',    case when b.status = 'approved' then
                    (select coalesce(jsonb_agg(jsonb_build_object('text', l.text, 'created_at', l.created_at)
                                               order by l.created_at desc), '[]'::jsonb)
                     from public.cabin_log l where l.public and l.resolved_at is null)
                  end,
    'whole_cabin', b.whole_cabin,
    'shared',     b.status = 'approved' and exists (
                    select 1 from public.bookings o
                    where o.id <> b.id and o.status = 'approved'
                      and o.start_date < b.end_date and b.start_date < o.end_date),
    'checked_out', exists (select 1 from public.cabin_log l where l.booking_id = b.id and l.kind = 'checkout')
  )
  from public.bookings b
  where b.token = p_token;
$$;

-- Gäst skriver i gästboken, felanmäler eller meddelar utcheckning.
-- Kräver godkänd bokning och gäller från dagen före ankomst till 30 dagar efter.
create or replace function public.guest_post(p_token uuid, p_kind text, p_text text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  b    public.bookings;
  v_id uuid;
  v_text text := left(trim(coalesce(p_text, '')), 2000);
begin
  select * into b from public.bookings where token = p_token;
  if not found or b.status <> 'approved' then
    raise exception 'Det går bara att skriva här när bokningen är godkänd';
  end if;
  if current_date < b.start_date - 1 or current_date > b.end_date + 30 then
    raise exception 'Det går att skriva här från dagen före ankomst till en månad efter vistelsen';
  end if;
  if p_kind = 'checkout' and v_text = '' then
    v_text := 'Utcheckad enligt checklistan – inget att anmärka.';
  end if;
  if v_text = '' then
    raise exception 'Skriv något först';
  end if;
  if (select count(*) from public.cabin_log where booking_id = b.id and created_at > now() - interval '1 day')
   + (select count(*) from public.guestbook where booking_id = b.id and created_at > now() - interval '1 day') >= 15 then
    raise exception 'Många meddelanden idag – kontakta oss gärna direkt istället';
  end if;

  if p_kind = 'guestbook' then
    insert into public.guestbook (booking_id, name, text)
    values (b.id, split_part(b.name, ' ', 1), v_text) returning id into v_id;
  elsif p_kind in ('issue', 'checkout') then
    insert into public.cabin_log (booking_id, author, source, kind, text)
    values (b.id, b.name, 'guest', p_kind, v_text) returning id into v_id;
  else
    raise exception 'Okänd typ';
  end if;
  return v_id;
end $$;

-- Gästboken (synliga inlägg) – visas på startsidan och gästsidan.
create or replace function public.get_guestbook(p_limit int default 20)
returns table (name text, text text, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select g.name, g.text, g.created_at from public.guestbook g
  where not g.hidden order by g.created_at desc limit least(greatest(p_limit, 1), 50);
$$;

revoke all on function public.get_calendar(date, date) from public;
revoke all on function public.request_booking(date, date, text, text, text, int, text) from public;
revoke all on function public.get_guest_booking(uuid) from public;
grant execute on function public.get_calendar(date, date) to anon, authenticated;
grant execute on function public.request_booking(date, date, text, text, text, int, text) to anon, authenticated;
grant execute on function public.get_guest_booking(uuid) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on function public.guest_post(uuid, text, text) from public;
revoke all on function public.get_guestbook(int) from public;
grant execute on function public.guest_post(uuid, text, text) to anon, authenticated;
grant execute on function public.get_guestbook(int) to anon, authenticated;

-- =====================================================================
--  FÖRSTA ADMIN – byt till din egen e-post och kör (en gång):
--
--  insert into public.admins (email, name, phone)
--  values ('din.epost@exempel.se', 'Ditt Namn', '070-123 45 67');
-- =====================================================================
