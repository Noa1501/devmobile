import { Linking, Platform } from 'react-native';

export type Coord = { latitude: number; longitude: number };

/** Disneyland Paris (Marne-la-Vallée) : centre et zoom de départ de la carte. */
export const SITE = {
  nom: 'Disneyland Paris',
  region: { latitude: 48.8705, longitude: 2.7792, latitudeDelta: 0.018, longitudeDelta: 0.024 },
};

/** Zones proposées pour « Bâtiment / zone » (à détailler selon les besoins). */
export const ZONES = [
  'Parc Disneyland',
  'Walt Disney Studios',
  'Disney Village',
  'Hôtels',
  'Parkings',
  'Zones techniques',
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

/** « Parc Disneyland · 2e · Salle 104 » */
export function lieuTexte(l: { batiment?: string | null; etage?: string | null; precision?: string | null }) {
  return [l.batiment, etageLabel(l.etage), l.precision].filter(Boolean).join(' · ');
}

/** Distance à vol d'oiseau en mètres (formule de haversine). */
export function distance(a: Coord, b: Coord): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** « à 80 m », « à 1,2 km » */
export function distanceTexte(m: number): string {
  return m < 1000 ? `à ${Math.round(m / 10) * 10} m` : `à ${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Itinéraire à pied jusqu'au point : Google Maps (Android) ou Plans (iPhone). */
export async function ouvrirItineraire(c: Coord) {
  const dest = `${c.latitude},${c.longitude}`;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`;
  const natif =
    Platform.OS === 'ios' ? `maps://?daddr=${dest}&dirflg=w` : `google.navigation:q=${dest}&mode=w`;
  try {
    await Linking.openURL(natif);
  } catch {
    await Linking.openURL(web);
  }
}
