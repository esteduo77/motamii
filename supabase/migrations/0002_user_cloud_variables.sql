create table if not exists public.motamii_user_variables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  app_id text not null check (char_length(app_id) between 1 and 120),
  variable_key text not null check (char_length(variable_key) between 1 and 120),
  value jsonb not null default 'null'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint motamii_user_variables_unique unique (user_id, app_id, variable_key)
);

create index if not exists motamii_user_variables_app_idx
  on public.motamii_user_variables (user_id, app_id);

alter table public.motamii_user_variables enable row level security;

drop policy if exists "Users can read their own Motamii variables" on public.motamii_user_variables;
create policy "Users can read their own Motamii variables"
  on public.motamii_user_variables
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own Motamii variables" on public.motamii_user_variables;
create policy "Users can create their own Motamii variables"
  on public.motamii_user_variables
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own Motamii variables" on public.motamii_user_variables;
create policy "Users can update their own Motamii variables"
  on public.motamii_user_variables
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own Motamii variables" on public.motamii_user_variables;
create policy "Users can delete their own Motamii variables"
  on public.motamii_user_variables
  for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.motamii_user_variables to authenticated;

comment on table public.motamii_user_variables is
  'Variables cloud privées par utilisateur et par application Motamii. Ne stocke aucun projet de l’éditeur.';
comment on column public.motamii_user_variables.app_id is
  'Identifiant public stable de l’application exportée, fourni par son créateur.';
comment on column public.motamii_user_variables.variable_key is
  'Nom de variable cloud choisi dans l’application.';
comment on column public.motamii_user_variables.value is
  'Valeur JSON de la variable cloud.';
