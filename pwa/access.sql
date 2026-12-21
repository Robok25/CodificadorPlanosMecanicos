alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('admin','engineer','consultant'));
drop policy drawing_read on public.drawings;
create policy drawing_read on public.drawings for select to authenticated
 using (private.is_admin() or (private.is_approved() and owner_id=auth.uid()));
drop policy view_read on public.drawing_views;
create policy view_read on public.drawing_views for select to authenticated
 using (private.is_admin() or (private.is_approved() and exists(select 1 from public.drawings d where d.id=drawing_id and d.owner_id=auth.uid())));
drop policy library_read on public.view_library;
create policy library_read on public.view_library for select to authenticated using(private.is_admin());
