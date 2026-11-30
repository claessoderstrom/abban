// Supabase Edge Function: iCal-flöde med alla bokningar för admins.
// Prenumerera i Google/Apple/Outlook-kalendern på:
//   https://<projekt>.supabase.co/functions/v1/calendar?key=<CALENDAR_KEY>
//
// Hemlighet: CALENDAR_KEY (lång slumpsträng). Deploy: supabase functions deploy calendar --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const KEY = Deno.env.get("CALENDAR_KEY") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

const d = (s: string) => s.replaceAll("-", "");
const txt = (s: unknown) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c);
const fold = (line: string) => line.match(/.{1,73}/g)!.join("\r\n ");
const KIND: Record<string, string> = { guest: "Gäst", owner: "Egen vecka", blocked: "Spärrat" };

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (!KEY || url.searchParams.get("key") !== KEY) return new Response("Forbidden", { status: 403 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const from = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
  const { data, error } = await db.from("bookings").select("*")
    .in("status", ["approved", "pending"]).gte("end_date", from).order("start_date");
  if (error) return new Response(error.message, { status: 500 });

  const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Stugan i Abborrberg//Bokningar//SV",
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Stugan i Abborrberg",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const b of data ?? []) {
    const pending = b.status === "pending";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@stugan-abborrberg`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${d(b.start_date)}`,
      `DTEND;VALUE=DATE:${d(b.end_date)}`,
      fold(`SUMMARY:${pending ? "❓ " : ""}${txt(b.name)} (${KIND[b.kind] ?? b.kind}${pending ? ", väntar" : ""})`),
      fold(`DESCRIPTION:${txt(`${b.guests} gäster\n${b.email ?? ""} ${b.phone ?? ""}\n${b.message ?? ""}\n${SITE_URL}/admin.html`)}`),
      `STATUS:${pending ? "TENTATIVE" : "CONFIRMED"}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "max-age=300" },
  });
});
