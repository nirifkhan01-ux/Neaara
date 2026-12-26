-- =====================================================
-- Neaara fix: get_email_for_username anon grant sorano
-- Tarikh: 2026-12-26
--
-- ⚠️ EITA EKONI CHALABA NA. Age ei 3 ta step sesh koro:
--   1. Notun code deploy hok (login ekhon /api/login diye hoy,
--      browser RPC call kore na).
--   2. Vercel -> Settings -> Environment Variables-e
--      SUPABASE_SERVICE_ROLE_KEY set koro (Supabase dashboard ->
--      Settings -> API theke service_role key; shudhu Vercel env-e,
--      kokhono repo/chat/frontend-e na). Tarpor redeploy.
--   3. Username diye login test kore dekho chole kina.
-- Tarpor Supabase SQL Editor-e ei file chalao. Tokhon theke
-- login chara keu username diye email ber korte parbe na,
-- ar server-side login service role diye cholte thakbe.
--
-- Jodi service role key set na korei chalao, username-login
-- bhenge jabe (email diye login tokhono cholbe).
-- =====================================================

revoke execute on function public.get_email_for_username(text)
  from anon, authenticated, public;

-- Verify: anon/authenticated grant thaka uchit na.
-- select grantee, privilege_type
-- from information_schema.routine_privileges
-- where routine_schema = 'public'
--   and routine_name = 'get_email_for_username';
