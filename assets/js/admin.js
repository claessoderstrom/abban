import { api, DEMO, friendlyError } from "./api.js";
import { CABIN } from "./content.js";
import { SUPABASE_URL } from "./config.js";
import {
  $, $$, esc, nl2br, icon, toast, Calendar, fmtDate, fmtRange, nights, plural, today, iso, addDays, parse,
  qrSvg, guestUrl, copy, demoBanner,
} from "./common.js";

demoBanner(DEMO, "Demoläge – du är inloggad som demo-admin. Ändringar sparas bara i din webbläsare.");
const app = $("#app");
const dlg = $("#dlg");
let me = null;
let bookings = [];
let cal = null;

const STATUS = { pending: "Väntar", approved: "Godkänd", rejected: "Avslagen", cancelled: "Avbokad" };
const KIND = { guest: "Gäst", owner: "Egen vecka", blocked: "Spärrat" };
const KIND_COLOR = { guest: "var(--busy)", owner: "color-mix(in srgb, var(--lake) 45%, var(--surface))", blocked: "var(--line)" };
const badge = (s) => `<span class="badge badge-${s}">${STATUS[s] ?? s}</span>`;
const kindBadge = (k) => k === "guest" ? "" : `<span class="badge badge-${k}">${KIND[k]}</span>`;
const overlaps = (a, b) => a.start_date < b.end_date && b.start_date < a.end_date;
const conflicts = (b) => bookings.filter((x) => x.id !== b.id && x.status === "approved" && overlaps(x, b));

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
  ["info", "Stuginfo", "key"],
  ["admins", "Admins", "users"],
];

function renderShell() {
  app.innerHTML = `<div class="wrap" style="padding-bottom:64px">
    <div class="tabs" role="tablist">
      ${TABS.map(([id, t, ic], i) => `<button role="tab" data-tab="${id}" aria-selected="${i === 0}">${icon(ic)} ${t}${id === "requests" ? ' <span class="count" id="reqCount"></span>' : ""}</button>`).join("")}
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
  ({ requests: renderRequests, calendar: renderCalendar, list: renderList, info: renderInfo, admins: renderAdmins })[id]();
}

async function refresh() {
  try { bookings = await api.listBookings(); }
  catch (e) { toast(e.message, "err"); }
  const n = bookings.filter((b) => b.status === "pending").length;
  $("#reqCount").textContent = n || "";
  const active = $(".panel:not([hidden])")?.id?.slice(2);
  if (active === "requests") renderRequests();
  if (active === "list") renderList();
  if (active === "calendar") cal?.load();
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
  const c = conflicts(b);
  return `<article class="card req">
    <div>
      <div class="dates">${fmtRange(b.start_date, b.end_date)} <span class="muted small">· ${plural(nights(b.start_date, b.end_date), "natt", "nätter")}</span></div>
      <h3>${esc(b.name)} <span class="muted small" style="font-weight:400">· ${plural(b.guests, "person", "personer")}</span></h3>
      <div class="small muted">${b.email ? `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ""} ${b.phone ? ` · <a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>` : ""}
        · inkom ${new Date(b.created_at).toLocaleDateString("sv-SE", { day: "numeric", month: "short" })}</div>
      ${b.message ? `<p class="msg">${nl2br(b.message)}</p>` : ""}
      ${c.length ? `<div class="conflict">⚠ Krockar med ${c.map((x) => `${esc(x.name)} (${fmtRange(x.start_date, x.end_date)})`).join(", ")}</div>` : ""}
    </div>
    <div class="req-actions">
      <textarea id="note-${b.id}" placeholder="Hälsning till gästen (valfritt)" rows="2" style="min-height:0"></textarea>
      <button class="btn btn-ok" data-approve="${b.id}" ${c.length ? "disabled title='Krockar med en godkänd bokning'" : ""}>${icon("check")} Godkänn</button>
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
      <td>${b.guests}</td>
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
      <span><i class="l-busy"></i>Gäst</span>
      <span><i style="background:${KIND_COLOR.owner};border-color:transparent"></i>Egen vecka</span>
      <span><i style="background:${KIND_COLOR.blocked}"></i>Spärrat</span>
      <span><i class="l-pending"></i>Väntar</span>
    </div>
    <p class="small muted" style="margin:10px 0 0">Klicka på en bokning för att öppna den, eller på en ledig dag för att lägga in en ny.</p></div>`;
  cal = new Calendar($("#acal"), {
    months: window.matchMedia("(max-width: 700px)").matches ? 1 : 3,
    showLabels: true,
    loader: async () => bookings.filter((b) => ["approved", "pending"].includes(b.status)).map((b) => ({
      ...b, status: b.status === "approved" ? "busy" : "pending", label: b.name,
      color: b.status === "approved" ? KIND_COLOR[b.kind] : undefined,
    })),
    onDayClick: (d, list) => {
      const hit = list.find((b) => b.start_date <= d && d < b.end_date) ?? list[0];
      if (hit) openBooking(bookings.find((b) => b.id === hit.id));
      else openBooking(null, d);
    },
  });
}

// ================================================================ bokningsdialog
async function openBooking(b = null, startDate = null) {
  const isNew = !b;
  const s = startDate ?? today();
  b ??= { kind: "owner", status: "approved", start_date: s, end_date: iso(addDays(parse(s), 7)), name: "", email: me ?? "", phone: "", guests: 2, message: "", admin_note: "" };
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
      <label>Antal personer<input type="number" name="guests" min="1" max="30" value="${b.guests}"></label>
      <label>Meddelande från gästen<textarea name="message" rows="2" style="min-height:0">${esc(b.message ?? "")}</textarea></label>
      <label>Hälsning till gästen <span class="muted" style="font-weight:400">(visas på gästsidan och i mejlet)</span><textarea name="admin_note" rows="2" style="min-height:0">${esc(b.admin_note ?? "")}</textarea></label>
      <label class="check"><input type="checkbox" name="notify" ${isNew ? "" : ""}><span>Skicka mejl till gästen om status (godkänd/avslagen/avbokad)</span></label>
      <div id="conf" class="conflict small" style="color:var(--err);font-weight:600"></div>
      ${isNew ? "" : `<div class="qrbox" style="margin-top:6px"><div class="qr" id="dqr"></div><div class="small">
        <p class="muted" style="margin:0 0 8px">Gästens personliga sida</p>
        <div class="actions"><button type="button" class="btn btn-ghost btn-sm" id="cpy">${icon("copy")} Kopiera länk</button>
        <a class="btn btn-ghost btn-sm" href="${esc(guestUrl(b.token))}" target="_blank">${icon("link")} Öppna</a></div>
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
    const tmp = { id: b.id, start_date: f.start_date.value, end_date: f.end_date.value };
    const c = f.status.value === "approved" && tmp.end_date > tmp.start_date ? conflicts(tmp) : [];
    $("#conf").textContent = c.length ? `⚠ Krockar med ${c.map((x) => `${x.name} (${fmtRange(x.start_date, x.end_date)})`).join(", ")}` : "";
  };
  f.start_date.onchange = () => {
    if (f.end_date.value <= f.start_date.value) f.end_date.value = iso(addDays(parse(f.start_date.value), 1));
    checkConf();
  };
  f.end_date.onchange = checkConf; f.status.onchange = checkConf;
  checkConf();
  if (!isNew) {
    $("#dqr").innerHTML = await qrSvg(guestUrl(b.token), 132);
    $("#cpy").onclick = () => copy(guestUrl(b.token));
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
    const data = { ...d, guests: Number(d.guests) || 1, email: d.email.trim() || null, phone: d.phone.trim() || null,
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

// ================================================================ stuginfo (privat)
async function renderInfo() {
  const el = $("#p-info");
  el.innerHTML = `<p class="muted">Laddar…</p>`;
  let p = {};
  try { p = (await api.getPrivateInfo()) ?? {}; } catch (e) { toast(e.message, "err"); }
  el.innerHTML = `<div class="grid-2" style="align-items:start">
    <form class="card form" id="pf">
      <h3>Privat stuginfo</h3>
      <p class="small muted" style="margin:0">Visas <b>bara</b> för gäster med godkänd bokning, på deras personliga sida – och försvinner automatiskt två dagar efter utcheckning.</p>
      <label>Så kommer man in (nyckel, kodlås, nyckelgömma)<textarea name="access" rows="3">${esc(p.access ?? "")}</textarea></label>
      <div class="row-2">
        <label>Wifi-namn<input name="wifi_name" value="${esc(p.wifi_name ?? "")}"></label>
        <label>Wifi-lösenord<input name="wifi_password" value="${esc(p.wifi_password ?? "")}"></label>
      </div>
      <label>Parkering<textarea name="parking" rows="2" style="min-height:0">${esc(p.parking ?? "")}</textarea></label>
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
