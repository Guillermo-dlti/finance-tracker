-- Categories for expenses and incomes, plus default categories per user.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  kind text not null,
  icon text not null default '📦',
  color text not null default '#6b7280',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint categories_id_user_id_key unique (id, user_id),
  constraint categories_user_kind_name_key unique (user_id, kind, name),
  constraint categories_name_length check (char_length(btrim(name)) between 1 and 40),
  constraint categories_kind_check check (kind in ('expense', 'income')),
  constraint categories_icon_length check (char_length(icon) between 1 and 16),
  constraint categories_color_format check (color ~ '^#[0-9a-fA-F]{6}$')
);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

alter table public.categories enable row level security;

create policy categories_select_own on public.categories
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy categories_insert_own on public.categories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy categories_update_own on public.categories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy categories_delete_own on public.categories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.categories from anon;
grant select, insert, update, delete on public.categories to authenticated;

-- Default categories. Idempotent: existing names are left untouched.
create or replace function public.create_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, kind, name, icon, color, sort_order)
  values
    (p_user_id, 'expense', 'Comida',          '🍽️', '#ea580c', 10),
    (p_user_id, 'expense', 'Súper',           '🛒', '#16a34a', 20),
    (p_user_id, 'expense', 'Transporte',      '🚌', '#2563eb', 30),
    (p_user_id, 'expense', 'Gasolina',        '⛽', '#0891b2', 40),
    (p_user_id, 'expense', 'Casa',            '🏠', '#9333ea', 50),
    (p_user_id, 'expense', 'Servicios',       '💡', '#ca8a04', 60),
    (p_user_id, 'expense', 'Salud',           '🩺', '#dc2626', 70),
    (p_user_id, 'expense', 'Ropa',            '👕', '#db2777', 80),
    (p_user_id, 'expense', 'Entretenimiento', '🎬', '#7c3aed', 90),
    (p_user_id, 'expense', 'Suscripciones',   '📺', '#4f46e5', 100),
    (p_user_id, 'expense', 'Educación',       '📚', '#0d9488', 110),
    (p_user_id, 'expense', 'Regalos',         '🎁', '#e11d48', 120),
    (p_user_id, 'expense', 'Otros',           '📦', '#6b7280', 130),
    (p_user_id, 'income',  'Sueldo',          '💼', '#15803d', 10),
    (p_user_id, 'income',  'Reembolso',       '↩️', '#0284c7', 20),
    (p_user_id, 'income',  'Intereses',       '📈', '#0f766e', 30),
    (p_user_id, 'income',  'Otros ingresos',  '💰', '#65a30d', 40)
  on conflict (user_id, kind, name) do nothing;
end;
$$;

-- Give every new user the default categories.
create or replace function public.handle_new_user_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_default_categories(new.id);
  return new;
end;
$$;

create trigger on_auth_user_created_categories
  after insert on auth.users
  for each row execute function public.handle_new_user_categories();

-- These run only from the trigger / this migration, never from the API.
revoke execute on function public.create_default_categories(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user_categories() from public, anon, authenticated;

-- Backfill users that already exist.
select public.create_default_categories(u.id)
from auth.users u
where not exists (select 1 from public.categories c where c.user_id = u.id);
