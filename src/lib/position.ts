import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { Coord } from './lieu';
import { creerLisseur } from './lissage';

export type Position = Coord & { precision: number | null };

/** Permission « pendant l'utilisation ». false si refusée (définitivement ou non). */
export async function autoriserPosition(): Promise<boolean> {
  const p = await Location.getForegroundPermissionsAsync();
  if (p.granted) return true;
  if (!p.canAskAgain) return false;
  return (await Location.requestForegroundPermissionsAsync()).granted;
}

function versPosition(p: Location.LocationObject): Position {
  return { latitude: p.coords.latitude, longitude: p.coords.longitude, precision: p.coords.accuracy ?? null };
}

/** Rejette après `ms` millisecondes (pour ne jamais rester bloqué sur le GPS). */
function avecDelai<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('delai')), ms))]);
}

export const MSG_AUTORISATION =
  'Autorise la position pour l’app : Réglages → Applications → Signalement GMAO → Autorisations → Position.';

/**
 * Android : si la localisation du téléphone est coupée, affiche la fenêtre système « Activer ? ».
 * Si elle est déjà allumée, ne fait rien. Ne bloque jamais (le contrôle Android peut se tromper).
 */
export async function activerLocalisation(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Location.enableNetworkProviderAsync();
  } catch {
    // refusé ou indisponible : on tente quand même le GPS
  }
}

/** Message d'échec lisible : localisation coupée, ou simplement pas de signal. */
export async function messageEchec(): Promise<string> {
  const allumee = await Location.hasServicesEnabledAsync().catch(() => true);
  return allumee
    ? 'Position introuvable : sors près d’une fenêtre ou place l’épingle à la main.'
    : 'Allume « Position » dans les réglages rapides du téléphone, puis réessaie.';
}

/**
 * Position actuelle, ou une erreur lisible.
 * Rapide d'abord (Wi-Fi / antennes), puis GPS précis si on l'obtient en moins de 15 s.
 */
export async function positionActuelle(): Promise<Position> {
  if (!(await autoriserPosition())) throw new Error(MSG_AUTORISATION);
  await activerLocalisation();

  const rapide = await avecDelai(
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    8000,
  ).catch(() => null);

  try {
    return versPosition(
      await avecDelai(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), 15000),
    );
  } catch {
    if (rapide) return versPosition(rapide);
    throw new Error(await messageEchec());
  }
}

/** On fige la position dès qu'elle atteint cette précision (m)… */
const PRECISION_CIBLE = 10;
/** …ou au bout de ce délai (ms), en gardant la meilleure estimation. */
const DUREE_AFFINAGE = 20_000;

/**
 * Position pour un écran : écoute le GPS, lisse les mesures, puis se fige
 * (± 10 m atteints ou 20 s écoulées). actif = false : ne rien demander.
 * chargement = affinage en cours.
 */
export function usePosition(actif = true) {
  const [position, setPosition] = useState<Position | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);

  /** Relance un affinage complet (bouton « Ma position »). */
  const rafraichir = useCallback(() => setEssai((n) => n + 1), []);

  useEffect(() => {
    if (!actif) return;
    let fini = false;
    let recu = false;
    let abonnement: { remove: () => void } | null = null;
    const lisser = creerLisseur();

    const arreter = () => {
      fini = true;
      abonnement?.remove();
      clearTimeout(minuteur);
      setChargement(false);
    };

    const recevoir = (p: Location.LocationObject, peutFiger: boolean) => {
      if (fini) return;
      const l = lisser(versPosition(p), p.timestamp);
      setPosition(l);
      if (!peutFiger) return;
      recu = true;
      if ((l.precision ?? Infinity) <= PRECISION_CIBLE) arreter();
    };

    setChargement(true);
    setErreur(null);

    const minuteur = setTimeout(async () => {
      if (fini) return;
      arreter();
      if (!recu) setErreur(await messageEchec());
    }, DUREE_AFFINAGE);

    (async () => {
      if (!(await autoriserPosition())) throw new Error(MSG_AUTORISATION);
      await activerLocalisation();
      if (fini) return;

      // Tout de suite : la dernière position connue (affichée, mais ne fige pas).
      const vite = await Location.getLastKnownPositionAsync({ maxAge: 60_000 }).catch(() => null);
      if (vite) recevoir(vite, false);

      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
        (p) => recevoir(p, true),
      );
      if (fini) sub.remove();
      else abonnement = sub;
    })().catch((e) => {
      if (fini) return;
      setErreur(e instanceof Error ? e.message : 'Position indisponible.');
      arreter();
    });

    return () => {
      fini = true;
      abonnement?.remove();
      clearTimeout(minuteur);
    };
  }, [actif, essai]);

  return { position, chargement, erreur, rafraichir };
}
