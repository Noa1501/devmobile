import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BioOffer } from '@/components/faille/bio-offer';
import { Glass } from '@/components/faille/glass';
import { KeyboardScreen } from '@/components/faille/keyboard-screen';
import { SiteMap } from '@/components/faille/site-map';
import { Logo } from '@/components/faille/logo';
import { getBiometricKind, getBiometricLock, type BioKind } from '@/lib/biometrics';
import { homeFor } from '@/lib/routes';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

type Step = 'form' | 'done' | 'bio';

export default function ConnexionScreen() {
  const { c } = useFaille();
  const { signIn, signOut, loading, session, profile } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('form');
  const [kind, setKind] = useState<BioKind>('none');
  const [offerBio, setOfferBio] = useState(false);

  // Une fois connecté et le profil chargé : on choisit l'écran suivant.
  useEffect(() => {
    if (step !== 'done' || loading || !session) return;
    if (!profile) {
      signOut();
      setError('Profil introuvable. Demande à ton responsable de créer ton profil.');
      setStep('form');
      return;
    }
    if (profile.doit_changer_mdp) {
      router.replace('/nouveau-mdp');
      return;
    }
    if (offerBio) {
      setStep('bio');
      return;
    }
    router.replace(homeFor(profile.role));
  }, [step, loading, session, profile, offerBio, signOut]);

  async function onSubmit() {
    if (!email || !password) {
      setError('Renseigne ton email et ton mot de passe.');
      return;
    }
    setBusy(true);
    setError(null);
    const err = await signIn(email, password);
    if (err) {
      setBusy(false);
      setError(err);
      return;
    }
    const [k, lock] = await Promise.all([getBiometricKind(), getBiometricLock()]);
    setKind(k);
    setOfferBio(k !== 'none' && lock === 'unset');
    setBusy(false);
    setStep('done');
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <KeyboardScreen>
          <Logo style={styles.logo} />

          <View style={styles.hero}>
            <Text style={[styles.kicker, { color: c.muted }]}>Première connexion</Text>
            <Text style={[styles.title, { color: c.text }]}>Connexion</Text>
          </View>

          <Glass style={styles.card}>
            <View style={styles.field}>
              <Text style={[styles.kicker, { color: c.muted }]}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="prenom.nom@site.fr"
                accessibilityLabel="Email"
                placeholderTextColor={c.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="email"
                returnKeyType="next"
                style={[styles.input, { color: c.text }]}
              />
            </View>
            <View style={[styles.sep, { backgroundColor: c.line }]} />
            <View style={styles.field}>
              <Text style={[styles.kicker, { color: c.muted }]}>Mot de passe</Text>
              <View style={styles.row}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  accessibilityLabel="Mot de passe"
                  placeholderTextColor={c.muted}
                  secureTextEntry={!showPwd}
                  textContentType="password"
                  autoComplete="current-password"
                  returnKeyType="go"
                  onSubmitEditing={onSubmit}
                  style={[styles.input, styles.flex, { color: c.text }]}
                />
                <Pressable
                  onPress={() => setShowPwd((v) => !v)}
                  accessibilityRole="button"
                  hitSlop={12}>
                  <Text style={[styles.kicker, { color: c.text }]}>{showPwd ? 'Masquer' : 'Afficher'}</Text>
                </Pressable>
              </View>
            </View>
          </Glass>

          {error ? (
            <Text style={[styles.error, { color: c.text }]} accessibilityLiveRegion="polite">
              <Text style={{ color: c.signal }}>■ </Text>
              {error}
            </Text>
          ) : null}

          <Pressable
            onPress={onSubmit}
            disabled={busy}
            accessibilityRole="button"
            style={[styles.primary, { backgroundColor: c.accent, opacity: busy ? 0.7 : 1 }]}>
            {busy ? (
              <ActivityIndicator color={c.onAccent} />
            ) : (
              <Text style={[styles.primaryText, { color: c.onAccent }]}>Se connecter</Text>
            )}
          </Pressable>
      </KeyboardScreen>

      {step === 'bio' && profile ? (
        <BioOffer kind={kind} onDone={() => router.replace(homeFor(profile.role))} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  logo: { marginTop: 14, fontFamily: fonts.stencil, fontSize: 30 },
  hero: { marginTop: 70, marginBottom: 24 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  title: {
    marginTop: 10,
    fontFamily: fonts.titleBlack,
    fontSize: 72,
    lineHeight: 66,
    textTransform: 'uppercase',
  },
  card: { borderRadius: 26, paddingHorizontal: 18 },
  field: { paddingVertical: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: { fontFamily: fonts.bodySemiBold, fontSize: 17, paddingVertical: 6 },
  sep: { height: StyleSheet.hairlineWidth * 2 },
  error: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  primary: { marginTop: 18, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
