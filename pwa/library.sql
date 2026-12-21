create table public.view_library (
 id uuid primary key default gen_random_uuid(), source text not null default '',
 sheet text not null, content text not null, scale text not null default '',
 revision text not null default '', view_date date, drawn_by text not null default '', reviewed_by text not null default ''
);
alter table public.view_library enable row level security;
revoke all on public.view_library from anon,authenticated;
grant select,insert,update,delete on public.view_library to authenticated;
create policy library_read on public.view_library for select to authenticated using(private.is_approved());
create policy library_admin on public.view_library for all to authenticated using(private.is_admin()) with check(private.is_admin());
