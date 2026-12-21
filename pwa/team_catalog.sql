-- Aplicar después de access.sql. El catálogo de personas es independiente de los proyectos.
create table public.team_members (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(trim(name)) between 1 and 150),
 profile_id uuid unique references public.profiles(id)
);
alter table public.team_members enable row level security;
revoke all on public.team_members from anon, authenticated;
grant select,insert,update,delete on public.team_members to authenticated;
create policy team_read on public.team_members for select to authenticated using(private.is_approved());
create policy team_admin on public.team_members for all to authenticated using(private.is_admin()) with check(private.is_admin());

insert into public.team_members(name)
select distinct trim(n) from (
 select responsible as n from public.projects
 union all select assignee from public.drawings
) s where nullif(trim(n),'') is not null on conflict(name) do nothing;
update public.projects set responsible='' where responsible<>'';

-- Vincular una cuenta aprobada permite editar sus planos existentes sin cuenta vinculada.
create function private.sync_team_member() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.profile_id is not null and not exists(select 1 from public.profiles where id=new.profile_id and approved) then
  raise exception 'La cuenta debe estar aprobada';
 end if;
 if tg_op='UPDATE' then
  if old.profile_id is distinct from new.profile_id then
   update public.drawings set owner_id=new.profile_id
   where assignee=old.name and (owner_id is null or owner_id=old.profile_id);
  end if;
  if old.name is distinct from new.name then
   update public.drawings set assignee=new.name where assignee=old.name;
  end if;
 else
  if new.profile_id is not null then
   update public.drawings set owner_id=new.profile_id where assignee=new.name and owner_id is null;
  end if;
 end if;
 return new;
end $$;
revoke all on function private.sync_team_member() from public;
create trigger team_member_sync after insert or update on public.team_members for each row execute function private.sync_team_member();

create or replace function public.save_drawing(p jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid(); admin boolean := private.is_admin();
 old public.drawings; prev public.drawings; result uuid; owner uuid; label text;
begin
 if uid is null or not private.is_approved() then raise exception 'Acceso pendiente'; end if;
 if p_id is not null then
   select * into old from public.drawings where id=p_id for update;
   if not found then raise exception 'Plano inexistente'; end if;
   if not admin and old.owner_id is distinct from uid then raise exception 'Sin permiso'; end if;
   owner:=old.owner_id; label:=old.assignee;
 else
   owner:=uid;
   if admin and nullif(p->>'owner_id','') is not null then
     owner:=(p->>'owner_id')::uuid;
     if not exists(select 1 from public.profiles where id=owner and approved) then raise exception 'Responsable inválido'; end if;
   end if;
   select coalesce((select name from public.team_members where profile_id=owner),name) into label from public.profiles where id=owner;
 end if;
 if p_id is not null and admin and p ? 'owner_id' and nullif(p->>'owner_id','') is not null then
   owner:=(p->>'owner_id')::uuid;
   if not exists(select 1 from public.profiles where id=owner and approved) then raise exception 'Responsable inválido'; end if;
   select name into label from public.profiles where id=owner;
 end if;
 if admin and p ? 'assignee' then
   if nullif(trim(p->>'assignee'),'') is null then
     owner:=null; label:='';
   else
     select profile_id,name into owner,label from public.team_members where name=trim(p->>'assignee');
     if not found then raise exception 'Persona no encontrada en el catálogo'; end if;
     if owner is not null and not exists(select 1 from public.profiles where id=owner and approved) then
       raise exception 'La cuenta vinculada no está aprobada';
     end if;
   end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended((p->>'project_code')||'|'||(p->>'doc_type')||'|'||(p->>'part_key'),0));
 if p_id is null then
   select * into prev from public.drawings where project_code=p->>'project_code' and doc_type=p->>'doc_type' and part_key=p->>'part_key' and current for update;
   if found then
     if not admin and prev.owner_id is distinct from uid then raise exception 'El plano vigente pertenece a otro usuario'; end if;
     update public.drawings set current=false where id=prev.id;
   end if;
   insert into public.drawings(project_code,assembly_id,doc_type,part_key,description,stage,revision,revision_date,status_date,created_date,owner_id,assignee,priority)
   values(p->>'project_code',nullif(p->>'assembly_id','')::uuid,p->>'doc_type',trim(p->>'part_key'),p->>'description',p->>'stage',p->>'revision',
    nullif(p->>'revision_date','')::date,nullif(p->>'status_date','')::date,current_date,owner,coalesce(label,''),case when admin and p->>'priority' in ('Normal','Alta','Urgente') then p->>'priority' else 'Normal' end)
   returning id into result;
 else
   if not admin and (old.project_code<>p->>'project_code' or old.doc_type<>p->>'doc_type' or old.part_key<>p->>'part_key') then raise exception 'La identidad del plano no se puede cambiar'; end if;
   update public.drawings set project_code=p->>'project_code',assembly_id=nullif(p->>'assembly_id','')::uuid,
    doc_type=p->>'doc_type',part_key=trim(p->>'part_key'),description=p->>'description',stage=p->>'stage',revision=p->>'revision',
    revision_date=nullif(p->>'revision_date','')::date,status_date=nullif(p->>'status_date','')::date,owner_id=owner,assignee=coalesce(label,''),priority=case when admin and p->>'priority' in ('Normal','Alta','Urgente') then p->>'priority' else old.priority end
   where id=p_id returning id into result;
 end if;
 return result;
end $$;
