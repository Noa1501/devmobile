import { Directory, File, Paths } from 'expo-file-system';

import { estErreurReseau } from './reseau';

/** Copie locale d'une liste, avec sa date. */
type Entree<T> = { date: string; data: T };

/** Hors ligne et rien en cache : le 5e état des écrans de données. */
export class HorsLigneSansCache extends Error {
  constructor() {
    super('Hors ligne : aucune donnée enregistrée sur ce téléphone. Reconnecte-toi une fois pour les charger.');
    this.name = 'HorsLigneSansCache';
  }
}

const racine = () => new Directory(Paths.document, 'cache');
const dossier = (uid: string) => new Directory(racine(), uid);
const fichier = (uid: string, cle: string) => new File(dossier(uid), `${cle}.json`);

/** Enregistre une liste (sans jamais faire échouer l'écran). */
export function ecrireCache<T>(uid: string, cle: string, data: T) {
  try {
    const d = dossier(uid);
    if (!d.exists) d.create({ intermediates: true });
    const entree: Entree<T> = { date: new Date().toISOString(), data };
    fichier(uid, cle).write(JSON.stringify(entree));
  } catch {
    // stockage indisponible : tant pis, on reste sans cache
  }
}

/** Dernière copie enregistrée, ou null. */
export async function lireCache<T>(uid: string, cle: string): Promise<{ data: T; date: Date } | null> {
  try {
    const f = fichier(uid, cle);
    if (!f.exists) return null;
    const e = JSON.parse(await f.text()) as Entree<T>;
    return { data: e.data, date: new Date(e.date) };
  } catch {
    return null;
  }
}

/** Efface le cache d'un utilisateur (ou tout le cache). */
export function viderCache(uid?: string) {
  try {
    const d = uid ? dossier(uid) : racine();
    if (d.exists) d.delete();
  } catch {
    // rien à effacer
  }
}

/**
 * En ligne : charge, enregistre et renvoie (cache: null).
 * Erreur réseau : renvoie la dernière copie (cache: sa date), ou lève HorsLigneSansCache.
 * Autre erreur (refus du serveur…) : relancée telle quelle.
 */
export async function chargerAvecCache<T>(
  uid: string,
  cle: string,
  charger: () => Promise<T>,
): Promise<{ data: T; cache: Date | null }> {
  try {
    const data = await charger();
    ecrireCache(uid, cle, data);
    return { data, cache: null };
  } catch (e) {
    if (!estErreurReseau(e)) throw e;
    const copie = await lireCache<T>(uid, cle);
    if (!copie) throw new HorsLigneSansCache();
    return { data: copie.data, cache: copie.date };
  }
}

/** « 03/12 à 14:20 » */
export function dateCacheTexte(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} à ${p(d.getHours())}:${p(d.getMinutes())}`;
}
