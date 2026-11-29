// ---------------------------------------------------------------
//  Koppling till Supabase. Värdena hittar du i Supabase:
//  Project Settings → API → "Project URL" och "anon / publishable key".
//  Båda är gjorda för att ligga publikt – säkerheten sköts av
//  Row Level Security i databasen (se supabase/schema.sql).
//
//  Lämnas de tomma körs sajten i DEMOLÄGE med påhittad data som
//  bara sparas i din egen webbläsare.
// ---------------------------------------------------------------
export const SUPABASE_URL = "";
export const SUPABASE_ANON_KEY = "";

export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
