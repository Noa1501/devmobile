import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { consigneEtage, useGuidage } from '@/lib/guidage';
import { directionTexte, ETAGE_MAX, ETAGE_MIN, etageLabel } from '@/lib/lieu';
import { urlPhoto } from '@/lib/signalements';
import { stopVibration, succes, toc } from '@/lib/vibrer';
import { fonts, useFaille } from '@/theme/faille';

type Params = {
  lat?: string;
  lon?: string;
  titre?: string;
  batiment?: string;
  etage?: string;
  precision?: string;
  /** Précision GPS du point enregistré (m). */
  rayon?: string;
  /** Chemin de la photo dans le stockage. */
  photo?: string;
};

/** 14 → « 14 m », 47 → « 45 m », 234 → « 230 m », 1240 → « 1,2 km » (arrondi selon la distance). */
function grosseDistance(m: number) {
  if (m >= 1000) return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  const pas = m < 20 ? 1 : m < 100 ? 5 : 10;
  return `${Math.round(m / pas) * pas} m`;
}

/** Guidage en deux temps : flèche jusqu'à la zone, puis photo + carte pour trouver l'endroit exact. */
export default function GuidageScreen() {
  const { c } = useFaille();
  const p = useLocalSearchParams<Params>();
  const cible = p.lat && p.lon ? { latitude: Number(p.lat), longitude: Number(p.lon) } : null;
  const rayonCible = p.rayon ? Number(p.rayon) : null;
  const etageCible = p.etage ? p.etage : null;

  const { position, metres, ecart, precision, rayon, calibrer, erreur, etat } = useGuidage(cible, rayonCible);
  const [moi, setMoi] = useState(0);
  const etage = consigneEtage(etageCible, moi);

  // Photo du problème (lien sécurisé, chargé une fois).
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!p.photo) return;
    let actif = true;
    urlPhoto(p.photo)
      .then((u) => actif && setPhotoUrl(u))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [p.photo]);

  // Flèche : rotation lissée, toujours par le plus court chemin.
  const rot = useSharedValue(0);
  const visee = useRef(0);
  useEffect(() => {
    if (ecart == null) return;
    const d = ((((ecart - visee.current) % 360) + 540) % 360) - 180;
    visee.current += d;
    rot.value = withSpring(visee.current, { damping: 20, stiffness: 90 });
  }, [ecart, rot]);
  const flecheStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));

  // Distance jusqu'au bord de la zone de recherche.
  const reste = metres != null ? Math.max(0, metres - rayon) : null;

  // Vibrations : de plus en plus rapprochées jusqu'à la zone, une vibration de succès en y entrant.
  const rythme =
    etat === 'zone'
      ? 0
      : reste == null
        ? null
        : reste <= 15
          ? 800
          : reste <= 50
            ? 1500
            : reste <= 150
              ? 2500
              : null;
  useEffect(() => {
    if (rythme == null) return;
    if (rythme === 0) {
      succes();
      return stopVibration;
    }
    toc(rythme <= 800);
    const t = setInterval(() => toc(rythme <= 800), rythme);
    return () => {
      clearInterval(t);
      stopVibration();
    };
  }, [rythme]);

  const etageTexte = etageLabel(etageCible, true);
  const delta = Math.max(0.0006, (rayon * 3) / 111_000);

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SafeAreaView style={styles.flex}>
        {/* Haut */}
        <View style={styles.haut}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Fermer le guidage">
            <Glass solide interactive style={styles.rond}>
              <Text style={[styles.rondText, { color: c.text }]}>✕</Text>
            </Glass>
          </Pressable>
          <View style={styles.flex}>
            <Text style={[styles.kicker, styles.gauche, { color: c.muted }]}>Guidage</Text>
            <Text style={[styles.titre, { color: c.text }]} numberOfLines={1}>
              {p.titre ?? 'Anomalie'}
            </Text>
            {p.batiment ? (
              <Text style={[styles.sous, { color: c.muted }]} numberOfLines={1}>
                {p.batiment}
              </Text>
            ) : null}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.contenu} showsVerticalScrollIndicator={false}>
          {/* Étage : toujours visible */}
          <Glass solide style={styles.bloc}>
            <View style={styles.ligne}>
              <Text style={[styles.kicker, { color: c.muted }]}>Étage de l’anomalie</Text>
              <View
                style={[
                  styles.pastille,
                  etageTexte ? { backgroundColor: c.signal } : { borderWidth: 1.5, borderColor: c.muted },
                ]}>
                <Text style={[styles.pastilleText, { color: etageTexte ? c.onSignal : c.muted }]}>
                  {etageTexte ?? 'Non précisé'}
                </Text>
              </View>
            </View>

            {etageCible != null ? (
              <>
                <Text style={[styles.consigne, { color: c.text }]}>
                  {etage.bon ? '✓ ' : etage.sens === 'monte' ? '↑ ' : '↓ '}
                  {etage.texte}
                </Text>
                <View style={styles.ligne}>
                  <Text style={[styles.moiLabel, { color: c.muted }]}>Tu es à :</Text>
                  <View style={styles.stepper}>
                    <Pressable
                      onPress={() => setMoi((m) => Math.max(ETAGE_MIN, m - 1))}
                      accessibilityRole="button"
                      accessibilityLabel="Étage en dessous"
                      style={[styles.pas, { borderColor: c.line }]}>
                      <Text style={[styles.pasText, { color: c.text }]}>−</Text>
                    </Pressable>
                    <Text style={[styles.moi, { color: c.text }]}>{etageLabel(String(moi))}</Text>
                    <Pressable
                      onPress={() => setMoi((m) => Math.min(ETAGE_MAX, m + 1))}
                      accessibilityRole="button"
                      accessibilityLabel="Étage au-dessus"
                      style={[styles.pas, { borderColor: c.line }]}>
                      <Text style={[styles.pasText, { color: c.text }]}>+</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            ) : null}
          </Glass>

          {erreur ? (
            <Text style={[styles.info, { color: c.text }]}>{erreur}</Text>
          ) : !cible ? (
            <Text style={[styles.info, { color: c.text }]}>
              Pas de position GPS enregistrée. Repère-toi avec l’étage et la précision du lieu.
            </Text>
          ) : etat === 'attente' ? (
            <View style={styles.centre}>
              <ActivityIndicator color={c.accent} size="large" />
              <Text style={[styles.info, { color: c.muted }]}>Recherche de ta position…</Text>
            </View>
          ) : etat === 'loin' ? (
            /* ── Approche : flèche jusqu'à la zone ── */
            <View style={styles.centre}>
              <Animated.View style={[styles.fleche, flecheStyle]}>
                <Svg width={200} height={200} viewBox="0 0 100 100">
                  <Path d="M50 4 L88 86 L50 68 L12 86 Z" fill={c.accent} />
                </Svg>
              </Animated.View>
              <Text style={[styles.grand, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {grosseDistance(reste ?? 0)}
              </Text>
              <Text style={[styles.petit, { color: c.text }]}>
                {ecart != null ? directionTexte(ecart) : 'Boussole indisponible'}
              </Text>
              <Text style={[styles.kicker, { color: c.muted }]}>jusqu’à la zone de recherche</Text>
            </View>
          ) : (
            /* ── Zone de recherche : photo + carte ── */
            <>
              <View style={[styles.bandeau, { backgroundColor: c.signal }]}>
                <Text style={[styles.bandeauTitre, { color: c.onSignal }]}>Dans la zone</Text>
                <Text style={[styles.bandeauTexte, { color: c.onSignal }]}>
                  Cherche autour de toi · rayon ~{Math.round(rayon)} m
                </Text>
              </View>

              {photoUrl ? (
                <Image
                  source={{ uri: photoUrl }}
                  style={[styles.photo, { borderColor: c.line }]}
                  contentFit="cover"
                  accessibilityLabel="Photo du problème"
                />
              ) : (
                <Glass solide style={styles.bloc}>
                  <Text style={[styles.info, { color: c.muted }]}>
                    {p.photo ? 'Chargement de la photo…' : 'Pas de photo : repère-toi avec l’étage et la précision.'}
                  </Text>
                </Glass>
              )}

              {p.precision ? (
                <Glass solide style={styles.bloc}>
                  <Text style={[styles.kicker, { color: c.muted }]}>Précision du lieu</Text>
                  <Text style={[styles.precision, { color: c.text }]}>{p.precision}</Text>
                </Glass>
              ) : null}

              <View style={[styles.carte, { borderColor: c.line }]}>
                <MapView
                  style={StyleSheet.absoluteFill}
                  provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
                  mapType="hybrid"
                  region={{ ...cible, latitudeDelta: delta, longitudeDelta: delta }}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                  toolbarEnabled={false}>
                  <Circle
                    center={cible}
                    radius={rayon}
                    fillColor="rgba(255,116,72,0.18)"
                    strokeColor={c.accent}
                    strokeWidth={2}
                  />
                  <Marker coordinate={cible} pinColor={c.accent} />
                  {position ? (
                    <Marker coordinate={position} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                      <View style={styles.moiPoint} />
                    </Marker>
                  ) : null}
                </MapView>
              </View>

              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                style={[styles.trouve, { backgroundColor: c.accent }]}>
                <Text style={[styles.trouveText, { color: c.onAccent }]}>✓ Je l’ai trouvé</Text>
              </Pressable>
            </>
          )}

          {/* Bas */}
          <View style={styles.bas}>
            {precision != null ? (
              <Text style={[styles.kicker, { color: c.muted }]}>GPS ± {Math.round(precision)} m</Text>
            ) : null}
            {etat === 'loin' ? (
              <Text style={[styles.kicker, { color: c.muted }]}>
                {calibrer ? 'Boussole imprécise : fais un 8 avec le téléphone' : 'Tiens le téléphone à plat, devant toi'}
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  haut: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  rond: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  rondText: { fontFamily: fonts.bodyBold, fontSize: 18 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase', textAlign: 'center' },
  gauche: { textAlign: 'left' },
  titre: { fontFamily: fonts.title, fontSize: 26, lineHeight: 28, textTransform: 'uppercase' },
  sous: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  contenu: { padding: 16, gap: 14, paddingBottom: 32 },
  bloc: { borderRadius: 24, padding: 14, gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pastille: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12 },
  pastilleText: { fontFamily: fonts.titleBlack, fontSize: 24, lineHeight: 26, textTransform: 'uppercase' },
  consigne: { fontFamily: fonts.bodyBold, fontSize: 18 },
  moiLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pas: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pasText: { fontFamily: fonts.bodyBold, fontSize: 22 },
  moi: { fontFamily: fonts.titleBlack, fontSize: 22, minWidth: 92, textAlign: 'center', textTransform: 'uppercase' },
  centre: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  fleche: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  info: { fontFamily: fonts.bodySemiBold, fontSize: 17, textAlign: 'center' },
  grand: { fontFamily: fonts.titleBlack, fontSize: 84, lineHeight: 88, textTransform: 'uppercase' },
  petit: { fontFamily: fonts.bodyBold, fontSize: 20, textAlign: 'center' },
  bandeau: { borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  bandeauTitre: { fontFamily: fonts.titleBlack, fontSize: 30, lineHeight: 32, textTransform: 'uppercase' },
  bandeauTexte: { fontFamily: fonts.bodyBold, fontSize: 15 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 22, borderWidth: 1 },
  precision: { fontFamily: fonts.bodyBold, fontSize: 20, textAlign: 'center' },
  carte: { height: 200, borderRadius: 22, overflow: 'hidden', borderWidth: 1 },
  moiPoint: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#2F80FF',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  trouve: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  trouveText: { fontFamily: fonts.bodyBold, fontSize: 17 },
  bas: { alignItems: 'center', gap: 4, paddingTop: 4 },
});
