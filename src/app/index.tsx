import { Redirect, router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { ConfirmCompte, type CompteAction } from '@/components/faille/confirm-compte';
import { Glass } from '@/components/faille/glass';
import { FaceIdIcon, FingerprintIcon } from '@/components/faille/icons';
import { SiteMap } from '@/components/faille/site-map';
import { Logo } from '@/components/faille/logo';
import {
  authenticate,
  bioErreur,
  bioLabel,
  biometrieExpiree,
  getBiometricKind,
  getBiometricLock,
  type BioKind,
  type BioLock,
} from '@/lib/biometrics';
import { homeFor } from '@/lib/routes';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

type Status = 'idle' | 'scanning' | 'error';

const RING = 156;
const R = 76;
const CIRC = 2 * Math.PI * R;

export default function UnlockScreen() {
  const { c } = useFaille();
  const { loading, session, profile, unlocked, setUnlocked, signOut } = useAuth();

  const [lock, setLock] = useState<BioLock | null>(null);
  const [kind, setKind] = useState<BioKind>('none');
  const [expiree, setExpiree] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<CompteAction | null>(null);

  // Choix de l'utilisateur + biométrie disponible + règle des 30 jours.
  useEffect(() => {
    Promise.all([getBiometricLock(), getBiometricKind(), biometrieExpiree()]).then(([l, k, e]) => {
      setLock(l);
      setKind(k);
      setExpiree(e);
    });
  }, []);

  const ready = !!session && !loading && lock !== null;
  const bioOn = lock === 'on' && !unlocked;

  // Biométrie activée mais plus rien d'enregistré sur le téléphone → déconnexion complète.
  const mustReLogin = ready && !!profile && bioOn && kind === 'none';
  // Profil introuvable (réseau…) ou plus de 30 jours → on redemande le mot de passe (choix biométrique gardé).
  const mustPassword = ready && !mustReLogin && (!profile || (bioOn && kind !== 'none' && expiree));

  const needsUnlock =
    !!session && !!profile && !profile.doit_changer_mdp && bioOn && kind !== 'none' && !expiree;

  useEffect(() => {
    if (mustReLogin) signOut();
  }, [mustReLogin, signOut]);

  useEffect(() => {
    if (mustPassword) supabase.auth.signOut();
  }, [mustPassword]);

  // L'arc tourne pendant la lecture.
  const spin = useSharedValue(0);
  useEffect(() => {
    if (status === 'scanning') {
      spin.value = withRepeat(withTiming(360, { duration: 1100, easing: Easing.linear }), -1, false);
    } else {
      cancelAnimation(spin);
      spin.value = withTiming(0, { duration: 250 });
    }
  }, [status, spin]);
  const arcStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  async function unlock() {
    if (status === 'scanning') return;
    setStatus('scanning');
    setMessage('');
    const r = await authenticate("Déverrouiller l'app");
    if (r.ok) {
      setStatus('idle');
      setUnlocked(true);
      if (profile) router.replace(homeFor(profile.role)); // on y va tout de suite
      return;
    }
    if (r.cancelled) {
      setStatus('idle');
      setMessage(r.error === 'user_cancel' ? '' : 'Touchez pour réessayer');
    } else {
      setStatus('error');
      setMessage(bioErreur(r.error));
    }
  }

  // Ouvre la fenêtre biométrique automatiquement, une fois, quand l'app est bien au premier plan.
  const asked = useRef(false);
  useEffect(() => {
    if (!needsUnlock || asked.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lancer = () => {
      if (asked.current) return;
      asked.current = true;
      unlock();
    };
    const planifier = () => {
      clearTimeout(timer);
      timer = setTimeout(lancer, 400);
    };
    if (AppState.currentState === 'active') planifier();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') planifier();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [needsUnlock]);

  // ── Aiguillage ──
  if (loading || (session && lock === null) || mustReLogin || mustPassword) {
    return <View style={[styles.root, { backgroundColor: c.bg }]} />;
  }
  if (!session) return <Redirect href={'/connexion' as Href} />;
  if (profile?.doit_changer_mdp) return <Redirect href={'/nouveau-mdp' as Href} />;
  if (!needsUnlock && profile) {
    return <Redirect href={homeFor(profile.role)} />;
  }

  // ── Écran de déverrouillage ──
  const BioIcon = kind === 'face' ? FaceIdIcon : FingerprintIcon;
  const label =
    status === 'scanning'
      ? 'Lecture…'
      : message || (kind === 'face' ? "Regardez l'écran" : 'Touchez le capteur');
  const prenom = profile?.nom.split(' ')[0] ?? '';

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.safe}>
        <Logo style={styles.logo} />

        <View style={styles.hero}>
          <Text style={[styles.kicker, { color: c.muted }]}>Site Nord · {prenom}</Text>
          <Text style={[styles.title, { color: c.text }]}>{'Bon\nretour.'}</Text>
        </View>

        <View style={styles.bottom}>
          <View style={styles.ring}>
            <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
              <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={c.rim} strokeWidth={1} fill="none" />
            </Svg>
            <Animated.View style={[StyleSheet.absoluteFill, arcStyle]}>
              <Svg width={RING} height={RING}>
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={R}
                  stroke={status === 'error' ? c.signal : c.accent}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeDasharray={`${CIRC * 0.23} ${CIRC}`}
                  fill="none"
                  transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                />
              </Svg>
            </Animated.View>
            <Pressable
              onPress={unlock}
              disabled={status === 'scanning'}
              accessibilityRole="button"
              accessibilityLabel={`Déverrouiller avec ${bioLabel(kind)}`}>
              <Glass interactive style={styles.fingerBtn}>
                <BioIcon size={58} color={c.accent} />
              </Glass>
            </Pressable>
          </View>

          <Text
            style={[styles.kicker, styles.center, { color: status === 'error' ? c.text : c.muted }]}
            accessibilityLiveRegion="polite">
            {label}
          </Text>

          <View style={styles.links}>
            <Pressable onPress={() => setConfirm('password')} accessibilityRole="button" hitSlop={10}>
              <Text style={[styles.link, { color: c.text }]}>Utiliser mon mot de passe</Text>
            </Pressable>
            <Pressable onPress={() => setConfirm('switch')} accessibilityRole="button" hitSlop={10}>
              <Text style={[styles.link, { color: c.muted }]}>Utiliser un autre compte</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <ConfirmCompte action={confirm} onClose={() => setConfirm(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1, paddingHorizontal: 24 },
  logo: { marginTop: 8, fontFamily: fonts.stencil, fontSize: 30 },
  hero: { marginTop: 110 },
  kicker: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.3 },
  center: { textAlign: 'center', paddingHorizontal: 24 },
  title: {
    marginTop: 12,
    fontFamily: fonts.titleBlack,
    fontSize: 92,
    lineHeight: 80,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 36, alignItems: 'center', gap: 18 },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  fingerBtn: { width: 128, height: 128, borderRadius: 64, alignItems: 'center', justifyContent: 'center' },
  links: { marginTop: 6, alignItems: 'center', gap: 14 },
  link: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
});
