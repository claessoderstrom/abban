// Gemensamma hjälpfunktioner: datum, ikoner, kalender, QR, små UI-saker.

// ------------------------------------------------------------ datum
export const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const today = () => iso(new Date());
// ISO-veckonummer (svensk standard: vecka börjar måndag, v.1 innehåller årets första torsdag).
export const isoWeek = (date) => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
};
export const nights = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const fmtDate = (s, opts = { weekday: "short", day: "numeric", month: "short" }) =>
  parse(s).toLocaleDateString("sv-SE", opts);
export const fmtLong = (s) => fmtDate(s, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const fmtRange = (a, b) => {
  const A = parse(a), B = parse(b);
  const sameYear = A.getFullYear() === B.getFullYear();
  const left = A.toLocaleDateString("sv-SE", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  const right = B.toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
  return `${left} – ${right}`;
};
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------ säsong
export const seasonOf = (dateStr, winterMonths) => winterMonths.includes(parse(dateStr).getMonth() + 1) ? "winter" : "summer";
// Listor kan blanda strängar och {text|..., season}. Returnerar poster för säsongen.
export const forSeason = (list, season) =>
  list.map((x) => typeof x === "string" ? { text: x } : x).filter((x) => !x.season || x.season === season);
export const timeAgo = (ts) => new Date(ts).toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });

// ------------------------------------------------------------ DOM
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const nl2br = (s) => esc(s).replace(/\n/g, "<br>");

export function toast(msg, kind = "ok") {
  let box = $(".toasts");
  if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); document.body.append(box); }
  const t = document.createElement("div");
  t.className = `toast toast-${kind}`;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.classList.add("out"), 3800);
  setTimeout(() => t.remove(), 4300);
}

export function demoBanner(DEMO, text) {
  if (!DEMO) return;
  const b = document.createElement("div");
  b.className = "demo-banner";
  b.innerHTML = text ?? "Demoläge – ingen databas är kopplad ännu. Bokningar sparas bara i din webbläsare.";
  document.body.prepend(b);
}

// ------------------------------------------------------------ ikoner (Lucide-inspirerade, inline)
const P = {
  bed: '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  fire: '<path d="M12 22c4 0 7-2.5 7-6.5 0-3-2-5.5-4-7.5 0 2-1 3.5-2.5 3.5C11 11.5 11 9 12 6c-3 1.5-7 5-7 9.5C5 19.5 8 22 12 22z"/><path d="M4 22h16"/>',
  boat: '<path d="M2 17h20l-2.5 3.5a2 2 0 0 1-1.6.8H6.1a2 2 0 0 1-1.6-.8z"/><path d="M12 3v14"/><path d="M12 4l7 11H12"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9L18.4 10.5 16 6.6a2 2 0 0 0-1.7-1H9.7a2 2 0 0 0-1.7 1L5.6 10.5 3.5 11.1C2.7 11.3 2 12.1 2 13v3c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M9 17h6"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  sauna: '<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/><path d="M10 9c0 1 1 1 1 2s-1 1-1 2"/><path d="M14 9c0 1 1 1 1 2s-1 1-1 2"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 9.5a15 15 0 0 1 20 0"/><circle cx="12" cy="20" r="1"/>',
  nature: '<path d="M12 2 5 12h4l-3 5h12l-3-5h4z"/><path d="M12 17v5"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
  shop: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h3l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  ski: '<circle cx="17" cy="4" r="2"/><path d="m3 21 18-6"/><path d="m8 11 4-4 3 3-2 4 3 3"/><path d="M6 13l3-2"/>',
  culture: '<path d="M3 22h18"/><path d="M6 18V11"/><path d="M10 18V11"/><path d="M14 18V11"/><path d="M18 18V11"/><path d="m12 2 9 6H3z"/>',
  health: '<path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2c0 1.1.9 2 2 2h5v5c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2z"/>',
  fuel: '<path d="M3 22h12"/><path d="M4 9h10"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/>',
  map: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  list: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="m3 6 1 1 2-2"/><path d="m3 12 1 1 2-2"/><path d="m3 18 1 1 2-2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14v.01"/><path d="M14 20h.01"/><path d="M17 20h4v-3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  snow: '<path d="M12 2v20"/><path d="m4.9 4.9 14.2 14.2"/><path d="M2 12h20"/><path d="m19.1 4.9-14.2 14.2"/><path d="m9 4 3 2 3-2"/><path d="m9 20 3-2 3 2"/><path d="m4 9 2 3-2 3"/><path d="m20 9-2 3 2 3"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M9 7h7"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  broom: '<path d="m13 11 9-9"/><path d="M14.6 12.6a2 2 0 0 0-2.8-2.8l-1.1 1.1 2.8 2.8z"/><path d="M10.7 10.9 4 17.6c-.8.8-1.4 2.6-.8 3.2.6.6 2.4 0 3.2-.8l6.7-6.7"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
};
export const icon = (name, cls = "") =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? P.info}</svg>`;

// ------------------------------------------------------------ skript (lokala kopior i assets/vendor)
const scripts = {};
export const loadScript = (src) => scripts[src] ??= new Promise((res, rej) => {
  const s = document.createElement("script");
  s.src = src; s.onload = res; s.onerror = () => rej(new Error("Kunde inte ladda " + src));
  document.head.append(s);
});

// ------------------------------------------------------------ QR
let qrLib;
export async function qrSvg(text, size = 200) {
  if (!qrLib) {
    await loadScript(new URL("../vendor/qrcode-generator-1.4.4.js", import.meta.url).href);
    qrLib = window.qrcode;
  }
  const qr = qrLib(0, "M");
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(), m = 2, cell = size / (n + m * 2);
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
    if (qr.isDark(r, c)) d += `M${((c + m) * cell).toFixed(2)} ${((r + m) * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="QR-kod"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#1f2b25"/></svg>`;
}

export const guestUrl = (token) => new URL(`gast.html?t=${token}`, location.href).href;

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Kopierat!"); }
  catch { prompt("Kopiera länken:", text); }
}

// ------------------------------------------------------------ iCal för en bokning
export function downloadIcs({ start_date, end_date, title, description, location }) {
  const d = (s) => s.replaceAll("-", "");
  const t = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c);
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Stugan//SV", "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d(start_date)}`, `DTEND;VALUE=DATE:${d(end_date)}`,
    `SUMMARY:${t(title)}`, `DESCRIPTION:${t(description)}`, `LOCATION:${t(location)}`,
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "stugan.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ------------------------------------------------------------ kalender
// bookings: [{start_date, end_date, status:'busy'|'pending', label?, cls?}]
// En natt d är upptagen om start_date <= d < end_date.
// Väljer man ett intervall räknas nätterna start..end-1.
export class Calendar {
  // capacity: om satt räknas platser per natt (beds på varje bokning) och
  // nätter med lediga platser kvar visas som "partial" (används i admin).
  constructor(el, { months = 2, selectable = false, onSelect, onDayClick, onNavigate, loader, showLabels = false, capacity = null } = {}) {
    Object.assign(this, { el, months, selectable, onSelect, onDayClick, onNavigate, loader, showLabels, capacity });
    const t = new Date();
    this.cursor = new Date(t.getFullYear(), t.getMonth(), 1);
    this.bookings = [];
    this.sel = { start: null, end: null };
    this.hover = null;
    el.classList.add("cal");
    el.addEventListener("click", (e) => this.click(e));
    el.addEventListener("mouseover", (e) => {
      const d = e.target.closest("[data-date]")?.dataset.date;
      if (this.selectable && this.sel.start && !this.sel.end && d !== this.hover) { this.hover = d; this.paint(); }
    });
    this.load();
  }
  get rangeFrom() { return iso(this.cursor); }
  get rangeTo() { return iso(new Date(this.cursor.getFullYear(), this.cursor.getMonth() + this.months, 1)); }
  async load() {
    this.el.setAttribute("aria-busy", "true");
    this.paint();
    try { if (this.loader) this.bookings = await this.loader(this.rangeFrom, this.rangeTo); }
    catch (e) { console.error(e); toast("Kunde inte läsa kalendern: " + e.message, "err"); }
    this.el.removeAttribute("aria-busy");
    this.paint();
  }
  shift(n) { this.goTo(new Date(this.cursor.getFullYear(), this.cursor.getMonth() + n, 1)); }
  goTo(date) {
    const t = new Date();
    let d = new Date(date.getFullYear(), date.getMonth(), 1);
    if (this.selectable && d < new Date(t.getFullYear(), t.getMonth(), 1)) d = new Date(t.getFullYear(), t.getMonth(), 1);
    this.cursor = d;
    this.onNavigate?.(this.rangeFrom);
    this.load();
  }
  // Läget en natt: busy (fullt), partial (platser kvar), pending (bara förfrågningar) eller null.
  nightState(d) {
    const on = this.bookings.filter((b) => b.start_date <= d && d < b.end_date);
    if (!on.length) return null;
    const appr = on.filter((b) => b.status === "busy");
    if (!appr.length) return { status: "pending", key: "p", list: on };
    const cap = this.capacity;
    const used = cap ? appr.reduce((sum, b) => sum + (b.beds ?? cap), 0) : Infinity;
    if (!cap || used >= cap) {
      const colors = [...new Set(appr.map((b) => b.color ?? "var(--busy)"))];
      return { status: "busy", color: colors.length === 1 ? colors[0] : "var(--busy)", key: "b" + appr.map((b) => b.id).join(), list: on };
    }
    return { status: "partial", free: cap - used, color: "var(--partial)", key: "f" + appr.map((b) => b.id).join(), list: on };
  }
  rangeFree(a, b) {
    for (let d = parse(a); iso(d) < b; d = addDays(d, 1)) if (this.nightState(iso(d))?.status === "busy") return false;
    return true;
  }
  clear() { this.sel = { start: null, end: null }; this.hover = null; this.paint(); this.onSelect?.(this.sel); }
  setSelection(start, end) { this.sel = { start, end }; this.paint(); }
  click(e) {
    const nav = e.target.closest("[data-nav]");
    if (nav) { this.shift(Number(nav.dataset.nav)); return; }
    const cell = e.target.closest("[data-date]");
    if (!cell || cell.disabled) return;
    const d = cell.dataset.date;
    if (this.onDayClick) { this.onDayClick(d, this.bookingsOn(d)); return; }
    if (!this.selectable) return;
    const { start, end } = this.sel;
    if (!start || end || d <= start) {
      if (this.nightState(d)?.status === "busy") { toast("Den natten är redan bokad.", "err"); return; }
      this.sel = { start: d, end: null };
    } else if (!this.rangeFree(start, d)) {
      toast("Perioden krockar med en annan bokning.", "err");
      return;
    } else {
      this.sel = { start, end: d };
    }
    this.hover = null;
    this.paint();
    this.onSelect?.(this.sel);
  }
  bookingsOn(d) { return this.bookings.filter((b) => b.start_date <= d && d <= b.end_date); }
  paint() {
    const t = today();
    const { start, end } = this.sel;
    const tentativeEnd = end ?? (start && this.hover > start ? this.hover : null);
    let html = `<div class="cal-head">
      <button type="button" class="icon-btn" data-nav="-1" aria-label="Föregående månad" ${this.rangeFrom <= t.slice(0, 8) + "01" && this.selectable ? "disabled" : ""}>${icon("chevL")}</button>
      <span class="cal-loading" aria-hidden="true"></span>
      <button type="button" class="icon-btn" data-nav="1" aria-label="Nästa månad">${icon("chevR")}</button></div>
      <div class="cal-months">`;
    for (let m = 0; m < this.months; m++) {
      const first = new Date(this.cursor.getFullYear(), this.cursor.getMonth() + m, 1);
      const title = first.toLocaleDateString("sv-SE", { month: "long", year: "numeric" });
      const offset = (first.getDay() + 6) % 7;
      const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      html += `<div class="cal-month"><h4>${title}</h4><div class="cal-grid" role="grid">
        <span class="cal-wd cal-wk" title="Vecka">v.</span>
        ${["må", "ti", "on", "to", "fr", "lö", "sö"].map((w) => `<span class="cal-wd">${w}</span>`).join("")}
        <span class="cal-wn">${isoWeek(first)}</span>${"<span></span>".repeat(offset)}`;
      for (let i = 1; i <= days; i++) {
        const date = new Date(first.getFullYear(), first.getMonth(), i);
        const d = iso(date);
        if (i > 1 && date.getDay() === 1) html += `<span class="cal-wn" aria-label="Vecka ${isoWeek(date)}">${isoWeek(date)}</span>`;
        const night = this.nightState(d);
        const prev = this.nightState(iso(addDays(parse(d), -1)));
        const cls = ["cal-day"];
        const col = (b) => b ? (b.color ?? (b.status === "busy" ? "var(--busy)" : "var(--pending)")) : "transparent";
        const changes = !prev || !night || prev.key !== night.key;
        const style = night || prev ? `style="--l:${col(prev)};--r:${col(night)}"` : "";
        if (night || prev) cls.push("has-bk");
        if (night && night.status === "busy") cls.push("is-busy");
        if (night?.status === "partial") cls.push("is-partial");
        if (night && !prev) cls.push("r-start");
        if (prev && !night) cls.push("r-end");
        if (night && prev && changes) cls.push("r-change");
        if (d < t) cls.push("is-past");
        if (d === t) cls.push("is-today");
        if (start && d === start) cls.push("sel-start");
        if (tentativeEnd && d === tentativeEnd) cls.push("sel-end");
        if (start && tentativeEnd && d > start && d < tentativeEnd) cls.push("sel-mid");
        const disabled = this.selectable && d < t;
        // Namn på bokningar (admin): visas där bokningen börjar och i början av varje veckorad.
        let lbl = "";
        const who = (b) => `${b.label}${b.beds != null && this.capacity ? ` (${b.beds >= this.capacity ? "hela" : b.beds})` : ""}`;
        if (this.showLabels && night) {
          const rowStart = date.getDay() === 1 || i === 1;
          const starting = night.list.filter((b) => b.label && (b.start_date === d || rowStart));
          if (starting.length) {
            const rowEnd = iso(new Date(date.getFullYear(), date.getMonth(), Math.min(i + ((8 - date.getDay()) % 7 || 7), days + 1)));
            const until = starting.reduce((m, b) => (b.end_date < m ? b.end_date : m), rowEnd);
            const span = Math.max(1, nights(d, until));
            lbl = `<small class="cal-lbl" style="--span:${span}">${esc(starting.map((b) => b.label).join(" · "))}</small>`;
          }
        }
        if (night?.status === "partial") lbl += `<i class="cal-free" title="${night.free} lediga platser">+${night.free}</i>`;
        const tip = this.showLabels && night ? `title="${esc(night.list.map(who).join(" · "))}"` : "";
        const state = night ? ({ busy: ", bokad", partial: `, delvis bokad – ${night.free} platser kvar`, pending: ", preliminärt bokad" })[night.status] : "";
        html += `<button type="button" class="${cls.join(" ")}" ${style} ${tip} data-date="${d}" ${disabled ? "disabled" : ""}
          aria-label="${fmtDate(d, { weekday: "long", day: "numeric", month: "long" })}${state}${this.showLabels && night ? ": " + esc(night.list.map(who).join(", ")) : ""}"><span>${i}</span>${lbl}</button>`;
      }
      html += `</div></div>`;
    }
    html += `</div>`;
    this.el.innerHTML = html;
  }
}
