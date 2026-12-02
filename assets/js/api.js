// All dataåtkomst samlad här. Med Supabase-konfiguration används riktig
// databas; annars ett demoläge som sparar i webbläsarens localStorage.
import { SUPABASE_URL, SUPABASE_ANON_KEY, DEMO } from "./config.js";
import { iso, addDays, loadScript } from "./common.js";

let sb = null;
async function client() {
  if (!sb) {
    await loadScript(new URL("../vendor/supabase.js", import.meta.url).href);
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
  }
  return sb;
}
const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// ------------------------------------------------------------------ real
const real = {
  async getCalendar(from, to) {
    return check(await (await client()).rpc("get_calendar", { p_from: from, p_to: to }));
  },
  async requestBooking(b) {
    const token = check(await (await client()).rpc("request_booking", {
      p_start: b.start_date, p_end: b.end_date, p_name: b.name, p_email: b.email,
      p_phone: b.phone, p_guests: b.guests, p_message: b.message,
    }));
    // E-post skickas i bakgrunden – en mejlmiss ska inte stoppa bokningen.
    (await client()).functions.invoke("notify", { body: { type: "new_request", token } }).catch(console.warn);
    return token;
  },
  async getGuestBooking(token) {
    return check(await (await client()).rpc("get_guest_booking", { p_token: token }));
  },
  async guestPost(token, kind, text) {
    const id = check(await (await client()).rpc("guest_post", { p_token: token, p_kind: kind, p_text: text }));
    if (kind !== "guestbook") {
      (await client()).functions.invoke("notify", { body: { type: "guest_post", token, id } }).catch(console.warn);
    }
    return id;
  },
  async getGuestbook(limit = 20) {
    return check(await (await client()).rpc("get_guestbook", { p_limit: limit }));
  },

  // ---- auth
  async session() { return (await (await client()).auth.getSession()).data.session; },
  async onAuth(cb) { (await client()).auth.onAuthStateChange((_e, s) => cb(s)); },
  async signIn(email) {
    const redirect = location.origin + location.pathname;
    check(await (await client()).auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } }));
  },
  async signOut() { await (await client()).auth.signOut(); },
  async isAdmin() { return !!check(await (await client()).rpc("is_admin")); },

  // ---- admin
  async listBookings() {
    return check(await (await client()).from("bookings").select("*").order("start_date", { ascending: false }));
  },
  async createBooking(b) {
    return check(await (await client()).from("bookings").insert(b).select().single());
  },
  async updateBooking(id, patch) {
    return check(await (await client()).from("bookings").update(patch).eq("id", id).select().single());
  },
  async deleteBooking(id) { check(await (await client()).from("bookings").delete().eq("id", id)); },
  async notifyDecision(id) {
    const { error } = await (await client()).functions.invoke("notify", { body: { type: "decision", booking_id: id } });
    if (error) throw new Error("Kunde inte skicka e-post: " + error.message);
  },
  async sendReminder(id) {
    const { error } = await (await client()).functions.invoke("notify", { body: { type: "reminder", booking_id: id } });
    if (error) throw new Error("Kunde inte skicka påminnelsen: " + error.message);
  },
  async listLog() {
    return check(await (await client()).from("cabin_log").select("*").order("created_at", { ascending: false }).limit(300));
  },
  async addLog(e) { return check(await (await client()).from("cabin_log").insert(e).select().single()); },
  async updateLog(id, patch) { return check(await (await client()).from("cabin_log").update(patch).eq("id", id).select().single()); },
  async deleteLog(id) { check(await (await client()).from("cabin_log").delete().eq("id", id)); },
  async listGuestbookAll() {
    return check(await (await client()).from("guestbook").select("*").order("created_at", { ascending: false }));
  },
  async updateGuestbook(id, patch) { check(await (await client()).from("guestbook").update(patch).eq("id", id)); },
  async deleteGuestbook(id) { check(await (await client()).from("guestbook").delete().eq("id", id)); },
  async listAdmins() { return check(await (await client()).from("admins").select("*").order("created_at")); },
  async saveAdmin(a) { return check(await (await client()).from("admins").upsert(a).select().single()); },
  async removeAdmin(email) { check(await (await client()).from("admins").delete().eq("email", email)); },
  async getPrivateInfo() {
    return check(await (await client()).from("private_info").select("data").eq("id", 1).single()).data;
  },
  async savePrivateInfo(data, by) {
    check(await (await client()).from("private_info")
      .update({ data, updated_by: by, updated_at: new Date().toISOString() }).eq("id", 1));
  },
};

// ------------------------------------------------------------------ demo
const KEY = "stugan-demo-v3";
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
      mk({ name: "Egen vecka – Claes", email: "", start_date: d(24), end_date: d(31), kind: "owner", guests: 5, whole_cabin: true }),
      mk({ name: "Familjen Lund", email: "lund@exempel.se", start_date: d(44), end_date: d(51), guests: 4 }),
      mk({ name: "Kalle (delar med Lund)", email: "", start_date: d(46), end_date: d(49), kind: "owner", guests: 2 }),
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
// Samma regel som databasen: platser per natt får inte överstiga kapaciteten.
const CAP = 6;
const bedsOf = (b) => (b.kind === "blocked" || b.whole_cabin ? CAP : Math.min(Math.max(Number(b.guests) || 1, 1), CAP));
function fits(db, b) {
  const others = db.bookings.filter((x) => x.id !== b.id && x.status === "approved" && overlaps(x, b));
  for (let t = new Date(b.start_date + "T12:00"); iso(t) < b.end_date; t = addDays(t, 1)) {
    const day = iso(t);
    if (others.filter((x) => x.start_date <= day && day < x.end_date).reduce((n, x) => n + bedsOf(x), 0) + bedsOf(b) > CAP) return false;
  }
  return true;
}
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
             checked_out: db.log.some((l) => l.booking_id === b.id && l.kind === "checkout"),
             shared: approved && db.bookings.some((x) => x.id !== b.id && x.status === "approved" && overlaps(x, b)) };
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
  async onAuth() {},
  async signIn() {},
  async signOut() { alert("I demoläget går det inte att logga ut."); },
  async isAdmin() { return true; },
  async listBookings() { await wait(); return [...demoDb().bookings].sort((a, b) => b.start_date.localeCompare(a.start_date)); },
  async createBooking(b) {
    const db = demoDb();
    if (b.status === "approved" && !fits(db, b)) throw new Error("Platserna räcker inte de nätterna");
    const nb = { id: crypto.randomUUID(), token: crypto.randomUUID(), created_at: new Date().toISOString(), ...b };
    db.bookings.push(nb); save(db); return nb;
  },
  async updateBooking(id, patch) {
    const db = demoDb();
    const b = db.bookings.find((x) => x.id === id);
    const next = { ...b, ...patch };
    if (next.status === "approved" && !fits(db, next)) throw new Error("Platserna räcker inte de nätterna");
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
  async savePrivateInfo(data) { const db = demoDb(); db.private = data; save(db); },
};

export const api = DEMO ? demo : real;
export { DEMO };

// Supabase-fel som rör överlappning görs begripliga.
export function friendlyError(e) {
  const m = String(e?.message ?? e);
  if (m.includes("bookings_no_overlap")) return "Krockar med en annan godkänd bokning under samma datum.";
  if (m.includes("bookings_dates_ok")) return "Utcheckning måste vara efter incheckning.";
  return m;
}
