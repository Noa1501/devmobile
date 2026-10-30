import { supabase } from './supabase';

export type TypeAlerte = 'urgence' | 'nouveau' | 'pris' | 'resolu' | 'rouvert';

export type Alerte = {
  id: string;
  user_id: string;
  type: TypeAlerte;
  titre: string;
  texte: string | null;
  signalement_id: string | null;
  lu: boolean;
  reponse: 'ok' | 'toujours' | null;
  created_at: string;
};

function erreur(e: { message: string } | null) {
  if (e) throw new Error(e.message);
}

export async function listerAlertes(): Promise<Alerte[]> {
  const { data, error } = await supabase
    .from('alertes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  erreur(error);
  return (data ?? []) as Alerte[];
}

export async function marquerLue(id: string): Promise<void> {
  const { error } = await supabase.from('alertes').update({ lu: true }).eq('id', id);
  erreur(error);
}

export async function toutMarquerLu(): Promise<void> {
  const { error } = await supabase.from('alertes').update({ lu: true }).eq('lu', false);
  erreur(error);
}

/** « Oui c'est réparé » (ok = true) ou « Non, toujours là » (ok = false → le signalement est rouvert). */
export async function repondre(id: string, ok: boolean): Promise<void> {
  const { error } = await supabase.rpc('repondre_alerte', { aid: id, ok });
  erreur(error);
}

/**
 * Temps réel sur MES alertes.
 * onNouvelle : une alerte vient d'arriver (pour la notification).
 * onChange : n'importe quel changement (pour recharger la liste).
 */
export function ecouterAlertes(
  uid: string,
  onNouvelle: (a: Alerte) => void,
  onChange: () => void,
): () => void {
  const canal = supabase
    .channel(`alertes-${uid}-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'alertes', filter: `user_id=eq.${uid}` },
      (p) => {
        if (p.eventType === 'INSERT') onNouvelle(p.new as Alerte);
        onChange();
      },
    )
    .subscribe();
  return () => {
    supabase.removeChannel(canal);
  };
}
