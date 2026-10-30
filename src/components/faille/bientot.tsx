import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CompteButton } from '@/components/faille/compte-button';
import { SiteMap } from '@/components/faille/site-map';
import { fonts, useFaille } from '@/theme/faille';

/** Écran provisoire d'un onglet pas encore construit. */
export function Bientot({ titre }: { titre: string }) {
  const { c } = useFaille();
  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.topRow}>
          <CompteButton />
        </View>
        <Text style={[styles.title, { color: c.text }]}>{titre}</Text>
        <Text style={[styles.text, { color: c.muted }]}>Bientôt disponible.</Text>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1, paddingHorizontal: 22, paddingTop: 16 },
  topRow: { marginTop: 8, flexDirection: 'row', justifyContent: 'flex-end' },
  title: { marginTop: 14, fontFamily: fonts.title, fontSize: 58, lineHeight: 58, textTransform: 'uppercase' },
  text: { marginTop: 10, fontFamily: fonts.body, fontSize: 15 },
});
