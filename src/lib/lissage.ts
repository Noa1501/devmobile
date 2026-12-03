import type { Position } from './position';

/** Déplacement possible entre deux mesures (m/s) : marche rapide + marge. */
const VITESSE_MAX = 3;
/** Précision minimale retenue (m) : aucun GPS de téléphone ne fait mieux. */
const PRECISION_MIN = 3;
/** Précision supposée quand le téléphone n'en donne pas (m). */
const PRECISION_INCONNUE = 30;

/**
 * Lissage des positions GPS (filtre de Kalman simplifié).
 * Chaque mesure est mélangée à l'estimation selon sa précision :
 * une mesure à ±50 m bouge à peine le point, une mesure à ±5 m le corrige beaucoup.
 */
export function creerLisseur() {
  let lat = 0;
  let lon = 0;
  /** Incertitude de l'estimation (variance, m²). -1 = pas encore de mesure. */
  let variance = -1;
  let dernier = 0;

  return (p: Position, maintenant = Date.now()): Position => {
    const acc = Math.max(p.precision ?? PRECISION_INCONNUE, PRECISION_MIN);

    if (variance < 0) {
      lat = p.latitude;
      lon = p.longitude;
      variance = acc * acc;
      dernier = maintenant;
      return { latitude: lat, longitude: lon, precision: acc };
    }

    // 1. On a pu bouger depuis la dernière mesure : l'estimation est moins sûre.
    const dt = Math.max(0, (maintenant - dernier) / 1000);
    dernier = maintenant;
    variance += dt * VITESSE_MAX * VITESSE_MAX;

    // 2. Confiance donnée à la nouvelle mesure (0 = ignorée, 1 = prise telle quelle).
    const k = variance / (variance + acc * acc);

    // 3. On rapproche l'estimation de la mesure, et elle devient plus sûre.
    lat += k * (p.latitude - lat);
    lon += k * (p.longitude - lon);
    variance = (1 - k) * variance;

    return { latitude: lat, longitude: lon, precision: Math.sqrt(variance) };
  };
}
