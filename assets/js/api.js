// All dataåtkomst samlad här. Med API_URL ifylld används backenden i
// Google Apps Script; annars ett demoläge som sparar i webbläsaren.
import { API_URL, DEMO } from "./config.js";
import { iso, addDays } from "./common.js";

// ------------------------------------------------------------------ inloggning (admin)
const SKEY = "stugan-admin-session";
const getSession = () => { try { return JSON.parse(localStorage.getItem(SKEY) || "null"); } catch { return null; } };
const setSession = (s) => { try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch { /* ignoreras */ } };

// Ett anrop till Apps Script. text/plain undviker CORS-förfrågan i förväg.
async function call(action, payload = {}) {
  let res;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, session: getSession()?.session, ...payload }),
    });
  } catch {
    throw new Error("Kunde inte nå servern – kontrollera uppkopplingen och försök igen.");
  }
  const data = await res.json();
  if (data.error) {
    if (data.error === "AUTH") setSession(null);
    const e = new Error(data.message); e.code = data.error; throw e;
  }
  return data.result;
}

// ------------------------------------------------------------------ real
const real = {
  getCalendar: (from, to) => call("getCalendar", { from, to }),
  requestBooking: (booking) => call("requestBooking", { booking }),
  getGuestBooking: (token) => call("getGuestBooking", { token }),
  guestPost: (token, kind, text) => call("guestPost", { token, kind, text }),
  getGuestbook: (limit = 20) => call("getGuestbook", { limit }),

  // ---- auth: engångskod via mejl
  async session() { const s = getSession(); return s ? { user: { email: s.email } } : null; },
  requestCode: (email) => call("requestCode", { email }),
  async verifyCode(email, code) { const s = await call("verifyCode", { email, code }); setSession(s); return s; },
  async signOut() { try { await call("logout"); } catch { /* ignoreras */ } setSession(null); },
  async isAdmin() {
    try { await call("me"); return true; }
    catch (e) { if (e.code === "AUTH") return false; throw e; }
  },

  // ---- admin
  listBookings: () => call("listBookings"),
  createBooking: (booking) => call("createBooking", { booking }),
  updateBooking: (id, patch) => call("updateBooking", { id, patch }),
  deleteBooking: (id) => call("deleteBooking", { id }),
  notifyDecision: (id) => call("sendDecision", { id }),
  sendReminder: (id) => call("sendReminder", { id }),
  listLog: () => call("listLog"),
  addLog: (entry) => call("addLog", { entry }),
  updateLog: (id, patch) => call("updateLog", { id, patch }),
  deleteLog: (id) => call("deleteLog", { id }),
  listGuestbookAll: () => call("listGuestbookAll"),
  updateGuestbook: (id, patch) => call("updateGuestbook", { id, patch }),
  deleteGuestbook: (id) => call("deleteGuestbook", { id }),
  listAdmins: () => call("listAdmins"),
  saveAdmin: (admin) => call("saveAdmin", { admin }),
  removeAdmin: (email) => call("removeAdmin", { email }),
  getPrivateInfo: () => call("getPrivateInfo"),
  savePrivateInfo: (data) => call("savePrivateInfo", { data }),
  calendarUrl: () => call("calendarUrl"),
};

// ------------------------------------------------------------------ demo
const KEY = "stugan-demo-v2";
function demoDb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignoreras */ }
  const t = new Date();
  const d = (n) => iso(addDays(t, n));
  const mk = (o) => ({
    id: crypto.randomUUID(), token: crypto.randomUUID(), guests: 2, phone: "", message: "",
    kind: "guest", status: "approved", admin_note: "", created_at: new Date().toISOString(), ...o,
  });
  const db = {
    bookings: [
      mk({ name: "Familjen Berg", email: "berg@exempel.se", start_date: d(5), end_date: d(9), guests: 4 }),
      mk({ name: "Anna Lindqvist", email: "anna@exempel.se", start_date: d(14), end_date: d(17), status: "pending",
           message: "Hej! Vi är två vuxna och en hund – går det bra?", phone: "070-111 22 33", guests: 3 }),
      mk({ name: "Egen vecka – Claes", email: "", start_date: d(24), end_date: d(31), kind: "owner", guests: 5 }),
      mk({ name: "Johan Ek", email: "johan@exempel.se", start_date: d(36), end_date: d(38), status: "pending" }),
    ],
    admins: [
      { email: "demo@exempel.se", name: "Demo Admin", phone: "070-000 00 00", created_at: new Date().toISOString() },
    ],
    private: {
      access: "Nyckeln hänger i nyckelskåpet till vänster om dörren. Kod: 1234 (demo)",
      wifi_name: "Stugan", wifi_password: "demo-losen",
      parking: "Parkera på grusplanen ovanför stugan.",
      other: "Tänk på att stänga grinden efter er.",
      winter: "Huvudkranen för vattnet sitter i pumprummet bakom bastun. Plogbilen kommer oftast vid 7 – parkera inte i vändplanen.",
      summer: "Nyckeln till båtlåset hänger på kroken i hallen.",
    },
    log: [
      { id: crypto.randomUUID(), created_at: new Date(Date.now() - 3 * 864e5).toISOString(), source: "guest", kind: "issue",
        author: "Familjen Holm", text: "Glödlampan i badrummet är trasig och diskmedlet är slut.", public: false, resolved_at: null },
      { id: crypto.randomUUID(), created_at: new Date(Date.now() - 6 * 864e5).toISOString(), source: "admin", kind: "issue",
        author: "demo@exempel.se", text: "Bastuaggregatet krånglar – använd vedeldade bastun tills vidare.", public: true, resolved_at: null },
      { id: crypto.randomUUID(), created_at: new Date(Date.now() - 4 * 864e5).toISOString(), source: "guest", kind: "checkout",
        author: "Familjen Holm", text: "Utcheckad enligt checklistan – inget att anmärka.", public: false, resolved_at: null },
      { id: crypto.randomUUID(), created_at: new Date(Date.now() - 20 * 864e5).toISOString(), source: "admin", kind: "cleaning",
        author: "demo@exempel.se", text: "Storstädat, bytt brandvarnarbatterier och fyllt på ved.", public: false, resolved_at: null },
    ],
    guestbook: [
      { id: crypto.randomUUID(), created_at: new Date(Date.now() - 4 * 864e5).toISOString(), name: "Familjen Holm",
        text: "Tack för en magisk vecka! Barnen fick sin första abborre och vi grillade varje kväll vid eldplatsen.", hidden: false },
      { id: crypto.randomUUID(), created_at: new Date(Date.now() - 40 * 864e5).toISOString(), name: "Lisa",
        text: "Så fridfullt. Bastu och dopp i sjön – bättre blir det inte.", hidden: false },
    ],
  };
  localStorage.setItem(KEY, JSON.stringify(db));
  return db;
}
const save = (db) => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignoreras */ } };
const overlaps = (a, b) => a.start_date < b.end_date && b.start_date < a.end_date;
const wait = () => new Promise((r) => setTimeout(r, 150));

const demo = {
  async getCalendar(from, to) {
    await wait();
    return demoDb().bookings
      .filter((b) => ["approved", "pending"].includes(b.status) && overlaps(b, { start_date: from, end_date: to }))
      .map((b) => ({ start_date: b.start_date, end_date: b.end_date, status: b.status === "approved" ? "busy" : "pending" }));
  },
  async requestBooking(b) {
    await wait();
    const db = demoDb();
    if (db.bookings.some((x) => x.status === "approved" && overlaps(x, b))) throw new Error("Datumen är tyvärr redan bokade");
    const nb = { ...b, id: crypto.randomUUID(), token: crypto.randomUUID(), status: "pending", kind: "guest",
                 admin_note: "", created_at: new Date().toISOString() };
    db.bookings.push(nb); save(db);
    return nb.token;
  },
  async getGuestBooking(token) {
    await wait();
    const db = demoDb();
    const b = db.bookings.find((x) => x.token === token);
    if (!b) return null;
    const approved = b.status === "approved";
    return { ...b, contacts: db.admins.filter((a) => a.phone).map(({ name, phone }) => ({ name, phone })),
             private: approved ? db.private : null,
             notices: approved ? db.log.filter((l) => l.public && !l.resolved_at).map(({ text, created_at }) => ({ text, created_at })) : null,
             checked_out: db.log.some((l) => l.booking_id === b.id && l.kind === "checkout") };
  },
  async guestPost(token, kind, text) {
    await wait();
    const db = demoDb();
    const b = db.bookings.find((x) => x.token === token);
    if (!b || b.status !== "approved") throw new Error("Det går bara att skriva här när bokningen är godkänd");
    text = (text ?? "").trim() || (kind === "checkout" ? "Utcheckad enligt checklistan – inget att anmärka." : "");
    if (!text) throw new Error("Skriv något först");
    const base = { id: crypto.randomUUID(), created_at: new Date().toISOString(), booking_id: b.id };
    if (kind === "guestbook") db.guestbook.unshift({ ...base, name: b.name.split(" ")[0], text, hidden: false });
    else db.log.unshift({ ...base, source: "guest", kind, author: b.name, text, public: false, resolved_at: null });
    save(db);
    return base.id;
  },
  async getGuestbook(limit = 20) {
    return demoDb().guestbook.filter((g) => !g.hidden).slice(0, limit).map(({ name, text, created_at }) => ({ name, text, created_at }));
  },
  async session() { return { user: { email: "demo@exempel.se" } }; },
  async requestCode() {},
  async verifyCode() {},
  async signOut() { alert("I demoläget går det inte att logga ut."); },
  async isAdmin() { return true; },
  async listBookings() { await wait(); return [...demoDb().bookings].sort((a, b) => b.start_date.localeCompare(a.start_date)); },
  async createBooking(b) {
    const db = demoDb();
    if (b.status === "approved" && db.bookings.some((x) => x.status === "approved" && overlaps(x, b)))
      throw new Error("Krockar med en annan godkänd bokning");
    const nb = { id: crypto.randomUUID(), token: crypto.randomUUID(), created_at: new Date().toISOString(), ...b };
    db.bookings.push(nb); save(db); return nb;
  },
  async updateBooking(id, patch) {
    const db = demoDb();
    const b = db.bookings.find((x) => x.id === id);
    const next = { ...b, ...patch };
    if (next.status === "approved" && db.bookings.some((x) => x.id !== id && x.status === "approved" && overlaps(x, next)))
      throw new Error("Krockar med en annan godkänd bokning");
    Object.assign(b, patch); save(db); return b;
  },
  async deleteBooking(id) { const db = demoDb(); db.bookings = db.bookings.filter((x) => x.id !== id); save(db); },
  async notifyDecision() { /* inget mejl i demoläge */ },
  async sendReminder(id) { await this.updateBooking(id, { reminder_sent_at: new Date().toISOString() }); },
  async listLog() { return demoDb().log; },
  async addLog(e) {
    const db = demoDb();
    const n = { id: crypto.randomUUID(), created_at: new Date().toISOString(), resolved_at: null, public: false, ...e };
    db.log.unshift(n); save(db); return n;
  },
  async updateLog(id, patch) { const db = demoDb(); Object.assign(db.log.find((x) => x.id === id), patch); save(db); },
  async deleteLog(id) { const db = demoDb(); db.log = db.log.filter((x) => x.id !== id); save(db); },
  async listGuestbookAll() { return demoDb().guestbook; },
  async updateGuestbook(id, patch) { const db = demoDb(); Object.assign(db.guestbook.find((x) => x.id === id), patch); save(db); },
  async deleteGuestbook(id) { const db = demoDb(); db.guestbook = db.guestbook.filter((x) => x.id !== id); save(db); },
  async listAdmins() { return demoDb().admins; },
  async saveAdmin(a) {
    const db = demoDb();
    const i = db.admins.findIndex((x) => x.email === a.email);
    if (i >= 0) db.admins[i] = { ...db.admins[i], ...a }; else db.admins.push({ ...a, created_at: new Date().toISOString() });
    save(db); return a;
  },
  async removeAdmin(email) {
    const db = demoDb();
    if (db.admins.length <= 1) throw new Error("Det måste finnas minst en admin kvar");
    db.admins = db.admins.filter((x) => x.email !== email); save(db);
  },
  async getPrivateInfo() { return demoDb().private; },
  async calendarUrl() { return "(kalenderlänken visas när backenden är kopplad)"; },
  async savePrivateInfo(data) { const db = demoDb(); db.private = data; save(db); },
};

export const api = DEMO ? demo : real;
export { DEMO };

export function friendlyError(e) {
  return String(e?.message ?? e);
}
