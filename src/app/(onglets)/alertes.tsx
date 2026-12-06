import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import { Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { CompteButton } from '@/components/faille/compte-button';
import { Glass } from '@/components/faille/glass';
import { BoltIcon, FaceIdIcon, FingerprintIcon } from '@/components/faille/icons';
import { NAV_BAR_ESPACE } from '@/components/faille/nav-bar';
import { SiteMap } from '@/components/faille/site-map';
import type { Alerte, TypeAlerte } from '@/lib/alertes';
import {
  authenticate,
  bioErreur,
  bioLabel,
  getBiometricKind,
  getBiometricLock,
  marquerConnexionMotDePasse,
  setBiometricLock,
  type BioKind,
} from '@/lib/biometrics';
import { etatPermission, notificationTest, type EtatPermission } from '@/lib/notifications';
import { depuis } from '@/lib/signalements';
import { HorsLigne, InfoCache } from '@/components/faille/etat-donnees';
import { useAlertes } from '@/providers/alertes';
import { useAuth } from '@/providers/auth';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

// ── Petites icônes ──
type I = { color: string; size?: number };
const ic = (size = 20) =>
  ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;
const BellIcon = ({ color, size }: I) => (
  <Svg {...ic(size)} stroke={color}>
    <Path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10z" />
    <Path d="M10 20a2 2 0 0 0 4 0" />
  </Svg>
);
const CheckIcon = ({ color, size }: I) => (
  <Svg {...ic(size)} stroke={color} strokeWidth={2.4}>
    <Path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
);
const CrossIcon = ({ color, size }: I) => (
  <Svg {...ic(size)} stroke={color} strokeWidth={2.4}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
const ClockIcon = ({ color, size }: I) => (
  <Svg {...ic(size)} stroke={color}>
    <Circle cx={12} cy={12} r={8.5} />
    <Path d="M12 7.5V12l3 2" />
  </Svg>
);
const AgainIcon = ({ color, size }: I) => (
  <Svg {...ic(size)} stroke={color}>
    <Path d="M20 11a8 8 0 1 0-2.3 5.7" />
    <Path d="M20 5v6h-6" />
  </Svg>
);
const DoubleCheckIcon = ({ color }: I) => (
  <Svg {...ic(20)} stroke={color}>
    <Path d="m2 12.5 4.5 4.5L15 8.5" />
    <Path d="m11 16 1 1 8.5-8.5" />
  </Svg>
);
const Chevron = ({ color }: I) => (
  <Svg {...ic(16)} stroke={color}>
    <Path d="m9 6 6 6-6 6" />
  </Svg>
);

/** Interrupteur dessiné comme sur la maquette. */
function Interrupteur({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { c } = useFaille();
  return (
    <Pressable
      hitSlop={CIBLE}
      onPress={() => onChange(!on)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      hitSlop={8}
      style={[
        styles.track,
        { backgroundColor: on ? c.accent : c.line, justifyContent: on ? 'flex-end' : 'flex-start', opacity: disabled ? 0.4 : 1 },
      ]}>
      <View style={[styles.knob, { backgroundColor: on ? c.onAccent : c.surface }]} />
    </Pressable>
  );
}

export default function AlertesScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const {
    alertes,
    nonLues,
    chargement,
    erreur,
    cache,
    horsLigne,
    reglages,
    recharger,
    lire,
    toutLire,
    repondre,
    changerReglages,
  } = useAlertes();

  const [kind, setKind] = useState<BioKind>('none');
  const [bio, setBio] = useState(false);
  const [message, setMessage] = useState<{ texte: string; reglages?: boolean } | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [permission, setPermission] = useState<EtatPermission | null>(null);

  useEffect(() => {
    Promise.all([getBiometricKind(), getBiometricLock()]).then(([k, l]) => {
      setKind(k);
      setBio(l === 'on');
    });
    etatPermission().then(setPermission);
  }, []);

  const tech = profile?.role === 'technicien' || profile?.role === 'admin';

  function ouvrir(a: Alerte) {
    if (!a.lu) lire(a.id);
    if (a.signalement_id) router.push(`/signalement/${a.signalement_id}` as Href);
  }

  async function reponse(a: Alerte, ok: boolean) {
    setEnCours(a.id);
    setMessage(null);
    try {
      await repondre(a.id, ok);
    } catch (e) {
      setMessage({ texte: e instanceof Error ? e.message : 'Échec, réessayez.' });
    } finally {
      setEnCours(null);
    }
  }

  async function basculerNotifications(v: boolean) {
    setMessage(null);
    const ok = await changerReglages({ notifications: v });
    if (!ok) setMessage({ texte: 'Autorisez les notifications dans les réglages du téléphone.', reglages: true });
    setPermission(await etatPermission());
  }

  async function tester() {
    setMessage(null);
    try {
      await notificationTest();
      setMessage({ texte: 'Notification envoyée : regarde en haut de l’écran.' });
    } catch (e) {
      setMessage({ texte: e instanceof Error ? e.message : 'Échec du test.', reglages: true });
    } finally {
      setPermission(await etatPermission());
    }
  }

  async function basculerBio(v: boolean) {
    setMessage(null);
    if (!v) {
      await setBiometricLock('off');
      setBio(false);
      return;
    }
    const r = await authenticate(`Activer ${bioLabel(kind)}`);
    if (!r.ok) {
      if (!r.cancelled) setMessage({ texte: bioErreur(r.error) });
      return;
    }
    await setBiometricLock('on');
    await marquerConnexionMotDePasse(); // relance les 30 jours à partir de maintenant
    setBio(true);
  }

  function icone(t: TypeAlerte) {
    switch (t) {
      case 'urgence':
        return { bg: c.signal, el: <BoltIcon size={18} color={c.onSignal} /> };
      case 'rouvert':
        return { bg: c.signal, el: <AgainIcon size={18} color={c.onSignal} /> };
      case 'pris':
        return { bg: c.accent, el: <ClockIcon size={18} color={c.onAccent} /> };
      case 'resolu':
        return { bg: c.accent, el: <CheckIcon size={18} color={c.onAccent} /> };
      default:
        return { bg: undefined, el: <BellIcon size={18} color={c.text} /> };
    }
  }

  const BioIcon = kind === 'face' ? FaceIdIcon : FingerprintIcon;
  const prefs = [
    {
      k: 'notif',
      titre: 'Notifications',
      el: <BellIcon size={18} color={c.text} />,
      on: reglages.notifications,
      set: basculerNotifications,
      visible: true,
    },
    {
      k: 'urg',
      titre: 'Urgences seulement',
      el: <BoltIcon size={18} color={c.text} />,
      on: reglages.urgencesSeules,
      set: (v: boolean) => changerReglages({ urgencesSeules: v }),
      visible: tech,
      disabled: !reglages.notifications,
    },
    {
      k: 'bio',
      titre: kind === 'face' ? 'Face ID' : 'Empreinte',
      el: <BioIcon size={18} color={c.text} />,
      on: bio,
      set: basculerBio,
      visible: true,
      disabled: kind === 'none',
      note: kind === 'none' ? 'Indisponible' : undefined,
    },
  ].filter((p) => p.visible);

  function carteAlerte(a: Alerte) {
    const i = icone(a.type);
    const question = a.type === 'resolu' && !a.reponse;
    const sous = [a.texte, depuis(a.created_at)].filter(Boolean).join(' · ');
    return (
      <Pressable
        onPress={() => ouvrir(a)}
        accessibilityRole="button"
        accessibilityLabel={`${a.lu ? '' : 'Non lue. '}${a.titre}. ${sous}`}>
        <Glass style={styles.card}>
          <View
            style={[styles.typeIcon, i.bg ? { backgroundColor: i.bg } : { borderWidth: 1, borderColor: c.line }]}>
            {i.el}
          </View>
          <View style={styles.flex}>
            <View style={styles.titreRow}>
              <Text
                style={[styles.cardTitre, { color: c.text, fontFamily: a.lu ? fonts.bodyMedium : fonts.bodyBold }]}
                numberOfLines={2}>
                {a.titre}
              </Text>
              {!a.lu ? <View style={[styles.nonLu, { backgroundColor: c.accent }]} /> : null}
            </View>
            <Text style={[styles.kicker, { color: c.muted, marginTop: 3 }]} numberOfLines={1}>
              {sous}
            </Text>
            {a.reponse ? (
              <Text style={[styles.kicker, { color: c.text, marginTop: 6 }]}>
                {a.reponse === 'ok' ? 'Merci, c’est noté.' : 'Rouvert, un technicien va repasser.'}
              </Text>
            ) : null}
          </View>
          {question ? (
            <View style={styles.reponses}>
              <Pressable
                hitSlop={CIBLE}
                onPress={() => reponse(a, false)}
                disabled={enCours === a.id}
                accessibilityRole="button"
                accessibilityLabel="Non, toujours là"
                style={[styles.rond, { borderColor: c.line, opacity: enCours === a.id ? 0.4 : 1 }]}>
                <CrossIcon size={16} color={c.text} />
              </Pressable>
              <Pressable
                hitSlop={CIBLE}
                onPress={() => reponse(a, true)}
                disabled={enCours === a.id}
                accessibilityRole="button"
                accessibilityLabel="Oui, c'est réparé"
                style={[styles.rond, { backgroundColor: c.accent, borderColor: c.accent, opacity: enCours === a.id ? 0.4 : 1 }]}>
                <CheckIcon size={16} color={c.onAccent} />
              </Pressable>
            </View>
          ) : a.signalement_id ? (
            <Chevron color={c.muted} />
          ) : null}
        </Glass>
      </Pressable>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.flex} edges={['top']}>
        <FlashList
          data={alertes}
          keyExtractor={(a) => a.id}
          extraData={enCours}
          contentContainerStyle={{ ...styles.scroll, paddingBottom: NAV_BAR_ESPACE + insets.bottom }}
          refreshControl={<RefreshControl refreshing={chargement} onRefresh={recharger} tintColor={c.text} />}
          ItemSeparatorComponent={Espace}
          ListHeaderComponent={
            <View style={styles.entete}>
              <View style={styles.topRow}>
                <CompteButton />
              </View>

              <View style={styles.header}>
                <Text style={[styles.title, { color: c.text }]}>Alertes</Text>
                {nonLues > 0 ? (
                  <Pressable onPress={toutLire} accessibilityRole="button" accessibilityLabel="Tout marquer comme lu">
                    <Glass interactive style={styles.iconBtn}>
                      <DoubleCheckIcon color={c.text} />
                    </Glass>
                  </Pressable>
                ) : null}
              </View>

              {erreur ? (
                <Text style={[styles.erreur, { color: c.text }]}>
                  <Text style={{ color: c.signal }}>■ </Text>
                  {erreur}
                </Text>
              ) : null}
              <InfoCache date={cache} />
            </View>
          }
          ListEmptyComponent={
            horsLigne ? (
              <HorsLigne />
            ) : chargement ? null : (
              <Glass style={styles.card}>
                <Text style={[styles.vide, { color: c.muted }]}>Aucune alerte pour l&apos;instant.</Text>
              </Glass>
            )
          }
          renderItem={({ item }) => carteAlerte(item)}
          ListFooterComponent={
            <View>
              {/* Réglages */}
              <Text style={[styles.kicker, styles.section, { color: c.muted }]}>Réglages</Text>
              <Glass style={styles.prefs}>
                {prefs.map((p, i) => (
                  <View key={p.k} style={[styles.pref, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
                    {p.el}
                    <Text style={[styles.prefTitre, { color: c.text }]}>{p.titre}</Text>
                    {p.note ? <Text style={[styles.kicker, { color: c.muted }]}>{p.note}</Text> : null}
                    <Interrupteur on={p.on} onChange={p.set} label={p.titre} disabled={p.disabled} />
                  </View>
                ))}
              </Glass>

              <View style={styles.test}>
                <Text style={[styles.kicker, styles.flex, { color: c.muted }]}>
                  {permission === 'autorisees'
                    ? 'Notifications autorisées par le téléphone'
                    : permission === 'refusees'
                      ? 'Notifications refusées par le téléphone'
                      : permission === 'a-demander'
                        ? 'Permission pas encore demandée'
                        : ''}
                </Text>
                <Pressable onPress={tester} accessibilityRole="button" hitSlop={8}>
                  <Glass interactive style={styles.testBtn}>
                    <Text style={[styles.testText, { color: c.text }]}>Tester</Text>
                  </Glass>
                </Pressable>
              </View>

              {message ? (
                <View style={styles.message}>
                  <Text style={[styles.erreur, { color: c.text, marginTop: 0 }]} accessibilityLiveRegion="polite">
                    <Text style={{ color: c.signal }}>■ </Text>
                    {message.texte}
                  </Text>
                  {message.reglages ? (
                    <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" hitSlop={8}>
                      <Text style={[styles.lien, { color: c.accent }]}>Ouvrir les réglages</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          }
        />
      </SafeAreaView>
    </View>
  );
}

/** Espace de 8 px entre deux cartes. */
const Espace = () => <View style={styles.espace} />;

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 22, paddingTop: 16 },
  topRow: { marginTop: 8, flexDirection: 'row', justifyContent: 'flex-end' },
  header: { marginTop: 14, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  title: { fontFamily: fonts.title, fontSize: 58, lineHeight: 58, textTransform: 'uppercase' },
  iconBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14 },
  entete: { paddingBottom: 16 },
  espace: { height: 8 },
  card: { borderRadius: 24, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  vide: { flex: 1, paddingVertical: 8, fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
  typeIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  titreRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitre: { flexShrink: 1, fontSize: 15.5 },
  nonLu: { width: 8, height: 8, borderRadius: 4 },
  reponses: { flexDirection: 'row', gap: 6 },
  rond: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  message: { marginTop: 14, gap: 6 },
  lien: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  section: { marginTop: 24, marginBottom: 10 },
  prefs: { borderRadius: 26, paddingHorizontal: 16 },
  pref: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  prefTitre: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 15.5 },
  track: { width: 50, height: 30, borderRadius: 15, padding: 3, flexDirection: 'row' },
  knob: { width: 24, height: 24, borderRadius: 12 },
  test: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  testBtn: { height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center' },
  testText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
