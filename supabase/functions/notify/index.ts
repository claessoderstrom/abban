// Supabase Edge Function: skickar e-post via Resend.
//
//  { type: "new_request", token }   – anropas av sajten direkt efter en bokningsförfrågan.
//                                     Mejlar gästen (kvitto) och alla admins (ny förfrågan).
//  { type: "decision", booking_id } – anropas av en inloggad admin efter godkänn/avslå/avboka.
//                                     Mejlar gästen; vid godkännande med QR-kod + personlig länk.
//  { type: "guest_post", token, id } – gästen har felanmält/checkat ut → mejl till alla admins.
//  { type: "reminder", booking_id }  – admin skickar påminnelse manuellt.
//  { type: "reminders" }             – dagligt cron-jobb (header x-cron-secret), påminner alla
//                                     gäster som anländer i morgon. Se supabase/cron.sql.
//
// Hemligheter (supabase secrets set ...): RESEND_API_KEY, MAIL_FROM, SITE_URL, CRON_SECRET
// Valfritt: WINTER_MONTHS="11,12,1,2,3,4" (ska matcha SEASONS i assets/js/content.js)
// Deploy:  supabase functions deploy notify --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import QRCode from "npm:qrcode@1.5.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const MAIL_FROM = Deno.env.get("MAIL_FROM") ?? "Stugan i Abborrberg <onboarding@resend.dev>";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const WINTER = (Deno.env.get("WINTER_MONTHS") ?? "11,12,1,2,3,4").split(",").map(Number);
const CHECK_IN = Deno.env.get("CHECK_IN") ?? "15:00";
const CABIN = "Stugan i Abborrberg";
const ADDRESS = "Kroksjöstrand 111";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const fmt = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

const nights = (a: string, b: string) =>
  Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 86400000);

type Booking = {
  id: string; token: string; name: string; email: string | null; phone: string | null;
  start_date: string; end_date: string; guests: number; message: string | null;
  status: string; kind: string; admin_note: string | null; created_at: string; notified_at: string | null;
  reminder_sent_at: string | null; created_by: string | null; whole_cabin: boolean;
};

// Dagens datum i Sverige (YYYY-MM-DD), oberoende av serverns tidszon.
const swedishToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
const plusDays = (d: string, n: number) => {
  const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10);
};
const isWinter = (d: string) => WINTER.includes(Number(d.slice(5, 7)));
const nl = (s: unknown) => esc(s).replace(/\n/g, "<br>");

function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f1e7;font-family:Georgia,'Times New Roman',serif;color:#22302a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1e7;padding:24px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border-radius:14px;overflow:hidden;border:1px solid #e7dcc6">
      <tr><td style="background:#2f4a3a;color:#f6e7c8;padding:22px 28px;font-size:13px;letter-spacing:2px;text-transform:uppercase">${CABIN}</td></tr>
      <tr><td style="padding:28px">
        <h1 style="margin:0 0 16px;font-size:24px;font-weight:normal;color:#2f4a3a">${title}</h1>
        <div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#33413a">${body}</div>
      </td></tr>
      <tr><td style="padding:16px 28px;background:#f3ead8;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#7a6f5c">${CABIN} · ${ADDRESS}</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

function summary(b: Booking) {
  const n = nights(b.start_date, b.end_date);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:12px 0 20px;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:6px 0;color:#7a6f5c;width:40%">Incheckning</td><td style="padding:6px 0"><b>${fmt(b.start_date)}</b></td></tr>
    <tr><td style="padding:6px 0;color:#7a6f5c">Utcheckning</td><td style="padding:6px 0"><b>${fmt(b.end_date)}</b></td></tr>
    <tr><td style="padding:6px 0;color:#7a6f5c">Antal nätter</td><td style="padding:6px 0">${n}</td></tr>
    <tr><td style="padding:6px 0;color:#7a6f5c">Antal gäster</td><td style="padding:6px 0">${b.guests}</td></tr>
  </table>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${href}" style="display:inline-block;background:#d9542b;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">${label}</a></p>`;

async function send(to: string | string[], subject: string, html: string, attachments?: unknown[]) {
  if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY saknas");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: MAIL_FROM, to, subject, html, attachments }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status} ${await res.text()}`);
}

// Bekräftelsemejl med QR-kod till den personliga stugguiden.
async function sendApproved(b: Booking, note = "") {
  const guestUrl = `${SITE_URL}/gast.html?t=${b.token}`;
  const first = esc(b.name.split(" ")[0]);
  const png = await QRCode.toBuffer(guestUrl, { width: 360, margin: 1, color: { dark: "#22302a", light: "#ffffff" } });
  const b64 = btoa(String.fromCharCode(...new Uint8Array(png)));
  await send(b.email!, `Bokning bekräftad – ${CABIN} ${b.start_date}`, layout(
    `Välkommen, ${first}!`,
    `<p>Din bokning är <b>godkänd</b>. Vi ser fram emot att ni får njuta av stugan.</p>
     ${summary(b)}${note}
     <p>På din personliga sida hittar du allt du behöver: vägbeskrivning, hur du kommer in, hur allt i stugan fungerar,
        tips på utflykter i närområdet och en checklista inför hemresan.</p>
     ${button(guestUrl, "Öppna min stugguide")}
     <p style="text-align:center;margin:8px 0 4px"><img src="cid:qrkod" width="180" height="180" alt="QR-kod till din stugguide" style="border-radius:8px"></p>
     <p style="text-align:center;font-size:12px;color:#7a6f5c">Skanna QR-koden med mobilen – spara gärna mejlet till resan.</p>`,
  ), [{ filename: "stugguide-qr.png", content: b64, content_id: "qrkod" }]);
}

async function callerIsAdmin(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const userDb = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const { data } = await userDb.rpc("is_admin");
  return !!data;
}

// deno-lint-ignore no-explicit-any
async function sendReminder(db: any, b: Booking) {
  const { data: pi } = await db.from("private_info").select("data").eq("id", 1).single();
  const p = (pi?.data ?? {}) as Record<string, string>;
  const winter = isWinter(b.start_date);
  const seasonal = winter ? p.winter : p.summer;
  const { data: notices } = await db.from("cabin_log").select("text").eq("public", true).is("resolved_at", null);
  const guestUrl = `${SITE_URL}/gast.html?t=${b.token}`;
  const row = (k: string, v?: string) => v ? `<p style="margin:0 0 12px"><span style="color:#7a6f5c;font-size:12px;text-transform:uppercase;letter-spacing:1px">${k}</span><br>${nl(v)}</p>` : "";

  await send(b.email!, `I morgon är det dags! – ${CABIN}`, layout(
    `Snart dags, ${esc(b.name.split(" ")[0])}!`,
    `<p>Välkommen till stugan i morgon, <b>${fmt(b.start_date)}</b>. Incheckning från kl. ${CHECK_IN}.</p>
     <div style="background:#eef3ef;border:1px solid #cfdcd3;border-radius:10px;padding:16px 18px;margin:16px 0">
       ${row("Så kommer du in", p.access)}
       ${row("Wifi", p.wifi_name ? `${p.wifi_name}${p.wifi_password ? ` – lösenord: ${p.wifi_password}` : ""}` : "")}
       ${row("Parkering", p.parking)}
       ${row(winter ? "Vintertips" : "Sommartips", seasonal)}
     </div>
     ${notices?.length ? `<p><b>Bra att veta just nu:</b></p><ul>${notices.map((n: { text: string }) => `<li>${nl(n.text)}</li>`).join("")}</ul>` : ""}
     <p>Allt annat – vägbeskrivning, hur stugan fungerar${winter ? " vintertid" : ""}, väder och utflyktstips – finns i din stugguide:</p>
     ${button(guestUrl, "Öppna min stugguide")}
     <p style="font-size:12px;color:#7a6f5c">Informationen är personlig – dela den inte vidare.</p>`,
  ));
  await db.from("bookings").update({ reminder_sent_at: new Date().toISOString() }).eq("id", b.id);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const { type, token, booking_id } = body;
    const db = createClient(SUPABASE_URL, SERVICE_KEY);

    // ---------------------------------------------------------------- ny förfrågan
    if (type === "new_request") {
      const { data: b } = await db.from("bookings").select("*").eq("token", token).maybeSingle<Booking>();
      // Bara färska, ej tidigare aviserade förfrågningar – skyddar mot spam via funktionen.
      // Pending = gästens förfrågan. Approved + created_by = inloggad admin som bokade själv.
      const byAdmin = b?.status === "approved" && !!b?.created_by;
      if (!b || (b.status !== "pending" && !byAdmin) || b.notified_at ||
          Date.now() - new Date(b.created_at).getTime() > 15 * 60 * 1000) {
        return json({ ok: false, reason: "ignored" });
      }
      await db.from("bookings").update({ notified_at: new Date().toISOString() }).eq("id", b.id);

      const guestUrl = `${SITE_URL}/gast.html?t=${b.token}`;
      const { data: admins } = await db.from("admins").select("email");
      const adminEmails = (admins ?? []).map((a: { email: string }) => a.email);

      if (byAdmin) {
        const jobs: Promise<unknown>[] = [];
        if (b.email) jobs.push(sendApproved(b));
        const others = adminEmails.filter((e) => e.toLowerCase() !== (b.created_by ?? "").toLowerCase());
        if (others.length) {
          jobs.push(send(others, `${b.name} har bokat stugan ${b.start_date}`, layout(
            "Ny egen bokning",
            `<p><b>${esc(b.name)}</b> har bokat in sig${b.whole_cabin ? " (hela stugan)" : ` på ${b.guests} platser`}. Bokningen är godkänd direkt eftersom den gjordes av en admin.</p>
             ${summary(b)}${button(`${SITE_URL}/admin.html#calendar`, "Visa i kalendern")}`,
          )));
        }
        await Promise.all(jobs);
        return json({ ok: true });
      }

      const jobs: Promise<unknown>[] = [];
      if (b.email) {
        jobs.push(send(b.email, `Vi har tagit emot din förfrågan – ${CABIN}`, layout(
          `Tack ${esc(b.name.split(" ")[0])}!`,
          `<p>Vi har tagit emot din bokningsförfrågan. Någon av oss ägare tittar på den så snart vi kan och du får ett nytt mejl när den är godkänd.</p>
           ${summary(b)}
           <p>Under tiden kan du följa din bokning och läsa om stugan här:</p>
           ${button(guestUrl, "Min bokning")}`,
        )));
      }
      if (adminEmails.length) {
        jobs.push(send(adminEmails, `Ny bokningsförfrågan: ${b.name} ${b.start_date}`, layout(
          "Ny bokningsförfrågan",
          `<p><b>${esc(b.name)}</b> vill boka stugan.</p>
           ${summary(b)}
           <p>E-post: ${esc(b.email)}<br>Telefon: ${esc(b.phone ?? "–")}</p>
           ${b.message ? `<p style="background:#f3ead8;padding:12px 14px;border-radius:8px">${esc(b.message)}</p>` : ""}
           ${button(`${SITE_URL}/admin.html`, "Granska i admin")}`,
        )));
      }
      await Promise.all(jobs);
      return json({ ok: true });
    }

    // ---------------------------------------------------------------- beslut av admin
    if (type === "decision") {
      if (!(await callerIsAdmin(req))) return json({ error: "Endast admins" }, 403);

      const { data: b } = await db.from("bookings").select("*").eq("id", booking_id).maybeSingle<Booking>();
      if (!b) return json({ error: "Bokningen finns inte" }, 404);
      if (!b.email) return json({ ok: false, reason: "no email" });

      const guestUrl = `${SITE_URL}/gast.html?t=${b.token}`;
      const first = esc(b.name.split(" ")[0]);
      const note = b.admin_note
        ? `<p style="background:#f3ead8;padding:12px 14px;border-radius:8px"><i>${esc(b.admin_note)}</i></p>` : "";

      if (b.status === "approved") {
        await sendApproved(b, note);
      } else if (b.status === "rejected") {
        await send(b.email, `Angående din förfrågan – ${CABIN}`, layout(
          `Hej ${first}`,
          `<p>Tyvärr kan vi inte ta emot din bokning för de här datumen.</p>${summary(b)}${note}
           <p>Välkommen att skicka en ny förfrågan för andra datum!</p>${button(`${SITE_URL}/#boka`, "Se lediga datum")}`,
        ));
      } else if (b.status === "cancelled") {
        await send(b.email, `Bokning avbokad – ${CABIN}`, layout(
          `Hej ${first}`,
          `<p>Din bokning har avbokats.</p>${summary(b)}${note}`,
        ));
      } else {
        return json({ ok: false, reason: "status" });
      }
      return json({ ok: true });
    }

    // ---------------------------------------------------------------- gäst: felanmälan / utcheckning
    if (type === "guest_post") {
      const { data: b } = await db.from("bookings").select("*").eq("token", token).maybeSingle<Booking>();
      if (!b) return json({ ok: false });
      const { data: entry } = await db.from("cabin_log").select("*").eq("id", body.id).eq("booking_id", b.id).maybeSingle();
      if (!entry || entry.notified_at || Date.now() - new Date(entry.created_at).getTime() > 10 * 60 * 1000) {
        return json({ ok: false, reason: "ignored" });
      }
      await db.from("cabin_log").update({ notified_at: new Date().toISOString() }).eq("id", entry.id);
      const { data: admins } = await db.from("admins").select("email");
      const to = (admins ?? []).map((a: { email: string }) => a.email);
      if (!to.length) return json({ ok: true });
      const issue = entry.kind === "issue";
      await send(to, issue ? `Felanmälan från ${b.name}` : `${b.name} har checkat ut`, layout(
        issue ? "Ny felanmälan" : "Utcheckning",
        `<p><b>${esc(b.name)}</b> (${esc(b.start_date)} – ${esc(b.end_date)}) skriver:</p>
         <p style="background:#f3ead8;padding:12px 14px;border-radius:8px">${nl(entry.text)}</p>
         ${button(`${SITE_URL}/admin.html#log`, "Öppna stugloggen")}`,
      ));
      return json({ ok: true });
    }

    // ---------------------------------------------------------------- påminnelse (manuell)
    if (type === "reminder") {
      if (!(await callerIsAdmin(req))) return json({ error: "Endast admins" }, 403);
      const { data: b } = await db.from("bookings").select("*").eq("id", booking_id).maybeSingle<Booking>();
      if (!b || !b.email || b.status !== "approved") return json({ error: "Bokningen saknar e-post eller är inte godkänd" }, 400);
      await sendReminder(db, b);
      return json({ ok: true });
    }

    // ---------------------------------------------------------------- påminnelser (cron)
    if (type === "reminders") {
      if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) return json({ error: "Forbidden" }, 403);
      const tomorrow = plusDays(swedishToday(), 1);
      const { data: list } = await db.from("bookings").select("*")
        .eq("status", "approved").eq("kind", "guest").eq("start_date", tomorrow)
        .is("reminder_sent_at", null).not("email", "is", null);
      let sent = 0;
      for (const b of (list ?? []) as Booking[]) {
        try { await sendReminder(db, b); sent++; } catch (e) { console.error(b.id, e); }
      }
      return json({ ok: true, sent });
    }

    return json({ error: "Okänd typ" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
