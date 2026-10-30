-- ============================================================
-- Faille — administrateur, comptes actifs, mot de passe provisoire
-- À exécuter APRÈS schema.sql : SQL Editor > New query > Run
-- ============================================================

-- 1. Nouveau rôle « admin »
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('signaleur', 'technicien', 'admin'));

-- 2. Nouvelles colonnes
alter table public.profiles add column if not exists email            text;
alter table public.profiles add column if not exists actif            boolean not null default true;
alter table public.profiles add column if not exists doit_changer_mdp boolean not null default false;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is null;

-- 3. Le trigger de création recopie aussi l'email
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nom, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nom', split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;

-- 4. « L'utilisateur connecté est-il un admin actif ? »
create or replace function public.est_admin()
returns boolean
language sql stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and actif
  );
$$;

-- 5. L'admin peut lire tous les profils
drop policy if exists "admin lit tous les profils" on public.profiles;
create policy "admin lit tous les profils" on public.profiles
  for select to authenticated
  using (public.est_admin());

-- 6. Après avoir choisi son mot de passe, l'utilisateur lève l'obligation (et rien d'autre)
create or replace function public.mot_de_passe_change()
returns void
language sql
security definer set search_path = public
as $$
  update public.profiles set doit_changer_mdp = false where id = auth.uid();
$$;

revoke execute on function public.mot_de_passe_change() from public, anon;
grant  execute on function public.mot_de_passe_change() to authenticated;

-- 7. Le premier admin : toi (remplace l'email)
update public.profiles set role = 'admin' where email = 'TON_EMAIL@exemple.fr';
