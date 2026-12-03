import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { activerLocalisation, autoriserPosition, messageEchec, MSG_AUTORISATION, type Position } from './position';
import { creerLisseur } from './lissage';
import { cap, distance, ecartAngle, etageLabel, type Coord } from './lieu';

export type EtatGuidage = 'attente' | 'loin' | 'zone';

/** Rayon de recherche minimal / maximal (m). */
const RAYON_MIN = 10;
const RAYON_MAX = 60;
/** Précision supposée d'un point sans précision enregistrée (épingle posée à la main). */
const RAYON_CIBLE_DEFAUT = 10;
/** On ne quitte la zone que si on s'en éloigne de ce surplus (m) : évite les allers-retours. */
const SORTIE_M = 10;

/** Rayon où chercher : les deux erreurs (toi + le point) combinées, avec marge. */
export function rayonRecherche(maPrecision: number | null, rayonCible: number | null | undefined) {
  const a = maPrecision ?? 20;
  const b = rayonCible ?? RAYON_CIBLE_DEFAUT;
  return Math.min(RAYON_MAX, Math.max(RAYON_MIN, 1.5 * Math.sqrt(a * a + b * b)));
}

/** Suit le GPS et la boussole tant que l'écran est ouvert. */
export function useGuidage(cible: Coord | null, rayonCible?: number | null) {
  const [position, setPosition] = useState<Position | null>(null);
  const [boussole, setBoussole] = useState<number | null>(null);
  const [calibrer, setCalibrer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    let recu = false;
    const abonnements: { remove: () => void }[] = [];
    const lisser = creerLisseur();
    const garder = (a: { remove: () => void }) => (actif ? abonnements.push(a) : a.remove());
    const versPos = (p: Location.LocationObject): Position => ({
      latitude: p.coords.latitude,
      longitude: p.coords.longitude,
      precision: p.coords.accuracy ?? null,
    });

    // Pas de position au bout de 20 s : on dit pourquoi.
    const delai = setTimeout(async () => {
      if (actif && !recu) setErreur(await messageEchec());
    }, 20000);

    (async () => {
      if (!(await autoriserPosition())) {
        if (actif) setErreur(MSG_AUTORISATION);
        return;
      }
      await activerLocalisation();

      // Tout de suite : la dernière position connue du téléphone.
      const derniere = await Location.getLastKnownPositionAsync().catch(() => null);
      if (actif && derniere && !recu) setPosition(lisser(versPos(derniere), derniere.timestamp));

      garder(
        await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
          (p) => {
            recu = true;
            if (!actif) return;
            setErreur(null);
            setPosition(lisser(versPos(p), p.timestamp));
          },
        ),
      );
    })().catch(() => actif && setErreur('Impossible de démarrer le GPS.'));

    // Boussole à part : si elle manque, le GPS marche quand même.
    Location.watchHeadingAsync((h) => {
      if (!actif) return;
      setBoussole(h.trueHeading >= 0 ? h.trueHeading : h.magHeading);
      // Android : 0 (non fiable) → 3 (élevée). iPhone : erreur en degrés (< 0 = invalide).
      setCalibrer(Platform.OS === 'android' ? h.accuracy < 2 : h.accuracy < 0 || h.accuracy > 35);
    })
      .then(garder)
      .catch(() => {});

    return () => {
      actif = false;
      clearTimeout(delai);
      abonnements.forEach((a) => a.remove());
    };
  }, []);

  const metres = cible && position ? distance(position, cible) : null;
  const direction = cible && position ? cap(position, cible) : null;
  const ecart = direction != null && boussole != null ? ecartAngle(direction, boussole) : null;
  const precision = position?.precision ?? null;
  const rayon = rayonRecherche(precision, rayonCible);

  // Zone de recherche avec hystérésis : on entre sous le rayon, on sort au-delà de rayon + 10 m.
  const [dansZone, setDansZone] = useState(false);
  useEffect(() => {
    if (metres == null) return;
    if (!dansZone && metres <= rayon) setDansZone(true);
    else if (dansZone && metres > rayon + SORTIE_M) setDansZone(false);
  }, [metres, rayon, dansZone]);

  const etat: EtatGuidage = metres == null ? 'attente' : dansZone ? 'zone' : 'loin';

  return { position, metres, ecart, precision, rayon, calibrer, erreur, etat };
}

/** Consigne d'étage : où aller par rapport à l'étage où on est. */
export function consigneEtage(
  cible: string | null | undefined,
  moi: number,
): { texte: string; bon: boolean; sens: 'monte' | 'descends' | null } {
  if (cible == null || cible === '') return { texte: 'Étage non précisé', bon: false, sens: null };
  const diff = Number(cible) - moi;
  if (diff === 0) return { texte: 'Tu es au bon étage', bon: true, sens: null };
  const n = Math.abs(diff);
  const verbe = diff > 0 ? 'Monte' : 'Descends';
  const de = n === 1 ? 'd’1 étage' : `de ${n} étages`;
  return { texte: `${verbe} ${de} → ${etageLabel(cible, true)}`, bon: false, sens: diff > 0 ? 'monte' : 'descends' };
}
