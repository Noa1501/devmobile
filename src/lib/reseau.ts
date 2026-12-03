import { useNetworkState } from 'expo-network';
import { useEffect, useRef } from 'react';

/**
 * true si le téléphone a accès à Internet.
 * Valeurs inconnues (démarrage) → on suppose « en ligne » pour ne pas faire clignoter le bandeau.
 */
export function useEnLigne(): boolean {
  const etat = useNetworkState();
  return etat.isConnected !== false && etat.isInternetReachable !== false;
}

/** L'erreur vient-elle du réseau (et pas d'un refus du serveur) ? */
export function estErreurReseau(e: unknown): boolean {
  const m = (e instanceof Error ? e.message : String(e ?? '')).toLowerCase();
  return /network request failed|failed to fetch|network ?error|fetch failed|timeout|timed out|impossible de joindre/.test(m);
}

/** Lance fn quand le réseau revient après une coupure (pas à l'ouverture de l'écran). */
export function useAuRetourDuReseau(fn: () => void) {
  const enLigne = useEnLigne();
  const coupe = useRef(false);
  useEffect(() => {
    if (!enLigne) {
      coupe.current = true;
      return;
    }
    if (coupe.current) {
      coupe.current = false;
      fn();
    }
  }, [enLigne, fn]);
}
