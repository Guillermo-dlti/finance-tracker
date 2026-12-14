-- Expense categories never share a color, so the budget bar and the charts can
-- tell them apart. Every expense category moves to a 16-color palette (the
-- same as src/lib/palette.ts). Per user, the closest (category, color) pair of
-- all is assigned first, then the next closest, and so on; closeness is OKLab
-- distance with half weight on lightness, so a category keeps its hue rather
-- than its lightness. Incomes keep their colors.

-- ---------------------------------------------------------------------------
-- Helpers for this migration only (pg_temp: they disappear with the session)
-- ---------------------------------------------------------------------------

create function pg_temp.palette() returns text[]
language sql immutable as $$
  select array[
    '#257de0', '#ed990e', '#843f0f', '#ed7de5', '#139948', '#74289f', '#45c1d4', '#ab6595',
    '#86c42d', '#a27825', '#306324', '#1a588f', '#935fdc', '#a22783', '#9196e2', '#544dc8'
  ]
$$;

-- sRGB hex → OKLab.
create function pg_temp.oklab(p_hex text) returns float8[]
language plpgsql immutable as $$
declare
  c float8[] := '{}';
  v float8;
  l float8; m float8; s float8;
begin
  for i in 0..2 loop
    v := ('x' || substr(p_hex, 2 + i * 2, 2))::bit(8)::int / 255.0;
    c := c || (case when v <= 0.04045 then v / 12.92 else power((v + 0.055) / 1.055, 2.4) end);
  end loop;
  l := cbrt(0.4122214708 * c[1] + 0.5363137641 * c[2] + 0.0514459929 * c[3]);
  m := cbrt(0.2119034982 * c[1] + 0.6806995451 * c[2] + 0.1073969566 * c[3]);
  s := cbrt(0.0883024619 * c[1] + 0.2817188376 * c[2] + 0.6299787005 * c[3]);
  return array[
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ];
end;
$$;

create function pg_temp.distance(p_a text, p_b text) returns float8
language sql immutable as $$
  select sqrt(power(0.5 * (a[1] - b[1]), 2) + power(a[2] - b[2], 2) + power(a[3] - b[3], 2))
  from (select pg_temp.oklab(p_a) as a, pg_temp.oklab(p_b) as b) x
$$;

-- ---------------------------------------------------------------------------
-- Recolor: per user, active categories first, then archived ones while colors
-- are left (archived ones keep their color when the palette runs out: the
-- unique index below only covers active categories).
-- ---------------------------------------------------------------------------

create temp table recolor_pending (id uuid primary key, user_id uuid, archived boolean, color text);

insert into recolor_pending
select id, user_id, archived, lower(color) from public.categories where kind = 'expense';

create temp table recolor_used (user_id uuid, color text, primary key (user_id, color));

do $$
declare
  v_archived boolean;
  v_pick record;
begin
  foreach v_archived in array array[false, true]
  loop
    loop
      -- The closest remaining (category, free color) pair of any user.
      select r.id, r.user_id, p.color into v_pick
      from recolor_pending r
      cross join unnest(pg_temp.palette()) as p(color)
      where r.archived = v_archived
        and not exists (select 1 from recolor_used u where u.user_id = r.user_id and u.color = p.color)
      order by pg_temp.distance(r.color, p.color), r.id
      limit 1;

      exit when not found;

      update public.categories set color = v_pick.color where id = v_pick.id and color <> v_pick.color;
      insert into recolor_used values (v_pick.user_id, v_pick.color);
      delete from recolor_pending where id = v_pick.id;
    end loop;

    if not v_archived and exists (select 1 from recolor_pending where not archived) then
      raise exception 'a user has more than 16 active expense categories';
    end if;
  end loop;
end;
$$;

drop table recolor_pending, recolor_used;

-- ---------------------------------------------------------------------------
-- Active expense categories of a user never share a color
-- ---------------------------------------------------------------------------

create unique index categories_expense_color_key on public.categories (user_id, lower(color))
  where kind = 'expense' and not archived;

-- ---------------------------------------------------------------------------
-- Default categories with distinct palette colors
-- ---------------------------------------------------------------------------

create or replace function public.create_default_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, kind, name, icon, color, sort_order, is_refund)
  values
    (p_user_id, 'expense', 'Comida',          '🍽️', '#ed990e', 10, false),
    (p_user_id, 'expense', 'Súper',           '🛒', '#139948', 20, false),
    (p_user_id, 'expense', 'Transporte',      '🚌', '#257de0', 30, false),
    (p_user_id, 'expense', 'Gasolina',        '⛽', '#45c1d4', 40, false),
    (p_user_id, 'expense', 'Casa',            '🏠', '#74289f', 50, false),
    (p_user_id, 'expense', 'Servicios',       '💡', '#a27825', 60, false),
    (p_user_id, 'expense', 'Salud',           '🩺', '#ed7de5', 70, false),
    (p_user_id, 'expense', 'Ropa',            '👕', '#a22783', 80, false),
    (p_user_id, 'expense', 'Entretenimiento', '🎬', '#935fdc', 90, false),
    (p_user_id, 'expense', 'Suscripciones',   '📺', '#544dc8', 100, false),
    (p_user_id, 'expense', 'Educación',       '📚', '#306324', 110, false),
    (p_user_id, 'expense', 'Regalos',         '🎁', '#ab6595', 120, false),
    (p_user_id, 'expense', 'Otros',           '📦', '#843f0f', 130, false),
    (p_user_id, 'income',  'Sueldo',          '💼', '#15803d', 10, false),
    (p_user_id, 'income',  'Reembolso',       '↩️', '#0284c7', 20, true),
    (p_user_id, 'income',  'Intereses',       '📈', '#0f766e', 30, false),
    (p_user_id, 'income',  'Otros ingresos',  '💰', '#65a30d', 40, false)
  on conflict (user_id, kind, name) do nothing;
end;
$$;

revoke execute on function public.create_default_categories(uuid) from public, anon, authenticated;
