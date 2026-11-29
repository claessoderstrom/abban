# Stugan i Abborrberg – bokning & stugguide

Bokningssida för stugan på Kroksjöstrand 111. Sajten är statisk och ligger på **GitHub Pages**. Bokningarna sparas i ett **Google-kalkylark**, och ett **Google Apps Script** sköter logiken och skickar mejlen från ert eget Gmail-konto. Det kostar inget, och ni behöver ingen egen domän eller några extra konton.

| Sida | Vad den gör |
|---|---|
| `index.html` | Presentation, kalender med lediga datum och formulär för bokningsförfrågan |
| `gast.html?t=…` | Gästens personliga stugguide (länk + QR-kod i mejlet): status, nedräkning, kod/wifi (bara när bokningen är godkänd), vägbeskrivning, säsongsanpassade instruktioner, närområdet (Hemavan, Tärnaby, Kittelfjäll, Borgafjäll), väder, packlista, utcheckningslista, felanmälan, gästbok och viktiga nummer |
| `admin.html` | Förfrågningar att godkänna eller avslå, kalender, alla bokningar (sök och CSV-export), manuella bokningar (egna veckor och spärrar), stuglogg, gästbok, privat stuginfo och admins |

Utan kopplad backend körs sajten i **demoläge** med påhittad data i webbläsaren, så ni kan klicka runt direkt.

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

## Installation (cirka 10 minuter, görs en gång)

### 1. Kalkylark och skript
1. Skapa ett nytt Google-kalkylark, till exempel *Stugan – bokningar*.
2. Välj **Tillägg → Apps Script**. Radera allt i `Code.gs` och klistra in **hela** [`google/Kod.gs`](google/Kod.gs). Spara.
3. Kontrollera `SITE_URL` högst upp i koden. Den ska vara `https://claessoderstrom.github.io/abban`.
4. Välj funktionen **`setup`** i listan överst och klicka **Kör**. Google frågar om behörigheter. Välj **Avancerat → Gå till projektet** (det är ert eget skript) och godkänn.
   `setup` gör följande:
   - skapar flikarna *Bokningar*, *Admins*, *Stuglogg*, *Gästbok* och *Privat stuginfo*
   - lägger in dig som första admin
   - aktiverar de dagliga påminnelserna och mejl vid statusändring i arket

### 2. Publicera skriptet som webbapp
1. Välj **Distribuera → Ny distribution → kugghjulet → Webbapp**.
2. Ställ in **Kör som: Jag** och **Vem har åtkomst: Alla**. Klicka **Distribuera**.
3. Kopiera webbappens URL (den slutar på `/exec`) och klistra in den som `API_URL` i [`assets/js/config.js`](assets/js/config.js). Spara filen på GitHub.

Nu är sajten skarp. Logga in på `admin.html` med din Gmail-adress, så mejlas en sexsiffrig kod till dig.

> **Ändrar ni koden i Apps Script senare:** välj *Distribuera → Hantera distributioner → pennan → Version: Ny version → Distribuera*. URL:en blir densamma.

### 3. Dela med de andra delägarna
- Lägg till dem under fliken **Admins** i admin, eller direkt i fliken *Admins* i kalkylarket.
- Dela gärna kalkylarket med dem också. Då kan alla se och ändra bokningar direkt i arket. Byter man status i kolumnen `status` till `approved`, `rejected` eller `cancelled` mejlas gästen automatiskt, precis som från admin. Ett godkännande som krockar med en annan bokning återställs, och en anteckning visar varför.

### GitHub Pages
Öppna repot och välj **Settings → Pages → Deploy from a branch → `main` / root**.

### Gränser att känna till
- Gmail tillåter ungefär 100 mejl per dag från skript, vilket räcker gott för en stuga.
- Varje anrop till Google tar 1–2 sekunder.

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
Instruktioner, packlista, utcheckningslista och tips om närområdet kan märkas med `season: "winter"` eller `season: "summer"` i `content.js`. Gästen ser det som gäller för ankomstdatumet och kan byta med en knapp. Vintermånaderna sätts i `SEASONS.winterMonths` (standard november–april). Ändrar ni dem, ändra även `WINTER_MONTHS` högst upp i `Kod.gs` så att påminnelsemejlen följer samma indelning. Hemliga säsongstips, till exempel var huvudkranen sitter, läggs i *Stuginfo* i admin.

## Stuglogg och gästbok
- **Stuglogg:** visar vad som behöver fixas, senaste utcheckning och senaste städning. Markera ett ärende som *Visa för gäster* så syns det som "Bra att veta just nu" på gästsidan och i påminnelsemejlet tills det är åtgärdat.
- **Gästbok:** inläggen visas på startsidan och gästsidan. Olämpliga inlägg kan döljas eller tas bort. Gäster kan bara skriva om de har en godkänd bokning, från dagen före ankomst till en månad efter.

## Fler admins
Lägg till e-postadressen under fliken **Admins** i admin. Personen loggar sedan in på `admin.html` med en engångskod som mejlas till adressen. Om ni fyller i telefonnummer visas det för gästerna under *Viktiga nummer*.

## Kalenderprenumeration för ägare
Under fliken **Admins** i admin finns en privat iCal-adress. Lägg till den som prenumererad kalender i Google, Apple eller Outlook, så syns alla bokningar i er vanliga kalender. Håll adressen hemlig.

## Säkerhet i korthet
- Besökare kan bara se vilka datum som är upptagna, aldrig vem som har bokat.
- Gästlänken innehåller en slumpad, oförutsägbar nyckel. Kod och wifi visas bara för godkända bokningar och försvinner två dagar efter utcheckning.
- Bara e-postadresser i fliken *Admins* kan logga in. Engångskoden gäller i 10 minuter och tillåter högst fem försök. Inloggningen gäller i 30 dagar på den enheten. Den sista admin går inte att ta bort.
- Text från besökare som börjar med `=`, `+`, `-` eller `@` sparas som vanlig text och kan aldrig bli en formel i kalkylarket.
- Själva kalkylarket är privat för de ni delar det med.
