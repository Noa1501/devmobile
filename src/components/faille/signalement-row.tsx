import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  CATEGORIES,
  depuis,
  lieuAffiche,
  numeroAffiche,
  type Signalement,
} from '@/lib/signalements';
import { fonts, useFaille } from '@/theme/faille';

/** Titre lisible : 1re ligne de la note, sinon la catégorie. */
export function titreSignalement(s: Pick<Signalement, 'note' | 'categorie'>) {
  const note = s.note?.split('\n')[0].trim();
  return note || (CATEGORIES.find((k) => k.k === s.categorie)?.label ?? 'Signalement');
}

type Props = {
  s: Signalement;
  /** 1re ligne : pas de trait au-dessus. */
  first?: boolean;
  /** Ajouté à la fin du lieu (ex. « pris en charge »). */
  extra?: string;
  onPress?: () => void;
  /** Élément à droite à la place de l'âge (ex. bouton « Prendre »). */
  right?: ReactNode;
};

export function SignalementRow({ s, first, extra, onPress, right }: Props) {
  const { c } = useFaille();

  const puce =
    s.statut === 'resolu'
      ? { backgroundColor: c.muted, borderRadius: 5, opacity: 0.5 }
      : s.gravite === 'urgent'
        ? { backgroundColor: c.signal }
        : s.statut === 'pris'
          ? { backgroundColor: c.accent, borderRadius: 5 }
          : { borderWidth: 1.5, borderColor: c.muted, borderRadius: 5 };

  const titre = titreSignalement(s);
  const meta = [numeroAffiche(s.numero), lieuAffiche(s), extra].filter(Boolean).join(' · ');
  const age = depuis(s.statut === 'resolu' && s.resolu_le ? s.resolu_le : s.created_at);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${titre}, ${meta}${s.gravite === 'urgent' ? ', urgent' : ''}`}
      style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.line }]}>
      <View style={[styles.dot, puce]} />
      <View style={styles.flex}>
        <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
          {titre}
        </Text>
        <Text style={[styles.meta, { color: c.muted }]} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      {right ?? <Text style={[styles.age, { color: c.muted }]}>{age}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  dot: { width: 10, height: 10 },
  title: { fontFamily: fonts.bodySemiBold, fontSize: 16 },
  meta: { marginTop: 4, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.3 },
  age: { fontFamily: fonts.mono, fontSize: 10 },
});
