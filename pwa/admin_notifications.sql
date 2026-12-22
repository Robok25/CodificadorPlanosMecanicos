-- Notificaciones privadas para cada administrador aprobado.
create table public.admin_notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('access_request','drawing_created','assignment_changed')),
 title text not null,
 body text not null default '',
 target_id text not null,
 created_at timestamptz not null default now(),
 read_at timestamptz,
 resolved_at timestamptz
);
create index admin_notifications_recipient_idx on public.admin_notifications(recipient_id,created_at desc);
create unique index admin_notifications_access_unique on public.admin_notifications(recipient_id,target_id) where kind='access_request';
alter table public.admin_notifications enable row level security;
revoke all on public.admin_notifications from anon,authenticated;
grant select,update(read_at) on public.admin_notifications to authenticated;
create policy notification_read on public.admin_notifications for select to authenticated
 using ((select private.is_admin()) and recipient_id=(select auth.uid()));
create policy notification_mark on public.admin_notifications for update to authenticated
 using ((select private.is_admin()) and recipient_id=(select auth.uid()))
 with check ((select private.is_admin()) and recipient_id=(select auth.uid()));

create function private.notify_administrators(p_kind text,p_title text,p_body text,p_target text,p_actor uuid)
returns void language sql security definer set search_path='' as $$
 insert into public.admin_notifications(recipient_id,kind,title,body,target_id)
 select id,p_kind,p_title,p_body,p_target from public.profiles
 where role='admin' and approved and id is distinct from p_actor
 on conflict do nothing
$$;
revoke all on function private.notify_administrators(text,text,text,text,uuid) from public,anon,authenticated;

create function private.notify_profile_access() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if not new.approved then
   perform private.notify_administrators('access_request','Solicitud de acceso',coalesce(nullif(new.name,''),'Nuevo usuario'),new.id::text,new.id);
  end if;
 elsif tg_op='UPDATE' then
  if new.approved and not old.approved then
   update public.admin_notifications set resolved_at=coalesce(resolved_at,now())
   where kind='access_request' and target_id=new.id::text;
  end if;
 elsif tg_op='DELETE' then
  update public.admin_notifications set resolved_at=coalesce(resolved_at,now())
  where kind='access_request' and target_id=old.id::text;
 end if;
 return null;
end $$;
revoke all on function private.notify_profile_access() from public,anon,authenticated;
create trigger notify_profile_access after insert or update of approved or delete on public.profiles
 for each row execute function private.notify_profile_access();

create function private.notify_drawing_activity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.current then return null; end if;
 if tg_op='INSERT' then
  perform private.notify_administrators('drawing_created','Nuevo plano',new.code,new.id::text,auth.uid());
 elsif tg_op='UPDATE' and (new.assignee is distinct from old.assignee or new.owner_id is distinct from old.owner_id) then
  perform private.notify_administrators('assignment_changed','Asignación modificada',
   new.code||' · '||coalesce(nullif(new.assignee,''),'Sin asignar'),new.id::text,auth.uid());
 end if;
 return null;
end $$;
revoke all on function private.notify_drawing_activity() from public,anon,authenticated;
create trigger notify_drawing_activity after insert or update of assignee,owner_id on public.drawings
 for each row execute function private.notify_drawing_activity();

-- Incluir solicitudes que ya estaban pendientes al activar la campana.
insert into public.admin_notifications(recipient_id,kind,title,body,target_id)
select a.id,'access_request','Solicitud de acceso',coalesce(nullif(p.name,''),'Nuevo usuario'),p.id::text
from public.profiles a cross join public.profiles p
where a.role='admin' and a.approved and not p.approved and a.id<>p.id
on conflict do nothing;
