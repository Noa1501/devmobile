import { router, type Href } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import { Glass } from '@/components/faille/glass';
import { distance, distanceTexte, etageLabel, type Coord } from '@/lib/lieu';
import { usePosition } from '@/lib/position';
import { fonts, useFaille } from '@/theme/faille';

type Props = {
  batiment: string | null | undefined;
  etage: string | null | undefined;
  /** Salle, couloir, repère… */
  precision: string | null | undefined;
  coord: Coord | null;
  /** Précision GPS du point enregistré (m), pour la zone de recherche. */
  rayon?: number | null;
  /** Photo du problème (chemin dans le stockage), montrée près du but. */
  photo?: string | null;
  /** Titre affiché en haut du guidage (sinon la zone). */
  titre?: string;
  /** Signalement à centrer sur l'onglet Carte (bouton « Sur la carte »). */
  signalementId?: string;
  /** Sans mini-carte (carte « En cours », clôture). */
  compact?: boolean;
};

/** « Où aller » : zone, étage en très gros, précision, distance, mini-carte, guidage. */
export function LieuBloc({ batiment, etage, precision, coord, rayon, photo, titre, signalementId, compact }: Props) {
  const { c } = useFaille();
  const { position } = usePosition(!!coord);

  const etageTexte = etageLabel(etage, true);
  const loin = coord && position ? distanceTexte(distance(position, coord)) : null;
  const voirCarte = signalementId ? () => router.push(`/carte?focus=${signalementId}` as Href) : undefined;

  // Guidage façon AirTag : utile dès qu'on a une position ou au moins un étage.
  const peutGuider = !!coord || etage != null;
  function guider() {
    const q = new URLSearchParams();
    if (coord) {
      q.set('lat', String(coord.latitude));
      q.set('lon', String(coord.longitude));
    }
    q.set('titre', titre ?? batiment ?? 'Anomalie');
    if (batiment) q.set('batiment', batiment);
    if (etage != null) q.set('etage', etage);
    if (precision) q.set('precision', precision);
    if (rayon != null) q.set('rayon', String(Math.round(rayon)));
    if (photo) q.set('photo', photo);
    router.push(`/guidage?${q.toString()}` as Href);
  }

  return (
    <Glass style={styles.bloc}>
      <Text style={[styles.zone, { color: c.text }]} numberOfLines={2}>
        {batiment ?? 'Zone non précisée'}
      </Text>

      <View
        style={[
          styles.etage,
          etageTexte ? { backgroundColor: c.signal } : { borderWidth: 1.5, borderColor: c.muted },
        ]}
        accessibilityLabel={etageTexte ?? 'Étage non précisé'}>
        <Text style={[styles.etageText, { color: etageTexte ? c.onSignal : c.muted }]}>
          {etageTexte ?? 'Étage non précisé'}
        </Text>
      </View>

      {precision ? <Text style={[styles.precision, { color: c.text }]}>{precision}</Text> : null}
      {loin ? <Text style={[styles.kicker, { color: c.muted }]}>{loin} de toi</Text> : null}

      {!compact && coord ? (
        <Pressable
          onPress={voirCarte}
          disabled={!voirCarte}
          accessibilityRole="button"
          accessibilityLabel="Voir sur la carte"
          style={[styles.mini, { borderColor: c.line }]}>
          <MapView
            style={StyleSheet.absoluteFill}
            provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
            liteMode
            mapType="hybrid"
            region={{ ...coord, latitudeDelta: 0.002, longitudeDelta: 0.002 }}
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            toolbarEnabled={false}
            pointerEvents="none">
            <Marker coordinate={coord} pinColor={c.accent} />
          </MapView>
        </Pressable>
      ) : null}

      {peutGuider || voirCarte ? (
        <View style={styles.btns}>
          {peutGuider ? (
            <Pressable
              onPress={guider}
              accessibilityRole="button"
              accessibilityLabel="Me guider jusqu'à l'anomalie"
              style={[styles.btn, styles.flex, { backgroundColor: c.accent }]}>
              <Text style={[styles.btnText, { color: c.onAccent }]}>➜ Guider</Text>
            </Pressable>
          ) : null}
          {voirCarte ? (
            <Pressable onPress={voirCarte} accessibilityRole="button" style={!peutGuider ? styles.flex : undefined}>
              <Glass interactive style={styles.btn}>
                <Text style={[styles.btnText, { color: c.text }]}>Sur la carte</Text>
              </Glass>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Glass>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bloc: { borderRadius: 26, padding: 16, gap: 8 },
  zone: { fontFamily: fonts.title, fontSize: 28, lineHeight: 28, textTransform: 'uppercase' },
  etage: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12 },
  etageText: { fontFamily: fonts.titleBlack, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', letterSpacing: 0.5 },
  precision: { fontFamily: fonts.bodySemiBold, fontSize: 16 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  mini: { marginTop: 4, height: 140, borderRadius: 18, overflow: 'hidden', borderWidth: 1 },
  btns: { marginTop: 4, flexDirection: 'row', gap: 8 },
  btn: { height: 46, paddingHorizontal: 18, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 15 },
});
