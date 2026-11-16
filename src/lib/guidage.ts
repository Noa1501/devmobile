import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { activerLocalisation, autoriserPosition, messageEchec, MSG_AUTORISATION, type Position } from './position';
import { cap, distance, ecartAngle, etageLabel, type Coord } from './lieu';

export type EtatGuidage = 'attente' | 'loin' | 'proche' | 'ici';

/** Rayon « tu y es » (m). */
const ICI_M = 5;
/** En dessous de ce rayon (ou de la précision GPS), la flèche n'est plus fiable. */
const PROCHE_M = 10;

/** Suit le GPS et la boussole tant que l'écran est ouvert. */
export function useGuidage(cible: Coord | null) {
  const [position, setPosition] = useState<Position | null>(null);
  const [boussole, setBoussole] = useState<number | null>(null);
  const [calibrer, setCalibrer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    let recu = false;
    const abonnements: { remove: () => void }[] = [];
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
      if (actif && derniere && !recu) setPosition(versPos(derniere));

      garder(
        await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
          (p) => {
            recu = true;
            if (!actif) return;
            setErreur(null);
            setPosition(versPos(p));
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

  let etat: EtatGuidage = 'attente';
  if (metres != null) {
    if (metres <= ICI_M) etat = 'ici';
    else if (metres <= Math.max(PROCHE_M, precision ?? 0)) etat = 'proche';
    else etat = 'loin';
  }

  return { position, metres, ecart, precision, calibrer, erreur, etat };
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
