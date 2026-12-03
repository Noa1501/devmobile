-- 06_suppression_compte.sql — Suppression de compte par l'utilisateur.
-- Ce qu'on garde (signalements, interventions, matériel) est anonymisé : la personne devient « null ».
-- Ce qui n'a pas de sens sans elle (confirmations, alertes) est supprimé.
-- À exécuter une fois dans Supabase → SQL Editor.

-- 1. Les colonnes qui deviendront vides doivent l'accepter.
alter table public.signalements  alter column auteur_id     drop not null;
alter table public.interventions alter column technicien_id drop not null;

-- 2. Les liens vers le profil : « set null » (on garde, anonymisé) ou « cascade » (on supprime).
alter table public.signalements
  drop constraint if exists signalements_auteur_id_fkey,
  add  constraint signalements_auteur_id_fkey
       foreign key (auteur_id) references public.profiles(id) on delete set null,
  drop constraint if exists signalements_technicien_id_fkey,
  add  constraint signalements_technicien_id_fkey
       foreign key (technicien_id) references public.profiles(id) on delete set null;

alter table public.interventions
  drop constraint if exists interventions_technicien_id_fkey,
  add  constraint interventions_technicien_id_fkey
       foreign key (technicien_id) references public.profiles(id) on delete set null;

alter table public.equipements
  drop constraint if exists equipements_cree_par_fkey,
  add  constraint equipements_cree_par_fkey
       foreign key (cree_par) references public.profiles(id) on delete set null;

alter table public.confirmations
  drop constraint if exists confirmations_user_id_fkey,
  add  constraint confirmations_user_id_fkey
       foreign key (user_id) references public.profiles(id) on delete cascade;

-- 3. Alertes : ne plus prévenir un auteur qui n'existe plus.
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
       and p.id is distinct from new.auteur_id
       and (p.role = 'technicien' or (new.gravite = 'urgent' and p.role = 'admin'));
    return null;
  end if;

  -- Pris en charge → auteur (s'il existe encore)
  if old.statut = 'ouvert' and new.statut = 'pris'
     and new.auteur_id is not null and new.technicien_id is distinct from new.auteur_id then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    values (new.auteur_id, 'pris', t || ' pris en charge', 'par ' || coalesce(nom_de(new.technicien_id), 'un technicien'), new.id);
  end if;

  -- Clôturé → auteur (avec « réparé ? »), s'il existe encore
  if old.statut <> 'resolu' and new.statut = 'resolu'
     and new.auteur_id is not null and new.technicien_id is distinct from new.auteur_id then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    values (new.auteur_id, 'resolu', t || ' réparé ?', 'Clôturé par ' || coalesce(nom_de(new.technicien_id), 'un technicien'), new.id);
  end if;

  -- Rouvert (« toujours là ») → le technicien qui l'avait clôturé
  if old.statut = 'resolu' and new.statut = 'ouvert' and old.technicien_id is not null then
    insert into alertes (user_id, type, titre, texte, signalement_id)
    values (old.technicien_id, 'rouvert', t || ' : toujours en panne', 'Signalé par ' || coalesce(nom_de(new.auteur_id), 'un compte supprimé'), new.id);
  end if;

  return null;
end;
$$;

notify pgrst, 'reload schema';
