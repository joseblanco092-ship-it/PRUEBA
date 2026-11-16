-- EJECUTAR EN SUPABASE > SQL EDITOR
create extension if not exists pgcrypto;

create table if not exists public.technical_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  report_code text not null,
  service text,
  equipment text not null,
  brand text,
  model text,
  serial text,
  national_asset text,
  failures text,
  work_done text,
  status text,
  recommendations text,
  report_text text,
  photos text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists technical_reports_user_created_idx
on public.technical_reports(user_id, created_at desc);

alter table public.technical_reports enable row level security;

drop policy if exists "Users read own reports" on public.technical_reports;
create policy "Users read own reports" on public.technical_reports
for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users insert own reports" on public.technical_reports;
create policy "Users insert own reports" on public.technical_reports
for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users update own reports" on public.technical_reports;
create policy "Users update own reports" on public.technical_reports
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users delete own reports" on public.technical_reports;
create policy "Users delete own reports" on public.technical_reports
for delete to authenticated using (auth.uid() = user_id);

-- Bucket privado para fotos (no usar bucket público).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Users access own report photos" on storage.objects;
create policy "Users access own report photos" on storage.objects
for all to authenticated
using (bucket_id = 'report-photos' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = auth.uid()::text);
