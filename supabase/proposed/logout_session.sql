-- APPLIED to the live database on 24 December 2026. Safe to run again.
--
-- Problem: logging out only cleared the browser. The session token stayed valid on the
-- server until it expired (30 days for users, 24 hours for admins).
--
-- Fix: the website calls this function on logout and the token stops working at once.
-- It only ends the session whose phone number and token are both given, so nobody can
-- log out another person. The answer is the same whether or not a session was found.
--
-- Impact: adds one function. No rows change until someone logs out.
--
-- Undo: drop function if exists public.logout_session(text, text);

create or replace function public.logout_session(p_phone text, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.users
  set session_token = null,
      session_expires_at = null
  where phone = regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
    and session_token = trim(coalesce(p_session_token, ''))
    and trim(coalesce(p_session_token, '')) <> '';

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.logout_session(text, text) from public;
grant execute on function public.logout_session(text, text) to anon, authenticated;
