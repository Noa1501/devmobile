import {
  envoyerPhoto,
  type Action,
  type Categorie,
  type Piece,
  type Statut,
} from './signalements';
import { supabase } from './supabase';

export type Etat = 'ok' | 'anomalie' | 'hs';

export type Equipement = {
  id: string;
  code: string;
  categorie: Categorie;
  nom: string;
  batiment: string | null;
  local: string | null;
  pos_x: number | null;
  pos_y: number | null;
  pose_le: string | null;
  etage: string | null;
  latitude: number | null;
  longitude: number | null;
  etat: Etat;
  photo_path: string | null;
  created_at: string;
  /** Date de la dernière intervention signée (calculée). */
  derniere: string | null;
};

export const ETAT_LABEL: Record<Etat, string> = { ok: 'OK', anomalie: 'Anomalie', hs: 'Hors service' };

export const ACTION_LABEL: Record<Action, string> = {
  repare: 'Réparé',
  piece: 'Pièce remplacée',
  change: 'Matériel changé',
  controle: 'Contrôle',
};

function erreur(e: { message: string; code?: string } | null) {
  if (!e) return;
  if (e.code === '23505') throw new Error('Cette référence existe déjà.');
  throw new Error(e.message);
}

type Ligne = Omit<Equipement, 'derniere'> & { interventions: { signe_le: string }[] };

function avecDerniere(l: Ligne): Equipement {
  const { interventions, ...e } = l;
  const derniere = interventions.reduce<string | null>((m, i) => (!m || i.signe_le > m ? i.signe_le : m), null);
  return { ...e, derniere };
}

// ── Lecture ──
export async function listerEquipements(): Promise<Equipement[]> {
  const { data, error } = await supabase
    .from('equipements')
    .select('*, interventions(signe_le)')
    .order('code');
  erreur(error);
  return ((data ?? []) as Ligne[]).map(avecDerniere);
}

export async function lireEquipement(id: string): Promise<Equipement | null> {
  const { data, error } = await supabase
    .from('equipements')
    .select('*, interventions(signe_le)')
    .eq('id', id)
    .maybeSingle();
  erreur(error);
  return data ? avecDerniere(data as Ligne) : null;
}

// ── Historique ──
export type Evenement =
  | {
      type: 'signalement';
      id: string;
      date: string;
      numero: number;
      note: string | null;
      categorie: Categorie;
      statut: Statut;
      par: string | null; // auteur (null = compte supprimé)
    }
  | {
      type: 'intervention';
      id: string;
      date: string;
      action: Action;
      pieces: Piece[];
      note: string | null;
      par: string | null; // technicien qui a signé (null = compte supprimé)
      signalement_id: string | null;
    }
  | { type: 'service'; id: 'service'; date: string };

export type Historique = {
  evenements: Evenement[];
  interventions: number;
  dernierControle: string | null;
  anomalies: number;
};

export async function historique(e: Equipement): Promise<Historique> {
  const [sig, int] = await Promise.all([
    supabase
      .from('signalements')
      .select('id, numero, note, categorie, statut, auteur_id, created_at')
      .eq('equipement_id', e.id),
    supabase
      .from('interventions')
      .select('id, action, pieces, note, technicien_id, signe_le, signalement_id')
      .eq('equipement_id', e.id),
  ]);
  erreur(sig.error);
  erreur(int.error);

  const signalements = (sig.data ?? []).map(
    (s): Evenement => ({
      type: 'signalement',
      id: s.id,
      date: s.created_at,
      numero: s.numero,
      note: s.note,
      categorie: s.categorie,
      statut: s.statut,
      par: s.auteur_id,
    }),
  );
  const interventions = (int.data ?? []).map(
    (i): Evenement => ({
      type: 'intervention',
      id: i.id,
      date: i.signe_le,
      action: i.action,
      pieces: (i.pieces ?? []) as Piece[],
      note: i.note,
      par: i.technicien_id,
      signalement_id: i.signalement_id,
    }),
  );

  const service: Evenement = { type: 'service', id: 'service', date: e.pose_le ?? e.created_at };

  const evenements = [...signalements, ...interventions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .concat(service);

  const dernierControle =
    interventions
      .filter((i) => i.type === 'intervention')
      .map((i) => i.date)
      .sort()
      .at(-1) ?? null;

  return {
    evenements,
    interventions: interventions.length,
    dernierControle,
    anomalies: signalements.filter((s) => s.type === 'signalement' && s.statut !== 'resolu').length,
  };
}

// ── Création ──
export type NouvelEquipement = {
  code: string;
  categorie: Categorie;
  nom: string;
  batiment?: string;
  local?: string;
  /** 'AAAA-MM-01' */
  pose_le?: string | null;
  etage?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  photoUri?: string | null;
};

export async function creerEquipement(n: NouvelEquipement): Promise<Equipement> {
  const photo_path = n.photoUri ? await envoyerPhoto(n.photoUri) : null;
  const { data, error } = await supabase
    .from('equipements')
    .insert({
      code: n.code.trim().toUpperCase(),
      categorie: n.categorie,
      nom: n.nom.trim(),
      batiment: n.batiment?.trim() || null,
      local: n.local?.trim() || null,
      pose_le: n.pose_le ?? null,
      etage: n.etage ?? null,
      latitude: n.latitude ?? null,
      longitude: n.longitude ?? null,
      photo_path,
    })
    .select('*, interventions(signe_le)')
    .single();
  erreur(error);
  return avecDerniere(data as Ligne);
}

// ── Modification ──
export type ModifEquipement = Partial<Omit<NouvelEquipement, 'photoUri'>> & {
  /** Nouvelle photo à envoyer (uri locale), ou null pour retirer la photo. */
  photoUri?: string | null;
};

/** Modifie un matériel existant. Seuls les champs fournis changent. */
export async function modifierEquipement(id: string, m: ModifEquipement): Promise<Equipement> {
  const champs: Record<string, unknown> = {};
  if (m.code !== undefined) champs.code = m.code.trim().toUpperCase();
  if (m.categorie !== undefined) champs.categorie = m.categorie;
  if (m.nom !== undefined) champs.nom = m.nom.trim();
  if (m.batiment !== undefined) champs.batiment = m.batiment?.trim() || null;
  if (m.local !== undefined) champs.local = m.local?.trim() || null;
  if (m.pose_le !== undefined) champs.pose_le = m.pose_le;
  if (m.etage !== undefined) champs.etage = m.etage;
  if (m.latitude !== undefined) champs.latitude = m.latitude;
  if (m.longitude !== undefined) champs.longitude = m.longitude;
  if (m.photoUri !== undefined) champs.photo_path = m.photoUri ? await envoyerPhoto(m.photoUri) : null;

  const { data, error } = await supabase
    .from('equipements')
    .update(champs)
    .eq('id', id)
    .select('*, interventions(signe_le)')
    .single();
  erreur(error);
  return avecDerniere(data as Ligne);
}
