import { StyleSheet, Text } from 'react-native';

import { Glass } from '@/components/faille/glass';
import { dateCacheTexte } from '@/lib/cache';
import { fonts, useFaille } from '@/theme/faille';

/** « Données du 03/12 à 14:20 » : la liste affichée vient du téléphone, pas du serveur. */
export function InfoCache({ date }: { date: Date | null }) {
  const { c } = useFaille();
  if (!date) return null;
  return (
    <Text
      style={[styles.info, { color: c.muted }]}
      accessibilityLabel={`Données enregistrées le ${dateCacheTexte(date)}. Tire vers le bas pour actualiser.`}>
      <Text style={{ color: c.signal }}>⟲ </Text>
      Données du {dateCacheTexte(date)} · tire pour actualiser
    </Text>
  );
}

/** 5e état : hors ligne et rien d'enregistré sur le téléphone. */
export function HorsLigne() {
  const { c } = useFaille();
  return (
    <Glass style={styles.carte}>
      <Text style={[styles.icone, { color: c.signal }]} accessibilityElementsHidden importantForAccessibility="no">
        ⌀
      </Text>
      <Text style={[styles.titre, { color: c.text }]} accessibilityRole="alert">
        Hors ligne
      </Text>
      <Text style={[styles.texte, { color: c.muted }]}>
        Aucune donnée enregistrée sur ce téléphone. Reconnecte-toi une fois : la liste sera ensuite disponible même sans
        réseau.
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  info: { marginTop: 10, fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  carte: { borderRadius: 24, padding: 22, alignItems: 'center', gap: 6 },
  icone: { fontFamily: fonts.titleBlack, fontSize: 40, lineHeight: 44 },
  titre: { fontFamily: fonts.title, fontSize: 26, lineHeight: 28, textTransform: 'uppercase' },
  texte: { fontFamily: fonts.body, fontSize: 15, textAlign: 'center' },
});
