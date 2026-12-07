/* =========================================
   NEAARA — SUPABASE CONNECTION
   -----------------------------------------
   THIS IS THE ONLY PLACE THAT KNOWS WHICH
   SUPABASE PROJECT NEAARA TALKS TO.
   Every community file reads the client from
   window.cmaSupabase (the name is kept from
   the original code on purpose — it is an
   internal identifier, never shown to users).
   -----------------------------------------
   SWITCHED TO THE NEW PROJECT 2026-12-07:
   tables/RPCs/buckets created on
   kwsermotidmkdhpnesoc (SQL run in dashboard,
   all sections OK, RLS on 22/22 tables).
   NEVER paste the secret / service-role
   key anywhere in this app.
   -----------------------------------------
   CURRENT VALUES point at the NEW project
   (kwsermotidmkdhpnesoc) — Neaara's own
   separate data, no CMA data.
========================================= */

(function () {
  "use strict";

  // SUPABASE PROJECT URL (Neaara's own new project)
  var NEAARA_SUPABASE_URL =
    "https://kwsermotidmkdhpnesoc.supabase.co";

  // SUPABASE PUBLISHABLE KEY (public key — safe to ship in the app)
  var NEAARA_SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_e-QRC-OnIUJktvqhWYus5g_pQN1ynb9";

  // CHECK SUPABASE LIBRARY
  if (
    !window.supabase ||
    typeof window.supabase.createClient !== "function"
  ) {
    console.error(
      "Supabase library not loaded. Check the CDN script."
    );
    window.cmaSupabase = null;
    return;
  }

  // CHECK PUBLISHABLE KEY
  if (
    !NEAARA_SUPABASE_PUBLISHABLE_KEY ||
    !NEAARA_SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_")
  ) {
    console.error(
      "Invalid Supabase Publishable Key."
    );
    window.cmaSupabase = null;
    return;
  }

  // CREATE SUPABASE CLIENT
  try {
    // Login session phone/browser e save thake (localStorage) ebong token
    // auto-refresh hoy, tai user Logout press na kora porjonto login-e thake.
    window.cmaSupabase = window.supabase.createClient(
      NEAARA_SUPABASE_URL,
      NEAARA_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );

    console.log(
      "Neaara Supabase client initialized successfully."
    );

  } catch (error) {
    window.cmaSupabase = null;

    console.error(
      "Supabase connection setup failed:",
      error
    );
  }

})();
