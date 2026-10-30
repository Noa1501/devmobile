import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { SITE, type Coord } from './lieu';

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

/** Mode test : EXPO_PUBLIC_POSITION_SIMULEE=true → on fait comme si on était dans le parc. */
const SIMULEE = process.env.EXPO_PUBLIC_POSITION_SIMULEE === 'true';

function positionSimulee(): Position {
  const { latitude, longitude } = SITE.region;
  // Un point au hasard dans un rayon d'environ 300 m autour du centre du parc.
  return {
    latitude: latitude + (Math.random() - 0.5) * 0.005,
    longitude: longitude + (Math.random() - 0.5) * 0.007,
    precision: 15,
  };
}

/** Rejette après `ms` millisecondes (pour ne jamais rester bloqué sur le GPS). */
function avecDelai<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('delai')), ms))]);
}

/**
 * Position actuelle, ou une erreur lisible.
 * Rapide d'abord (Wi-Fi / antennes), puis GPS précis si on l'obtient en moins de 15 s.
 */
export async function positionActuelle(): Promise<Position> {
  if (SIMULEE) return positionSimulee();
  if (!(await autoriserPosition())) throw new Error('Autorise la localisation dans les réglages du téléphone.');
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('Active la localisation (GPS) du téléphone.');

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
    throw new Error('Position introuvable : sors près d’une fenêtre ou place l’épingle à la main.');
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
      if (SIMULEE) {
        setPosition(positionSimulee());
        return;
      }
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
