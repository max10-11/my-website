create table if not exists public.couple_space_items (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  item_type text not null check (item_type in ('note', 'wish', 'plan')),
  item_key text not null,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (room_id, item_type, item_key)
);

create index if not exists couple_space_items_room_type_idx
  on public.couple_space_items (room_id, item_type, updated_at desc);

alter table public.couple_space_items enable row level security;

drop policy if exists "room link can read shared items" on public.couple_space_items;
create policy "room link can read shared items"
  on public.couple_space_items
  for select
  to anon
  using (length(room_id) between 3 and 80);

drop policy if exists "room link can insert shared items" on public.couple_space_items;
create policy "room link can insert shared items"
  on public.couple_space_items
  for insert
  to anon
  with check (length(room_id) between 3 and 80);

drop policy if exists "room link can update shared items" on public.couple_space_items;
create policy "room link can update shared items"
  on public.couple_space_items
  for update
  to anon
  using (length(room_id) between 3 and 80)
  with check (length(room_id) between 3 and 80);

drop policy if exists "room link can delete shared items" on public.couple_space_items;
create policy "room link can delete shared items"
  on public.couple_space_items
  for delete
  to anon
  using (length(room_id) between 3 and 80);
