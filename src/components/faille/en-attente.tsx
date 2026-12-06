import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Glass } from '@/components/faille/glass';
import { titreSignalement } from '@/components/faille/signalement-row';
import { lieuTexte } from '@/lib/lieu';
import { useEnLigne } from '@/lib/reseau';
import { depuis } from '@/lib/signalements';
import { useSynchro } from '@/providers/synchro';
import { fonts, useFaille } from '@/theme/faille';

/** « ⏳ En attente d'envoi » : signalements faits sans réseau. Rien si la file est vide. */
export function EnAttente() {
  const { c } = useFaille();
  const { enAttente, envoyer, abandonner } = useSynchro();
  const enLigne = useEnLigne();

  if (enAttente.length === 0) return null;

  return (
    <View style={styles.bloc}>
      <Text style={[styles.kicker, { color: c.text }]} accessibilityRole="header">
        ⏳ En attente d’envoi · {enAttente.length}
      </Text>
      {enAttente.map((e) => (
        <Glass key={e.id} style={styles.carte}>
          <Text style={[styles.titre, { color: c.text }]} numberOfLines={1}>
            {titreSignalement(e)}
          </Text>
          <Text style={[styles.kicker, { color: c.muted }]} numberOfLines={1}>
            {[lieuTexte({ batiment: e.batiment, etage: e.etage }), depuis(e.cree_le)].filter(Boolean).join(' · ')}
          </Text>
          {e.refus ? (
            <View style={styles.refus}>
              <Text style={[styles.kicker, styles.flex, { color: c.signal }]}>Refusé : {e.refus}</Text>
              <Pressable
                onPress={() => abandonner(e.id)}
                accessibilityRole="button"
                accessibilityLabel={`Abandonner ${titreSignalement(e)}`}>
                <Text style={[styles.lien, { color: c.accent }]}>Abandonner</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={[styles.kicker, { color: c.muted }]}>Partira au retour du réseau</Text>
          )}
        </Glass>
      ))}
      {enLigne ? (
        <Pressable onPress={envoyer} accessibilityRole="button" style={styles.envoyer}>
          <Text style={[styles.lien, { color: c.accent }]}>Envoyer maintenant</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bloc: { marginTop: 14, gap: 8 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  carte: { borderRadius: 18, padding: 14, gap: 4, borderStyle: 'dashed' },
  titre: { fontFamily: fonts.bodyBold, fontSize: 16 },
  refus: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  lien: { fontFamily: fonts.bodyBold, fontSize: 15, paddingVertical: 10 },
  envoyer: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
});
