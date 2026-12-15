-- The app no longer shows category colors or emojis: categories are told apart
-- by name. Expense categories may share a color again. The icon and color
-- columns stay (with their defaults) but the app does not read or write them.

drop index if exists public.categories_expense_color_key;
