-- test_regles_acces.sql — Règles d'accès (RLS) testées avec 2 vrais comptes.
-- Supabase → SQL Editor : remplace les 2 emails en bas, puis « Run ».
-- Le script se fait passer pour chaque compte (même jeton que l'app), puis nettoie.

create or replace function pg_temp.tester_regles(email_signaleur text, email_technicien text)
returns table (compte text, action text, attendu text, obtenu text, resultat text)
language plpgsql
as $$
declare
  s uuid;    -- signaleur
  t uuid;    -- technicien
  sig uuid;  -- signalement de test
  n int;
begin
  select id into s from auth.users where email = email_signaleur;
  select id into t from auth.users where email = email_technicien;
  if s is null or t is null then
    raise exception 'Compte introuvable : vérifie les 2 emails.';
  end if;

  -- Préparation : un signalement de test (créé par l'administrateur de la base).
  insert into public.signalements (categorie, note, auteur_id) values ('autre', 'TEST RLS', s) returning id into sig;

  -- ───────── Signaleur ─────────
  compte := 'Signaleur';
  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1. Se donner le rôle admin
  action := 'Se donner le rôle admin'; attendu := 'refusé';
  begin
    update public.profiles set role = 'admin' where id = s;
    get diagnostics n = row_count;
    obtenu := case when n > 0 then 'autorisé' else 'refusé' end;
  exception when insufficient_privilege then obtenu := 'refusé';
  end;
  resultat := case when obtenu = attendu then '✅ OK' else '❌ ÉCHEC' end; return next;

  -- 2. Prendre en charge un signalement
  action := 'Prendre en charge un signalement'; attendu := 'refusé';
  update public.signalements set statut = 'pris', technicien_id = s where id = sig;
  get diagnostics n = row_count;
  obtenu := case when n > 0 then 'autorisé' else 'refusé' end;
  resultat := case when obtenu = attendu then '✅ OK' else '❌ ÉCHEC' end; return next;

  -- ───────── Technicien ─────────
  execute 'reset role';
  compte := 'Technicien';
  perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 3. Prendre en charge le même signalement
  action := 'Prendre en charge un signalement'; attendu := 'autorisé';
  update public.signalements set statut = 'pris', technicien_id = t, pris_le = now() where id = sig;
  get diagnostics n = row_count;
  obtenu := case when n > 0 then 'autorisé' else 'refusé' end;
  resultat := case when obtenu = attendu then '✅ OK' else '❌ ÉCHEC' end; return next;

  -- ───────── Visiteur non connecté ─────────
  execute 'reset role';
  compte := 'Non connecté';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';

  -- 4. Lire les signalements
  action := 'Lire les signalements'; attendu := 'refusé';
  begin
    select count(*) into n from public.signalements;
    obtenu := 'autorisé';
  exception when insufficient_privilege then obtenu := 'refusé';
  end;
  resultat := case when obtenu = attendu then '✅ OK' else '❌ ÉCHEC' end; return next;

  -- ───────── Nettoyage ─────────
  execute 'reset role';
  delete from public.signalements where id = sig;   -- ses alertes partent en cascade
end;
$$;

-- ⬇️ Remplace par les emails de tes 2 comptes de test, puis « Run ».
select * from pg_temp.tester_regles('email.du.signaleur@demo.fr', 'email.du.technicien@demo.fr');
