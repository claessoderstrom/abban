import { api, DEMO, friendlyError } from "./api.js";
import { CABIN } from "./content.js";
import { applySeason, seasonFor } from "./theme.js";

applySeason(seasonFor(new Date()));
import { SUPABASE_URL } from "./config.js";
import {
  $, $$, esc, nl2br, icon, toast, Calendar, fmtDate, fmtRange, nights, plural, today, iso, addDays, parse,
  qrSvg, guestUrl, copy, demoBanner, timeAgo, isoWeek,
} from "./common.js";

demoBanner(DEMO, "Demoläge – du är inloggad som demo-admin. Ändringar sparas bara i din webbläsare.");
const app = $("#app");
const dlg = $("#dlg");
let me = null;
let bookings = [];
let logEntries = [];
let cal = null;

const STATUS = { pending: "Väntar", approved: "Godkänd", rejected: "Avslagen", cancelled: "Avbokad" };
const KIND = { guest: "Gäst", owner: "Egen vecka", blocked: "Spärrat" };
const KIND_COLOR = { guest: "var(--busy)", owner: "color-mix(in srgb, var(--lake) 45%, var(--surface))", blocked: "var(--line)" };
const badge = (s) => `<span class="badge badge-${s}">${STATUS[s] ?? s}</span>`;
const kindBadge = (k) => k === "guest" ? "" : `<span class="badge badge-${k}">${KIND[k]}</span>`;
const overlaps = (a, b) => a.start_date < b.end_date && b.start_date < a.end_date;

// ---- kapacitet: godkända bokningar får dela stugan så länge platserna räcker varje natt
const CAP = CABIN.maxGuests;
const beds = (b) => (b.kind === "blocked" || b.whole_cabin ? CAP : Math.min(Math.max(Number(b.guests) || 1, 1), CAP));
const bedsText = (b) => (b.kind === "blocked" ? "spärrat" : b.whole_cabin ? "hela stugan" : `${b.guests} pers.`);
function capacityCheck(b) {
  const others = bookings.filter((x) => x.id !== b.id && x.status === "approved" && overlaps(x, b));
  let used = 0;
  for (let d = parse(b.start_date); iso(d) < b.end_date; d = addDays(d, 1)) {
    const day = iso(d);
    used = Math.max(used, others.filter((x) => x.start_date <= day && day < x.end_date).reduce((n, x) => n + beds(x), 0));
  }
  const need = beds(b);
  return { others, used, need, total: used + need, ok: used + need <= CAP };
}
const shareList = (c) => c.others.map((x) => `${esc(x.name)} (${bedsText(x)}, ${fmtRange(x.start_date, x.end_date)})`).join(", ");
function capacityNote(c, verb = "Delar") {
  if (!c.others.length) return "";
  if (!c.ok) return `<div class="conflict">⚠ Platserna räcker inte: ${c.used} av ${CAP} är redan bokade någon natt – ${shareList(c)}. Den här behöver ${c.need}.</div>`;
  return `<div class="share-note">${icon("users")}<span>${verb} stugan med ${shareList(c)} – totalt ${c.total} av ${CAP} platser. Stäm av med dem först.</span></div>`;
}

// ================================================================ auth
async function boot() {
  const session = await api.session();
  if (!session) return renderLogin();
  me = session.user.email;
  let ok = false;
  try { ok = await api.isAdmin(); } catch (e) { toast(e.message, "err"); }
  renderWho();
  if (!ok) {
    app.innerHTML = `<div class="login"><div class="card"><h2>Ingen behörighet</h2>
      <p><b>${esc(me)}</b> är inte registrerad som admin. Be någon av de andra ägarna lägga till dig under fliken <i>Admins</i>.</p>
      <button class="btn btn-ghost" id="lo">Logga ut</button></div></div>`;
    $("#lo").onclick = async () => { await api.signOut(); location.reload(); };
    return;
  }
  renderShell();
}

function renderWho() {
  $("#who").innerHTML = me ? `<span>${esc(me)}</span><button class="btn btn-ghost btn-sm" id="logout">${icon("out")} Logga ut</button>` : "";
  if (me) $("#logout").onclick = async () => { await api.signOut(); location.reload(); };
}

function renderLogin() {
  app.innerHTML = `<div class="login"><div class="card">
    <div class="eyebrow">För ägare</div>
    <h2>Logga in</h2>
    <p class="muted">Ange din e-post så skickar vi en inloggningslänk. Ingen behöver komma ihåg något lösenord.</p>
    <form class="form" id="login">
      <label>E-post<input type="email" name="email" required autocomplete="email"></label>
      <button class="btn" type="submit">Skicka inloggningslänk</button>
    </form></div></div>`;
  $("#login").onsubmit = async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    try {
      await api.signIn(email);
      e.target.outerHTML = `<div class="notice">${icon("check")}<div>Kolla din inkorg – vi har skickat en länk till <b>${esc(email)}</b>. Öppna den på den här enheten.</div></div>`;
    } catch (err) { toast(err.message, "err"); btn.disabled = false; }
  };
}
api.onAuth((s) => { if (s && !me) boot(); });

// ================================================================ shell
const TABS = [
  ["requests", "Förfrågningar", "clock"],
  ["calendar", "Kalender", "calendar"],
  ["list", "Alla bokningar", "list"],
  ["log", "Stuglogg", "clipboard"],
  ["guestbook", "Gästbok", "book"],
  ["info", "Stuginfo", "key"],
  ["admins", "Admins", "users"],
];

function renderShell() {
  app.innerHTML = `<div class="wrap" style="padding-bottom:64px">
    <div class="tabs" role="tablist">
      ${TABS.map(([id, t, ic], i) => `<button role="tab" data-tab="${id}" aria-selected="${i === 0}">${icon(ic)} ${t}${id === "requests" ? ' <span class="count" id="reqCount"></span>' : id === "log" ? ' <span class="count" id="logCount"></span>' : ""}</button>`).join("")}
      <span style="flex:1"></span>
      <button class="btn btn-sm" id="newBooking" style="align-self:center">${icon("plus")} Ny bokning</button>
    </div>
    ${TABS.map(([id], i) => `<div class="panel" id="p-${id}" role="tabpanel" ${i ? "hidden" : ""}></div>`).join("")}
  </div>`;
  $$("[data-tab]").forEach((b) => b.onclick = () => showTab(b.dataset.tab));
  $("#newBooking").onclick = () => openBooking();
  const initial = location.hash.slice(1);
  refresh().then(() => showTab(TABS.some(([id]) => id === initial) ? initial : "requests"));
}

function showTab(id) {
  $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
  $$(".panel").forEach((p) => p.hidden = p.id !== `p-${id}`);
  history.replaceState(null, "", `#${id}`);
  ({ requests: renderRequests, calendar: renderCalendar, list: renderList, log: renderLog, guestbook: renderGuestbook,
     info: renderInfo, admins: renderAdmins })[id]();
}

async function refresh() {
  try { [bookings, logEntries] = await Promise.all([api.listBookings(), api.listLog()]); }
  catch (e) { toast(e.message, "err"); }
  const n = bookings.filter((b) => b.status === "pending").length;
  $("#reqCount").textContent = n || "";
  $("#logCount").textContent = logEntries.filter((l) => l.kind === "issue" && !l.resolved_at).length || "";
  const active = $(".panel:not([hidden])")?.id?.slice(2);
  if (active === "requests") renderRequests();
  if (active === "list") renderList();
  if (active === "calendar") { cal?.load(); renderCalList(); }
  if (active === "log") renderLog();
}

// ================================================================ förfrågningar
function renderRequests() {
  const pending = bookings.filter((b) => b.status === "pending").sort((a, b) => a.start_date.localeCompare(b.start_date));
  const upcoming = bookings.filter((b) => b.status === "approved" && b.end_date >= today())
    .sort((a, b) => a.start_date.localeCompare(b.start_date)).slice(0, 5);
  const el = $("#p-requests");
  el.innerHTML = `
    <h2 style="font-size:1.6rem">Att granska</h2>
    ${pending.length ? pending.map(reqCard).join("") : `<div class="card empty-state">${icon("check")}<p>Inga förfrågningar väntar. Skönt!</p></div>`}
    <h2 style="font-size:1.6rem;margin-top:40px">Kommande</h2>
    ${upcoming.length ? `<div class="card table-wrap">${table(upcoming)}</div>` : `<p class="muted">Inga kommande bokningar.</p>`}`;
  $$("[data-approve]", el).forEach((b) => b.onclick = () => decide(b.dataset.approve, "approved"));
  $$("[data-reject]", el).forEach((b) => b.onclick = () => decide(b.dataset.reject, "rejected"));
  bindRows(el);
}

function reqCard(b) {
  const c = capacityCheck(b);
  return `<article class="card req">
    <div>
      <div class="dates">${fmtRange(b.start_date, b.end_date)} <span class="muted small">· ${plural(nights(b.start_date, b.end_date), "natt", "nätter")}</span></div>
      <h3>${esc(b.name)} <span class="muted small" style="font-weight:400">· ${plural(b.guests, "person", "personer")}</span></h3>
      <div class="small muted">${b.email ? `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ""} ${b.phone ? ` · <a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>` : ""}
        · inkom ${new Date(b.created_at).toLocaleDateString("sv-SE", { day: "numeric", month: "short" })}</div>
      ${b.message ? `<p class="msg">${nl2br(b.message)}</p>` : ""}
      ${capacityNote(c, "Skulle dela")}
    </div>
    <div class="req-actions">
      <textarea id="note-${b.id}" placeholder="Hälsning till gästen (valfritt)" rows="2" style="min-height:0"></textarea>
      <button class="btn btn-ok" data-approve="${b.id}" ${c.ok ? "" : "disabled title='Platserna räcker inte'"}>${icon("check")} Godkänn</button>
      <button class="btn btn-danger" data-reject="${b.id}">${icon("x")} Avslå</button>
    </div>
  </article>`;
}

async function decide(id, status, note) {
  const b = bookings.find((x) => x.id === id);
  note ??= $(`#note-${id}`)?.value.trim() ?? "";
  if (status === "rejected" && !confirm(`Avslå förfrågan från ${b.name}?`)) return;
  try {
    await api.updateBooking(id, { status, admin_note: note || b.admin_note || null, decided_by: me, decided_at: new Date().toISOString() });
    toast(status === "approved" ? "Godkänd!" : status === "rejected" ? "Avslagen" : "Uppdaterad");
    if (b.email && b.kind === "guest") {
      api.notifyDecision(id).then(() => !DEMO && toast(`Mejl skickat till ${b.email}`)).catch((e) => toast(e.message, "err"));
    }
    await refresh();
  } catch (e) { toast(friendlyError(e), "err"); }
}

// ================================================================ tabell
function table(rows) {
  return `<table><thead><tr><th>Datum</th><th>Namn</th><th>Pers.</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map((b) => `<tr data-row="${b.id}" style="cursor:pointer">
      <td><b>${fmtRange(b.start_date, b.end_date)}</b><br><span class="small muted">${plural(nights(b.start_date, b.end_date), "natt", "nätter")}</span></td>
      <td>${esc(b.name)} ${kindBadge(b.kind)}<br><span class="small muted">${esc(b.email ?? "")}</span></td>
      <td>${b.kind === "blocked" ? "–" : b.guests}${b.whole_cabin && b.kind !== "blocked" ? ` <span class="badge" title="Hela stugan">hela</span>` : ""}</td>
      <td>${badge(b.status)}</td>
      <td style="text-align:right"><button class="btn btn-ghost btn-sm">Öppna</button></td></tr>`).join("")}
  </tbody></table>`;
}
const bindRows = (root) => $$("[data-row]", root).forEach((r) => r.onclick = () => openBooking(bookings.find((b) => b.id === r.dataset.row)));

// ================================================================ alla bokningar
let filter = { q: "", status: "", when: "upcoming" };
function renderList() {
  const el = $("#p-list");
  el.innerHTML = `<div class="card">
    <div class="toolbar">
      <input type="search" id="q" placeholder="Sök namn eller e-post" value="${esc(filter.q)}">
      <select id="fs"><option value="">Alla statusar</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${filter.status === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <select id="fw"><option value="upcoming" ${filter.when === "upcoming" ? "selected" : ""}>Kommande</option><option value="past" ${filter.when === "past" ? "selected" : ""}>Tidigare</option><option value="all" ${filter.when === "all" ? "selected" : ""}>Alla</option></select>
      <button class="btn btn-ghost btn-sm" id="csv">Exportera CSV</button>
    </div>
    <div class="table-wrap" id="tbl"></div></div>`;
  const draw = () => {
    const q = filter.q.toLowerCase(), t = today();
    const rows = bookings.filter((b) =>
      (!q || `${b.name} ${b.email}`.toLowerCase().includes(q)) &&
      (!filter.status || b.status === filter.status) &&
      (filter.when === "all" || (filter.when === "upcoming" ? b.end_date >= t : b.end_date < t)))
      .sort((a, b) => filter.when === "past" ? b.start_date.localeCompare(a.start_date) : a.start_date.localeCompare(b.start_date));
    $("#tbl").innerHTML = rows.length ? table(rows) : `<div class="empty-state">${icon("calendar")}<p>Inga bokningar matchar.</p></div>`;
    bindRows($("#tbl"));
    return rows;
  };
  $("#q").oninput = (e) => { filter.q = e.target.value; draw(); };
  $("#fs").onchange = (e) => { filter.status = e.target.value; draw(); };
  $("#fw").onchange = (e) => { filter.when = e.target.value; draw(); };
  $("#csv").onclick = () => {
    const cols = ["start_date", "end_date", "name", "email", "phone", "guests", "status", "kind", "message", "admin_note", "decided_by"];
    const csv = [cols.join(";"), ...draw().map((b) => cols.map((c) => `"${String(b[c] ?? "").replace(/"/g, '""')}"`).join(";"))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `bokningar-${today()}.csv`; a.click();
  };
  draw();
}

// ================================================================ kalender
function renderCalendar() {
  const el = $("#p-calendar");
  el.innerHTML = `<div class="card"><div id="acal" class="cal-admin"></div>
    <div class="legend">
      <span><i class="l-busy"></i>Fullbokat</span>
      <span><i class="l-partial"></i>Platser kvar <b style="color:var(--ok)">+2</b></span>
      <span><i style="background:${KIND_COLOR.owner};border-color:transparent"></i>Egen vecka (hela stugan)</span>
      <span><i style="background:${KIND_COLOR.blocked}"></i>Spärrat</span>
      <span><i class="l-pending"></i>Väntar</span>
    </div>
    <p class="small muted" style="margin:10px 0 0">Klicka på en bokning för att öppna den, eller på en ledig dag för att lägga in en ny. Nätter med platser kvar kan ni fylla på genom att lägga in en egen bokning med färre personer.</p></div>
    <div class="card" style="margin-top:16px"><h3>Bokningar i perioden</h3><div class="table-wrap" id="calList"></div></div>`;
  cal = new Calendar($("#acal"), {
    months: window.matchMedia("(max-width: 700px)").matches ? 1 : 3,
    showLabels: true,
    capacity: CAP,
    loader: async () => bookings.filter((b) => ["approved", "pending"].includes(b.status)).map((b) => ({
      id: b.id, start_date: b.start_date, end_date: b.end_date, label: b.name, beds: beds(b),
      status: b.status === "approved" ? "busy" : "pending",
      color: b.status === "approved" && beds(b) >= CAP ? KIND_COLOR[b.kind] : undefined,
    })),
    onNavigate: () => setTimeout(renderCalList),
    onDayClick: (d, list) => {
      const hit = list.filter((b) => b.start_date <= d && d < b.end_date);
      if (!hit.length && list.length) return openBooking(bookings.find((b) => b.id === list[0].id));
      if (hit.length === 1) return openBooking(bookings.find((b) => b.id === hit[0].id));
      if (hit.length > 1) return pickBooking(d, hit);
      openBooking(null, d);
    },
  });
  renderCalList();
}

// Flera bokningar samma natt: välj vilken (eller lägg till en ny på lediga platser).
function pickBooking(d, list) {
  const items = list.map((x) => bookings.find((b) => b.id === x.id));
  const used = items.filter((b) => b.status === "approved").reduce((n, b) => n + beds(b), 0);
  dlg.innerHTML = `<div class="dlg-head"><h3>${fmtDate(d, { weekday: "long", day: "numeric", month: "long" })}</h3>
      <button type="button" class="icon-btn" data-close aria-label="Stäng">${icon("x")}</button></div>
    <div class="dlg-body"><p class="muted" style="margin-top:0">${used} av ${CAP} platser bokade den här natten.</p>
      <div style="display:grid;gap:8px">${items.map((b) => `<button type="button" class="btn btn-ghost" data-pick="${b.id}" style="justify-content:space-between">
        <span>${esc(b.name)}</span><span class="muted small">${bedsText(b)} · ${STATUS[b.status]}</span></button>`).join("")}</div></div>
    ${used < CAP ? `<div class="dlg-foot"><button type="button" class="btn" id="addHere">${icon("plus")} Lägg in på lediga platser (${CAP - used})</button></div>` : ""}`;
  dlg.showModal();
  $$("[data-close]", dlg).forEach((x) => x.onclick = () => dlg.close());
  $$("[data-pick]", dlg).forEach((x) => x.onclick = () => { dlg.close(); openBooking(bookings.find((b) => b.id === x.dataset.pick)); });
  if ($("#addHere")) $("#addHere").onclick = () => { dlg.close(); openBooking(null, d, { guests: CAP - used, whole_cabin: false }); };
}

function renderCalList() {
  const box = $("#calList");
  if (!box || !cal) return;
  const from = cal.rangeFrom, to = cal.rangeTo;
  const rows = bookings.filter((b) => ["approved", "pending"].includes(b.status) && b.start_date < to && from < b.end_date)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  box.innerHTML = rows.length ? `<table><thead><tr><th>Datum</th><th>Namn</th><th>Platser</th><th>Status</th></tr></thead><tbody>
    ${rows.map((b) => {
      const c = capacityCheck(b);
      const occ = b.status === "approved" ? `${c.total} av ${CAP}` : "";
      return `<tr data-row="${b.id}" style="cursor:pointer">
        <td><b>${fmtRange(b.start_date, b.end_date)}</b><br><span class="small muted">v. ${isoWeek(parse(b.start_date))}${isoWeek(parse(b.start_date)) !== isoWeek(addDays(parse(b.end_date), -1)) ? "–" + isoWeek(addDays(parse(b.end_date), -1)) : ""}</span></td>
        <td>${esc(b.name)} ${kindBadge(b.kind)}${c.others.length ? `<br><span class="small" style="color:var(--ok)">delar med ${c.others.map((x) => esc(x.name)).join(", ")}</span>` : ""}</td>
        <td>${bedsText(b)}${occ ? `<br><span class="small muted">${occ} totalt</span>` : ""}</td>
        <td>${badge(b.status)}</td></tr>`;
    }).join("")}</tbody></table>` : `<p class="muted" style="margin:0">Inga bokningar i de här månaderna.</p>`;
  bindRows(box);
}

// ================================================================ bokningsdialog
async function openBooking(b = null, startDate = null, preset = {}) {
  const isNew = !b;
  const s = startDate ?? today();
  b ??= { kind: "owner", status: "approved", start_date: s, end_date: iso(addDays(parse(s), 7)), name: "", email: me ?? "", phone: "",
          guests: 2, whole_cabin: true, message: "", admin_note: "", ...preset };
  dlg.innerHTML = `<form method="dialog" id="bf">
    <div class="dlg-head"><h3>${isNew ? "Ny bokning" : esc(b.name)}</h3><button type="button" class="icon-btn" data-close aria-label="Stäng">${icon("x")}</button></div>
    <div class="dlg-body form">
      <div class="row-2">
        <label>Typ<select name="kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${b.kind === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>Status<select name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${b.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div>
      <div class="row-2">
        <label>Incheckning<input type="date" name="start_date" value="${b.start_date}" required></label>
        <label>Utcheckning<input type="date" name="end_date" value="${b.end_date}" required></label>
      </div>
      <label>Namn / rubrik<input name="name" value="${esc(b.name)}" required placeholder="t.ex. Familjen Andersson eller Vårstädning"></label>
      <div class="row-2">
        <label>E-post<input type="email" name="email" value="${esc(b.email ?? "")}"></label>
        <label>Telefon<input name="phone" value="${esc(b.phone ?? "")}"></label>
      </div>
      <div class="row-2" style="align-items:end">
        <label>Antal personer<input type="number" name="guests" min="1" max="${CAP}" value="${b.guests}"></label>
        <label class="check" style="padding-bottom:10px"><input type="checkbox" name="whole_cabin" ${b.whole_cabin ? "checked" : ""}><span>Hela stugan – inga fler kan bokas in på lediga platser</span></label>
      </div>
      <label>Meddelande från gästen<textarea name="message" rows="2" style="min-height:0">${esc(b.message ?? "")}</textarea></label>
      <label>Hälsning till gästen <span class="muted" style="font-weight:400">(visas på gästsidan och i mejlet)</span><textarea name="admin_note" rows="2" style="min-height:0">${esc(b.admin_note ?? "")}</textarea></label>
      <label class="check"><input type="checkbox" name="notify" ${isNew ? "" : ""}><span>Skicka mejl till gästen om status (godkänd/avslagen/avbokad)</span></label>
      <div id="conf"></div>
      ${isNew ? "" : `<div class="qrbox" style="margin-top:6px"><div class="qr" id="dqr"></div><div class="small">
        <p class="muted" style="margin:0 0 8px">Gästens personliga sida</p>
        <div class="actions"><button type="button" class="btn btn-ghost btn-sm" id="cpy">${icon("copy")} Kopiera länk</button>
        <a class="btn btn-ghost btn-sm" href="${esc(guestUrl(b.token))}" target="_blank">${icon("link")} Öppna</a></div>
        ${b.status === "approved" && b.email ? `<button type="button" class="btn btn-ghost btn-sm" id="remind" style="margin-top:8px">${icon("bell")} Skicka påminnelse med kod</button>
          <p class="muted" style="margin:6px 0 0">${b.reminder_sent_at ? `Påminnelse skickad ${timeAgo(b.reminder_sent_at)}` : "Skickas automatiskt dagen före ankomst"}</p>` : ""}
        ${b.decided_by ? `<p class="muted" style="margin:10px 0 0">Beslut: ${esc(b.decided_by)}, ${new Date(b.decided_at).toLocaleDateString("sv-SE")}</p>` : ""}
      </div></div>`}
    </div>
    <div class="dlg-foot">
      ${isNew ? "" : `<button type="button" class="btn btn-danger btn-sm" id="del">Ta bort</button>`}
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>Avbryt</button>
      <button type="submit" class="btn" value="save">Spara</button>
    </div></form>`;
  dlg.showModal();
  const f = $("#bf");
  $$("[data-close]", dlg).forEach((x) => x.onclick = () => dlg.close());
  const checkConf = () => {
    const tmp = { id: b.id, start_date: f.start_date.value, end_date: f.end_date.value, kind: f.kind.value,
                  guests: Number(f.guests.value) || 1, whole_cabin: f.whole_cabin.checked };
    $("#conf").innerHTML = f.status.value === "approved" && tmp.end_date > tmp.start_date ? capacityNote(capacityCheck(tmp)) : "";
  };
  f.kind.onchange = () => { if (f.kind.value === "guest" && isNew) f.whole_cabin.checked = false; checkConf(); };
  f.guests.oninput = checkConf; f.whole_cabin.onchange = checkConf;
  f.start_date.onchange = () => {
    if (f.end_date.value <= f.start_date.value) f.end_date.value = iso(addDays(parse(f.start_date.value), 1));
    checkConf();
  };
  f.end_date.onchange = checkConf; f.status.onchange = checkConf;
  checkConf();
  if (!isNew) {
    $("#dqr").innerHTML = await qrSvg(guestUrl(b.token), 132);
    $("#cpy").onclick = () => copy(guestUrl(b.token));
    if ($("#remind")) $("#remind").onclick = async (ev) => {
      if (!confirm(`Skicka påminnelse med kod och wifi till ${b.email}?`)) return;
      ev.target.disabled = true;
      try { await api.sendReminder(b.id); toast(DEMO ? "Påminnelse markerad som skickad (demo)" : "Påminnelse skickad"); await refresh(); }
      catch (er) { toast(er.message, "err"); ev.target.disabled = false; }
    };
    $("#del").onclick = async () => {
      if (!confirm(`Ta bort bokningen för ${b.name} permanent? (Vill du meddela gästen – ändra hellre status till Avbokad.)`)) return;
      try { await api.deleteBooking(b.id); dlg.close(); toast("Borttagen"); await refresh(); }
      catch (e) { toast(friendlyError(e), "err"); }
    };
  }
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    if (d.end_date <= d.start_date) return toast("Utcheckning måste vara efter incheckning.", "err");
    const notify = !!d.notify; delete d.notify;
    d.whole_cabin = !!d.whole_cabin;
    if (d.status === "approved" && !capacityCheck({ ...d, id: b.id, guests: Number(d.guests) || 1 }).ok) {
      return toast(`Platserna räcker inte de nätterna (max ${CAP}).`, "err");
    }
    const data = { ...d, guests: Math.min(Number(d.guests) || 1, CAP), email: d.email.trim() || null, phone: d.phone.trim() || null,
                   message: d.message.trim() || null, admin_note: d.admin_note.trim() || null };
    if (data.status !== b.status || isNew) Object.assign(data, { decided_by: me, decided_at: new Date().toISOString() });
    try {
      const saved = isNew ? await api.createBooking({ ...data, created_by: me }) : await api.updateBooking(b.id, data);
      dlg.close();
      toast("Sparat");
      if (notify && saved.email) api.notifyDecision(saved.id).then(() => !DEMO && toast("Mejl skickat")).catch((er) => toast(er.message, "err"));
      await refresh();
    } catch (er) { toast(friendlyError(er), "err"); }
  };
}

// ================================================================ stuglogg
const LOG_KIND = {
  issue: ["Att fixa", "alert"], checkout: ["Utcheckning", "out"], cleaning: ["Städat / fixat", "broom"], note: ["Anteckning", "clipboard"],
};
function logItem(l) {
  const [label, ic] = LOG_KIND[l.kind] ?? LOG_KIND.note;
  const bk = l.booking_id && bookings.find((b) => b.id === l.booking_id);
  return `<div class="log-item k-${l.kind} ${l.resolved_at ? "resolved" : ""}">
    ${icon(ic)}
    <div><p>${nl2br(l.text)}</p>
      <div class="log-meta">${label} · ${esc(l.author ?? "")}${l.source === "guest" ? " (gäst)" : ""} · ${timeAgo(l.created_at)}
        ${bk ? ` · bokning ${fmtRange(bk.start_date, bk.end_date)}` : ""}
        ${l.resolved_at ? ` · åtgärdat av ${esc(l.resolved_by ?? "")} ${timeAgo(l.resolved_at)}` : ""}</div></div>
    <div class="log-actions">
      ${l.kind === "issue" && !l.resolved_at ? `
        <label class="toggle" title="Visas för gäster som 'Bra att veta just nu'"><input type="checkbox" data-pub="${l.id}" ${l.public ? "checked" : ""}> Visa för gäster</label>
        <button class="btn btn-ok btn-sm" data-fix="${l.id}">${icon("check")} Åtgärdad</button>` : ""}
      ${l.kind === "issue" && l.resolved_at ? `<button class="btn btn-ghost btn-sm" data-reopen="${l.id}">Öppna igen</button>` : ""}
      <button class="icon-btn" style="width:32px;height:32px" data-dellog="${l.id}" aria-label="Ta bort">${icon("trash")}</button>
    </div></div>`;
}
function renderLog() {
  const el = $("#p-log");
  const open = logEntries.filter((l) => l.kind === "issue" && !l.resolved_at);
  const history = logEntries.filter((l) => !(l.kind === "issue" && !l.resolved_at));
  const lastCheckout = logEntries.find((l) => l.kind === "checkout");
  const lastClean = logEntries.find((l) => l.kind === "cleaning");
  el.innerHTML = `<div class="grid-2" style="align-items:start">
    <div style="display:grid;gap:16px">
      <div class="card">
        <h3>Att fixa ${open.length ? `<span class="badge badge-rejected">${open.length}</span>` : ""}</h3>
        ${open.length ? open.map(logItem).join("") : `<p class="muted" style="margin:0">${icon("check")} Inget som behöver fixas just nu.</p>`}
      </div>
      <div class="card">
        <h3>Historik</h3>
        ${history.length ? history.slice(0, 60).map(logItem).join("") : `<p class="muted" style="margin:0">Inga anteckningar än.</p>`}
      </div>
    </div>
    <div style="display:grid;gap:16px">
      <div class="card">
        <h3>Läget i stugan</h3>
        <dl class="kv">
          <dt>Senaste utcheckning</dt><dd>${lastCheckout ? `${esc(lastCheckout.author ?? "")}, ${timeAgo(lastCheckout.created_at)}` : "–"}</dd>
          <dt>Senast städat/fixat</dt><dd>${lastClean ? `${timeAgo(lastClean.created_at)}` : "–"}</dd>
          <dt>Öppna ärenden</dt><dd>${open.length}</dd>
          <dt>Visas för gäster</dt><dd>${open.filter((l) => l.public).length}</dd>
        </dl>
      </div>
      <form class="card form" id="logForm">
        <h3 style="margin:0">Ny anteckning</h3>
        <label>Typ<select name="kind">
          <option value="issue">Att fixa</option><option value="cleaning">Städat / fixat</option><option value="note">Anteckning</option>
        </select></label>
        <label>Text<textarea name="text" rows="3" required placeholder="t.ex. Byt filter i värmepumpen, köp ny brandsläckare"></textarea></label>
        <label class="check"><input type="checkbox" name="public"><span>Visa för gäster som "Bra att veta just nu" (endast <i>Att fixa</i>)</span></label>
        <button class="btn" type="submit">Spara</button>
      </form>
      <p class="small muted">Gästernas felanmälningar och utcheckningar hamnar här automatiskt, och alla admins får ett mejl.</p>
    </div>
  </div>`;
  const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg); await refresh(); renderLog(); } catch (e) { toast(e.message, "err"); } };
  $$("[data-fix]", el).forEach((b) => b.onclick = () => act(() => api.updateLog(b.dataset.fix, { resolved_at: new Date().toISOString(), resolved_by: me }), "Markerad som åtgärdad"));
  $$("[data-reopen]", el).forEach((b) => b.onclick = () => act(() => api.updateLog(b.dataset.reopen, { resolved_at: null, resolved_by: null })));
  $$("[data-pub]", el).forEach((b) => b.onchange = () => act(() => api.updateLog(b.dataset.pub, { public: b.checked }), b.checked ? "Visas nu för gäster" : "Dold för gäster"));
  $$("[data-dellog]", el).forEach((b) => b.onclick = () => confirm("Ta bort anteckningen?") && act(() => api.deleteLog(b.dataset.dellog), "Borttagen"));
  $("#logForm").onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    act(() => api.addLog({ kind: d.kind, text: d.text.trim(), public: d.kind === "issue" && !!d.public, source: "admin", author: me }), "Sparat");
  };
}

// ================================================================ gästbok
async function renderGuestbook() {
  const el = $("#p-guestbook");
  let list = [];
  try { list = await api.listGuestbookAll(); } catch (e) { toast(e.message, "err"); }
  el.innerHTML = `<div class="card">
    <h3>Gästboken</h3>
    <p class="small muted">Inläggen visas på startsidan och på gästsidorna. Dölj sådant som inte passar.</p>
    ${list.length ? list.map((g) => `<div class="log-item ${g.hidden ? "resolved" : ""}">${icon("book")}
      <div><p>${nl2br(g.text)}</p><div class="log-meta">${esc(g.name)} · ${timeAgo(g.created_at)}${g.hidden ? " · dold" : ""}</div></div>
      <div class="log-actions">
        <button class="btn btn-ghost btn-sm" data-hide="${g.id}" data-v="${g.hidden ? "0" : "1"}">${icon("eye")} ${g.hidden ? "Visa" : "Dölj"}</button>
        <button class="icon-btn" style="width:32px;height:32px" data-delgb="${g.id}" aria-label="Ta bort">${icon("trash")}</button>
      </div></div>`).join("") : `<div class="empty-state">${icon("book")}<p>Inga inlägg än.</p></div>`}
  </div>`;
  $$("[data-hide]", el).forEach((b) => b.onclick = async () => {
    try { await api.updateGuestbook(b.dataset.hide, { hidden: b.dataset.v === "1" }); renderGuestbook(); } catch (e) { toast(e.message, "err"); }
  });
  $$("[data-delgb]", el).forEach((b) => b.onclick = async () => {
    if (!confirm("Ta bort inlägget permanent?")) return;
    try { await api.deleteGuestbook(b.dataset.delgb); renderGuestbook(); } catch (e) { toast(e.message, "err"); }
  });
}

// ================================================================ stuginfo (privat)
async function renderInfo() {
  const el = $("#p-info");
  el.innerHTML = `<p class="muted">Laddar…</p>`;
  let p = {};
  try { p = (await api.getPrivateInfo()) ?? {}; } catch (e) { toast(e.message, "err"); }
  el.innerHTML = `<div class="grid-2" style="align-items:start">
    <form class="card form" id="pf">
      <h3>Privat stuginfo</h3>
      <p class="small muted" style="margin:0">Visas <b>bara</b> för gäster med godkänd bokning, på deras personliga sida och i påminnelsemejlet dagen före ankomst – och försvinner automatiskt två dagar efter utcheckning.</p>
      <label>Så kommer man in (nyckel, kodlås, nyckelgömma)<textarea name="access" rows="3">${esc(p.access ?? "")}</textarea></label>
      <div class="row-2">
        <label>Wifi-namn<input name="wifi_name" value="${esc(p.wifi_name ?? "")}"></label>
        <label>Wifi-lösenord<input name="wifi_password" value="${esc(p.wifi_password ?? "")}"></label>
      </div>
      <label>Parkering<textarea name="parking" rows="2" style="min-height:0">${esc(p.parking ?? "")}</textarea></label>
      <label>❄️ Vinterinstruktioner <span class="muted" style="font-weight:400">(visas för ankomst nov–apr)</span><textarea name="winter" rows="3" placeholder="t.ex. var huvudkranen sitter, plogning, motorvärmaruttag">${esc(p.winter ?? "")}</textarea></label>
      <label>☀️ Sommarinstruktioner <span class="muted" style="font-weight:400">(visas för ankomst maj–okt)</span><textarea name="summer" rows="3" placeholder="t.ex. båtlåsets kod, var flytvästarna finns">${esc(p.summer ?? "")}</textarea></label>
      <label>Övrigt bra att veta<textarea name="other" rows="3">${esc(p.other ?? "")}</textarea></label>
      <button class="btn" type="submit">Spara</button>
    </form>
    <div class="card">
      <h3>Publikt innehåll</h3>
      <p class="small">Texterna på startsidan och i stugguiden (hur allt fungerar, närområdet, utcheckningslistan, packlistan, husregler, koordinater för väder m.m.) ligger i filen
        <code>assets/js/content.js</code> i GitHub-repot. Redigera den direkt på GitHub (pennikonen) – sidan uppdateras inom någon minut.</p>
      <p class="small muted">Lägg aldrig koder eller lösenord där – den filen är publik.</p>
    </div>
  </div>`;
  $("#pf").onsubmit = async (e) => {
    e.preventDefault();
    try { await api.savePrivateInfo(Object.fromEntries(new FormData(e.target)), me); toast("Sparat"); }
    catch (er) { toast(er.message, "err"); }
  };
}

// ================================================================ admins
async function renderAdmins() {
  const el = $("#p-admins");
  let admins = [];
  try { admins = await api.listAdmins(); } catch (e) { toast(e.message, "err"); }
  const feed = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/calendar?key=DIN_CALENDAR_KEY` : "(kräver Supabase)";
  el.innerHTML = `<div class="grid-2" style="align-items:start">
    <div class="card">
      <h3>Admins</h3>
      <p class="small muted">Alla här kan logga in, godkänna bokningar och ändra allt. Telefonnummer visas för gäster under <i>Viktiga nummer</i>.</p>
      <div class="table-wrap"><table><tbody>${admins.map((a) => `<tr>
        <td><b>${esc(a.name || "–")}</b><br><span class="small muted">${esc(a.email)}</span></td>
        <td class="small">${esc(a.phone ?? "")}</td>
        <td style="text-align:right;white-space:nowrap">
          <button class="btn btn-ghost btn-sm" data-edit="${esc(a.email)}">Ändra</button>
          ${a.email.toLowerCase() === (me ?? "").toLowerCase() ? "" : `<button class="btn btn-danger btn-sm" data-rm="${esc(a.email)}">Ta bort</button>`}
        </td></tr>`).join("")}</tbody></table></div>
    </div>
    <div style="display:grid;gap:16px">
      <form class="card form" id="af">
        <h3 id="afTitle">Lägg till admin</h3>
        <label>E-post<input type="email" name="email" required></label>
        <div class="row-2"><label>Namn<input name="name"></label><label>Telefon<input name="phone"></label></div>
        <button class="btn" type="submit">Spara</button>
        <p class="small muted" style="margin:0">Den nya admin går till <b>${esc(new URL("admin.html", location.href).href)}</b> och loggar in med sin e-post.</p>
      </form>
      <div class="card">
        <h3>Prenumerera i din kalender</h3>
        <p class="small">Lägg till alla bokningar i Google-, Apple- eller Outlook-kalendern via iCal-adressen (byt nyckeln mot er <code>CALENDAR_KEY</code>, se README):</p>
        <p class="small"><code style="word-break:break-all">${esc(feed)}</code></p>
      </div>
    </div>
  </div>`;
  const f = $("#af");
  $$("[data-edit]", el).forEach((b) => b.onclick = () => {
    const a = admins.find((x) => x.email === b.dataset.edit);
    f.email.value = a.email; f.email.readOnly = true; f.name.value = a.name ?? ""; f.phone.value = a.phone ?? "";
    $("#afTitle").textContent = "Ändra admin"; f.name.focus();
  });
  $$("[data-rm]", el).forEach((b) => b.onclick = async () => {
    if (!confirm(`Ta bort ${b.dataset.rm} som admin?`)) return;
    try { await api.removeAdmin(b.dataset.rm); toast("Borttagen"); renderAdmins(); } catch (e) { toast(e.message, "err"); }
  });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    try {
      await api.saveAdmin({ email: d.email.trim().toLowerCase(), name: d.name.trim() || null, phone: d.phone.trim() || null,
                            ...(f.email.readOnly ? {} : { added_by: me }) });
      toast("Sparat"); renderAdmins();
    } catch (er) { toast(er.message, "err"); }
  };
}

boot();
