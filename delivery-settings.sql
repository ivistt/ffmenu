-- Run in the Supabase SQL editor. The Worker accesses this table using its server-side service role.
create table if not exists public.delivery_page_settings (
  id integer primary key check (id = 1),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object')
);

alter table public.delivery_page_settings enable row level security;
revoke all on table public.delivery_page_settings from public, anon, authenticated;
grant select, insert, update on table public.delivery_page_settings to service_role;

insert into public.delivery_page_settings (id, settings) values (1, '{}'::jsonb)
on conflict (id) do nothing;
