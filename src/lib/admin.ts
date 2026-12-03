import { FunctionsHttpError } from '@supabase/supabase-js';

import type { Role } from '@/providers/auth';

import { supabase } from './supabase';

export type Membre = {
  id: string;
  nom: string;
  email: string | null;
  role: Role;
  actif: boolean;
  doit_changer_mdp: boolean;
};

/** Appelle l'Edge Function « gerer-utilisateur » et renvoie sa réponse, ou lève une erreur lisible. */
async function appeler<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('gerer-utilisateur', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const detail = await error.context.json().catch(() => null);
      throw new Error(detail?.error ?? 'Erreur du serveur');
    }
    throw new Error('Impossible de joindre le serveur');
  }
  return data as T;
}

export async function listerEquipe(): Promise<Membre[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nom, email, role, actif, doit_changer_mdp')
    .order('nom');
  if (error) throw new Error(error.message);
  return data as Membre[];
}

export function creerCompte(nom: string, email: string, role: Role) {
  return appeler<{ id: string; motDePasse: string }>({ action: 'creer', nom, email, role });
}

export function modifierCompte(id: string, changes: { role?: Role; actif?: boolean }) {
  return appeler<{ ok: true }>({ action: 'modifier', id, ...changes });
}

export function reinitialiserMotDePasse(id: string) {
  return appeler<{ motDePasse: string }>({ action: 'reinitialiser', id });
}

/** Supprime le compte de l'utilisateur connecté (et uniquement le sien). */
export function supprimerMonCompte() {
  return appeler<{ ok: true }>({ action: 'supprimer_moi' });
}
