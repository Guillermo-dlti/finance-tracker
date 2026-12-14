-- Active expense categories of a user never share a color.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(8);

-- Invented users. A trigger gives them the default categories.
insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a401', 'authenticated', 'authenticated', 'pgtap-colors@example.invalid'),
  ('00000000-0000-4000-8000-00000000a402', 'authenticated', 'authenticated', 'pgtap-colors2@example.invalid');

select is(
  (select count(distinct lower(color)) from public.categories
   where user_id = '00000000-0000-4000-8000-00000000a401' and kind = 'expense'),
  (select count(*) from public.categories
   where user_id = '00000000-0000-4000-8000-00000000a401' and kind = 'expense'),
  'a new user gets a different color for each default expense category'
);

select throws_ok(
  $$ insert into public.categories (user_id, kind, name, color)
     values ('00000000-0000-4000-8000-00000000a401', 'expense', 'Repetida', '#ED990E') $$,
  '23505', null,
  'an expense category cannot take a color another one uses (case does not matter)'
);

select lives_ok(
  $$ insert into public.categories (user_id, kind, name, color)
     values ('00000000-0000-4000-8000-00000000a401', 'income', 'Ingreso naranja', '#ed990e') $$,
  'an income category can share a color'
);

select lives_ok(
  $$ insert into public.categories (user_id, kind, name, color, archived)
     values ('00000000-0000-4000-8000-00000000a401', 'expense', 'Archivada', '#ed990e', true) $$,
  'an archived expense category can share a color'
);

select throws_ok(
  $$ update public.categories set archived = false
     where user_id = '00000000-0000-4000-8000-00000000a401' and name = 'Archivada' $$,
  '23505', null,
  'unarchiving a category whose color is taken fails'
);

select lives_ok(
  $$ update public.categories set color = '#9196e2'
     where user_id = '00000000-0000-4000-8000-00000000a401' and name = 'Archivada';
     update public.categories set archived = false
     where user_id = '00000000-0000-4000-8000-00000000a401' and name = 'Archivada' $$,
  'it can be unarchived after picking a free color'
);

-- #9196e2 is not among the defaults, and user 1 uses it now.
select lives_ok(
  $$ insert into public.categories (user_id, kind, name, color)
     values ('00000000-0000-4000-8000-00000000a402', 'expense', 'Otro usuario', '#9196e2') $$,
  'another user can use the same color'
);

-- Real data: after the migration nobody has two active expense categories with one color.
select is(
  (select count(*) from (
     select user_id, lower(color) from public.categories
     where kind = 'expense' and not archived
     group by 1, 2 having count(*) > 1) d),
  0::bigint,
  'no user has two active expense categories with the same color'
);

select * from finish();

rollback;
