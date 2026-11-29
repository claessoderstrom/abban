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
const KEY = "stugan-demo-v1";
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
    },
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
    return { ...b, contacts: db.admins.filter((a) => a.phone).map(({ name, phone }) => ({ name, phone })),
             private: b.status === "approved" ? db.private : null };
  },
  async session() { return { user: { email: "demo@exempel.se" } }; },
  async onAuth() {},
  async signIn() {},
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
