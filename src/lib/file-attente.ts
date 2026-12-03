import { Directory, File, Paths } from 'expo-file-system';

import { estErreurReseau } from './reseau';
import { creerSignalement, uuid, type NouveauSignalement } from './signalements';

/** Un signalement fait sans réseau, en attente d'envoi. */
export type EnAttente = Omit<NouveauSignalement, 'photoUri'> & {
  id: string;
  cree_le: string;
  /** Copie de la photo dans le dossier de l'app (le cache de l'appareil photo peut être vidé). */
  photo: string | null;
  /** Motif du dernier refus du serveur, s'il y en a eu un. */
  refus?: string;
};

const racine = () => new Directory(Paths.document, 'file-attente');
const dossier = (uid: string) => new Directory(racine(), uid);

// Abonnements : l'accueil et le bandeau se mettent à jour quand la file change.
const abonnes = new Set<() => void>();
export function ecouterFile(fn: () => void) {
  abonnes.add(fn);
  return () => {
    abonnes.delete(fn);
  };
}
const prevenir = () => abonnes.forEach((fn) => fn());

/** Enregistre un signalement sur le téléphone (avec une copie de sa photo). */
export function mettreEnAttente(uid: string, n: NouveauSignalement): EnAttente {
  const d = dossier(uid);
  if (!d.exists) d.create({ intermediates: true });
  const id = n.id ?? uuid();

  let photo: string | null = null;
  if (n.photoUri) {
    const copie = new File(d, `${id}.jpg`);
    new File(n.photoUri).copySync(copie);
    photo = copie.uri;
  }

  const donnees: NouveauSignalement = { ...n };
  delete donnees.photoUri;
  const e: EnAttente = { ...donnees, id, cree_le: n.cree_le ?? new Date().toISOString(), photo };
  new File(d, `${id}.json`).write(JSON.stringify(e));
  prevenir();
  return e;
}

/** Signalements en attente, du plus ancien au plus récent. */
export function listerEnAttente(uid: string): EnAttente[] {
  try {
    const d = dossier(uid);
    if (!d.exists) return [];
    return d
      .list()
      .filter((f): f is File => f instanceof File && f.name.endsWith('.json'))
      .map((f) => JSON.parse(f.textSync()) as EnAttente)
      .sort((a, b) => a.cree_le.localeCompare(b.cree_le));
  } catch {
    return [];
  }
}

/** Retire un élément (envoyé ou abandonné), photo comprise. */
export function retirerDeLaFile(uid: string, id: string) {
  for (const nom of [`${id}.json`, `${id}.jpg`]) {
    try {
      const f = new File(dossier(uid), nom);
      if (f.exists) f.delete();
    } catch {
      // déjà supprimé
    }
  }
  prevenir();
}

let envoiEnCours = false;

/**
 * Envoie la file dans l'ordre. Renvoie le nombre de signalements envoyés.
 * Réseau coupé → on s'arrête et on réessaiera. Refus du serveur → gardé avec son motif.
 */
export async function envoyerFile(uid: string): Promise<number> {
  if (envoiEnCours) return 0;
  envoiEnCours = true;
  let envoyes = 0;
  try {
    for (const e of listerEnAttente(uid)) {
      try {
        await creerSignalement({ ...e, photoUri: e.photo });
        retirerDeLaFile(uid, e.id);
        envoyes++;
      } catch (err) {
        if (estErreurReseau(err)) break;
        const refus = err instanceof Error ? err.message : 'Refusé par le serveur';
        new File(dossier(uid), `${e.id}.json`).write(JSON.stringify({ ...e, refus }));
      }
    }
  } finally {
    envoiEnCours = false;
    prevenir();
  }
  return envoyes;
}

/** Efface la file d'un utilisateur (ou de tous). */
export function viderFile(uid?: string) {
  try {
    const d = uid ? dossier(uid) : racine();
    if (d.exists) d.delete();
  } catch {
    // rien à effacer
  }
  prevenir();
}
