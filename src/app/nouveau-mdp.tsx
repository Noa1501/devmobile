import { Redirect, router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BioOffer } from '@/components/faille/bio-offer';
import { ConfirmCompte } from '@/components/faille/confirm-compte';
import { Glass } from '@/components/faille/glass';
import { KeyboardScreen } from '@/components/faille/keyboard-screen';
import { SiteMap } from '@/components/faille/site-map';
import { Logo } from '@/components/faille/logo';
import { getBiometricKind, getBiometricLock, type BioKind } from '@/lib/biometrics';
import { homeFor } from '@/lib/routes';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

export default function NouveauMdpScreen() {
  const { c } = useFaille();
  const { session, profile, changePassword } = useAuth();

  const [pwd, setPwd] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<BioKind | null>(null);
  const [quitter, setQuitter] = useState(false);

  if (!session || !profile) return <Redirect href={'/' as Href} />;

  // Règles vérifiées à chaque frappe.
  const rules = [
    { label: '8 caractères minimum', ok: pwd.length >= 8 },
    { label: 'Au moins un chiffre', ok: /\d/.test(pwd) },
    { label: 'Les deux mots de passe sont identiques', ok: pwd.length > 0 && pwd === confirm },
  ];
  const valid = rules.every((r) => r.ok);
  const prenom = profile.nom.split(' ')[0];

  const goHome = () => router.replace(homeFor(profile.role));

  async function onSave() {
    if (!valid) return;
    setBusy(true);
    setError(null);
    const err = await changePassword(pwd);
    if (err) {
      setBusy(false);
      setError(err);
      return;
    }
    const [k, lock] = await Promise.all([getBiometricKind(), getBiometricLock()]);
    setBusy(false);
    if (k !== 'none' && lock === 'unset') setOffer(k);
    else goHome();
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <KeyboardScreen>
          <View style={styles.top}>
            <Logo style={styles.logo} />
            <Pressable onPress={() => setQuitter(true)} accessibilityRole="button" hitSlop={12}>
              <Text style={[styles.kicker, { color: c.text }]}>Quitter</Text>
            </Pressable>
          </View>

          <View style={styles.hero}>
            <Text style={[styles.kicker, { color: c.muted }]}>Bienvenue, {prenom}</Text>
            <Text style={[styles.title, { color: c.text }]}>{'Ton mot\nde passe'}</Text>
          </View>

          <Glass style={styles.card}>
            <View style={styles.field}>
              <Text style={[styles.kicker, { color: c.muted }]}>Nouveau mot de passe</Text>
              <TextInput
                value={pwd}
                onChangeText={setPwd}
                accessibilityLabel="Nouveau mot de passe"
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, { color: c.text }]}
              />
            </View>
            <View style={[styles.sep, { backgroundColor: c.line }]} />
            <View style={styles.field}>
              <Text style={[styles.kicker, { color: c.muted }]}>Confirmer</Text>
              <TextInput
                value={confirm}
                onChangeText={setConfirm}
                accessibilityLabel="Confirmer le mot de passe"
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={onSave}
                style={[styles.input, { color: c.text }]}
              />
            </View>
          </Glass>

          <View style={styles.rules}>
            {rules.map((r) => (
              <View key={r.label} style={styles.rule}>
                <View
                  style={[
                    styles.dot,
                    r.ok ? { backgroundColor: c.accent } : { borderWidth: 1.5, borderColor: c.muted },
                  ]}>
                  {r.ok ? (
                    <Svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={c.onAccent} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="m5 12.5 4.5 4.5L19 7.5" />
                    </Svg>
                  ) : null}
                </View>
                <Text style={[styles.ruleText, { color: r.ok ? c.text : c.muted }]}>{r.label}</Text>
              </View>
            ))}
          </View>

          {error ? (
            <Text style={[styles.error, { color: c.text }]} accessibilityLiveRegion="polite">
              <Text style={{ color: c.signal }}>■ </Text>
              {error}
            </Text>
          ) : null}

          <Pressable
            onPress={onSave}
            disabled={!valid || busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !valid || busy }}
            style={[styles.primary, { backgroundColor: c.accent, opacity: valid && !busy ? 1 : 0.45 }]}>
            {busy ? (
              <ActivityIndicator color={c.onAccent} />
            ) : (
              <Text style={[styles.primaryText, { color: c.onAccent }]}>Enregistrer</Text>
            )}
          </Pressable>
      </KeyboardScreen>

      {offer ? <BioOffer kind={offer} onDone={goHome} /> : null}
      <ConfirmCompte action={quitter ? 'quitter' : null} onClose={() => setQuitter(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { fontFamily: fonts.stencil, fontSize: 30 },
  hero: { marginTop: 60, marginBottom: 24 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  title: {
    marginTop: 10,
    fontFamily: fonts.titleBlack,
    fontSize: 64,
    lineHeight: 56,
    textTransform: 'uppercase',
  },
  card: { borderRadius: 26, paddingHorizontal: 18 },
  field: { paddingVertical: 12, gap: 4 },
  input: { fontFamily: fonts.bodySemiBold, fontSize: 17, paddingVertical: 6 },
  sep: { height: StyleSheet.hairlineWidth * 2 },
  rules: { marginTop: 16, gap: 8 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  ruleText: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  error: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  primary: { marginTop: 22, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
