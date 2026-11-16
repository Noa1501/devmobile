export type Coord = { latitude: number; longitude: number };

/** Vue de secours (France entière) tant que la position du téléphone n'est pas connue. */
export const REGION_DEFAUT = { latitude: 46.6, longitude: 2.4, latitudeDelta: 9, longitudeDelta: 9 };

/** Région zoomée sur un point (≈ 300 m de large par défaut). */
export function zoomSur(c: Coord, delta = 0.003) {
  return { latitude: c.latitude, longitude: c.longitude, latitudeDelta: delta, longitudeDelta: delta };
}

/** Zones proposées pour « Bâtiment / zone » (à adapter au site). */
export const ZONES = [
  'Bâtiment principal',
  'Atelier',
  'Bureaux',
  'Entrepôt',
  'Extérieur',
  'Parking',
  'Local technique',
  'Autre',
];

export const ETAGES: { v: string; label: string }[] = [
  { v: '-1', label: 'Sous-sol' },
  { v: '0', label: 'RDC' },
  { v: '1', label: '1er' },
  { v: '2', label: '2e' },
  { v: '3', label: '3e' },
];

/** Étages possibles (identique à la contrainte SQL). */
export const ETAGE_MIN = -3;
export const ETAGE_MAX = 20;

/** '2' → « 2e » (ou « 2e étage »), '0' → « RDC », '-1' → « Sous-sol ». */
export function etageLabel(e: string | null | undefined, long = false): string | null {
  if (e == null || e === '') return null;
  const n = Number(e);
  if (n === 0) return 'RDC';
  if (n < 0) return n === -1 ? 'Sous-sol' : `Sous-sol ${n}`;
  const court = n === 1 ? '1er' : `${n}e`;
  return long ? `${court} étage` : court;
}

/** « Atelier · 2e · Salle 104 » */
export function lieuTexte(l: { batiment?: string | null; etage?: string | null; precision?: string | null }) {
  return [l.batiment, etageLabel(l.etage), l.precision].filter(Boolean).join(' · ');
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Distance à vol d'oiseau en mètres (formule de haversine). */
export function distance(a: Coord, b: Coord): number {
  const R = 6371000;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** « à 80 m », « à 1,2 km » */
export function distanceTexte(m: number): string {
  return m < 1000 ? `à ${Math.round(m / 10) * 10} m` : `à ${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Direction de a vers b en degrés : 0 = nord, 90 = est, 180 = sud, 270 = ouest. */
export function cap(a: Coord, b: Coord): number {
  const φ1 = rad(a.latitude);
  const φ2 = rad(b.latitude);
  const Δλ = rad(b.longitude - a.longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Écart entre deux directions, ramené entre -180 (à gauche) et +180 (à droite). */
export function ecartAngle(vers: number, depuis: number): number {
  return ((vers - depuis + 540) % 360) - 180;
}

/** Écart (-180…180) → consigne lisible. */
export function directionTexte(e: number): string {
  const a = Math.abs(e);
  const cote = e > 0 ? 'à droite' : 'à gauche';
  if (a < 20) return 'Tout droit';
  if (a < 60) return `Légèrement ${cote}`;
  if (a < 135) return cote === 'à droite' ? 'À droite' : 'À gauche';
  return 'Derrière toi';
}
