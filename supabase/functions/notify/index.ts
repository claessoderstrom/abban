// Supabase Edge Function: skickar e-post via Resend.
//
//  { type: "new_request", token }   – anropas av sajten direkt efter en bokningsförfrågan.
//                                     Mejlar gästen (kvitto) och alla admins (ny förfrågan).
//  { type: "decision", booking_id } – anropas av en inloggad admin efter godkänn/avslå/avboka.
//                                     Mejlar gästen; vid godkännande med QR-kod + personlig länk.
//
// Hemligheter (supabase secrets set ...): RESEND_API_KEY, MAIL_FROM, SITE_URL
// Deploy:  supabase functions deploy notify --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import QRCode from "npm:qrcode@1.5.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const MAIL_FROM = Deno.env.get("MAIL_FROM") ?? "Stugan i Aborrberg <onboarding@resend.dev>";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const CABIN = "Stugan i Aborrberg";
const ADDRESS = "Kroksjöstrand 111";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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
};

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { type, token, booking_id } = await req.json();
    const db = createClient(SUPABASE_URL, SERVICE_KEY);

    // ---------------------------------------------------------------- ny förfrågan
    if (type === "new_request") {
      const { data: b } = await db.from("bookings").select("*").eq("token", token).maybeSingle<Booking>();
      // Bara färska, ej tidigare aviserade förfrågningar – skyddar mot spam via funktionen.
      if (!b || b.status !== "pending" || b.notified_at ||
          Date.now() - new Date(b.created_at).getTime() > 15 * 60 * 1000) {
        return json({ ok: false, reason: "ignored" });
      }
      await db.from("bookings").update({ notified_at: new Date().toISOString() }).eq("id", b.id);

      const guestUrl = `${SITE_URL}/gast.html?t=${b.token}`;
      const { data: admins } = await db.from("admins").select("email");
      const adminEmails = (admins ?? []).map((a: { email: string }) => a.email);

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
      const authHeader = req.headers.get("Authorization") ?? "";
      const userDb = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
      const { data: isAdmin } = await userDb.rpc("is_admin");
      if (!isAdmin) return json({ error: "Endast admins" }, 403);

      const { data: b } = await db.from("bookings").select("*").eq("id", booking_id).maybeSingle<Booking>();
      if (!b) return json({ error: "Bokningen finns inte" }, 404);
      if (!b.email) return json({ ok: false, reason: "no email" });

      const guestUrl = `${SITE_URL}/gast.html?t=${b.token}`;
      const first = esc(b.name.split(" ")[0]);
      const note = b.admin_note
        ? `<p style="background:#f3ead8;padding:12px 14px;border-radius:8px"><i>${esc(b.admin_note)}</i></p>` : "";

      if (b.status === "approved") {
        const png = await QRCode.toBuffer(guestUrl, { width: 360, margin: 1, color: { dark: "#22302a", light: "#ffffff" } });
        const b64 = btoa(String.fromCharCode(...new Uint8Array(png)));
        await send(b.email, `Bokning bekräftad – ${CABIN} ${b.start_date}`, layout(
          `Välkommen, ${first}!`,
          `<p>Din bokning är <b>godkänd</b>. Vi ser fram emot att ni får njuta av stugan.</p>
           ${summary(b)}${note}
           <p>På din personliga sida hittar du allt du behöver: vägbeskrivning, hur du kommer in, hur allt i stugan fungerar,
              tips på utflykter i närområdet och en checklista inför hemresan.</p>
           ${button(guestUrl, "Öppna min stugguide")}
           <p style="text-align:center;margin:8px 0 4px"><img src="cid:qrkod" width="180" height="180" alt="QR-kod till din stugguide" style="border-radius:8px"></p>
           <p style="text-align:center;font-size:12px;color:#7a6f5c">Skanna QR-koden med mobilen – spara gärna mejlet till resan.</p>`,
        ), [{ filename: "stugguide-qr.png", content: b64, content_id: "qrkod" }]);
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

    return json({ error: "Okänd typ" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
