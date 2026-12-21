-- Codificador de planos mecánicos. Ejecutar una sola vez en un proyecto vacío.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null default '',
 role text not null default 'engineer' check (role in ('admin','engineer')),
 approved boolean not null default false
);
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and approved and role='admin')
$$;
create function private.is_approved() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and approved)
$$;
revoke all on function private.is_admin(), private.is_approved() from public;
grant execute on function private.is_admin(), private.is_approved() to authenticated;
create function private.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.email,''));
 return new;
end $$;
revoke all on function private.new_profile() from public;
create trigger create_profile after insert on auth.users for each row execute function private.new_profile();

create table public.projects (
 code text primary key check (length(trim(code)) between 1 and 60),
 client text not null, title text not null, description text not null default '',
 start_date date, due_date date, responsible text not null default '',
 status text not null default 'A' check(status in ('A','B','C'))
);
create table public.assemblies (
 id uuid primary key default gen_random_uuid(),
 project_code text not null references public.projects(code),
 name text not null, target integer check(target>=0),
 unique(project_code,name), unique(id,project_code)
);
create table public.drawings (
 id uuid primary key default gen_random_uuid(),
 project_code text not null references public.projects(code),
 assembly_id uuid,
 doc_type text not null check(doc_type in ('PM','EM','PD','LM')),
 part_key text not null check(length(trim(part_key)) between 1 and 100),
 description text not null,
 stage text not null check(stage in ('A','B','C')),
 revision text not null default '01',
 revision_date date, status_date date, created_date date,
 owner_id uuid references public.profiles(id), assignee text not null default '',
 created_at timestamptz not null default now(),
 code text generated always as (project_code || '-' || doc_type || '-' || part_key || '-' || stage || '-' || revision) stored,
 current boolean not null default true,
 foreign key(assembly_id,project_code) references public.assemblies(id,project_code),
 unique(code)
);
create unique index one_current_drawing on public.drawings(project_code,doc_type,part_key) where current;
create index drawing_project_idx on public.drawings(project_code);
create index drawing_owner_idx on public.drawings(owner_id);
create table public.drawing_views (
 id uuid primary key default gen_random_uuid(),
 drawing_id uuid not null references public.drawings(id) on delete cascade,
 sheet text not null, content text not null, scale text not null default '',
 revision text not null default '', view_date date, drawn_by text not null default '', reviewed_by text not null default '',
 unique(drawing_id,sheet)
);
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.assemblies enable row level security;
alter table public.drawings enable row level security;
alter table public.drawing_views enable row level security;
revoke all on public.profiles, public.projects, public.assemblies, public.drawings, public.drawing_views from anon, authenticated;
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.projects, public.assemblies, public.drawing_views to authenticated;
grant select on public.drawings to authenticated;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or private.is_approved());
create policy profile_admin on public.profiles for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy project_read on public.projects for select to authenticated using(private.is_approved());
create policy project_admin on public.projects for all to authenticated using(private.is_admin()) with check(private.is_admin());
create policy assembly_read on public.assemblies for select to authenticated using(private.is_approved());
create policy assembly_admin on public.assemblies for all to authenticated using(private.is_admin()) with check(private.is_admin());
create policy drawing_read on public.drawings for select to authenticated using(private.is_approved());
create policy view_read on public.drawing_views for select to authenticated using(private.is_approved());
create policy view_write on public.drawing_views for all to authenticated
 using(private.is_admin() or (private.is_approved() and exists(select 1 from public.drawings d where d.id=drawing_id and d.owner_id=auth.uid())))
 with check(private.is_admin() or (private.is_approved() and exists(select 1 from public.drawings d where d.id=drawing_id and d.owner_id=auth.uid())));

-- Escrituras de planos centralizadas para conservar la versión anterior.
create function public.save_drawing(p jsonb, p_id uuid default null) returns uuid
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
   select name into label from public.profiles where id=owner;
 end if;
 if p_id is not null and admin and p ? 'owner_id' and nullif(p->>'owner_id','') is not null then
   owner:=(p->>'owner_id')::uuid;
   if not exists(select 1 from public.profiles where id=owner and approved) then raise exception 'Responsable inválido'; end if;
   select name into label from public.profiles where id=owner;
 end if;
 perform pg_advisory_xact_lock(hashtextextended((p->>'project_code')||'|'||(p->>'doc_type')||'|'||(p->>'part_key'),0));
 if p_id is null then
   select * into prev from public.drawings where project_code=p->>'project_code' and doc_type=p->>'doc_type' and part_key=p->>'part_key' and current for update;
   if found then
     if not admin and prev.owner_id is distinct from uid then raise exception 'El plano vigente pertenece a otro usuario'; end if;
     update public.drawings set current=false where id=prev.id;
   end if;
   insert into public.drawings(project_code,assembly_id,doc_type,part_key,description,stage,revision,revision_date,status_date,created_date,owner_id,assignee)
   values(p->>'project_code',nullif(p->>'assembly_id','')::uuid,p->>'doc_type',trim(p->>'part_key'),p->>'description',p->>'stage',p->>'revision',
    nullif(p->>'revision_date','')::date,nullif(p->>'status_date','')::date,current_date,owner,coalesce(label,''))
   returning id into result;
 else
   if not admin and (old.project_code<>p->>'project_code' or old.doc_type<>p->>'doc_type' or old.part_key<>p->>'part_key') then raise exception 'La identidad del plano no se puede cambiar'; end if;
   update public.drawings set project_code=p->>'project_code',assembly_id=nullif(p->>'assembly_id','')::uuid,
    doc_type=p->>'doc_type',part_key=trim(p->>'part_key'),description=p->>'description',stage=p->>'stage',revision=p->>'revision',
    revision_date=nullif(p->>'revision_date','')::date,status_date=nullif(p->>'status_date','')::date,owner_id=owner,assignee=coalesce(label,'')
   where id=p_id returning id into result;
 end if;
 return result;
end $$;
revoke all on function public.save_drawing(jsonb,uuid) from public,anon;
grant execute on function public.save_drawing(jsonb,uuid) to authenticated;
create function public.delete_drawing(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_admin() then raise exception 'Sin permiso'; end if;
 delete from public.drawings where id=p_id;
end $$;
revoke all on function public.delete_drawing(uuid) from public,anon;
grant execute on function public.delete_drawing(uuid) to authenticated;
