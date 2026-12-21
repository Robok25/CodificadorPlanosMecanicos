-- Aplicar después de team_catalog.sql. Los correos provienen de Auth y son de solo lectura.
create function private.admin_user_emails() returns table(id uuid,email text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Sin permiso'; end if;
 return query select p.id, u.email::text from public.profiles p join auth.users u on u.id=p.id;
end $$;
revoke all on function private.admin_user_emails() from public,anon;
grant execute on function private.admin_user_emails() to authenticated;
create function public.admin_user_emails() returns table(id uuid,email text)
language sql stable security invoker set search_path='' as $$
 select * from private.admin_user_emails()
$$;
revoke all on function public.admin_user_emails() from public,anon;
grant execute on function public.admin_user_emails() to authenticated;

-- Vistas queda temporalmente deshabilitada para las cuentas de la aplicación.
-- Los datos permanecen en sus tablas.
revoke all on public.drawing_views, public.view_library from anon, authenticated;
