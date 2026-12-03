import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import {
  ecouterFile,
  envoyerFile,
  listerEnAttente,
  retirerDeLaFile,
  type EnAttente,
} from '@/lib/file-attente';
import { notifierEnvoi } from '@/lib/notifications';
import { useEnLigne } from '@/lib/reseau';
import { useAuth } from '@/providers/auth';

type SynchroState = {
  /** Signalements faits sans réseau, pas encore envoyés. */
  enAttente: EnAttente[];
  /** Tente l'envoi tout de suite. */
  envoyer: () => Promise<void>;
  /** Abandonne un signalement en attente (ex. refusé par le serveur). */
  abandonner: (id: string) => void;
};

const SynchroContext = createContext<SynchroState | null>(null);

/** Envoie automatiquement les signalements faits hors ligne dès que possible. */
export function SynchroProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const enLigne = useEnLigne();
  const [enAttente, setEnAttente] = useState<EnAttente[]>([]);

  // Liste à jour à chaque changement de la file.
  useEffect(() => {
    if (!uid) {
      setEnAttente([]);
      return;
    }
    const maj = () => setEnAttente(listerEnAttente(uid));
    maj();
    return ecouterFile(maj);
  }, [uid]);

  const envoyer = useCallback(async () => {
    if (!uid || listerEnAttente(uid).length === 0) return;
    const n = await envoyerFile(uid);
    if (n > 0) notifierEnvoi(n).catch(() => {});
  }, [uid]);

  // Au démarrage / à la connexion, et à chaque retour du réseau.
  useEffect(() => {
    if (enLigne) envoyer();
  }, [enLigne, envoyer]);

  // Au retour de l'app au premier plan.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') envoyer();
    });
    return () => sub.remove();
  }, [envoyer]);

  const abandonner = useCallback((id: string) => uid && retirerDeLaFile(uid, id), [uid]);

  return <SynchroContext.Provider value={{ enAttente, envoyer, abandonner }}>{children}</SynchroContext.Provider>;
}

export function useSynchro() {
  const ctx = useContext(SynchroContext);
  if (!ctx) throw new Error('useSynchro doit être utilisé dans <SynchroProvider>');
  return ctx;
}
