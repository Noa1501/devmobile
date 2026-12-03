import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEnLigne } from '@/lib/reseau';
import { fonts, useFaille } from '@/theme/faille';

/** Pastille « Hors ligne », par-dessus tous les écrans. Ne bloque aucun toucher. */
export function BandeauReseau() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const enLigne = useEnLigne();

  if (enLigne) return null;

  return (
    <View style={[styles.zone, { top: insets.top + 4 }]} pointerEvents="none">
      <Animated.View
        entering={FadeIn}
        exiting={FadeOut}
        style={[styles.pastille, { backgroundColor: c.signal }]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel="Hors ligne. Les données enregistrées sur le téléphone sont affichées.">
        <Text style={[styles.texte, { color: c.onSignal }]}>
          ● Hors ligne <Text style={styles.leger}>· données enregistrées</Text>
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  zone: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100, elevation: 100 },
  pastille: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  texte: { fontFamily: fonts.bodyBold, fontSize: 14 },
  leger: { fontFamily: fonts.bodyMedium },
});
