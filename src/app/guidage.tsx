import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { consigneEtage, useGuidage } from '@/lib/guidage';
import { directionTexte, ETAGE_MAX, ETAGE_MIN, etageLabel } from '@/lib/lieu';
import { fonts, useFaille } from '@/theme/faille';

type Params = {
  lat?: string;
  lon?: string;
  titre?: string;
  batiment?: string;
  etage?: string;
  precision?: string;
};

/** 23 → « 23 m », 1240 → « 1,2 km » */
function grosseDistance(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Guidage façon AirTag : flèche, distance, étage, vibrations. */
export default function GuidageScreen() {
  const { c } = useFaille();
  const p = useLocalSearchParams<Params>();
  const cible = p.lat && p.lon ? { latitude: Number(p.lat), longitude: Number(p.lon) } : null;
  const etageCible = p.etage ? p.etage : null;

  const { metres, ecart, precision, calibrer, erreur, etat } = useGuidage(cible);
  const [moi, setMoi] = useState(0);
  const etage = consigneEtage(etageCible, moi);
  const arrive = etat === 'ici' && (etage.bon || etageCible == null);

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

  // Ondes quand on est tout près.
  const cherche = etat === 'proche' || etat === 'ici';
  const pouls = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(pouls);
    pouls.value = 0;
    if (cherche) pouls.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
  }, [cherche, pouls]);
  const poulsStyle = useAnimatedStyle(() => ({
    opacity: 1 - pouls.value,
    transform: [{ scale: 0.4 + pouls.value * 0.9 }],
  }));

  // Vibrations de plus en plus rapprochées.
  const rythme =
    etat === 'ici' ? 0 : metres == null ? null : metres <= 10 ? 400 : metres <= 25 ? 800 : metres <= 60 ? 1500 : null;
  useEffect(() => {
    if (rythme == null) return;
    if (rythme === 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    const force = rythme <= 400 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light;
    const t = setInterval(() => Haptics.impactAsync(force).catch(() => {}), rythme);
    return () => clearInterval(t);
  }, [rythme]);

  const fond = arrive ? c.signal : c.bg;
  const texte = arrive ? c.onSignal : c.text;
  const doux = arrive ? c.onSignal : c.muted;
  const etageTexte = etageLabel(etageCible, true);
  const sousTitre = [p.batiment, p.precision].filter(Boolean).join(' · ');

  let grand = '';
  let petit = '';
  if (etat === 'loin' && metres != null) {
    grand = grosseDistance(metres);
    petit = ecart != null ? directionTexte(ecart) : 'Boussole indisponible';
  } else if (etat === 'proche') {
    grand = 'Tout proche';
    petit = metres != null ? `Cherche autour de toi · ~${Math.round(metres)} m` : 'Cherche autour de toi';
  } else if (etat === 'ici') {
    grand = arrive ? 'Tu y es' : etage.sens === 'monte' ? 'C’est au-dessus' : 'C’est en dessous';
    petit = arrive ? (etageTexte ?? 'Étage non précisé') : `de toi · ${etageTexte}`;
  }

  return (
    <View style={[styles.root, { backgroundColor: fond }]}>
      <SafeAreaView style={styles.flex}>
        {/* Haut */}
        <View style={styles.haut}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Fermer le guidage">
            <Glass solide interactive style={styles.rond}>
              <Text style={[styles.rondText, { color: c.text }]}>✕</Text>
            </Glass>
          </Pressable>
          <View style={styles.flex}>
            <Text style={[styles.kicker, { color: doux }]}>Guidage</Text>
            <Text style={[styles.titre, { color: texte }]} numberOfLines={1}>
              {p.titre ?? 'Anomalie'}
            </Text>
            {sousTitre ? (
              <Text style={[styles.sous, { color: doux }]} numberOfLines={1}>
                {sousTitre}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Étage : toujours visible */}
        <Glass solide style={styles.etageBloc}>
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

        {/* Centre : flèche ou ondes */}
        <View style={styles.centre}>
          {erreur ? (
            <Text style={[styles.info, { color: texte }]}>{erreur}</Text>
          ) : !cible ? (
            <Text style={[styles.info, { color: texte }]}>
              Pas de position GPS enregistrée. Repère-toi avec l’étage et la précision du lieu.
            </Text>
          ) : etat === 'attente' ? (
            <>
              <ActivityIndicator color={c.accent} size="large" />
              <Text style={[styles.info, { color: doux }]}>Recherche de ta position…</Text>
            </>
          ) : cherche ? (
            <View style={styles.zone}>
              <Animated.View style={[styles.onde, { borderColor: arrive ? c.onSignal : c.accent }, poulsStyle]} />
              <View style={[styles.point, { backgroundColor: arrive ? c.onSignal : c.accent }]} />
            </View>
          ) : (
            <Animated.View style={[styles.zone, flecheStyle]}>
              <Svg width={210} height={210} viewBox="0 0 100 100">
                <Path d="M50 4 L88 86 L50 68 L12 86 Z" fill={c.accent} />
              </Svg>
            </Animated.View>
          )}
        </View>

        {/* Distance / consigne */}
        {grand ? (
          <View style={styles.textes}>
            <Text style={[styles.grand, { color: texte }]} numberOfLines={1} adjustsFontSizeToFit>
              {grand}
            </Text>
            <Text style={[styles.petit, { color: texte }]}>{petit}</Text>
          </View>
        ) : null}

        {/* Bas */}
        <View style={styles.bas}>
          {precision != null ? (
            <Text style={[styles.kicker, { color: doux }]}>GPS ± {Math.round(precision)} m</Text>
          ) : null}
          {calibrer && etat === 'loin' ? (
            <Text style={[styles.kicker, { color: doux }]}>Boussole imprécise : fais un 8 avec le téléphone</Text>
          ) : etat === 'loin' ? (
            <Text style={[styles.kicker, { color: doux }]}>Tiens le téléphone à plat, devant toi</Text>
          ) : null}
        </View>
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
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase' },
  titre: { fontFamily: fonts.title, fontSize: 26, lineHeight: 28, textTransform: 'uppercase' },
  sous: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  etageBloc: { marginHorizontal: 16, marginTop: 14, borderRadius: 24, padding: 14, gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pastille: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12 },
  pastilleText: { fontFamily: fonts.titleBlack, fontSize: 24, lineHeight: 26, textTransform: 'uppercase' },
  consigne: { fontFamily: fonts.bodyBold, fontSize: 18 },
  moiLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pas: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pasText: { fontFamily: fonts.bodyBold, fontSize: 22 },
  moi: { fontFamily: fonts.titleBlack, fontSize: 22, minWidth: 92, textAlign: 'center', textTransform: 'uppercase' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  zone: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  onde: { position: 'absolute', width: 240, height: 240, borderRadius: 120, borderWidth: 6 },
  point: { width: 34, height: 34, borderRadius: 17 },
  info: { fontFamily: fonts.bodySemiBold, fontSize: 17, textAlign: 'center' },
  textes: { alignItems: 'center', paddingHorizontal: 16 },
  grand: { fontFamily: fonts.titleBlack, fontSize: 84, lineHeight: 88, textTransform: 'uppercase' },
  petit: { fontFamily: fonts.bodyBold, fontSize: 20, textAlign: 'center' },
  bas: { alignItems: 'center', gap: 4, paddingVertical: 16 },
});
