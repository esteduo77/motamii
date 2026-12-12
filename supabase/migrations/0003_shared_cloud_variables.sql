create table if not exists public.motamii_shared_variables (
  id uuid primary key default gen_random_uuid(),
  app_id text not null check (char_length(app_id) between 1 and 120),
  variable_key text not null check (char_length(variable_key) between 1 and 120),
  value jsonb not null default 'null'::jsonb,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint motamii_shared_variables_unique unique (app_id, variable_key)
);

create index if not exists motamii_shared_variables_app_idx
  on public.motamii_shared_variables (app_id);

alter table public.motamii_shared_variables enable row level security;

drop policy if exists "Authenticated players can read shared app variables" on public.motamii_shared_variables;
create policy "Authenticated players can read shared app variables"
  on public.motamii_shared_variables for select to authenticated using (true);

drop policy if exists "Authenticated players can create shared app variables" on public.motamii_shared_variables;
create policy "Authenticated players can create shared app variables"
  on public.motamii_shared_variables for insert to authenticated with check (auth.uid() = updated_by);

drop policy if exists "Authenticated players can update shared app variables" on public.motamii_shared_variables;
create policy "Authenticated players can update shared app variables"
  on public.motamii_shared_variables for update to authenticated
  using (true) with check (auth.uid() = updated_by);

drop policy if exists "Authenticated players can delete shared app variables" on public.motamii_shared_variables;
create policy "Authenticated players can delete shared app variables"
  on public.motamii_shared_variables for delete to authenticated using (true);

grant select, insert, update, delete on public.motamii_shared_variables to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.motamii_shared_variables;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

comment on table public.motamii_shared_variables is
  'Variables partagées entre utilisateurs authentifiés d’une application Motamii. Ne contient aucun projet de l’éditeur.';
