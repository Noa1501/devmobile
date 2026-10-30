-- 03_signalements.sql — Matériel, signalements, interventions
-- À exécuter UNE fois dans Supabase → SQL Editor, après 02_admin.sql.

-- ─────────────────────────────────────────────
-- 0. Rôle de l'utilisateur connecté (null si compte désactivé)
-- ─────────────────────────────────────────────
create or replace function public.mon_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from profiles where id = auth.uid() and actif
$$;

revoke all on function public.mon_role() from public, anon;
grant execute on function public.mon_role() to authenticated;

-- Noms et rôles visibles par tous les membres (sans les emails)
create or replace view public.annuaire as
  select id, nom, role from public.profiles
  where actif and public.mon_role() is not null;

revoke all on public.annuaire from public, anon;
grant select on public.annuaire to authenticated;

-- ─────────────────────────────────────────────
-- 1. Tables
-- ─────────────────────────────────────────────
create table public.equipements (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,                      -- ex. PCF-B-012
  categorie   text not null check (categorie in ('porte','elec','eau','lumiere','vitre','autre')),
  nom         text not null,
  batiment    text,
  local       text,
  pos_x       real check (pos_x between 0 and 1),        -- position sur le plan
  pos_y       real check (pos_y between 0 and 1),
  pose_le     date,
  etat        text not null default 'ok' check (etat in ('ok','anomalie','hs')),
  photo_path  text,
  cree_par    uuid references public.profiles(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

create table public.signalements (
  id             uuid primary key default gen_random_uuid(),
  numero         bigint generated always as identity unique,   -- affiché ANO-0147
  equipement_id  uuid references public.equipements(id) on delete set null,
  categorie      text not null check (categorie in ('porte','elec','eau','lumiere','vitre','autre')),
  gravite        text not null default 'moyen' check (gravite in ('faible','moyen','urgent')),
  note           text check (char_length(note) <= 1000),
  lieu           text,
  pos_x          real check (pos_x between 0 and 1),
  pos_y          real check (pos_y between 0 and 1),
  photo_path     text,
  statut         text not null default 'ouvert' check (statut in ('ouvert','pris','resolu')),
  auteur_id      uuid not null default auth.uid() references public.profiles(id),
  technicien_id  uuid references public.profiles(id),
  created_at     timestamptz not null default now(),
  pris_le        timestamptz,
  resolu_le      timestamptz
);

create table public.interventions (
  id              uuid primary key default gen_random_uuid(),
  signalement_id  uuid references public.signalements(id) on delete set null,
  equipement_id   uuid references public.equipements(id) on delete cascade,
  technicien_id   uuid not null default auth.uid() references public.profiles(id),
  action          text not null check (action in ('repare','piece','change','controle')),
  pieces          jsonb not null default '[]',              -- [{ "nom": "Ferme-porte", "qte": 1 }]
  note            text check (char_length(note) <= 1000),
  signe_le        timestamptz not null default now(),
  check (signalement_id is not null or equipement_id is not null)
);

create table public.confirmations (
  signalement_id  uuid references public.signalements(id) on delete cascade,
  user_id         uuid not null default auth.uid() references public.profiles(id),
  created_at      timestamptz not null default now(),
  primary key (signalement_id, user_id)
);

create index on public.signalements (statut);
create index on public.signalements (equipement_id);
create index on public.signalements (auteur_id);
create index on public.interventions (equipement_id);

-- ─────────────────────────────────────────────
-- 2. Droits (RLS)
-- ─────────────────────────────────────────────
alter table public.equipements   enable row level security;
alter table public.signalements  enable row level security;
alter table public.interventions enable row level security;
alter table public.confirmations enable row level security;

revoke all on public.equipements, public.signalements, public.interventions, public.confirmations from anon;
grant select, insert, update, delete on public.equipements, public.signalements, public.confirmations to authenticated;
grant select, insert on public.interventions to authenticated;   -- jamais modifiées

-- Matériel
create policy "membres lisent le matériel" on public.equipements
  for select to authenticated using (public.mon_role() is not null);
create policy "tech/admin ajoutent du matériel" on public.equipements
  for insert to authenticated with check (public.mon_role() in ('technicien','admin'));
create policy "tech/admin modifient le matériel" on public.equipements
  for update to authenticated
  using (public.mon_role() in ('technicien','admin'))
  with check (public.mon_role() in ('technicien','admin'));
create policy "admin supprime du matériel" on public.equipements
  for delete to authenticated using (public.mon_role() = 'admin');

-- Signalements
create policy "membres lisent les signalements" on public.signalements
  for select to authenticated using (public.mon_role() is not null);
create policy "membres signalent en leur nom" on public.signalements
  for insert to authenticated with check (
    public.mon_role() is not null
    and auteur_id = auth.uid()
    and statut = 'ouvert'
    and technicien_id is null
  );
create policy "tech/admin traitent les signalements" on public.signalements
  for update to authenticated
  using (public.mon_role() in ('technicien','admin'))
  with check (public.mon_role() in ('technicien','admin'));
create policy "admin supprime un signalement" on public.signalements
  for delete to authenticated using (public.mon_role() = 'admin');

-- Interventions (lecture + création seulement)
create policy "membres lisent l'historique" on public.interventions
  for select to authenticated using (public.mon_role() is not null);
create policy "tech/admin signent en leur nom" on public.interventions
  for insert to authenticated with check (
    public.mon_role() in ('technicien','admin') and technicien_id = auth.uid()
  );

-- Confirmations
create policy "membres lisent les confirmations" on public.confirmations
  for select to authenticated using (public.mon_role() is not null);
create policy "membres confirment en leur nom" on public.confirmations
  for insert to authenticated with check (public.mon_role() is not null and user_id = auth.uid());
create policy "membres retirent leur confirmation" on public.confirmations
  for delete to authenticated using (user_id = auth.uid());

-- ─────────────────────────────────────────────
-- 3. Automatismes
-- ─────────────────────────────────────────────

-- État d'un équipement selon ses signalements non résolus
create or replace function public.recalculer_etat(eid uuid)
returns void
language sql security definer
set search_path = public
as $$
  update equipements e set etat =
    case
      when exists (select 1 from signalements s where s.equipement_id = eid and s.statut <> 'resolu')
        then case when e.etat = 'hs' then 'hs' else 'anomalie' end
      else 'ok'
    end
  where e.id = eid;
$$;
revoke all on function public.recalculer_etat(uuid) from public, anon, authenticated;

-- Prise en charge : heure + technicien
create or replace function public.signalement_avant_maj()
returns trigger
language plpgsql
as $$
begin
  if new.statut = 'pris' and old.statut = 'ouvert' then
    new.pris_le := now();
    new.technicien_id := coalesce(new.technicien_id, auth.uid());
  end if;
  if new.statut = 'resolu' and old.statut <> 'resolu' then
    new.resolu_le := now();
  end if;
  return new;
end;
$$;

create trigger signalement_avant_maj
  before update on public.signalements
  for each row execute function public.signalement_avant_maj();

-- Après création / changement : met à jour l'état du matériel
create or replace function public.signalement_apres()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.equipement_id is not null then
    perform recalculer_etat(new.equipement_id);
  end if;
  if tg_op = 'UPDATE' and old.equipement_id is distinct from new.equipement_id and old.equipement_id is not null then
    perform recalculer_etat(old.equipement_id);
  end if;
  return null;
end;
$$;

create trigger signalement_apres
  after insert or update of statut, equipement_id on public.signalements
  for each row execute function public.signalement_apres();

-- Intervention : reprend l'équipement du signalement, puis le résout
create or replace function public.intervention_avant()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  new.signe_le := now();   -- l'heure de signature vient du serveur, pas du téléphone
  if new.signalement_id is not null and new.equipement_id is null then
    select equipement_id into new.equipement_id from signalements where id = new.signalement_id;
  end if;
  return new;
end;
$$;

create or replace function public.intervention_apres()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.signalement_id is not null then
    update signalements
       set statut = 'resolu',
           technicien_id = coalesce(technicien_id, new.technicien_id)
     where id = new.signalement_id;
  end if;
  return null;
end;
$$;

create trigger intervention_avant
  before insert on public.interventions
  for each row execute function public.intervention_avant();
create trigger intervention_apres
  after insert on public.interventions
  for each row execute function public.intervention_apres();

-- ─────────────────────────────────────────────
-- 4. Photos (bucket privé)
-- ─────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "photos : membres lisent" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and public.mon_role() is not null);

create policy "photos : envoi dans son dossier" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and public.mon_role() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ─────────────────────────────────────────────
-- 5. Temps réel (liste et carte mises à jour sans recharger)
-- ─────────────────────────────────────────────
alter publication supabase_realtime add table public.signalements;
