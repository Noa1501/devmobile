-- 05_lieux.sql — Bâtiment et étage pour les signalements et le matériel
-- À exécuter UNE fois dans Supabase → SQL Editor, après 04_alertes.sql.

-- 1. Nouvelles colonnes
--    Étage : de -3 à 20 (« 0 » = RDC). Position GPS : latitude / longitude en degrés,
--    precision_m = précision annoncée par le téléphone (en mètres).
alter table public.signalements
  add column batiment text,
  add column etage text check (etage ~ '^(-[1-3]|[0-9]|1[0-9]|20)$'),
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  add column precision_m real check (precision_m >= 0);

alter table public.equipements
  add column etage text check (etage ~ '^(-[1-3]|[0-9]|1[0-9]|20)$'),
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180);

-- 2. « 0 » → « RDC », « 1 » → « 1er », « 2 » → « 2e », « -1 » → « Sous-sol »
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

-- 3. Lieu lisible pour les alertes : « Bât. B · 2e · Salle 104 »
--    Ce qui est saisi sur le signalement d'abord, sinon le lieu du matériel.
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
