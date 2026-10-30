import { File } from 'expo-file-system';

import { supabase } from './supabase';

// ── Valeurs possibles (identiques aux contraintes SQL) ──
export type Categorie = 'porte' | 'elec' | 'eau' | 'lumiere' | 'vitre' | 'autre';
export type Gravite = 'faible' | 'moyen' | 'urgent';
export type Statut = 'ouvert' | 'pris' | 'resolu';
export type Action = 'repare' | 'piece' | 'change' | 'controle';

export const CATEGORIES: { k: Categorie; label: string }[] = [
  { k: 'porte', label: 'Porte' },
  { k: 'elec', label: 'Élec' },
  { k: 'eau', label: 'Eau' },
  { k: 'lumiere', label: 'Lumière' },
  { k: 'vitre', label: 'Vitre' },
  { k: 'autre', label: 'Autre' },
];

export const GRAVITES: { k: Gravite; label: string; n: 1 | 2 | 3 }[] = [
  { k: 'faible', label: 'Faible', n: 1 },
  { k: 'moyen', label: 'Moyen', n: 2 },
  { k: 'urgent', label: 'Urgent', n: 3 },
];

export type EquipementCourt = {
  id: string;
  code: string;
  nom: string;
  batiment: string | null;
  local: string | null;
};

export type Signalement = {
  id: string;
  numero: number;
  categorie: Categorie;
  gravite: Gravite;
  note: string | null;
  lieu: string | null;
  pos_x: number | null;
  pos_y: number | null;
  photo_path: string | null;
  statut: Statut;
  auteur_id: string;
  technicien_id: string | null;
  created_at: string;
  pris_le: string | null;
  resolu_le: string | null;
  equipement: EquipementCourt | null;
  confirmations: { count: number }[];
};

const COLONNES = '*, equipement:equipements(id, code, nom, batiment, local), confirmations(count)';

// ── Affichage ──
export function numeroAffiche(n: number) {
  return `ANO-${String(n).padStart(4, '0')}`;
}

/** « 20 min », « 2 h », « hier », « 3 j » */
export function depuis(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h`;
  const j = Math.round(h / 24);
  return j === 1 ? 'hier' : `${j} j`;
}

/** Lieu lisible : équipement (bâtiment · local) sinon le lieu saisi. */
export function lieuAffiche(s: Pick<Signalement, 'equipement' | 'lieu'>) {
  const e = s.equipement;
  if (e) return [e.batiment, e.local].filter(Boolean).join(' · ') || e.nom;
  return s.lieu ?? '';
}

function erreur(e: { message: string } | null) {
  if (e) throw new Error(e.message);
}

// ── Lecture ──
export async function listerSignalements(): Promise<Signalement[]> {
  const { data, error } = await supabase
    .from('signalements')
    .select(COLONNES)
    .order('created_at', { ascending: false })
    .limit(200);
  erreur(error);
  return (data ?? []) as Signalement[];
}

/** Un signalement par son id (null s'il n'existe plus). */
export async function lireSignalement(id: string): Promise<Signalement | null> {
  const { data, error } = await supabase.from('signalements').select(COLONNES).eq('id', id).maybeSingle();
  erreur(error);
  return (data as Signalement | null) ?? null;
}

/** id → nom, pour afficher l'auteur et le technicien. */
export async function chargerAnnuaire(): Promise<Map<string, string>> {
  const { data, error } = await supabase.from('annuaire').select('id, nom');
  erreur(error);
  return new Map((data ?? []).map((m) => [m.id as string, m.nom as string]));
}

export async function chercherEquipements(q: string): Promise<EquipementCourt[]> {
  const t = q.trim().replace(/[%,()]/g, ' ');
  if (!t) return [];
  const { data, error } = await supabase
    .from('equipements')
    .select('id, code, nom, batiment, local')
    .or(`code.ilike.%${t}%,nom.ilike.%${t}%`)
    .limit(10);
  erreur(error);
  return (data ?? []) as EquipementCourt[];
}

/** Lien temporaire (1 h) vers une photo du bucket privé. */
export async function urlPhoto(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('photos').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

// ── Écriture ──
export async function envoyerPhoto(uri: string): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Session expirée, reconnectez-vous.');
  const bytes = await new File(uri).bytes();
  const path = `${u.user.id}/${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from('photos')
    .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  erreur(error);
  return path;
}

export type NouveauSignalement = {
  categorie: Categorie;
  gravite: Gravite;
  note?: string;
  lieu?: string;
  equipement_id?: string | null;
  pos_x?: number | null;
  pos_y?: number | null;
  photoUri?: string | null;
};

export async function creerSignalement(n: NouveauSignalement): Promise<Signalement> {
  const photo_path = n.photoUri ? await envoyerPhoto(n.photoUri) : null;
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('signalements')
    .insert({
      categorie: n.categorie,
      gravite: n.gravite,
      note: n.note?.trim() || null,
      lieu: n.lieu?.trim() || null,
      equipement_id: n.equipement_id ?? null,
      pos_x: n.pos_x ?? null,
      pos_y: n.pos_y ?? null,
      photo_path,
      auteur_id: u.user?.id,
    })
    .select(COLONNES)
    .single();
  erreur(error);
  return data as Signalement;
}

/** Le technicien prend le signalement. false si quelqu'un l'a pris juste avant. */
export async function prendreSignalement(id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('signalements')
    .update({ statut: 'pris' })
    .eq('id', id)
    .eq('statut', 'ouvert')
    .select('id');
  erreur(error);
  return (data?.length ?? 0) > 0;
}

export async function confirmerSignalement(id: string): Promise<void> {
  const { error } = await supabase.from('confirmations').insert({ signalement_id: id });
  if (error && error.code !== '23505') erreur(error); // 23505 = déjà confirmé
}

export type Piece = { nom: string; qte: number };

/** Intervention signée : le serveur date la signature et résout le signalement. */
export async function cloturer(p: {
  signalement_id: string;
  action: Action;
  pieces?: Piece[];
  note?: string;
}): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('interventions').insert({
    signalement_id: p.signalement_id,
    action: p.action,
    pieces: p.pieces ?? [],
    note: p.note?.trim() || null,
    technicien_id: u.user?.id,
  });
  erreur(error);
}

// ── Temps réel ──
/** Appelle `onChange` dès qu'un signalement est créé ou modifié. Renvoie la fonction pour arrêter. */
export function ecouterSignalements(onChange: () => void): () => void {
  // Nom unique : chaque écran a son propre canal (sinon Supabase renvoie le même et plante).
  const canal = supabase
    .channel(`signalements-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'signalements' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(canal);
  };
}
