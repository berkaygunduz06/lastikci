-- All SECURITY DEFINER RPCs are server-only. Prevent direct REST execution
-- with public keys and pin the search path against object-shadowing attacks.
do $$
declare
  function_signature regprocedure;
begin
  for function_signature in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef = true
  loop
    execute format(
      'alter function %s set search_path = public, pg_temp',
      function_signature
    );
    execute format(
      'revoke all on function %s from public, anon, authenticated',
      function_signature
    );
    execute format(
      'grant execute on function %s to service_role',
      function_signature
    );
  end loop;
end;
$$;
