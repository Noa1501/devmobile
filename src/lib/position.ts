import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { Coord } from './lieu';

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

/** Dernière position connue de moins d'une minute (instantanée), sinon null. */
async function dernierePosition(): Promise<Position | null> {
  try {
    const p = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
    return p ? versPosition(p) : null;
  } catch {
    return null;
  }
}

/**
 * Position pour un écran : la dernière connue tout de suite, puis la précise.
 * actif = false : ne rien demander (ex. matériel déjà positionné).
 */
export function usePosition(actif = true) {
  const [position, setPosition] = useState<Position | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const rafraichir = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      if (await autoriserPosition()) {
        const vite = await dernierePosition();
        if (vite) setPosition((p) => p ?? vite);
      }
      setPosition(await positionActuelle());
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Position indisponible.');
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    if (actif) rafraichir();
  }, [actif, rafraichir]);

  return { position, chargement, erreur, rafraichir };
}
