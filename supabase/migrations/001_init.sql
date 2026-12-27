-- Mom's Menu MVP: Initial Schema, RLS Policies, and Private Storage
-- Run this in Supabase SQL Editor.

-- 1. Family Profiles (one per authenticated user)
create table if not exists public.family_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  consent_accepted_at timestamptz,
  members jsonb not null default '[]'::jsonb,
  dietary_preferences jsonb not null default '{"diet_type":"vegetarian","regional_cuisine":"Pan-Indian"}'::jsonb,
  allergies text[] not null default '{}',
  restrictions text not null default '',
  wellness_goal text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Uploaded Documents (metadata + user-editable extracted text)
create table if not exists public.uploaded_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  doc_type text not null check (doc_type in ('medical_report', 'grocery_list', 'other')),
  file_name text not null,
  file_path text not null,
  mime_type text not null,
  extracted_summary text not null default '',
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Meal Plans (Daily / Weekly structured Indian menu cards)
create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_type text not null check (plan_type in ('daily', 'weekly')),
  meals jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 4. Chat Messages (Conversational AI Health Assistant history)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  meal_cards jsonb,
  created_at timestamptz not null default now()
);

-- 5. Wellness Logs (Phase 2: daily water, activity, meals, optional weight)
create table if not exists public.wellness_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null default current_date,
  water_glasses integer not null default 0 check (water_glasses >= 0),
  activity_minutes integer not null default 0 check (activity_minutes >= 0),
  meals_followed jsonb not null default '[]'::jsonb,
  weight_kg numeric(5,2) check (weight_kg is null or weight_kg > 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

-- Indexes for fast per-user queries
create index if not exists idx_uploaded_documents_user on public.uploaded_documents(user_id, created_at desc);
create index if not exists idx_meal_plans_user on public.meal_plans(user_id, created_at desc);
create index if not exists idx_chat_messages_user on public.chat_messages(user_id, created_at asc);
create index if not exists idx_wellness_logs_user_date on public.wellness_logs(user_id, log_date desc);

-- Enable Row-Level Security on all tables
alter table public.family_profiles enable row level security;
alter table public.uploaded_documents enable row level security;
alter table public.meal_plans enable row level security;
alter table public.chat_messages enable row level security;
alter table public.wellness_logs enable row level security;

-- Strict user-scoped RLS policies
create policy "Users manage own family profile"
  on public.family_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own documents"
  on public.uploaded_documents for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own meal plans"
  on public.meal_plans for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own chat messages"
  on public.chat_messages for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own wellness logs"
  on public.wellness_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Private Storage Bucket for medical reports & grocery images
insert into storage.buckets (id, name, public)
values ('health-docs', 'health-docs', false)
on conflict (id) do nothing;

-- Storage RLS: files must be stored under `<user_id>/<filename>`
create policy "Users upload own health docs"
  on storage.objects for insert
  with check (
    bucket_id = 'health-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users read own health docs"
  on storage.objects for select
  using (
    bucket_id = 'health-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users delete own health docs"
  on storage.objects for delete
  using (
    bucket_id = 'health-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Helper function to delete all database records for the current user.
-- Call Supabase Storage `.remove(...)` from the client/edge function for files first.
create or replace function public.delete_all_user_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.chat_messages where user_id = auth.uid();
  delete from public.meal_plans where user_id = auth.uid();
  delete from public.wellness_logs where user_id = auth.uid();
  delete from public.uploaded_documents where user_id = auth.uid();
  delete from public.family_profiles where user_id = auth.uid();
end;
$$;
