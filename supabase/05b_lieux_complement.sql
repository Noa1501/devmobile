-- 05b_lieux_complement.sql — À exécuter si l'ancienne version de 05_lieux.sql a déjà été lancée.
-- Ajoute uniquement ce qui manque (sans erreur si c'est déjà là), puis rafraîchit l'API.

alter table public.signalements
  add column if not exists batiment text,
  add column if not exists etage text check (etage ~ '^(-[1-3]|[0-9]|1[0-9]|20)$'),
  add column if not exists latitude double precision check (latitude between -90 and 90),
  add column if not exists longitude double precision check (longitude between -180 and 180),
  add column if not exists precision_m real check (precision_m >= 0);

alter table public.equipements
  add column if not exists etage text check (etage ~ '^(-[1-3]|[0-9]|1[0-9]|20)$'),
  add column if not exists latitude double precision check (latitude between -90 and 90),
  add column if not exists longitude double precision check (longitude between -180 and 180);

-- « 0 » → « RDC », « 1 » → « 1er », « 2 » → « 2e », « -1 » → « Sous-sol »
create or replace function public.etage_label(e text)
returns text
language sql immutable
as $$
  select case
    when e is null then null
    when e = '0' then 'RDC'
    when e = '1' then '1er'
    when e::int < 0 then 'Sous-sol' || case when e = '-1' then '' else ' ' || e end
    else e || 'e'
  end
$$;

-- Lieu lisible pour les alertes : « Parc Disneyland · 2e · Salle 104 »
create or replace function public.lieu_signalement(s public.signalements)
returns text
language sql stable security definer
set search_path = public
as $$
  select coalesce(
    nullif(concat_ws(' · ',
      coalesce(s.batiment, e.batiment),
      etage_label(coalesce(s.etage, e.etage)),
      coalesce(s.lieu, e.local)
    ), ''),
    ''
  )
  from (select 1) _
  left join equipements e on e.id = s.equipement_id
$$;

-- L'API (PostgREST) relit la liste des colonnes tout de suite.
notify pgrst, 'reload schema';
