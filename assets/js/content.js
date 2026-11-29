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
  name: "Stugan i Aborrberg",
  tagline: "Fjällnära sjöstuga med eldplats, båt och midnattssol", // ✏️
  address: "Kroksjöstrand 111",
  area: "Aborrberg",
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

// "Så fungerar stugan" – visas på gästsidan. Fritt antal avsnitt.  // ✏️
export const GUIDE = [
  {
    icon: "key", title: "Ankomst",
    body: `Incheckning från kl. 15. Var du hittar nyckeln eller koden visas högst upp på den här sidan när bokningen är godkänd.
Slå på huvudströmmen i elcentralen i hallen och sätt värmen på önskad temperatur.`,
  },
  {
    icon: "drop", title: "Vatten",
    body: `Vattnet slås på med kranen under diskbänken. Låt det rinna en stund första gången.
Vintertid: läs lappen i köket om hur vattnet töms när ni åker.`,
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
    icon: "boat", title: "Båt & fiske",
    body: `Roddbåten ligger vid stranden, åror och flytvästar finns i förrådet. Dra upp båten och vänd den efter användning.
Fiskekort krävs för de flesta vatten – köp enkelt via iFiske.se.`,
  },
  {
    icon: "fire", title: "Eldplatsen",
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
  "Dra upp och vänd båten",
  "Stäng och lås fönster och dörrar – lämna nyckeln enligt instruktion",
];

// Packlista som tips.  // ✏️
export const PACKING = [
  "Lakan, örngott och handdukar",
  "Myggmedel (juni–augusti)",
  "Ficklampa / pannlampa",
  "Mat för första dygnet – närmaste butik kan ligga en bit bort",
  "Kläder i lager – vädret skiftar snabbt i fjällen",
  "Badkläder och bastuhandduk",
];

// Närområdet. Kategori styr ikonen: nature, food, shop, ski, culture, health, fuel  // ✏️
// Fyll gärna på med era bästa tips!
export const PLACES = [
  { cat: "nature", name: "Eldplatsen ovanför sjön", text: "Vår egen favorit en sommarkväll – se bilden högst upp.", distance: "Vid stugan" },
  { cat: "nature", name: "Fiske i sjön", text: "Abborre och gädda från båten. Fiskekort via iFiske.se.", distance: "Vid stugan" },
  { cat: "nature", name: "Bärskogen", text: "Blåbär från slutet av juli, hjortron på myrarna i augusti.", distance: "Runt stugan" },
  { cat: "ski", name: "Skidbacke / längdspår", text: "Lägg till närmaste backe och spår här.", distance: "" },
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
