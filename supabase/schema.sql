-- Run this in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.pairs (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint different_users check (user_b is null or user_a <> user_b)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  status text not null default 'available' check (status in ('available','busy')),
  pair_id uuid unique references public.pairs(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.pair_invites (
  code text primary key,
  creator_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz
);

create table if not exists public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null default 'web',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.pairs enable row level security;
alter table public.pair_invites enable row level security;
alter table public.device_tokens enable row level security;

-- SECURITY DEFINER helper avoids recursive profile RLS when checking the current pair.
create or replace function public.my_pair_id()
returns uuid language sql stable security definer set search_path = public as $$
  select pair_id from public.profiles where id = auth.uid()
$$;

create policy "read own or paired profile" on public.profiles for select to authenticated
using (id = auth.uid() or (pair_id is not null and pair_id = public.my_pair_id()));
create policy "insert own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "read own pair" on public.pairs for select to authenticated
using (user_a = auth.uid() or user_b = auth.uid());
create policy "manage own device tokens" on public.device_tokens for all to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.create_pair_invite()
returns text language plpgsql security definer set search_path = public as $$
declare
  code_value text;
  current_pair uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    insert into public.profiles(id, email) select id, email from auth.users where id = auth.uid();
  end if;
  select pair_id into current_pair from public.profiles where id = auth.uid();
  if current_pair is not null then raise exception 'You are already paired.'; end if;
  code_value := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into public.pair_invites(code, creator_id) values (code_value, auth.uid());
  return code_value;
end; $$;

create or replace function public.join_pair_with_code(invite_code text)
returns void language plpgsql security definer set search_path = public as $$
declare inv public.pair_invites%rowtype; new_pair uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    insert into public.profiles(id, email) select id, email from auth.users where id = auth.uid();
  end if;
  if (select pair_id from public.profiles where id = auth.uid()) is not null then raise exception 'You are already paired.'; end if;
  select * into inv from public.pair_invites where code = upper(invite_code) for update;
  if not found or inv.used_at is not null or inv.expires_at < now() then raise exception 'Code is invalid, expired, or already used.'; end if;
  if inv.creator_id = auth.uid() then raise exception 'You cannot pair with your own code.'; end if;
  if (select pair_id from public.profiles where id = inv.creator_id) is not null then raise exception 'The person who created this code is already paired.'; end if;
  insert into public.pairs(user_a, user_b) values (inv.creator_id, auth.uid()) returning id into new_pair;
  update public.profiles set pair_id = new_pair where id in (inv.creator_id, auth.uid());
  update public.pair_invites set used_at = now() where code = inv.code;
end; $$;

grant execute on function public.create_pair_invite() to authenticated;
grant execute on function public.join_pair_with_code(text) to authenticated;

-- Enable Realtime for profile status changes in Supabase Dashboard if it is not already enabled.
alter publication supabase_realtime add table public.profiles;
