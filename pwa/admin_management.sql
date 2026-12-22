-- Ejecutar después de user_directory.sql.
-- Las cuentas eliminadas dejan sus planos sin cuenta vinculada y conservan su nombre histórico.
alter table public.drawings drop constraint drawings_owner_id_fkey;
alter table public.drawings add constraint drawings_owner_id_fkey foreign key(owner_id) references public.profiles(id) on delete set null;
alter table public.team_members drop constraint team_members_profile_id_fkey;
alter table public.team_members add constraint team_members_profile_id_fkey foreign key(profile_id) references public.profiles(id) on delete set null;

create function private.protect_last_admin() returns trigger language plpgsql security definer set search_path='' as $$
declare removing boolean;
begin
 if old.role='admin' and old.approved then
  if tg_op='DELETE' then removing:=true;
  else removing:=new.role<>'admin' or not new.approved; end if;
  if removing then
   perform pg_advisory_xact_lock(810243671);
   if not exists(select 1 from public.profiles where id<>old.id and role='admin' and approved) then
    raise exception 'Debe existir al menos un administrador aprobado';
   end if;
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function private.protect_last_admin() from public;
create trigger protect_last_admin before update or delete on public.profiles for each row execute function private.protect_last_admin();

create function private.remove_project(p_code text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Sin permiso'; end if;
 perform 1 from public.projects where code=p_code for update;
 if not found then raise exception 'Proyecto inexistente'; end if;
 delete from public.drawings where project_code=p_code;
 delete from public.assemblies where project_code=p_code;
 delete from public.projects where code=p_code;
end $$;
create function private.remove_assembly(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Sin permiso'; end if;
 perform 1 from public.assemblies where id=p_id for update;
 if not found then raise exception 'Equipo inexistente'; end if;
 update public.drawings set assembly_id=null where assembly_id=p_id;
 delete from public.assemblies where id=p_id;
end $$;
revoke all on function private.remove_project(text),private.remove_assembly(uuid) from public,anon;
grant execute on function private.remove_project(text),private.remove_assembly(uuid) to authenticated;
create function public.remove_project(p_code text) returns void language sql security invoker set search_path='' as $$
 select private.remove_project(p_code)
$$;
create function public.remove_assembly(p_id uuid) returns void language sql security invoker set search_path='' as $$
 select private.remove_assembly(p_id)
$$;
revoke all on function public.remove_project(text),public.remove_assembly(uuid) from public,anon;
grant execute on function public.remove_project(text),public.remove_assembly(uuid) to authenticated;
