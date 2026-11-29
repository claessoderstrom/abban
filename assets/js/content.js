// =====================================================================
//  ALLT INNEHÅLL PÅ SAJTEN – redigera fritt (t.ex. direkt på GitHub).
//
//  Allt här är PUBLIKT. Lägg aldrig dörrkoder, wifi-lösenord eller
//  liknande här – det läggs in under "Stuginfo" i admin-gränssnittet
//  och visas bara för gäster med godkänd bokning.
//
//  Texter markerade med  // ✏️  är exempel som ni bör anpassa.
// =====================================================================

export const CABIN = {
  name: "Stugan i Abborrberg",
  tagline: "Sjöstuga längs E12 – nära Hemavan, Tärnaby och fjället", // ✏️
  address: "Kroksjöstrand 111",
  area: "Abborrberg",
  // Koordinater för väder och karta. Högerklicka på stugan i Google Maps
  // och klicka på siffrorna för att kopiera dem.  // ✏️
  lat: null, // t.ex. 64.1234
  lon: null, // t.ex. 16.1234
  checkIn: "15:00",  // ✏️
  checkOut: "12:00", // ✏️
  maxGuests: 6,      // ✏️
  minNights: 1,
  // Lägg till fler bilder i assets/img och lista dem här.
  photos: [
    { src: "assets/img/eldplats.webp", alt: "Grillkväll vid eldplatsen ovanför sjön i kvällssol" },
    { src: "assets/img/sjon.webp", alt: "Utsikt genom björkar och granar över sjön med en roddbåt" },
    { src: "assets/img/aperol.webp", alt: "Tre glas med apelsinskivor på verandaräcket" },
  ],
};

// Kort presentation på startsidan.  // ✏️
export const INTRO = [
  "Högt ovanför stranden, bland björk och gran, ligger vår stuga med utsikt över sjön och fjällen bortom. Här är kvällarna långa på sommaren, vattnet blankt och eldplatsen alltid redo.",
  "Stugan delas av några familjer. Vill du låna den? Välj datum i kalendern och skicka en förfrågan – någon av oss återkommer med besked.",
];

// Snabbfakta på startsidan.  // ✏️
export const FACTS = [
  { icon: "bed", label: "Sovplatser", value: "6" },
  { icon: "flame", label: "Eldplats & grill", value: "Vid sjön" },
  { icon: "boat", label: "Roddbåt", value: "Ingår" },
  { icon: "car", label: "Parkering", value: "Vid stugan" },
];

// Husregler – gästen bekräftar dessa när de bokar.  // ✏️
export const RULES = [
  "Lämna stugan som du själv vill hitta den.",
  "Ingen rökning inomhus. Husdjur efter överenskommelse.",
  "Eldning endast på eldplatsen och aldrig vid eldningsförbud – kolla kommunens besked.",
  "Flytväst på i båten, alltid.",
  "Släck, stäng och lås – se utcheckningslistan.",
];

// ---------------------------------------------------------------------
// ÅRSTIDSTEMAN – färger, bild, slogan och citat som byts beroende på
// vilken årstid besökaren tittar på/bokar (och dagens datum).
// Vilka månader som räknas till respektive årstid: assets/js/season-boot.js
// Bilderna ligger i assets/img. Saknas en fil visas "fallback" istället.
// Höstbilder saknas än – lägg gärna till en ruskabild!  // ✏️
// ---------------------------------------------------------------------
export const SEASON_THEMES = {
  winter: {
    label: "Vinter", emoji: "❄️", themeColor: "#1e3a54",
    tagline: "Snötäckta fjäll, frusen sjö och kvällar i blå timme",
    quote: "”Knarrande snö, sprakande kamin och fjällen i skymningsljus.”",
    // Snöklädda fjäll i skymning över den frusna sjön
    hero: { src: "assets/img/vinter-fjall.webp", position: "center 55%", fallback: "assets/img/sjon.webp" },
    // Solnedgång över isen med skoterspår
    band: { src: "assets/img/vinter-solnedgang.webp", position: "center 45%", fallback: "assets/img/eldplats.webp" },
  },
  spring: {
    label: "Vårvinter", emoji: "🌤️", themeColor: "#2c5a78",
    tagline: "Långa soliga dagar, skarföre och fiske i vårfloden",
    quote: "”Solvarm vägg, skarföre och ljuset som kommer tillbaka.”",
    // Fiske i ån där snön smälter
    hero: { src: "assets/img/varvinter-fiske.webp", position: "28% 45%", fallback: "assets/img/sjon.webp" },
    band: { src: "assets/img/vinter-solnedgang.webp", position: "center 45%", fallback: "assets/img/eldplats.webp" },
  },
  summer: {
    label: "Sommar", emoji: "☀️", themeColor: "#2f4a3a",
    tagline: "Sjöstuga längs E12 – nära Hemavan, Tärnaby och fjället",
    quote: "”Ljusa nätter, blank sjö och knastret från elden.”",
    hero: { src: "assets/img/eldplats.webp", position: "center 60%" },
    band: { src: "assets/img/sjon.webp", position: "center 50%" },
  },
  autumn: {
    label: "Höst", emoji: "🍂", themeColor: "#4b2a1c",
    tagline: "Ruska i fjällbjörken, bärskog och klara kvällar vid elden",
    quote: "”Ruskan i björkarna, första frostnatten och elden som värmer.”",
    hero: { src: "assets/img/eldplats.webp", position: "center 60%" },
    band: { src: "assets/img/sjon.webp", position: "center 50%" },
  },
};

// ---------------------------------------------------------------------
// SÄSONGER – styr vilka instruktioner gästen ser, utifrån ankomstdatum.
// Ändrar ni vintermånaderna: ändra även WINTER_MONTHS i google/Kod.gs
// (se README) så att påminnelsemejlen följer samma indelning.  // ✏️
// ---------------------------------------------------------------------
export const SEASONS = {
  winterMonths: [11, 12, 1, 2, 3, 4], // november–april
  winter: { label: "Vinter", emoji: "❄️", intro: "Vintervistelse – räkna med snö, kyla och mörka eftermiddagar. Instruktionerna nedan är anpassade efter det." },
  summer: { label: "Sommar", emoji: "☀️", intro: "Sommarvistelse – ljusa kvällar, båt, bad och mygg. Instruktionerna nedan är anpassade efter det." },
};

// I listorna nedan kan varje rad ha  season: "winter"  eller  season: "summer".
// Rader utan season visas alltid.

// "Så fungerar stugan" – visas på gästsidan. Fritt antal avsnitt.  // ✏️
export const GUIDE = [
  {
    icon: "key", title: "Ankomst",
    body: `Incheckning från kl. 15. Var du hittar nyckeln eller koden visas högst upp på den här sidan när bokningen är godkänd.
Slå på huvudströmmen i elcentralen i hallen och sätt värmen på önskad temperatur.`,
  },
  {
    icon: "snow", title: "Vinterankomst", season: "winter",
    body: `Vägen sista biten kan vara snöig – ha gärna en spade i bilen. Snöskyffeln står vid trappan.
Det tar några timmar innan stugan blir riktigt varm: elda i kaminen direkt och stäng dörrar mellan rummen.`,
  },
  {
    icon: "drop", title: "Vatten", season: "summer",
    body: `Vattnet slås på med kranen under diskbänken. Låt det rinna en stund första gången.`,
  },
  {
    icon: "drop", title: "Vatten vintertid", season: "winter",
    body: `Vattnet är avstängt och tömt för att inte frysa. Följ instruktionen på lappen i köket för att sätta på det.
Viktigt: vattnet ska tömmas igen när ni åker – se utcheckningslistan.`,
  },
  {
    icon: "flame", title: "Värme & kamin",
    body: `Elementen står på frostvakt när ingen är där – vrid upp dem vid ankomst.
Kaminen: öppna spjället helt innan du tänder, stäng det först när glöden har slocknat helt. Ved finns i vedboden.`,
  },
  {
    icon: "sauna", title: "Bastu",
    body: `Bastun slås på med reglaget utanför dörren och tar cirka 45 minuter att bli varm. Stäng av efter användning.`,
  },
  {
    icon: "boat", title: "Båt & fiske", season: "summer",
    body: `Roddbåten ligger vid stranden, åror och flytvästar finns i förrådet. Dra upp båten och vänd den efter användning.
Fiskekort krävs för de flesta vatten – köp enkelt via iFiske.se.`,
  },
  {
    icon: "snow", title: "Isen & pimpelfiske", season: "winter",
    body: `Gå aldrig ut på isen ensam och ha alltid isdubbar runt halsen. Isen är svagast vid in- och utlopp.
Pimpelspön och isborr finns i förrådet. Fiskekort via iFiske.se.`,
  },
  {
    icon: "fire", title: "Eldplatsen", season: "summer",
    body: `Eldplatsen ligger på kullen mellan stugan och sjön. Ha alltid en hink vatten bredvid och släck ordentligt.
Kontrollera alltid att det inte är eldningsförbud.`,
  },
  {
    icon: "trash", title: "Sopor & återvinning",
    body: `Sortera i köket: brännbart, matavfall, glas, metall och plast. Ta med soporna när ni åker och lämna dem i närmaste sopstation/återvinningsstation.`,
  },
  {
    icon: "wifi", title: "Internet & TV",
    body: `Nätverksnamn och lösenord visas högst upp på sidan när bokningen är godkänd. Mobiltäckningen kan vara svag nere vid sjön.`,
  },
];

// Utcheckningslista – gästen kan bocka av på mobilen.  // ✏️
export const CHECKOUT = [
  "Diska och ställ undan allt",
  "Torka av bänkar, bord och spis",
  "Dammsug och våttorka golven",
  "Bädda av sängarna – lakan i tvättkorgen (eller ta med egna)",
  "Töm kylskåpet och ställ dörren på glänt om vi bett om det",
  "Ta med alla sopor",
  "Släck kaminen och kontrollera att glöden är helt borta",
  "Stäng av bastu, spis och lampor",
  "Vrid ner elementen till frostvakt",
  { text: "Dra upp och vänd båten, lägg in åror och flytvästar", season: "summer" },
  { text: "Stäng av och töm vattnet enligt lappen i köket", season: "winter" },
  { text: "Ställ in blöta kläder och skor så inget fryser fast", season: "winter" },
  { text: "Skotta trappan så nästa gäst kommer in", season: "winter" },
  "Stäng och lås fönster och dörrar – lämna nyckeln enligt instruktion",
];

// Packlista som tips.  // ✏️
export const PACKING = [
  "Lakan, örngott och handdukar",
  "Ficklampa / pannlampa",
  "Mat för första dygnet – närmaste butik kan ligga en bit bort",
  "Kläder i lager – vädret skiftar snabbt i fjällen",
  "Bastuhandduk",
  { text: "Myggmedel och myggnät", season: "summer" },
  { text: "Badkläder", season: "summer" },
  { text: "Varma kläder, mössa, vantar och ullunderställ", season: "winter" },
  { text: "Snöspade och startkablar i bilen", season: "winter" },
  { text: "Isdubbar om ni ska ut på isen", season: "winter" },
  { text: "Skidor / pulka", season: "winter" },
];

// Närområdet. Kategori styr ikonen: nature, food, shop, ski, culture, health, fuel, alert  // ✏️
// link: valfri länk till mer info.
// season: "winter"/"summer" gör att tipset bara visas den säsongen.
// Fyll gärna på med era bästa tips!
export const PLACES = [
  // --- vid stugan
  { cat: "nature", season: "summer", name: "Eldplatsen ovanför sjön", text: "Vår egen favorit en sommarkväll – se bilden högst upp.", distance: "Vid stugan" },
  { cat: "nature", season: "summer", name: "Fiske i sjön", text: "Abborre och gädda från båten. Fiskekort via iFiske.se.", distance: "Vid stugan", link: "https://www.ifiske.se" },
  { cat: "nature", season: "summer", name: "Bärskogen", text: "Blåbär från slutet av juli, hjortron på myrarna i augusti.", distance: "Runt stugan" },

  // --- Hemavan & Tärnaby (uppför E12)
  { cat: "nature", season: "summer", name: "Hemavan – Kungsledens början",
    text: "Kungsleden startar i Hemavan och går in i Vindelfjällens naturreservat. Parkera vid Naturum Vindelfjällen/Fjällparken, eller ta Hemavan Gondol upp och kliv på leden högre upp.",
    distance: "Hemavan, längs E12", link: "https://hemavan.nu/en/see-and-do-summer/hiking/the-kings-trail/" },
  { cat: "culture", season: "summer", name: "Naturum Vindelfjällen",
    text: "Besökscentrum i Hemavan med utställning om fjällen. Här köper du också märket Summer Summits.",
    distance: "Hemavan" },
  { cat: "nature", season: "summer", name: "Tärnaby – Laxfjället & Tärnaleden",
    text: "Laxfjället är en populär tur som är skyltad från centrum. Tärnaleden (ca 7,5 km) går från Tärnaby Fjällhotell och ansluter till Kungsleden.",
    distance: "Tärnaby, längs E12", link: "https://naturkartan.se/sv/hemavantarnaby/tarnaleden" },
  { cat: "nature", season: "summer", name: "Drottningleden",
    text: "En relativt lättgången led mellan Laisaliden och Hemavan – bra dagstur med barn.",
    distance: "Tärnaby–Hemavan" },
  { cat: "ski", season: "winter", name: "Hemavan & Tärnaby – utförsåkning",
    text: "Två av Västerbottens största skidorter med backar för alla nivåer, längdspår och skidskolor.",
    distance: "Längs E12", link: "https://hemavan.nu" },
  { cat: "ski", season: "winter", name: "Turåkning kring Hemavan",
    text: "Norra Storfjället och Syterskalet är klassiska turområden. Liftar och gondol gör det lätt att komma upp på fjället – åk med guide om du är ovan.",
    distance: "Hemavan" },

  // --- Kittelfjäll
  { cat: "ski", season: "winter", name: "Kittelfjäll – offpist & toppturer",
    text: "Legendarisk för offpist på det branta Kittelfjället (1 225 m). Guidade toppturer och heliski kan bokas, med säsong för guidade turer januari–maj.",
    distance: "Ca 9 mil nordväst om Vilhelmina", link: "https://kittelfjall.com/en/winter-kittelfjall" },
  { cat: "nature", season: "summer", name: "Kittelfjäll – vandring",
    text: "Leden mellan Kittelfjäll och Grönfjäll är lättgången genom skog med fina vyer. Hela slingan är runt 3 mil. STF Kittelfjäll Värdshus finns i byn.",
    distance: "Kittelfjäll", link: "https://www.naturkartan.se/en/vasterbottens-lan/kittelfjallet" },

  // --- Borgafjäll
  { cat: "ski", season: "winter", name: "Borgafjäll – skog- & offpiståkning",
    text: "Liten anläggning som är mest känd för fin skogsåkning och offpist. Lapplandsleden startar här och vinterleden är märkt med röda kryss.",
    distance: "Dorotea kommun", link: "https://www.naturkartan.se/en/vasterbottens-lan/borgafjallbackarna" },
  { cat: "nature", name: "Norra Borgafjällen",
    text: "Vägfritt naturreservat norr om Borgafjäll med leder för vandring, skidåkning och skoter. Klöverfjället har fin utsikt från toppen.",
    distance: "Borgafjäll", link: "https://www.lansstyrelsen.se/vasterbotten/besoksmal/naturreservat/norra-borgafjallen.html" },
  { cat: "nature", name: "Lapplandsleden",
    text: "Ca 19 mil lång vandrings- och skidled mellan Borgafjäll och Hemavan. Perfekt att plocka en etapp av.",
    distance: "Borgafjäll–Hemavan", link: "https://www.lansstyrelsen.se/vasterbotten/besoksmal/vandringsleder/lapplandsleden.html" },

  // --- säkerhet för turåkare
  { cat: "alert", season: "winter", name: "Innan du åker topptur",
    text: "Kolla lavinprognosen, bär sändare, spade och sond och åk aldrig ensam. Ovan? Boka guide på orten.",
    distance: "", link: "https://lavinprognoser.se" },

  // --- service ✏️
  { cat: "shop", name: "Närmaste matbutik", text: "Lägg till namn och öppettider.", distance: "" },
  { cat: "fuel", name: "Bensinstation", text: "Lägg till närmaste mack.", distance: "" },
  { cat: "health", name: "Vårdcentral / apotek", text: "Lägg till närmaste vårdcentral. Vid akut fara: ring 112.", distance: "" },
];

// Viktiga nummer (delägarnas telefonnummer läggs till automatiskt
// från admin-listan om ni fyllt i telefon där).
export const EMERGENCY = [
  { label: "Nödnummer", value: "112" },
  { label: "Sjukvårdsrådgivning", value: "1177" },
  { label: "Polisen (ej akut)", value: "114 14" },
];
