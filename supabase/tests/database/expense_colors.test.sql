-- Categories may share a color: the app tells them apart by name.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or without --remote on a local database)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(4);

-- Invented users. A trigger gives them the default categories.
insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000a401', 'authenticated', 'authenticated', 'pgtap-colors@example.invalid'),
  ('00000000-0000-4000-8000-00000000a402', 'authenticated', 'authenticated', 'pgtap-colors2@example.invalid');

select lives_ok(
  $$ insert into public.categories (user_id, kind, name, color)
     values ('00000000-0000-4000-8000-00000000a401', 'expense', 'Repetida', '#ED990E'),
            ('00000000-0000-4000-8000-00000000a401', 'expense', 'Repetida dos', '#ed990e') $$,
  'two active expense categories can share a color'
);

select lives_ok(
  $$ insert into public.categories (user_id, kind, name, color, archived)
     values ('00000000-0000-4000-8000-00000000a401', 'expense', 'Archivada', '#ed990e', true) $$,
  'an archived expense category can share a color'
);

select lives_ok(
  $$ update public.categories set archived = false
     where user_id = '00000000-0000-4000-8000-00000000a401' and name = 'Archivada' $$,
  'unarchiving a category whose color is taken works'
);

select lives_ok(
  $$ insert into public.categories (user_id, kind, name)
     values ('00000000-0000-4000-8000-00000000a402', 'expense', 'Sin color') $$,
  'a category can be created without icon or color (database defaults)'
);

select * from finish();

rollback;
