-- 04_alertes.sql — Alertes créées par le serveur (nouvelle urgence, prise en charge, clôture…)
-- À exécuter UNE fois dans Supabase → SQL Editor, après 03_signalements.sql.

-- ─────────────────────────────────────────────
-- 1. Table
-- ─────────────────────────────────────────────
create table public.alertes (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,  -- destinataire
  type            text not null check (type in ('urgence','nouveau','pris','resolu','rouvert')),
  titre           text not null,
  texte           text,
  signalement_id  uuid references public.signalements(id) on delete cascade,
  lu              boolean not null default false,
  reponse         text check (reponse in ('ok','toujours')),   -- pour type = 'resolu'
  created_at      timestamptz not null default now()
);

create index on public.alertes (user_id, created_at desc);

alter table public.alertes enable row level security;

revoke all on public.alertes from anon, authenticated;
grant select on public.alertes to authenticated;
grant update (lu) on public.alertes to authenticated;   -- seule la colonne « lu » est modifiable

create policy "chacun lit ses alertes" on public.alertes
  for select to authenticated using (user_id = auth.uid());
create policy "chacun marque ses alertes lues" on public.alertes
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─────────────────────────────────────────────
-- 2. Petites aides
-- ─────────────────────────────────────────────
-- Titre lisible : 1re ligne de la note, sinon la catégorie.
create or replace function public.titre_signalement(s public.signalements)
returns text
language sql stable
as $$
  select coalesce(
    nullif(trim(split_part(coalesce(s.note, ''), E'\n', 1)), ''),
    case s.categorie
      when 'porte' then 'Porte' when 'elec' then 'Élec' when 'eau' then 'Eau'
      when 'lumiere' then 'Lumière' when 'vitre' then 'Vitre' else 'Signalement'
    end
  )
$$;

-- Lieu lisible : bâtiment · local du matériel, sinon le lieu saisi.
create or replace function public.lieu_signalement(s public.signalements)
returns text
language sql stable security definer
set search_path = public
as $$
  select coalesce(
    (select nullif(concat_ws(' · ', e.batiment, e.local), '') from equipements e where e.id = s.equipement_id),
    s.lieu,
    ''
  )
$$;

create or replace function public.nom_de(uid uuid)
returns text
language sql stable security definer
set search_path = public
as $$
  select split_part(nom, ' ', 1) from profiles where id = uid
$$;

-- ─────────────────────────────────────────────
-- 3. Création automatique des alertes
-- ─────────────────────────────────────────────
create or replace function public.alertes_signalement()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  t text := titre_signalement(new);
  l text := lieu_signalement(new);
begin
  -- Nouveau signalement → techniciens (et admins si urgent)
  if tg_op = 'INSERT' then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    select p.id,
           case when new.gravite = 'urgent' then 'urgence' else 'nouveau' end,
           case when new.gravite = 'urgent' then 'Urgence : ' else 'Nouveau : ' end || t,
           l,
           new.id
      from profiles p
     where p.actif
       and p.id <> new.auteur_id
       and (p.role = 'technicien' or (new.gravite = 'urgent' and p.role = 'admin'));
    return null;
  end if;

  -- Pris en charge → auteur
  if old.statut = 'ouvert' and new.statut = 'pris' and new.technicien_id is distinct from new.auteur_id then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    values (new.auteur_id, 'pris', t || ' pris en charge', 'par ' || coalesce(nom_de(new.technicien_id), 'un technicien'), new.id);
  end if;

  -- Clôturé → auteur (avec « réparé ? »)
  if old.statut <> 'resolu' and new.statut = 'resolu' and new.technicien_id is distinct from new.auteur_id then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    values (new.auteur_id, 'resolu', t || ' réparé ?', 'Clôturé par ' || coalesce(nom_de(new.technicien_id), 'un technicien'), new.id);
  end if;

  -- Rouvert (« toujours là ») → le technicien qui l'avait clôturé
  if old.statut = 'resolu' and new.statut = 'ouvert' and old.technicien_id is not null then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    values (old.technicien_id, 'rouvert', t || ' : toujours en panne', 'Signalé par ' || coalesce(nom_de(new.auteur_id), 'l''auteur'), new.id);
  end if;

  return null;
end;
$$;

create trigger alertes_signalement
  after insert or update of statut on public.signalements
  for each row execute function public.alertes_signalement();

-- ─────────────────────────────────────────────
-- 4. Réponse « Oui c'est réparé / Non, toujours là »
-- ─────────────────────────────────────────────
create or replace function public.repondre_alerte(aid uuid, ok boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  a alertes;
begin
  select * into a from alertes where id = aid and user_id = auth.uid() and type = 'resolu' and reponse is null;
  if not found then
    raise exception 'Alerte introuvable ou déjà traitée';
  end if;

  update alertes set reponse = case when ok then 'ok' else 'toujours' end, lu = true where id = aid;

  if not ok then
    -- On rouvre : le signalement revient dans « À faire » pour tous les techniciens.
    update signalements
       set statut = 'ouvert', technicien_id = null, pris_le = null, resolu_le = null
     where id = a.signalement_id and statut = 'resolu';
  end if;
end;
$$;

revoke all on function public.repondre_alerte(uuid, boolean) from public, anon;
grant execute on function public.repondre_alerte(uuid, boolean) to authenticated;

-- ─────────────────────────────────────────────
-- 5. Temps réel (chaque téléphone ne reçoit que SES alertes, grâce à la RLS)
-- ─────────────────────────────────────────────
alter publication supabase_realtime add table public.alertes;
