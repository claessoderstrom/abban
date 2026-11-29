// Körs direkt i <head> (före allt annat) så att rätt årstidstema syns utan
// "blink". Sätter data-season på <html> utifrån dagens datum.
// Förhandsgranska ett tema med  ?tema=winter | spring | summer | autumn
//
// Vilka månader som hör till vilken årstid (1 = januari).  ✏️
// OBS: detta styr bara FÄRGTEMAT. Vilka instruktioner gästen ser
// (vinter/sommar) styrs av SEASONS i content.js.
window.STUGAN_THEME_MONTHS = {
  winter: [11, 12, 1, 2, 3], // vinter
  spring: [4, 5],            // vårvinter – sol, skare och påskfjäll
  summer: [6, 7, 8],         // sommar – midnattssol
  autumn: [9, 10],           // höst – ruska
};
window.stuganSeasonFor = function (d) {
  var date = d instanceof Date ? d : new Date(String(d).slice(0, 10) + "T12:00:00");
  var m = date.getMonth() + 1, k;
  for (k in window.STUGAN_THEME_MONTHS) if (window.STUGAN_THEME_MONTHS[k].indexOf(m) >= 0) return k;
  return "summer";
};
(function () {
  var forced = new URLSearchParams(location.search).get("tema");
  window.STUGAN_FORCED_SEASON = window.STUGAN_THEME_MONTHS[forced] ? forced : null;
  document.documentElement.setAttribute("data-season", window.STUGAN_FORCED_SEASON || window.stuganSeasonFor(new Date()));
})();
