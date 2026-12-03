// Edge Function Supabase : gestion des comptes, réservée aux administrateurs.
// Tourne sur les serveurs de Supabase (Deno) : la clé service_role ne quitte jamais le serveur.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Role = 'signaleur' | 'technicien' | 'admin';
const ROLES: Role[] = ['signaleur', 'technicien', 'admin'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** Mot de passe provisoire lisible : 3 groupes de 3, sans 0/O ni 1/I/L. */
function motDePasseProvisoire(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  const c = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `${c.slice(0, 3)}-${c.slice(3, 6)}-${c.slice(6, 9)}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // 1. Qui appelle ? (jeton de l'utilisateur connecté, envoyé par l'app)
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData } = await caller.auth.getUser();
  const me = userData.user;
  if (!me) return json({ error: 'Non connecté' }, 401);

  // Client « tout-puissant », utilisé seulement ici, côté serveur.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: myProfile } = await admin
    .from('profiles')
    .select('role, actif')
    .eq('id', me.id)
    .single();
  const body = await req.json().catch(() => ({}));

  // Supprimer SON compte : ouvert à tout utilisateur connecté.
  // L'id vient du jeton vérifié (me.id), jamais du corps : on ne peut supprimer que soi-même.
  if (body.action === 'supprimer_moi') {
    if (myProfile?.role === 'admin' && myProfile.actif) {
      const { count } = await admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'admin')
        .eq('actif', true);
      if ((count ?? 0) <= 1) {
        return json(
          { error: 'Tu es le dernier administrateur : nomme un autre admin avant de supprimer ton compte.' },
          400,
        );
      }
    }
    // Supprime l'utilisateur Auth → profil supprimé en cascade → données anonymisées (06_suppression_compte.sql).
    const { error } = await admin.auth.admin.deleteUser(me.id);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  // Toutes les autres actions : réservées aux administrateurs actifs.
  if (!myProfile || myProfile.role !== 'admin' || !myProfile.actif) {
    return json({ error: 'Réservé aux administrateurs' }, 403);
  }

  try {
    switch (body.action) {
      // 2a. Créer un compte
      case 'creer': {
        const nom = String(body.nom ?? '').trim();
        const email = String(body.email ?? '').trim().toLowerCase();
        const role = body.role as Role;
        if (!nom || !email || !ROLES.includes(role)) {
          return json({ error: 'Nom, email et rôle obligatoires' }, 400);
        }
        const motDePasse = motDePasseProvisoire();
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password: motDePasse,
          email_confirm: true,
          user_metadata: { nom },
        });
        if (error) {
          const deja = /already/i.test(error.message);
          return json({ error: deja ? 'Un compte existe déjà avec cet email' : error.message }, 400);
        }
        // Le trigger a créé le profil : on règle le rôle et l'obligation de changer le mot de passe.
        await admin
          .from('profiles')
          .update({ nom, role, doit_changer_mdp: true })
          .eq('id', data.user.id);
        return json({ id: data.user.id, motDePasse });
      }

      // 2b. Changer le rôle et/ou activer / désactiver
      case 'modifier': {
        const id = String(body.id ?? '');
        if (!id) return json({ error: 'id manquant' }, 400);
        if (id === me.id && (body.role !== undefined || body.actif === false)) {
          return json({ error: 'Tu ne peux pas modifier ton propre rôle ni te désactiver' }, 400);
        }
        const changes: { role?: Role; actif?: boolean } = {};
        if (body.role !== undefined) {
          if (!ROLES.includes(body.role)) return json({ error: 'Rôle invalide' }, 400);
          changes.role = body.role;
        }
        if (typeof body.actif === 'boolean') {
          changes.actif = body.actif;
          // Compte désactivé = bloqué côté Auth : plus aucune connexion possible.
          const { error } = await admin.auth.admin.updateUserById(id, {
            ban_duration: body.actif ? 'none' : '876000h',
          });
          if (error) return json({ error: error.message }, 400);
        }
        const { error } = await admin.from('profiles').update(changes).eq('id', id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }

      // 2c. Nouveau mot de passe provisoire
      case 'reinitialiser': {
        const id = String(body.id ?? '');
        if (!id) return json({ error: 'id manquant' }, 400);
        const motDePasse = motDePasseProvisoire();
        const { error } = await admin.auth.admin.updateUserById(id, { password: motDePasse });
        if (error) return json({ error: error.message }, 400);
        await admin.from('profiles').update({ doit_changer_mdp: true }).eq('id', id);
        return json({ motDePasse });
      }

      default:
        return json({ error: 'Action inconnue' }, 400);
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erreur serveur' }, 500);
  }
});
