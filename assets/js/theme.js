// Årstidstema: färger (CSS, se style.css), hero-bild, slogan och citat.
import { SEASON_THEMES } from "./content.js";

const failed = new Set(); // bildfiler som inte gick att ladda

export const seasonFor = (d) => window.stuganSeasonFor(d);
export const currentSeason = () => document.documentElement.dataset.season;
export const forcedSeason = () => window.STUGAN_FORCED_SEASON;

// Första datumet (YYYY-MM-DD) från och med denna månad som hör till årstiden.
export function nextStartOf(season, from = new Date()) {
  const months = window.STUGAN_THEME_MONTHS[season];
  for (let i = 0; i < 12; i++) {
    const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
    if (months.includes(d.getMonth() + 1)) return d;
  }
  return from;
}

export function applySeason(season, { force = false } = {}) {
  if (forcedSeason() && !force) season = forcedSeason();
  const t = SEASON_THEMES[season];
  if (!t) return;
  const root = document.documentElement;
  const changed = root.dataset.season !== season || !root.dataset.seasonReady;
  root.dataset.season = season;
  root.dataset.seasonReady = "1";

  // Texter och bilder uppdateras alltid (sidan kan ha ritats om).
  let meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t.themeColor;
  document.querySelectorAll("[data-season-text]").forEach((el) => {
    el.textContent = t[el.dataset.seasonText] ?? "";
  });
  document.querySelectorAll("[data-season-img]").forEach((img) => {
    const pic = t[img.dataset.seasonImg];
    if (!pic) return;
    const frame = img.closest(".hero, .ghero, .band");
    const want = failed.has(pic.src) && pic.fallback ? pic.fallback : pic.src;
    // Med en riktig årstidsbild behövs ingen färgtoning av fotot.
    const markReal = (on) => frame?.classList.toggle("real-photo", on);
    if (img.getAttribute("src") !== want) {
      // Saknas bilden faller vi tillbaka på reservbilden.
      img.onerror = () => {
        if (!pic.fallback || img.getAttribute("src") === pic.fallback) return;
        failed.add(pic.src);
        markReal(false);
        img.src = pic.fallback;
      };
      img.src = want;
    }
    markReal(want === pic.src && !!pic.fallback);
    img.style.objectPosition = pic.position ?? "";
  });
  if (changed) document.dispatchEvent(new CustomEvent("seasonchange", { detail: season }));
}
