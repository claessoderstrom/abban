import { api, DEMO } from "./api.js";
import { CABIN, INTRO, FACTS, RULES, SEASON_THEMES } from "./content.js";
import { applySeason, seasonFor, nextStartOf, currentSeason } from "./theme.js";
import { $, $$, esc, nl2br, timeAgo, icon, Calendar, fmtDate, fmtRange, nights, plural, toast, qrSvg, guestUrl, copy, demoBanner } from "./common.js";

demoBanner(DEMO, 'Demoläge – ingen databas kopplad ännu. Testa fritt; allt sparas bara i din webbläsare. <a href="admin.html">Prova admin →</a>');

// ---------- statiskt innehåll från content.js
$$("[data-cabin]").forEach((el) => { el.textContent = CABIN[el.dataset.cabin] ?? ""; });
$("#addr").innerHTML = `${icon("map")} ${esc(CABIN.address)}, ${esc(CABIN.area)}`;
$("#intro").innerHTML = INTRO.map((p) => `<p>${esc(p)}</p>`).join("");
$("#facts").innerHTML = FACTS.map((f) => `<div class="fact">${icon(f.icon)}<div><b>${esc(f.value)}</b><span>${esc(f.label)}</span></div></div>`).join("");
$("#mosaic").innerHTML = CABIN.photos.slice(0, 3).map((p, i) =>
  `<img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy" ${i === 0 ? 'style="object-position:center 70%"' : ""}>`).join("");
$("#rules").innerHTML = RULES.map((r) => `<li>${esc(r)}</li>`).join("");
$("#guests").innerHTML = Array.from({ length: CABIN.maxGuests }, (_, i) =>
  `<option value="${i + 1}" ${i === 1 ? "selected" : ""}>${plural(i + 1, "person", "personer")}</option>`).join("");

// ---------- inloggad admin? Då godkänns bokningen direkt.
if (!DEMO) {
  api.session().then(async (session) => {
    if (!session || !(await api.isAdmin())) return;
    const note = document.createElement("div");
    note.className = "notice";
    note.style.background = "color-mix(in srgb, var(--ok) 15%, var(--surface))";
    note.innerHTML = `${icon("check")}<div>Du är inloggad som admin (${esc(session.user.email)}). Din bokning godkänns direkt.</div>`;
    $("#form").prepend(note);
    if (!$("#form").email.value) $("#form").email.value = session.user.email;
  }).catch(() => {});
}

// ---------- kalender
// Temat följer valt ankomstdatum, annars första månaden som visas i kalendern.
let sel = { start: null, end: null };
let viewFrom = null;
const syncTheme = () => {
  applySeason(seasonFor(sel.start ?? viewFrom ?? new Date()));
  $$("#seasonPick button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.season === currentSeason())));
};
const cal = new Calendar($("#cal"), {
  months: window.matchMedia("(max-width: 640px)").matches ? 1 : 2,
  selectable: true,
  loader: (from, to) => api.getCalendar(from, to),
  onSelect: (s) => { sel = { ...s }; renderPicked(); syncTheme(); },
  onNavigate: (from) => { viewFrom = from; if (!sel.start) syncTheme(); },
});

// Snabbval av årstid – hoppar till nästa period och byter tema.
const order = ["winter", "spring", "summer", "autumn"];
$("#seasonPick").innerHTML = order.map((k) =>
  `<button type="button" data-season="${k}" aria-pressed="false">${SEASON_THEMES[k].emoji} ${SEASON_THEMES[k].label}</button>`).join("");
$$("#seasonPick button").forEach((b) => b.onclick = () => {
  if (sel.start) cal.clear();
  cal.goTo(nextStartOf(b.dataset.season));
});
syncTheme();

function renderPicked() {
  const box = $("#picked");
  if (!box) return; // formuläret är ersatt av tack-rutan
  const { start, end } = sel;
  if (!start) {
    box.className = "picked empty"; box.textContent = "Välj datum i kalendern";
  } else if (!end) {
    box.className = "picked"; box.innerHTML = `<span>Ankomst <b>${fmtDate(start)}</b></span><span class="muted small">Välj avresedag</span>`;
  } else {
    const n = nights(start, end);
    box.className = "picked";
    box.innerHTML = `<span><b>${fmtRange(start, end)}</b><br><span class="small muted">${plural(n, "natt", "nätter")} · in ${CABIN.checkIn}, ut ${CABIN.checkOut}</span></span>
      <button type="button" class="icon-btn" id="clearSel" aria-label="Rensa datum">${icon("x")}</button>`;
    $("#clearSel").onclick = () => cal.clear();
  }
  $("#submit").disabled = !(start && end);
}

// ---------- skicka
$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f));
  if (!sel.start || !sel.end) return toast("Välj datum först.", "err");
  if (nights(sel.start, sel.end) < CABIN.minNights) return toast(`Minst ${CABIN.minNights} nätter.`, "err");
  if (!data.name?.trim()) return f.name.focus(), toast("Fyll i ditt namn.", "err");
  if (!f.email.checkValidity() || !data.email) return f.email.focus(), toast("Fyll i en giltig e-postadress.", "err");
  if (!f.accept.checked) return toast("Du behöver godkänna husreglerna.", "err");

  const btn = $("#submit");
  btn.disabled = true; btn.textContent = "Skickar…";
  try {
    const token = await api.requestBooking({
      start_date: sel.start, end_date: sel.end, name: data.name.trim(), email: data.email.trim(),
      phone: data.phone?.trim() ?? "", guests: Number(data.guests), message: data.message?.trim() ?? "",
    });
    await showSuccess(token, data);
    cal.clear(); cal.load();
  } catch (err) {
    toast(err.message, "err");
    btn.disabled = false; btn.textContent = "Skicka förfrågan";
  }
});

async function showSuccess(token, data) {
  const url = guestUrl(token);
  const { start, end } = sel;
  let approved = false;
  try { approved = (await api.getGuestBooking(token))?.status === "approved"; } catch { /* visa som förfrågan */ }
  $("#formCard").innerHTML = `<div class="success">
    ${approved
      ? `<span class="badge badge-approved">${icon("check")} Bokad och godkänd</span>
         <h3 style="margin-top:14px">Klart, ${esc(data.name.split(" ")[0])}!</h3>
         <p>Du är inloggad som admin, så bokningen för <b>${fmtRange(start, end)}</b> är godkänd direkt. Bekräftelsen med QR-kod är mejlad till <b>${esc(data.email)}</b>, och de andra ägarna har fått besked.</p>`
      : `<span class="badge badge-pending">${icon("clock")} Väntar på godkännande</span>
         <h3 style="margin-top:14px">Tack ${esc(data.name.split(" ")[0])}!</h3>
         <p>Din förfrågan för <b>${fmtRange(start, end)}</b> är skickad. Vi har mejlat en bekräftelse till <b>${esc(data.email)}</b> och hör av oss så snart någon av oss har tittat på den.</p>`}
    <div class="qr">${await qrSvg(url, 180)}</div>
    <p class="small muted">Spara länken – där följer du din bokning och hittar allt om stugan.</p>
    <div class="actions" style="justify-content:center">
      <a class="btn" href="${esc(url)}">${icon("link")} Min bokning</a>
      <button class="btn btn-ghost" type="button" id="copyLink">${icon("copy")} Kopiera länk</button>
    </div></div>`;
  $("#copyLink").onclick = () => copy(url);
  $("#formCard").scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- gästboken
api.getGuestbook(3).then((list) => {
  if (!list?.length) return;
  $("#gbList").innerHTML = list.map((g) => `<blockquote class="gb"><p>”${nl2br(g.text)}”</p>
    <footer>— ${esc(g.name)}, ${timeAgo(g.created_at)}</footer></blockquote>`).join("");
  $("#gastbok").hidden = false;
}).catch(console.warn);
