# Stugan i Abborrberg – bokning & stugguide

Bokningssida för stugan på Kroksjöstrand 111. Statisk sajt på **GitHub Pages**. Databas, inloggning och e-post sköts av **Supabase** (gratisnivån räcker), och mejlen skickas via **Resend** (gratis upp till 3 000 mejl/månad).

| Sida | Vad den gör |
|---|---|
| `index.html` | Presentation, kalender med lediga datum och formulär för bokningsförfrågan |
| `gast.html?t=…` | Gästens personliga stugguide (länk + QR-kod i mejlet): status, nedräkning, kod/wifi (bara när bokningen är godkänd), vägbeskrivning, säsongsanpassade instruktioner, närområdet (Hemavan, Tärnaby, Kittelfjäll, Borgafjäll), väder, packlista, utcheckningslista, felanmälan, gästbok och viktiga nummer |
| `admin.html` | Förfrågningar att godkänna eller avslå, kalender, alla bokningar (sök och CSV-export), manuella bokningar (egna veckor och spärrar), stuglogg, gästbok, privat stuginfo och admins |

Utan Supabase-nycklar körs sajten i **demoläge** med påhittad data i webbläsaren, så ni kan klicka runt direkt.

---

## Så här fungerar flödet

1. En gäst väljer datum och skickar en förfrågan. Den syns som *förfrågan pågår* i kalendern.
2. Gästen får ett kvittomejl med länk till sin sida. Alla admins får ett mejl om att det finns en ny förfrågan.
3. En admin godkänner eller avslår, gärna med en hälsning. Gästen får då ett mejl. Vid godkännande innehåller det en **QR-kod och länk** till den personliga stugguiden.
4. På gästsidan visas dörrkod, wifi och liknande bara för godkända bokningar, och bara fram till två dagar efter utcheckning.

5. **Dagen före ankomst** får gästen automatiskt ett påminnelsemejl med kod, wifi, säsongstips och eventuella "bra att veta just nu"-meddelanden. Ni kan också skicka påminnelsen manuellt från bokningen i admin.
6. Under vistelsen kan gästen **felanmäla**, skriva i **gästboken** och meddela **utcheckning** med en kommentar om vad som tagit slut. Felanmälningar och utcheckningar hamnar i **Stugloggen** och alla admins får ett mejl.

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
   - *Site URL*: `https://www.abban.se/`
   - *Redirect URLs*: lägg till `https://www.abban.se/admin.html`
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
   supabase secrets set RESEND_API_KEY=re_xxx MAIL_FROM="Stugan i Abborrberg <stugan@abban.se>" SITE_URL=https://www.abban.se CALENDAR_KEY=<lång-slumpsträng> CRON_SECRET=<annan-lång-slumpsträng>
   ```
   ```bash
   supabase functions deploy notify --no-verify-jwt
   ```
   ```bash
   supabase functions deploy calendar --no-verify-jwt
   ```
4. **Påminnelser:** öppna `supabase/cron.sql`, byt ut `<PROJEKT-ID>` och `<CRON_SECRET>` och kör filen i SQL Editor. Då körs en kontroll varje morgon som mejlar alla gäster som kommer dagen efter.
5. **Rekommenderat:** öppna *Authentication → Emails → SMTP Settings* och ange Resends SMTP (`smtp.resend.com`, port 465, användare `resend`, lösenord = API-nyckeln). Supabases inbyggda mejl för inloggningslänkar har en låg gräns per timme.

### 3. GitHub Pages
Öppna repot och välj **Settings → Pages → Deploy from a branch → `main` / root**. Sajten ligger på **https://www.abban.se** via filen `CNAME`.

DNS-poster hos Strato för webbplatsen:
- CNAME `www` → `claessoderstrom.github.io`
- A-post för `abban.se` → `185.199.108.153`

Kryssa i **Enforce HTTPS** under Settings → Pages när certifikatet är utfärdat.

---

## Anpassa innehållet
- **Publika texter** ligger i `assets/js/content.js`: presentation, snabbfakta, husregler, *Så fungerar stugan*, närområdet, packlista, utcheckningslista och koordinater (behövs för väderprognosen). Rader markerade med ✏️ är exempeltext som ni bör byta ut. Filen går att redigera direkt på GitHub.
- **Hemlig info** som dörrkod, wifi och parkering läggs in i admin under fliken *Stuginfo*. Den hamnar aldrig i repot.
- **Bilder** läggs i `assets/img/` och listas i `CABIN.photos`.

## Årstidsteman (färger och bilder)
Sidan har fyra färgteman: **vinter** (snö, blå timme och norrsken-grönt), **vårvinter** (sol på skaren och klarblå himmel), **sommar** (kvällssol och Aperol) och **höst** (ruska och rönnbär). Alla finns i ljust och mörkt läge.
- **Startsidan:** temat följer dagens datum. Det byter sedan till den årstid besökaren bläddrar till i kalendern, eller väljer med knapparna ovanför den. När ett ankomstdatum är valt följer temat det.
- **Gästsidan:** temat följer bokningens ankomstdatum.
- **Admin:** temat följer dagens datum.
- **Förhandsgranska** ett tema med `?tema=winter`, `spring`, `summer` eller `autumn` i adressen.
- **Månader:** vilka månader som hör till vilken årstid ställs in i `assets/js/season-boot.js`.
- **Texter och bilder:** slogan, citat och bilder per årstid ställs in i `SEASON_THEMES` i `content.js`.

Årstidsbilderna ligger i `assets/img/`:

| Fil | Används för |
|---|---|
| `vinter-fjall.webp` | Vinter: toppbild (fjällen i skymning) |
| `vinter-solnedgang.webp` | Vinter och vårvinter: bildband (solnedgång över isen) |
| `varvinter-fiske.webp` | Vårvinter: toppbild (fiske i vårfloden) |

Saknas en fil visas en reservbild med årstidstoning, så sidan går aldrig sönder. JPG fungerar också om ni ändrar filändelsen i `content.js`. Det finns ingen höstbild än, så lägg gärna till en ruskabild.

## Säsonger
Instruktioner, packlista, utcheckningslista och tips om närområdet kan märkas med `season: "winter"` eller `season: "summer"` i `content.js`. Gästen ser det som gäller för ankomstdatumet och kan byta med en knapp. Vintermånaderna sätts i `SEASONS.winterMonths` (standard november–april). Ändrar ni dem, sätt även `supabase secrets set WINTER_MONTHS=11,12,1,2,3,4` så att påminnelsemejlen följer samma indelning. Hemliga säsongstips, till exempel var huvudkranen sitter, läggs i *Stuginfo* i admin.

## Bokningar som admins gör
- Bokningar som läggs in under **Ny bokning** i admin är godkända direkt.
- Är man inloggad som admin och bokar via den vanliga bokningssidan blir bokningen också godkänd direkt och markerad som egen vecka. Man får då bekräftelsen med QR-kod, och de andra admins får ett mejl om bokningen.

## Dela stugan (platser per natt)
Stugan har 6 platser. Det ställs in i `cabin_capacity()` i `supabase/schema.sql` och i `maxGuests` i `content.js`.
- **Besökare:** en natt med en godkänd bokning är helt upptagen.
- **Admins:** kan lägga in fler bokningar på samma nätter så länge platserna räcker. Det är tänkt för när ni har kommit överens med sällskapet som redan bokat. Databasen stoppar allt som skulle överstiga kapaciteten.
- **Hela stugan:** bokningar markerade så, och spärrade perioder, tar alla platser. Egna veckor är markerade "hela stugan" som standard.
- **Admin-kalendern:** visar namn, och nätter med platser kvar markeras grönt med till exempel **+2**. Klickar man på en sådan natt kan man lägga in en bokning på de lediga platserna. Under kalendern listas alla bokningar i perioden med beläggning.
- **Gästsidan:** gäster som delar stugan ser det.

## Stuglogg och gästbok
- **Stuglogg:** visar vad som behöver fixas, senaste utcheckning och senaste städning. Markera ett ärende som *Visa för gäster* så syns det som "Bra att veta just nu" på gästsidan och i påminnelsemejlet tills det är åtgärdat.
- **Gästbok:** inläggen visas på startsidan och gästsidan. Olämpliga inlägg kan döljas eller tas bort. Gäster kan bara skriva om de har en godkänd bokning, från dagen före ankomst till en månad efter.

## Fler admins
Öppna fliken **Admins** och lägg till e-postadressen. Personen loggar sedan in på `admin.html` med en inloggningslänk som skickas till e-posten. Det finns inga lösenord. Om ni fyller i telefonnummer visas det för gästerna under *Viktiga nummer*.

## Kalenderprenumeration för ägare
Lägg till `https://<projekt>.supabase.co/functions/v1/calendar?key=<CALENDAR_KEY>` som prenumererad kalender i Google, Apple eller Outlook. Då syns alla bokningar i er vanliga kalender.

## Säkerhet i korthet
- Besökare kan bara se vilka datum som är upptagna, aldrig vem som har bokat.
- Gästlänken innehåller en oförutsägbar token (UUID). Kod och wifi visas bara för godkända bokningar.
- Bara e-postadresser i tabellen `admins` kan läsa och ändra bokningar. Den sista admin går inte att ta bort.
- Edge-funktionen kontrollerar själv att anroparen är admin innan beslutsmejl skickas.
