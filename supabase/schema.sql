-- ============================================================
-- Faille — profils et rôles
-- À exécuter dans Supabase : SQL Editor > New query > Run
-- ============================================================

-- 1. Table des profils (une ligne par compte)
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nom        text not null,
  role       text not null default 'signaleur'
             check (role in ('signaleur', 'technicien')),
  created_at timestamptz not null default now()
);

-- 2. Sécurité : chacun lit son propre profil, personne ne le modifie depuis l'app
alter table public.profiles enable row level security;

drop policy if exists "lire son profil" on public.profiles;
create policy "lire son profil" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

grant select on public.profiles to authenticated;

-- 3. Création automatique du profil à chaque nouveau compte
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nom)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nom', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Profils des comptes déjà créés avant ce script
insert into public.profiles (id, nom)
select id, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;
