-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.miis (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  mii text not null check (mii ~ '^[0-9a-f]{148}$'),  -- the code from the Mii Editor's "Mii URL"
  updated_at timestamptz not null default now()
);

alter table public.miis enable row level security;

-- Everyone can see everyone's Mii.
create policy "miis are public"
  on public.miis for select
  using (true);

-- Each visitor (anonymous sign-in) can only create and edit their own row.
create policy "insert own mii"
  on public.miis for insert to authenticated
  with check (auth.uid() = id);

create policy "update own mii"
  on public.miis for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Push changes to open pages instantly.
alter publication supabase_realtime add table public.miis;

-- Short bio shown on each Mii's profile card (max 80 characters).
-- Safe to run again if you already created the table before bios existed.
alter table public.miis add column if not exists bio text not null default '' check (char_length(bio) <= 80);
