import { Redirect, router, type Href } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { KeyboardScreen } from '@/components/faille/keyboard-screen';
import { Sheet, SheetButton, SheetKicker, SheetText, SheetTitle } from '@/components/faille/sheet';
import { SiteMap } from '@/components/faille/site-map';
import { creerCompte } from '@/lib/admin';
import { useAuth, type Role } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

const ROLES: { k: Role; label: string; hint: string }[] = [
  { k: 'signaleur', label: 'Signaleur', hint: 'signale' },
  { k: 'technicien', label: 'Technicien', hint: 'répare' },
  { k: 'admin', label: 'Admin', hint: 'gère' },
];

export default function AjoutPersonneScreen() {
  const { c } = useFaille();
  const { session, profile } = useAuth();

  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('technicien');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [cree, setCree] = useState<{ nom: string; email: string; role: Role; motDePasse: string } | null>(null);

  if (!session || profile?.role !== 'admin') return <Redirect href={'/' as Href} />;

  const valide = nom.trim().length > 1 && /^\S+@\S+\.\S+$/.test(email.trim());

  async function onCreer() {
    if (!valide) return;
    setBusy(true);
    setErreur(null);
    try {
      const { motDePasse } = await creerCompte(nom.trim(), email.trim(), role);
      setCree({ nom: nom.trim(), email: email.trim().toLowerCase(), role, motDePasse });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  }

  async function partager() {
    if (!cree) return;
    const prenom = cree.nom.split(' ')[0];
    await Share.share({
      message:
        `Bonjour ${prenom}, ton compte Signalement GMAO est prêt.\n` +
        `Email : ${cree.email}\n` +
        `Mot de passe provisoire : ${cree.motDePasse}\n` +
        `Tu choisiras ton propre mot de passe à la première connexion.`,
    });
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <KeyboardScreen contentStyle={styles.scroll}>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Annuler">
              <Glass interactive style={styles.close}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={2} strokeLinecap="round">
                  <Path d="M6 6l12 12M18 6 6 18" />
                </Svg>
              </Glass>
            </Pressable>

            <Text style={[styles.title, { color: c.text }]}>{'Nouvelle\npersonne'}</Text>

            <Glass style={styles.card}>
              <View style={styles.field}>
                <Text style={[styles.kicker, { color: c.muted }]}>Nom complet</Text>
                <TextInput
                  value={nom}
                  onChangeText={setNom}
                  placeholder="Prénom Nom"
                  accessibilityLabel="Nom complet"
                  placeholderTextColor={c.muted}
                  autoCapitalize="words"
                  textContentType="name"
                  returnKeyType="next"
                  style={[styles.input, { color: c.text, borderBottomColor: c.line }]}
                />
              </View>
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
                  textContentType="emailAddress"
                  returnKeyType="done"
                  style={[styles.input, { color: c.text, borderBottomColor: c.line }]}
                />
              </View>
            </Glass>

            <Text style={[styles.kicker, styles.roleLabel, { color: c.muted }]}>Rôle</Text>
            <View style={styles.roles} accessibilityRole="radiogroup">
              {ROLES.map((r) => {
                const on = r.k === role;
                return (
                  <Pressable
                    key={r.k}
                    onPress={() => setRole(r.k)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={styles.flex}>
                    <Glass style={[styles.roleTile, on && { backgroundColor: c.accent }]}>
                      <Text style={[styles.roleName, { color: on ? c.onAccent : c.text }]}>{r.label}</Text>
                      <Text style={[styles.roleHint, { color: on ? c.onAccent : c.muted }]}>{r.hint}</Text>
                    </Glass>
                  </Pressable>
                );
              })}
            </View>

            {erreur ? (
              <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
                <Text style={{ color: c.signal }}>■ </Text>
                {erreur}
              </Text>
            ) : null}

            <Pressable
              onPress={onCreer}
              disabled={!valide || busy}
              accessibilityRole="button"
              accessibilityState={{ disabled: !valide || busy }}
              style={[styles.primary, { backgroundColor: c.accent, opacity: valide && !busy ? 1 : 0.45 }]}>
              {busy ? (
                <ActivityIndicator color={c.onAccent} />
              ) : (
                <Text style={[styles.primaryText, { color: c.onAccent }]}>Créer le compte</Text>
              )}
            </Pressable>
      </KeyboardScreen>

      <Sheet visible={cree !== null} onClose={() => router.back()} locked>
        {cree ? (
          <>
            <SheetKicker>Compte créé · {ROLES.find((r) => r.k === cree.role)?.label}</SheetKicker>
            <SheetTitle>{cree.nom}</SheetTitle>
            <Text style={[styles.kicker, { color: c.muted, marginTop: 18 }]}>Mot de passe provisoire</Text>
            <Text selectable style={[styles.password, { color: c.text }]}>
              {cree.motDePasse}
            </Text>
            <SheetText>Transmets-le à {cree.nom.split(' ')[0]}. Il le changera à sa première connexion.</SheetText>
            <SheetButton label="Partager" variant="glass" onPress={partager} />
            <SheetButton label="Terminé" onPress={() => router.back()} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: { paddingTop: 12, paddingBottom: 40 },
  close: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  title: {
    marginTop: 20,
    fontFamily: fonts.titleBlack,
    fontSize: 62,
    lineHeight: 54,
    textTransform: 'uppercase',
  },
  card: { marginTop: 22, borderRadius: 26, paddingHorizontal: 18, paddingBottom: 18 },
  field: { marginTop: 14 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  input: {
    height: 42,
    borderBottomWidth: 1.5,
    fontFamily: fonts.bodySemiBold,
    fontSize: 17,
  },
  roleLabel: { marginTop: 20 },
  roles: { marginTop: 8, flexDirection: 'row', gap: 8 },
  roleTile: { height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 4 },
  roleName: { fontFamily: fonts.bodyBold, fontSize: 14 },
  roleHint: { fontFamily: fonts.mono, fontSize: 12 },
  erreur: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  primary: { marginTop: 24, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 16 },
  password: { marginTop: 6, fontFamily: fonts.stencil, fontSize: 44, letterSpacing: 3 },
});
