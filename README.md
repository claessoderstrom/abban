# Stugan i Aborrberg – bokning & stugguide

Bokningssida för stugan på Kroksjöstrand 111. Statisk sajt på **GitHub Pages**. Databas, inloggning och e-post sköts av **Supabase** (gratisnivån räcker), och mejlen skickas via **Resend** (gratis upp till 3 000 mejl/månad).

| Sida | Vad den gör |
|---|---|
| `index.html` | Presentation, kalender med lediga datum och formulär för bokningsförfrågan |
| `gast.html?t=…` | Gästens personliga stugguide (länk + QR-kod i mejlet): status, nedräkning, kod/wifi (bara när bokningen är godkänd), vägbeskrivning, hur allt fungerar, närområdet, väder, packlista, utcheckningslista att bocka av och viktiga nummer |
| `admin.html` | Förfrågningar att godkänna eller avslå, kalender, alla bokningar (sök och CSV-export), manuella bokningar (egna veckor och spärrar), privat stuginfo och admins |

Utan Supabase-nycklar körs sajten i **demoläge** med påhittad data i webbläsaren, så ni kan klicka runt direkt.

---

## Så här fungerar flödet

1. En gäst väljer datum och skickar en förfrågan. Den syns som *förfrågan pågår* i kalendern.
2. Gästen får ett kvittomejl med länk till sin sida. Alla admins får ett mejl om att det finns en ny förfrågan.
3. En admin godkänner eller avslår, gärna med en hälsning. Gästen får då ett mejl. Vid godkännande innehåller det en **QR-kod och länk** till den personliga stugguiden.
4. På gästsidan visas dörrkod, wifi och liknande bara för godkända bokningar, och bara fram till två dagar efter utcheckning.

Två godkända bokningar kan aldrig överlappa. Det spärras i databasen. Byte samma dag går bra.

---

## Installation (cirka 30 minuter, görs en gång)

### 1. Supabase
1. Skapa ett konto och ett projekt på [supabase.com](https://supabase.com). Välj region *Stockholm (eu-north-1)*.
2. Öppna **SQL Editor**, klistra in hela `supabase/schema.sql` och klicka **Run**.
3. Lägg in dig själv som första admin (också i SQL Editor):
   ```sql
   insert into public.admins (email, name, phone) values ('din@epost.se', 'Ditt Namn', '070-123 45 67');
   ```
4. Öppna **Authentication → URL Configuration**:
   - *Site URL*: `https://<ditt-github-namn>.github.io/<repo>/`
   - *Redirect URLs*: lägg till `https://<ditt-github-namn>.github.io/<repo>/admin.html`
5. Öppna **Project Settings → API** och kopiera *Project URL* och *anon/publishable key* till `assets/js/config.js`. Båda är tänkta att ligga publikt. Behörigheterna styrs av Row Level Security i databasen.

### 2. E-post via Resend
1. Skapa ett konto på [resend.com](https://resend.com) och verifiera en domän som ni äger. Utan egen domän kan Resend bara skicka till kontots egen adress.
2. Skapa en API-nyckel.
3. Installera [Supabase CLI](https://supabase.com/docs/guides/cli) och kör sedan i repot:
   ```bash
   supabase login
   ```
   ```bash
   supabase link --project-ref <ditt-projekt-id>
   ```
   ```bash
   supabase secrets set RESEND_API_KEY=re_xxx MAIL_FROM="Stugan i Aborrberg <stugan@er-doman.se>" SITE_URL=https://<namn>.github.io/<repo> CALENDAR_KEY=<lång-slumpsträng>
   ```
   ```bash
   supabase functions deploy notify --no-verify-jwt
   ```
   ```bash
   supabase functions deploy calendar --no-verify-jwt
   ```
4. **Rekommenderat:** öppna *Authentication → Emails → SMTP Settings* och ange Resends SMTP (`smtp.resend.com`, port 465, användare `resend`, lösenord = API-nyckeln). Supabases inbyggda mejl för inloggningslänkar har en låg gräns per timme.

### 3. GitHub Pages
Öppna repot och välj **Settings → Pages → Deploy from a branch → `main` / root**. Sajten hamnar på `https://<namn>.github.io/<repo>/`.

---

## Anpassa innehållet
- **Publika texter** ligger i `assets/js/content.js`: presentation, snabbfakta, husregler, *Så fungerar stugan*, närområdet, packlista, utcheckningslista och koordinater (behövs för väderprognosen). Rader markerade med ✏️ är exempeltext som ni bör byta ut. Filen går att redigera direkt på GitHub.
- **Hemlig info** som dörrkod, wifi och parkering läggs in i admin under fliken *Stuginfo*. Den hamnar aldrig i repot.
- **Bilder** läggs i `assets/img/` och listas i `CABIN.photos`.

## Fler admins
Öppna fliken **Admins** och lägg till e-postadressen. Personen loggar sedan in på `admin.html` med en inloggningslänk som skickas till e-posten. Det finns inga lösenord. Om ni fyller i telefonnummer visas det för gästerna under *Viktiga nummer*.

## Kalenderprenumeration för ägare
Lägg till `https://<projekt>.supabase.co/functions/v1/calendar?key=<CALENDAR_KEY>` som prenumererad kalender i Google, Apple eller Outlook. Då syns alla bokningar i er vanliga kalender.

## Säkerhet i korthet
- Besökare kan bara se vilka datum som är upptagna, aldrig vem som har bokat.
- Gästlänken innehåller en oförutsägbar token (UUID). Kod och wifi visas bara för godkända bokningar.
- Bara e-postadresser i tabellen `admins` kan läsa och ändra bokningar. Den sista admin går inte att ta bort.
- Edge-funktionen kontrollerar själv att anroparen är admin innan beslutsmejl skickas.
