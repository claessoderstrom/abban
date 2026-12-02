import { api, DEMO } from "./api.js";
import { CABIN, GUIDE, CHECKOUT, PACKING, PLACES, EMERGENCY, RULES, SEASONS } from "./content.js";
import { applySeason, seasonFor } from "./theme.js";
import {
  $, $$, esc, nl2br, icon, fmtLong, fmtRange, nights, plural, today, qrSvg, copy, downloadIcs, demoBanner, toast,
  seasonOf, forSeason, timeAgo,
} from "./common.js";

demoBanner(DEMO);
const app = $("#app");
const token = new URLSearchParams(location.search).get("t");

const mapsQuery = encodeURIComponent(CABIN.lat && CABIN.lon ? `${CABIN.lat},${CABIN.lon}` : `${CABIN.address}, ${CABIN.area}`);
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;
const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`;

let booking = null;
let season = null; // "winter" | "summer"

async function main() {
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return notFound();
  try { booking = await api.getGuestBooking(token); }
  catch { return notFound("Kunde inte hämta bokningen just nu. Försök igen om en stund."); }
  if (!booking) return notFound();
  season = seasonOf(booking.start_date, SEASONS.winterMonths);
  await render();
  applySeason(seasonFor(booking.start_date)); // färgtema efter när vistelsen börjar
}

function notFound(msg = "Länken verkar inte stämma. Kontrollera att du öppnat hela länken från bekräftelsemejlet.") {
  app.innerHTML = `<div class="big-msg"><div><h1>Hittade ingen bokning</h1><p class="muted">${esc(msg)}</p>
    <a class="btn" href="./">Till startsidan</a></div></div>`;
}

const STATUS = {
  pending: ["Väntar på godkännande", "badge-pending", "clock"],
  approved: ["Bekräftad", "badge-approved", "check"],
  rejected: ["Ej godkänd", "badge-rejected", "x"],
  cancelled: ["Avbokad", "badge-cancelled", "x"],
};

function countdown(b) {
  const t = today();
  if (t < b.start_date) {
    const n = nights(t, b.start_date);
    return { big: n, small: n === 1 ? "dag kvar till ankomst" : "dagar kvar till ankomst" };
  }
  if (t < b.end_date) {
    const n = nights(t, b.end_date);
    return { big: n, small: n === 1 ? "natt kvar – njut!" : "nätter kvar – njut!" };
  }
  if (t === b.end_date) return { big: "Idag", small: `utcheckning senast ${CABIN.checkOut}` };
  return { big: "Tack!", small: "för att ni tog hand om stugan" };
}

async function render() {
  const b = booking;
  document.title = `${b.name} · ${CABIN.name}`;
  const [label, cls, ic] = STATUS[b.status] ?? STATUS.pending;
  const approved = b.status === "approved";
  const inactive = b.status === "rejected" || b.status === "cancelled";
  const first = b.name.split(" ")[0];
  const cd = countdown(b);
  const url = location.href;
  const p = b.private ?? {};
  const S = SEASONS[season];
  const other = season === "winter" ? "summer" : "winter";
  const contacts = (b.contacts ?? []).map((c) => ({ label: c.name || "Ägare", value: c.phone }));
  const notices = b.notices ?? [];
  const places = forSeason(PLACES, season);
  const checkout = forSeason(CHECKOUT, season);

  const nav = [
    approved && ["ankomst", "Ankomst"], ["hitta", "Hitta hit"], ["guide", "Så funkar stugan"],
    ["omrade", "Närområdet"], CABIN.lat && ["vader", "Väder"], ["packa", "Packlista"],
    ["utcheckning", "Utcheckning"], ["gastbok", "Gästbok & felanmälan"], ["nummer", "Viktiga nummer"],
  ].filter(Boolean);

  app.innerHTML = `
  <header class="ghero">
    <img src="${esc(CABIN.photos[1]?.src ?? CABIN.photos[0].src)}" alt="" data-season-img="hero">
    <div class="wrap">
      <a class="brand" href="./" style="color:#fff;margin-bottom:28px"><span class="dot"></span>${esc(CABIN.name)}</a>
      <h1>${inactive ? "Hej" : "Välkommen"}, ${esc(first)}!</h1>
      <div class="meta">
        <span class="badge ${cls}">${icon(ic)} ${label}</span>
        <span>${icon("calendar")} ${fmtRange(b.start_date, b.end_date)}</span>
        <span>${icon("users")} ${plural(b.guests, "person", "personer")}</span>
        ${inactive ? "" : `<span>${S.emoji} ${S.label}vistelse</span>`}
      </div>
    </div>
  </header>

  ${inactive ? "" : `<nav class="gnav" aria-label="Innehåll"><div class="wrap">${nav.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</div></nav>`}

  <section class="gsec"><div class="wrap grid-2">
    <div class="card">
      ${inactive
        ? `<h3>${b.status === "rejected" ? "Förfrågan kunde tyvärr inte godkännas" : "Bokningen är avbokad"}</h3>
           ${b.admin_note ? `<p>${nl2br(b.admin_note)}</p>` : ""}
           <a class="btn" href="./#boka">Se andra datum</a>`
        : `<div class="grid-2" style="gap:20px">
             <div><div class="countdown">${cd.big}</div><div class="muted">${cd.small}</div></div>
             <div class="stat"><span class="k">Incheckning</span><span class="v">${fmtLong(b.start_date)}</span><span class="small muted">från kl. ${CABIN.checkIn}</span></div>
             <div class="stat"><span class="k">Utcheckning</span><span class="v">${fmtLong(b.end_date)}</span><span class="small muted">senast kl. ${CABIN.checkOut}</span></div>
             <div class="stat"><span class="k">Längd</span><span class="v">${plural(nights(b.start_date, b.end_date), "natt", "nätter")}</span></div>
           </div>
           ${b.admin_note && approved ? `<p style="margin:18px 0 0;padding:12px 14px;border-radius:10px;background:var(--bg-2)"><b>Hälsning från oss:</b><br>${nl2br(b.admin_note)}</p>` : ""}
           ${approved && b.shared ? `<div class="notice" style="margin-top:18px">${icon("users")}<div>Ni delar stugan med ett annat sällskap under delar av vistelsen, enligt överenskommelse med oss.</div></div>` : ""}
           ${!approved ? `<div class="notice" style="margin-top:18px">${icon("info")}<div>Din förfrågan väntar på att godkännas av någon av oss ägare. Du får ett mejl när den är klar – då dyker även kod och wifi upp här.</div></div>` : ""}`}
    </div>
    ${inactive ? "" : `<div class="card">
      <h3>Spara din stugguide</h3>
      <div class="qrbox">
        <div class="qr" id="qr"></div>
        <div style="flex:1;min-width:200px">
          <p class="small muted">Skanna med mobilen eller spara länken – den här sidan är din guide under hela vistelsen. ${approved ? "Dagen före ankomst får du en påminnelse med koden via mejl." : ""}</p>
          <div class="actions">
            <button class="btn btn-sm" id="copy">${icon("copy")} Kopiera länk</button>
            <button class="btn btn-ghost btn-sm" id="ics">${icon("calendar")} Lägg i kalendern</button>
          </div>
        </div>
      </div>
    </div>`}
  </div></section>

  ${inactive ? "" : `
  ${approved ? `<section class="gsec" id="ankomst"><div class="wrap">
    <h2>${icon("key")} Ankomst</h2>
    ${notices.length ? `<div class="notice" style="margin-bottom:14px">${icon("alert")}<div><b>Bra att veta just nu</b>
      <ul style="margin:6px 0 0;padding-left:1.1em">${notices.map((n) => `<li>${nl2br(n.text)}</li>`).join("")}</ul></div></div>` : ""}
    <div class="card secret">
      ${Object.values(p).some(Boolean) ? `<dl>
        ${p.access ? `<div><dt>Så kommer du in</dt><dd>${nl2br(p.access)}</dd></div>` : ""}
        ${p.wifi_name ? `<div><dt>Wifi</dt><dd><code>${esc(p.wifi_name)}</code>${p.wifi_password ? ` &nbsp;lösenord <code>${esc(p.wifi_password)}</code>` : ""}</dd></div>` : ""}
        ${p.parking ? `<div><dt>Parkering</dt><dd>${nl2br(p.parking)}</dd></div>` : ""}
        ${p[season] ? `<div><dt>${S.emoji} ${S.label}tips</dt><dd>${nl2br(p[season])}</dd></div>` : ""}
        ${p.other ? `<div><dt>Bra att veta</dt><dd>${nl2br(p.other)}</dd></div>` : ""}
      </dl>` : `<p class="muted" style="margin:0">Instruktioner för hur ni kommer in skickas separat av oss ägare.</p>`}
    </div>
    <p class="small muted" style="margin-top:10px">${icon("lock")} Den här informationen är personlig – dela den inte vidare.</p>
  </div></section>` : ""}

  <section class="gsec" id="hitta"><div class="wrap">
    <h2>${icon("map")} Hitta hit</h2>
    <div class="card">
      <p style="font-size:1.15rem;margin-bottom:.4em"><b>${esc(CABIN.address)}</b>, ${esc(CABIN.area)}</p>
      <div class="actions">
        <a class="btn" href="${dirUrl}" target="_blank" rel="noopener">${icon("car")} Vägbeskrivning</a>
        <a class="btn btn-ghost" href="${mapsUrl}" target="_blank" rel="noopener">${icon("map")} Visa på karta</a>
      </div>
    </div>
  </div></section>

  <section class="gsec" id="guide"><div class="wrap">
    <h2>${icon("info")} Så fungerar stugan</h2>
    <div class="season-bar">
      <p>${S.emoji} ${esc(S.intro)}</p>
      <button class="btn btn-ghost btn-sm" id="swapSeason">Visa ${SEASONS[other].label.toLowerCase()}instruktioner ${SEASONS[other].emoji}</button>
    </div>
    ${forSeason(GUIDE, season).map((g, i) => `<details class="acc" ${i === 0 ? "open" : ""}><summary>${icon(g.icon)} ${esc(g.title)}${g.season ? ` <span class="badge" style="margin-left:6px">${SEASONS[g.season].emoji} ${SEASONS[g.season].label}</span>` : ""}</summary>
      <div class="acc-body">${nl2br(g.body)}</div></details>`).join("")}
    <details class="acc"><summary>${icon("list")} Husregler</summary><div class="acc-body"><ul style="margin:0;padding-left:1.2em">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div></details>
  </div></section>

  <section class="gsec" id="omrade"><div class="wrap">
    <h2>${icon("nature")} Närområdet ${S.emoji}</h2>
    <p class="muted">Tips för en ${S.label.toLowerCase()}vistelse – från stugknuten till Hemavan, Tärnaby, Kittelfjäll och Borgafjäll.</p>
    <div class="grid-3">${places.map((pl) => `<div class="place">${icon(pl.cat)}<div>
      <h3>${esc(pl.name)}</h3><p>${esc(pl.text)}</p>
      <div class="dist">${pl.distance ? esc(pl.distance) : ""}${pl.link ? `${pl.distance ? " · " : ""}<a href="${esc(pl.link)}" target="_blank" rel="noopener">Mer info</a>` : ""}</div>
    </div></div>`).join("")}</div>
  </div></section>

  ${CABIN.lat ? `<section class="gsec" id="vader"><div class="wrap">
    <h2>${icon("sun")} Väder vid stugan</h2>
    <div class="weather" id="weather"><p class="muted">Hämtar prognos…</p></div>
    <p class="small muted" style="margin-top:8px">Prognos från Open-Meteo. Mer detaljer på <a href="https://www.smhi.se/vader/prognoser/ortsprognoser/q/${CABIN.lat},${CABIN.lon}" target="_blank" rel="noopener">SMHI</a>.</p>
  </div></section>` : ""}

  <section class="gsec" id="packa"><div class="wrap">
    <h2>${icon("bag")} Packlista ${S.emoji}</h2>
    <div class="card"><ul style="margin:0;padding-left:1.2em;columns:2 260px">${forSeason(PACKING, season).map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul></div>
  </div></section>

  <section class="gsec" id="utcheckning"><div class="wrap">
    <h2>${icon("check")} Innan ni åker</h2>
    <p class="muted">Bocka av medan ni städar – listan sparas i din mobil.</p>
    <div style="max-width:720px">
      <div class="progress"><i id="prog"></i></div>
      <ul class="checklist" id="checklist">${checkout.map((c, i) =>
        `<li><label><input type="checkbox" data-i="${i}"><span>${esc(c.text)}${c.season ? ` <small class="muted">${SEASONS[c.season].emoji}</small>` : ""}</span></label></li>`).join("")}</ul>
      ${approved ? `<div class="card" id="coCard" style="margin-top:16px">
        ${b.checked_out
          ? `<p style="margin:0">${icon("check")} <b>Tack! Vi har fått er utcheckning.</b> Ha en fin hemresa.</p>`
          : `<form class="form" id="coForm">
              <h3 style="margin:0">Klart? Meddela oss</h3>
              <label>Något som tagit slut eller behöver fixas till nästa gäst? <span class="muted" style="font-weight:400">(valfritt)</span>
                <textarea name="text" rows="2" style="min-height:0" placeholder="t.ex. Diskmedlet är slut, en glödlampa i hallen är trasig"></textarea></label>
              <button class="btn" type="submit">${icon("check")} Vi har checkat ut</button>
            </form>`}
      </div>` : ""}
    </div>
  </div></section>

  <section class="gsec" id="gastbok"><div class="wrap">
    <h2>${icon("book")} Gästbok & felanmälan</h2>
    <div class="grid-2" style="align-items:start">
      <div style="display:grid;gap:16px">
        ${approved ? `
        <form class="card form" id="issueForm">
          <h3 style="margin:0">${icon("alert")} Något som inte fungerar?</h3>
          <p class="small muted" style="margin:0">Skriv här så får vi ägare ett mejl direkt. Är det akut – ring oss (se nedan).</p>
          <textarea name="text" rows="3" required placeholder="Beskriv vad som hänt"></textarea>
          <button class="btn" type="submit">Skicka felanmälan</button>
        </form>
        <form class="card form" id="gbForm">
          <h3 style="margin:0">${icon("book")} Skriv i gästboken</h3>
          <p class="small muted" style="margin:0">Hälsning, minne eller tips till nästa gäst? Inlägget visas med ditt förnamn.</p>
          <textarea name="text" rows="3" required placeholder="Tack för en underbar vecka…"></textarea>
          <button class="btn btn-ghost" type="submit">Publicera i gästboken</button>
        </form>` : `<div class="card"><p class="muted" style="margin:0">När bokningen är godkänd kan du skriva i gästboken och felanmäla härifrån.</p></div>`}
      </div>
      <div class="card"><h3>Från gästboken</h3><div id="gbList"><p class="muted small">Laddar…</p></div></div>
    </div>
  </div></section>

  <section class="gsec" id="nummer" style="padding-bottom:64px"><div class="wrap">
    <h2>${icon("phone")} Viktiga nummer</h2>
    <div class="grid-3">${[...contacts, ...EMERGENCY].map((n) =>
      `<a class="place" href="tel:${esc(n.value.replace(/[^\d+]/g, ""))}" style="text-decoration:none;color:inherit">${icon("phone")}<div><h3>${esc(n.value)}</h3><p>${esc(n.label)}</p></div></a>`).join("")}</div>
  </div></section>`}

  <footer><div class="wrap"><span>${esc(CABIN.name)} · ${esc(CABIN.address)}</span><a href="./">Startsidan</a></div></footer>`;

  if (inactive) return;
  $("#qr").innerHTML = await qrSvg(url, 132);
  $("#copy").onclick = () => copy(url);
  $("#ics").onclick = () => downloadIcs({
    start_date: b.start_date, end_date: b.end_date, title: CABIN.name,
    description: `Din stugguide: ${url}`, location: `${CABIN.address}, ${CABIN.area}`,
  });
  $("#swapSeason").onclick = () => {
    season = other;
    render().then(() => { applySeason(other); $("#guide").scrollIntoView(); });
  };
  setupChecklist(checkout);
  setupPosting();
  loadGuestbook();
  if (CABIN.lat) loadWeather();
}

function setupChecklist(items) {
  const key = `stugan-checklist-${token}-${season}`;
  let done = [];
  try { done = JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { /* ignoreras */ }
  const boxes = $$("#checklist input");
  const update = () => {
    const n = boxes.filter((x) => x.checked).length;
    $("#prog").style.width = `${(n / items.length) * 100}%`;
  };
  boxes.forEach((x) => {
    x.checked = done.includes(Number(x.dataset.i));
    x.onchange = () => {
      const ids = boxes.filter((y) => y.checked).map((y) => Number(y.dataset.i));
      try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* ignoreras */ }
      update();
    };
  });
  update();
}

function setupPosting() {
  const bind = (sel, kind, done) => {
    const f = $(sel);
    if (!f) return;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = f.querySelector("button");
      btn.disabled = true;
      try {
        await api.guestPost(token, kind, f.text.value);
        done(f);
      } catch (er) { toast(er.message, "err"); btn.disabled = false; }
    };
  };
  bind("#issueForm", "issue", (f) => {
    f.reset(); f.querySelector("button").disabled = false;
    toast("Tack! Vi har fått din felanmälan.");
  });
  bind("#gbForm", "guestbook", (f) => {
    f.reset(); f.querySelector("button").disabled = false;
    toast("Tack för din hälsning!"); loadGuestbook();
  });
  bind("#coForm", "checkout", () => {
    booking.checked_out = true;
    $("#coCard").innerHTML = `<p style="margin:0">${icon("check")} <b>Tack! Vi har fått er utcheckning.</b> Ha en fin hemresa.</p>`;
  });
}

async function loadGuestbook() {
  const el = $("#gbList");
  try {
    const list = await api.getGuestbook(8);
    el.innerHTML = list.length ? list.map((g) => `<blockquote class="gb">
      <p>${nl2br(g.text)}</p><footer>— ${esc(g.name)}, ${timeAgo(g.created_at)}</footer></blockquote>`).join("")
      : `<p class="muted small">Inga inlägg än – bli först!</p>`;
  } catch { el.innerHTML = `<p class="muted small">Kunde inte hämta gästboken.</p>`; }
}

const WMO = (c) => c === 0 ? "☀️" : c <= 2 ? "🌤️" : c === 3 ? "☁️" : c <= 48 ? "🌫️" : c <= 57 ? "🌦️"
  : c <= 67 ? "🌧️" : c <= 77 ? "🌨️" : c <= 82 ? "🌧️" : c <= 86 ? "🌨️" : "⛈️";

async function loadWeather() {
  const el = $("#weather");
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${CABIN.lat}&longitude=${CABIN.lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Europe%2FStockholm&forecast_days=7`);
    const { daily } = await r.json();
    el.innerHTML = daily.time.map((d, i) => `<div class="wday">
      <div class="wd">${i === 0 ? "Idag" : new Date(d + "T12:00").toLocaleDateString("sv-SE", { weekday: "short" })}</div>
      <div class="wi" aria-hidden="true">${WMO(daily.weather_code[i])}</div>
      <div class="wt">${Math.round(daily.temperature_2m_max[i])}° <small>${Math.round(daily.temperature_2m_min[i])}°</small></div>
      <div class="small muted">${daily.precipitation_sum[i] ? daily.precipitation_sum[i].toFixed(1) + " mm" : "&nbsp;"}</div></div>`).join("");
  } catch {
    el.innerHTML = `<p class="muted">Kunde inte hämta väderprognosen just nu.</p>`;
  }
}

main();
