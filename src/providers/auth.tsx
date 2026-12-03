import type { Session } from '@supabase/supabase-js';
import { router, type Href } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import {
  biometrieExpiree,
  getBiometricKind,
  getBiometricLock,
  marquerConnexionMotDePasse,
  resetBiometricLock,
} from '@/lib/biometrics';
import { supprimerMonCompte } from '@/lib/admin';
import { viderCache } from '@/lib/cache';
import { viderFile } from '@/lib/file-attente';
import { secureStorage } from '@/lib/secure-storage';
import { supabase } from '@/lib/supabase';

export type Role = 'signaleur' | 'technicien' | 'admin'; // NOUVEAU : admin
export type Profile = {
  id: string;
  nom: string;
  role: Role;
  email: string | null; // NOUVEAU
  actif: boolean; // NOUVEAU
  doit_changer_mdp: boolean; // NOUVEAU
};

type AuthState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  unlocked: boolean;
  setUnlocked: (value: boolean) => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  logout: () => Promise<void>; // verrouille si biométrie active, sinon déconnexion complète
  supprimerCompte: () => Promise<void>; // suppression définitive du compte connecté
  changePassword: (nouveau: string) => Promise<string | null>; // NOUVEAU
  refreshProfile: () => Promise<void>; // NOUVEAU
};

const AuthContext = createContext<AuthState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nom, role, email, actif, doit_changer_mdp') // NOUVEAU : 3 colonnes en plus
    .eq('id', userId)
    .single();
  return error ? null : (data as Profile);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  // Profil + id de l'utilisateur pour qui il a été chargé (null dans data = introuvable).
  const [prof, setProf] = useState<{ forId: string; data: Profile | null } | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  // 1. Session déjà enregistrée sur le téléphone + écoute des changements.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) setUnlocked(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // 2. Chargement du profil (nom + rôle) dès qu'on connaît l'utilisateur.
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchProfile(userId).then((p) => {
      if (alive) setProf({ forId: userId, data: p });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  // Le profil ne compte que s'il appartient à l'utilisateur de la session actuelle.
  const profileReady = !!userId && prof?.forId === userId;
  const profile = profileReady ? prof.data : null;

  // NOUVEAU : compte désactivé par un admin pendant qu'il était connecté → déconnexion.
  useEffect(() => {
    if (profile && !profile.actif) signOut();
  }, [profile]);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      if (/banned/i.test(error.message)) return 'Ce compte a été désactivé.'; // NOUVEAU
      return error.message === 'Invalid login credentials'
        ? 'Email ou mot de passe incorrect'
        : error.message;
    }
    await marquerConnexionMotDePasse(); // relance les 30 jours de biométrie
    setUnlocked(true); // il vient de saisir son mot de passe
    return null;
  }

  async function signOut() {
    if (userId) viderCache(userId); // la file d'attente est gardée : signalements pas encore envoyés
    await resetBiometricLock();
    await supabase.auth.signOut();
  }

  /** Bouton « Se déconnecter » : on garde la session et on verrouille si la biométrie est active. */
  async function logout() {
    const [lock, kind, expiree] = await Promise.all([
      getBiometricLock(),
      getBiometricKind(),
      biometrieExpiree(),
    ]);
    if (lock === 'on' && kind !== 'none' && !expiree) {
      setUnlocked(false);
      router.replace('/' as Href); // écran « Bon retour » → empreinte / Face ID
      return;
    }
    await signOut();
  }

  /** Suppression définitive : serveur, puis nettoyage du téléphone, puis retour à la connexion. */
  async function supprimerCompte() {
    await supprimerMonCompte(); // lève une erreur lisible si refusé
    const id = userId;
    await resetBiometricLock();
    if (id) {
      await secureStorage.removeItem(`gmao.alertes_vues.${id}`).catch(() => {});
      viderCache(id);
      viderFile(id);
    }
    await supabase.auth.signOut({ scope: 'local' });
  }

  // NOUVEAU : relire le profil à la demande.
  async function refreshProfile() {
    if (userId) setProf({ forId: userId, data: await fetchProfile(userId) });
  }

  // NOUVEAU : remplacer le mot de passe provisoire.
  async function changePassword(nouveau: string) {
    const { error } = await supabase.auth.updateUser({ password: nouveau });
    if (error) {
      return /different from the old/i.test(error.message)
        ? 'Le nouveau mot de passe doit être différent du provisoire.'
        : error.message;
    }
    const { error: rpcError } = await supabase.rpc('mot_de_passe_change');
    if (rpcError) return rpcError.message;
    await refreshProfile();
    return null;
  }

  const loading = !ready || (!!userId && !profileReady);

  return (
    <AuthContext.Provider
      value={{
        loading,
        session,
        profile,
        unlocked,
        setUnlocked,
        signIn,
        signOut,
        logout,
        supprimerCompte,
        changePassword,
        refreshProfile,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
