import { FlashList } from '@shopify/flash-list';
import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { CompteButton } from '@/components/faille/compte-button';
import { EnAttente } from '@/components/faille/en-attente';
import { HorsLigne, InfoCache } from '@/components/faille/etat-donnees';
import { Glass } from '@/components/faille/glass';
import { NAV_BAR_ESPACE } from '@/components/faille/nav-bar';
import { MembreSheet } from '@/components/faille/membre-sheet';
import { SiteMap } from '@/components/faille/site-map';
import { listerEquipe, type Membre } from '@/lib/admin';
import { chargerAvecCache, HorsLigneSansCache } from '@/lib/cache';
import { useAuRetourDuReseau } from '@/lib/reseau';
import { useAuth, type Role } from '@/providers/auth';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

type Filtre = 'all' | Role;

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  technicien: 'Technicien',
  signaleur: 'Signaleur',
};

const FILTRES: { k: Filtre; label: string }[] = [
  { k: 'all', label: 'Tout' },
  { k: 'technicien', label: 'Techniciens' },
  { k: 'signaleur', label: 'Signaleurs' },
  { k: 'admin', label: 'Admins' },
];

export default function EquipeScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const [selection, setSelection] = useState<Membre | null>(null);

  const [membres, setMembres] = useState<Membre[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('all');
  const [cache, setCache] = useState<Date | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const uid = session?.user.id;

  const charger = useCallback(async () => {
    if (!uid) return;
    setChargement(true);
    setErreur(null);
    try {
      const r = await chargerAvecCache(uid, 'equipe', listerEquipe);
      setMembres(r.data);
      setCache(r.cache);
      setHorsLigne(false);
    } catch (e) {
      if (e instanceof HorsLigneSansCache) setHorsLigne(true);
      else setErreur(e instanceof Error ? e.message : 'Erreur de chargement');
    } finally {
      setChargement(false);
    }
  }, [uid]);

  // Recharge à chaque affichage de l'écran (ex. retour de « Ajouter une personne »).
  useFocusEffect(
    useCallback(() => {
      charger();
    }, [charger]),
  );

  // Retour du réseau → liste à jour sans geste.
  useAuRetourDuReseau(charger);

  if (!session || profile?.role !== 'admin') return <Redirect href={'/' as Href} />;

  const q = recherche.trim().toLowerCase();
  const visibles = membres.filter(
    (m) =>
      (filtre === 'all' || m.role === filtre) &&
      (!q || m.nom.toLowerCase().includes(q) || (m.email ?? '').toLowerCase().includes(q)),
  );

  function ouvrirActions(m: Membre) {
    if (m.id === profile?.id) return; // pas d'action sur son propre compte
    setSelection(m);
  }

  const roleStyle = (r: Role) =>
    r === 'admin'
      ? { backgroundColor: c.signal, color: c.onSignal }
      : r === 'technicien'
        ? { backgroundColor: c.accent, color: c.onAccent }
        : { borderWidth: 1, borderColor: c.rim, color: c.text };

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.safe} edges={['top']}>
        <FlashList
          data={visibles}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ ...styles.scroll, paddingBottom: NAV_BAR_ESPACE + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} tintColor={c.text} />}
          ItemSeparatorComponent={Espace}
          ListHeaderComponent={
            <View style={styles.entete}>
              <View style={styles.topRow}>
                <CompteButton />
              </View>
              <Text style={[styles.kicker, styles.sous, { color: c.muted }]} numberOfLines={1}>
                Administrateur
              </Text>
              <EnAttente />

              <View style={styles.header}>
                <Text style={[styles.title, { color: c.text }]}>Équipe</Text>
                <Pressable
                  onPress={() => router.push('/ajout-personne' as Href)}
                  accessibilityRole="button"
                  accessibilityLabel="Ajouter une personne"
                  style={[styles.plus, { backgroundColor: c.accent }]}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.onAccent} strokeWidth={2.4} strokeLinecap="round">
                    <Path d="M12 5v14M5 12h14" />
                  </Svg>
                </Pressable>
              </View>

              <Glass style={styles.search}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2} strokeLinecap="round">
                  <Circle cx={11} cy={11} r={7} />
                  <Path d="m20 20-4-4" />
                </Svg>
                <TextInput
                  value={recherche}
                  onChangeText={setRecherche}
                  placeholder="Nom ou email"
                  placeholderTextColor={c.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Rechercher"
                  style={[styles.searchInput, { color: c.text }]}
                />
              </Glass>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {FILTRES.map((f) => {
                  const on = f.k === filtre;
                  const n = membres.filter((m) => f.k === 'all' || m.role === f.k).length;
                  return (
                    <Pressable
                      key={f.k}
                      hitSlop={CIBLE}
                      onPress={() => setFiltre(f.k)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}>
                      <Glass style={[styles.chip, on && { backgroundColor: c.accent }]}>
                        <Text style={[styles.chipText, { color: on ? c.onAccent : c.text }]}>
                          {f.label} <Text style={styles.chipCount}>{n}</Text>
                        </Text>
                      </Glass>
                    </Pressable>
                  );
                })}
              </ScrollView>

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
              <Glass style={styles.vide}>
                <Text style={[styles.empty, { color: c.muted }]}>Personne ne correspond.</Text>
              </Glass>
            )
          }
          renderItem={({ item: m }) => (
            <Pressable
              onPress={() => ouvrirActions(m)}
              accessibilityRole="button"
              accessibilityLabel={`${m.nom}, ${ROLE_LABEL[m.role]}${m.actif ? '' : ', désactivé'}`}>
              <Glass interactive style={[styles.row, !m.actif && { opacity: 0.55 }]}>
                <View
                  style={[
                    styles.avatar,
                    m.actif ? { backgroundColor: c.surface } : { borderWidth: 1, borderColor: c.line },
                  ]}>
                  <Text style={[styles.avatarText, { color: m.actif ? c.text : c.muted }]}>{m.nom[0]}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.nom, { color: c.text }]}>{m.nom}</Text>
                  <Text style={[styles.kicker, { color: c.muted, marginTop: 3 }]} numberOfLines={1}>
                    {!m.actif ? 'Désactivé' : m.doit_changer_mdp ? 'Mot de passe provisoire' : m.email}
                  </Text>
                </View>
                <Text style={[styles.role, roleStyle(m.role)]}>{ROLE_LABEL[m.role]}</Text>
              </Glass>
            </Pressable>
          )}
        />
      </SafeAreaView>

      <MembreSheet membre={selection} onClose={() => setSelection(null)} onChanged={charger} />
    </View>
  );
}

/** Espace de 8 px entre deux cartes. */
const Espace = () => <View style={styles.espace} />;

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: 16 },
  flex: { flex: 1 },
  topRow: { marginTop: 8, flexDirection: 'row', justifyContent: 'flex-end' },
  sous: { marginTop: 14 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  header: { marginTop: 6, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  title: { fontFamily: fonts.title, fontSize: 58, lineHeight: 56, textTransform: 'uppercase' },
  plus: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  search: {
    marginTop: 16,
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  chips: { marginTop: 12, gap: 6 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  chipCount: { fontFamily: fonts.mono, fontSize: 13 },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14 },
  entete: { paddingBottom: 16 },
  vide: { borderRadius: 20 },
  espace: { height: 8 },
  empty: { paddingVertical: 20, fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.stencil, fontSize: 20 },
  nom: { fontFamily: fonts.bodySemiBold, fontSize: 16 },
  role: {
    overflow: 'hidden',
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
});
