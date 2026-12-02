// ---------------------------------------------------------------
//  Koppling till Supabase. Värdena hittar du i Supabase:
//  Project Settings → API → "Project URL" och "anon / publishable key".
//  Båda är gjorda för att ligga publikt – säkerheten sköts av
//  Row Level Security i databasen (se supabase/schema.sql).
//
//  Lämnas de tomma körs sajten i DEMOLÄGE med påhittad data som
//  bara sparas i din egen webbläsare.
// ---------------------------------------------------------------
export const SUPABASE_URL = "https://ygxwyviakrmvzzomamqt.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_5TXnSexSX8hSvB9PA0QnBg_5JXbpPKV";

export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
