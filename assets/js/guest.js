import { api, DEMO } from "./api.js";
import { CABIN, GUIDE, CHECKOUT, PACKING, PLACES, EMERGENCY, RULES } from "./content.js";
import { $, $$, esc, nl2br, icon, fmtLong, fmtRange, nights, plural, today, qrSvg, copy, downloadIcs, demoBanner } from "./common.js";

demoBanner(DEMO);
const app = $("#app");
const token = new URLSearchParams(location.search).get("t");

const mapsQuery = encodeURIComponent(CABIN.lat && CABIN.lon ? `${CABIN.lat},${CABIN.lon}` : `${CABIN.address}, ${CABIN.area}`);
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;
const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`;

async function main() {
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return notFound();
  let b;
  try { b = await api.getGuestBooking(token); }
  catch (e) { return notFound("Kunde inte hämta bokningen just nu. Försök igen om en stund."); }
  if (!b) return notFound();
  render(b);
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

async function render(b) {
  document.title = `${b.name} · ${CABIN.name}`;
  const [label, cls, ic] = STATUS[b.status] ?? STATUS.pending;
  const approved = b.status === "approved";
  const inactive = b.status === "rejected" || b.status === "cancelled";
  const first = b.name.split(" ")[0];
  const cd = countdown(b);
  const url = location.href;
  const p = b.private ?? {};
  const contacts = (b.contacts ?? []).map((c) => ({ label: c.name || "Ägare", value: c.phone }));

  const nav = [
    approved && ["ankomst", "Ankomst"], ["hitta", "Hitta hit"], ["guide", "Så funkar stugan"],
    ["omrade", "Närområdet"], CABIN.lat && ["vader", "Väder"], ["packa", "Packlista"],
    ["utcheckning", "Utcheckning"], ["nummer", "Viktiga nummer"],
  ].filter(Boolean);

  app.innerHTML = `
  <header class="ghero">
    <img src="${esc(CABIN.photos[1]?.src ?? CABIN.photos[0].src)}" alt="">
    <div class="wrap">
      <a class="brand" href="./" style="color:#fff;margin-bottom:28px"><span class="dot"></span>${esc(CABIN.name)}</a>
      <h1>${inactive ? "Hej" : "Välkommen"}, ${esc(first)}!</h1>
      <div class="meta">
        <span class="badge ${cls}">${icon(ic)} ${label}</span>
        <span>${icon("calendar")} ${fmtRange(b.start_date, b.end_date)}</span>
        <span>${icon("users")} ${plural(b.guests, "person", "personer")}</span>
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
           ${b.admin_note && approved ? `<p class="msg" style="margin-top:18px;padding:12px 14px;border-radius:10px;background:var(--bg-2)"><b>Hälsning från oss:</b><br>${nl2br(b.admin_note)}</p>` : ""}
           ${!approved ? `<div class="notice" style="margin-top:18px">${icon("info")}<div>Din förfrågan väntar på att godkännas av någon av oss ägare. Du får ett mejl när den är klar – då dyker även kod och wifi upp här.</div></div>` : ""}`}
    </div>
    ${inactive ? "" : `<div class="card">
      <h3>Spara din stugguide</h3>
      <div class="qrbox">
        <div class="qr" id="qr"></div>
        <div style="flex:1;min-width:200px">
          <p class="small muted">Skanna med mobilen eller spara länken – den här sidan är din guide under hela vistelsen.</p>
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
    <div class="card secret">
      ${Object.values(p).some(Boolean) ? `<dl>
        ${p.access ? `<div><dt>Så kommer du in</dt><dd>${nl2br(p.access)}</dd></div>` : ""}
        ${p.wifi_name ? `<div><dt>Wifi</dt><dd><code>${esc(p.wifi_name)}</code>${p.wifi_password ? ` &nbsp;lösenord <code>${esc(p.wifi_password)}</code>` : ""}</dd></div>` : ""}
        ${p.parking ? `<div><dt>Parkering</dt><dd>${nl2br(p.parking)}</dd></div>` : ""}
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
    ${GUIDE.map((g, i) => `<details class="acc" ${i === 0 ? "open" : ""}><summary>${icon(g.icon)} ${esc(g.title)}</summary>
      <div class="acc-body">${nl2br(g.body)}</div></details>`).join("")}
    <details class="acc"><summary>${icon("list")} Husregler</summary><div class="acc-body"><ul style="margin:0;padding-left:1.2em">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div></details>
  </div></section>

  <section class="gsec" id="omrade"><div class="wrap">
    <h2>${icon("nature")} Närområdet</h2>
    <div class="grid-3">${PLACES.map((pl) => `<div class="place">${icon(pl.cat)}<div>
      <h3>${esc(pl.name)}</h3><p>${esc(pl.text)}</p>${pl.distance ? `<span class="dist">${esc(pl.distance)}</span>` : ""}</div></div>`).join("")}</div>
  </div></section>

  ${CABIN.lat ? `<section class="gsec" id="vader"><div class="wrap">
    <h2>${icon("sun")} Väder vid stugan</h2>
    <div class="weather" id="weather"><p class="muted">Hämtar prognos…</p></div>
    <p class="small muted" style="margin-top:8px">Prognos från Open-Meteo. Mer detaljer på <a href="https://www.smhi.se/vader/prognoser/ortsprognoser/q/${CABIN.lat},${CABIN.lon}" target="_blank" rel="noopener">SMHI</a>.</p>
  </div></section>` : ""}

  <section class="gsec" id="packa"><div class="wrap">
    <h2>${icon("bag")} Packlista</h2>
    <div class="card"><ul style="margin:0;padding-left:1.2em;columns:2 260px">${PACKING.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
  </div></section>

  <section class="gsec" id="utcheckning"><div class="wrap">
    <h2>${icon("check")} Innan ni åker</h2>
    <p class="muted">Bocka av medan ni städar – listan sparas i din mobil.</p>
    <div class="progress" style="max-width:720px"><i id="prog"></i></div>
    <ul class="checklist" id="checklist" style="max-width:720px">${CHECKOUT.map((c, i) =>
      `<li><label><input type="checkbox" data-i="${i}"><span>${esc(c)}</span></label></li>`).join("")}</ul>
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
  setupChecklist();
  if (CABIN.lat) loadWeather();
}

function setupChecklist() {
  const key = `stugan-checklist-${token}`;
  let done = [];
  try { done = JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { /* ignoreras */ }
  const boxes = $$("#checklist input");
  const update = () => {
    const n = boxes.filter((x) => x.checked).length;
    $("#prog").style.width = `${(n / boxes.length) * 100}%`;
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
