import * as Notifications from 'expo-notifications';
import { router, usePathname, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';

import {
  ecouterAlertes,
  listerAlertes,
  marquerLue,
  repondre as repondreAlerte,
  toutMarquerLu,
  type Alerte,
} from '@/lib/alertes';
import {
  autoriserNotifications,
  ecrireReglages,
  lireReglages,
  notifier,
  notifierResume,
  type Reglages,
} from '@/lib/notifications';
import { chargerAvecCache, HorsLigneSansCache } from '@/lib/cache';
import { useAuRetourDuReseau } from '@/lib/reseau';
import { secureStorage } from '@/lib/secure-storage';
import { useAuth } from '@/providers/auth';

type AlertesState = {
  alertes: Alerte[];
  nonLues: number;
  chargement: boolean;
  erreur: string | null;
  /** Date des alertes affichées si elles viennent du téléphone (hors ligne). */
  cache: Date | null;
  /** Hors ligne et rien d'enregistré. */
  horsLigne: boolean;
  reglages: Reglages;
  recharger: () => Promise<void>;
  lire: (id: string) => Promise<void>;
  toutLire: () => Promise<void>;
  repondre: (id: string, ok: boolean) => Promise<void>;
  /** false si l'utilisateur veut les notifications mais que le téléphone les refuse. */
  changerReglages: (r: Partial<Reglages>) => Promise<boolean>;
};

const AlertesContext = createContext<AlertesState | null>(null);

/** Écrans où l'on n'est pas encore « entré » dans l'app (verrouillage, connexion). */
const HORS_APP = ['/', '/connexion', '/nouveau-mdp'];

export function AlertesProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth();
  const uid = profile ? session?.user.id : undefined;
  const pathname = usePathname();

  const [alertes, setAlertes] = useState<Alerte[]>([]);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [cache, setCache] = useState<Date | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const [reglages, setReglages] = useState<Reglages>({ notifications: true, urgencesSeules: false });
  const reglagesRef = useRef(reglages);
  const [aOuvrir, setAOuvrir] = useState<string | null>(null);
  // Date de la dernière alerte annoncée sur ce téléphone, pour ce compte (évite les doublons).
  const vuJusqua = useRef<string | null | undefined>(undefined); // undefined = pas encore lu

  // Réglages enregistrés sur ce téléphone.
  useEffect(() => {
    lireReglages().then((r) => {
      reglagesRef.current = r;
      setReglages(r);
    });
  }, []);

  const cleVu = uid ? `gmao.alertes_vues.${uid}` : null;

  const marquerAnnonce = useCallback(
    (date: string) => {
      if (!cleVu || (vuJusqua.current && vuJusqua.current >= date)) return;
      vuJusqua.current = date;
      secureStorage.setItem(cleVu, date).catch(() => {});
    },
    [cleVu],
  );

  /** Annonce les alertes non lues arrivées pendant que l'app était fermée ou sur un autre compte. */
  const rattraper = useCallback(
    async (liste: Alerte[]) => {
      if (!cleVu) return;
      if (vuJusqua.current === undefined) vuJusqua.current = await secureStorage.getItem(cleVu);
      const depuis = vuJusqua.current ?? new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const r = reglagesRef.current;
      const nouvelles = liste
        .filter((a) => !a.lu && a.created_at > depuis)
        .filter((a) => !(r.urgencesSeules && a.type === 'nouveau'));
      if (liste[0]) marquerAnnonce(liste[0].created_at); // la plus récente
      if (nouvelles.length === 0) return;
      if (nouvelles.length <= 3) {
        for (const a of nouvelles.reverse()) await notifier(a, r).catch(() => {});
      } else {
        await notifierResume(nouvelles, r).catch(() => {});
      }
    },
    [cleVu, marquerAnnonce],
  );

  const recharger = useCallback(async () => {
    if (!uid) return;
    setChargement(true);
    try {
      const r = await chargerAvecCache(uid, 'alertes', listerAlertes);
      setAlertes(r.data);
      setCache(r.cache);
      setHorsLigne(false);
      setErreur(null);
      if (!r.cache) await rattraper(r.data); // n'annoncer que des données fraîches
    } catch (e) {
      if (e instanceof HorsLigneSansCache) setHorsLigne(true);
      else setErreur(e instanceof Error ? e.message : 'Chargement impossible');
    } finally {
      setChargement(false);
    }
  }, [uid, rattraper]);

  // Retour du réseau → alertes à jour (et badge de la cloche).
  useAuRetourDuReseau(recharger);

  // Connecté : chargement, permission, temps réel. Déconnecté : on vide.
  useEffect(() => {
    vuJusqua.current = undefined;
    if (!uid) {
      setAlertes([]);
      return;
    }
    recharger();
    if (reglagesRef.current.notifications) autoriserNotifications().catch(() => {});
    return ecouterAlertes(
      uid,
      (a) => {
        marquerAnnonce(a.created_at);
        notifier(a, reglagesRef.current).catch(() => {});
      },
      () => {
        recharger();
      },
    );
  }, [uid, recharger, marquerAnnonce]);

  // Retour au premier plan : on récupère ce qui est arrivé entre-temps.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') recharger();
    });
    return () => sub.remove();
  }, [recharger]);

  // Toucher une notification → on mémorise la fiche à ouvrir.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ouvrir = (r: Notifications.NotificationResponse | null) => {
      const data = r?.notification.request.content.data as { signalement_id?: string; alerte_id?: string; resume?: boolean } | undefined;
      if (data?.alerte_id) marquerLue(data.alerte_id).catch(() => {});
      if (data?.signalement_id) setAOuvrir(data.signalement_id);
      else if (data?.resume) setAOuvrir('alertes');
    };
    Notifications.getLastNotificationResponseAsync().then((r) => {
      ouvrir(r);
      if (r) Notifications.clearLastNotificationResponseAsync().catch(() => {});
    });
    const sub = Notifications.addNotificationResponseReceivedListener(ouvrir);
    return () => sub.remove();
  }, []);

  // …et on ne l'ouvre qu'une fois entré dans l'app (après le déverrouillage).
  useEffect(() => {
    if (!aOuvrir || !uid || HORS_APP.includes(pathname)) return;
    router.push((aOuvrir === 'alertes' ? '/alertes' : `/signalement/${aOuvrir}`) as Href);
    setAOuvrir(null);
  }, [aOuvrir, uid, pathname]);

  const lire = useCallback(async (id: string) => {
    setAlertes((l) => l.map((a) => (a.id === id ? { ...a, lu: true } : a)));
    await marquerLue(id).catch(() => {});
  }, []);

  const toutLire = useCallback(async () => {
    setAlertes((l) => l.map((a) => ({ ...a, lu: true })));
    await toutMarquerLu().catch(() => {});
  }, []);

  const repondre = useCallback(
    async (id: string, ok: boolean) => {
      await repondreAlerte(id, ok);
      await recharger();
    },
    [recharger],
  );

  const changerReglages = useCallback(async (r: Partial<Reglages>) => {
    let ok = true;
    if (r.notifications) ok = await autoriserNotifications();
    const suivant = { ...reglagesRef.current, ...r, ...(r.notifications && !ok ? { notifications: false } : {}) };
    reglagesRef.current = suivant;
    setReglages(suivant);
    await ecrireReglages(suivant);
    return ok;
  }, []);

  const nonLues = alertes.filter((a) => !a.lu).length;

  return (
    <AlertesContext.Provider
      value={{ alertes, nonLues, chargement, erreur, cache, horsLigne, reglages, recharger, lire, toutLire, repondre, changerReglages }}>
      {children}
    </AlertesContext.Provider>
  );
}

export function useAlertes() {
  const ctx = useContext(AlertesContext);
  if (!ctx) throw new Error('useAlertes doit être utilisé dans <AlertesProvider>');
  return ctx;
}
