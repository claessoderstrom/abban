-- =====================================================================
--  Stugan i Aborrberg – databasschema för Supabase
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

-- Två godkända bokningar får aldrig överlappa (byte samma dag är ok).
do $$ begin
  alter table public.bookings
    add constraint bookings_no_overlap
    exclude using gist (daterange(start_date, end_date) with &&)
    where (status = 'approved');
exception when duplicate_object or duplicate_table then null; end $$;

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
-- Row Level Security: bara admins kommer åt tabellerna direkt.
-- Allmänheten går via funktionerna längre ner.
-- ---------------------------------------------------------------------
alter table public.admins       enable row level security;
alter table public.bookings     enable row level security;
alter table public.private_info enable row level security;

drop policy if exists admins_rw on public.admins;
create policy admins_rw on public.admins
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists bookings_rw on public.bookings;
create policy bookings_rw on public.bookings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists private_rw on public.private_info;
create policy private_rw on public.private_info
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
-- ger tillgång till gästsidan.
create or replace function public.request_booking(
  p_start date, p_end date, p_name text, p_email text,
  p_phone text default null, p_guests int default 1, p_message text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_token uuid;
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
  if exists (
    select 1 from public.bookings
    where status = 'approved'
      and daterange(start_date, end_date) && daterange(p_start, p_end)
  ) then
    raise exception 'Datumen är tyvärr redan bokade';
  end if;
  if (select count(*) from public.bookings
      where lower(email) = lower(trim(p_email))
        and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'För många förfrågningar – försök igen om en stund';
  end if;

  insert into public.bookings (start_date, end_date, name, email, phone, guests, message)
  values (p_start, p_end,
          left(trim(p_name), 100),
          left(lower(trim(p_email)), 200),
          left(nullif(trim(p_phone), ''), 40),
          greatest(1, least(coalesce(p_guests, 1), 30)),
          left(nullif(trim(p_message), ''), 2000))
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
                  end
  )
  from public.bookings b
  where b.token = p_token;
$$;

revoke all on function public.get_calendar(date, date) from public;
revoke all on function public.request_booking(date, date, text, text, text, int, text) from public;
revoke all on function public.get_guest_booking(uuid) from public;
grant execute on function public.get_calendar(date, date) to anon, authenticated;
grant execute on function public.request_booking(date, date, text, text, text, int, text) to anon, authenticated;
grant execute on function public.get_guest_booking(uuid) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- =====================================================================
--  FÖRSTA ADMIN – byt till din egen e-post och kör (en gång):
--
--  insert into public.admins (email, name, phone)
--  values ('din.epost@exempel.se', 'Ditt Namn', '070-123 45 67');
-- =====================================================================
