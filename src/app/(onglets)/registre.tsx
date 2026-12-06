import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { CompteButton } from '@/components/faille/compte-button';
import { Glass } from '@/components/faille/glass';
import { NAV_BAR_ESPACE } from '@/components/faille/nav-bar';
import { SiteMap } from '@/components/faille/site-map';
import { ETAT_LABEL, listerEquipements, type Equipement } from '@/lib/equipements';
import { etageLabel } from '@/lib/lieu';
import type { Categorie } from '@/lib/signalements';
import { HorsLigne, InfoCache } from '@/components/faille/etat-donnees';
import { chargerAvecCache, HorsLigneSansCache } from '@/lib/cache';
import { useAuRetourDuReseau } from '@/lib/reseau';
import { useAuth } from '@/providers/auth';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

type Filtre = 'all' | Categorie;

const FILTRES: { k: Filtre; label: string }[] = [
  { k: 'all', label: 'Tout' },
  { k: 'porte', label: 'Portes' },
  { k: 'elec', label: 'Élec' },
  { k: 'eau', label: 'Eau' },
  { k: 'lumiere', label: 'Lumière' },
  { k: 'vitre', label: 'Vitre' },
  { k: 'autre', label: 'Autre' },
];

/** Minuscules sans accents, pour une recherche tolérante. */
const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** « 03/26 » */
function moisAn(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;
}

export default function RegistreScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();

  const [liste, setListe] = useState<Equipement[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('all');
  const [cache, setCache] = useState<Date | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const uid = session?.user.id;

  const charger = useCallback(
    async (silencieux = false) => {
      if (!uid) return;
      if (!silencieux) setChargement(true);
      try {
        const r = await chargerAvecCache(uid, 'equipements', listerEquipements);
        setListe(r.data);
        setCache(r.cache);
        setHorsLigne(false);
        setErreur(null);
      } catch (e) {
        if (e instanceof HorsLigneSansCache) setHorsLigne(true);
        else setErreur(e instanceof Error ? e.message : 'Chargement impossible');
      } finally {
        setChargement(false);
      }
    },
    [uid],
  );

  useFocusEffect(
    useCallback(() => {
      charger(true);
    }, [charger]),
  );

  // Retour du réseau → liste à jour sans geste.
  useAuRetourDuReseau(() => charger(true));

  const peutAjouter = profile?.role === 'technicien' || profile?.role === 'admin';
  const q = simple(recherche.trim());
  const visibles = liste.filter(
    (e) =>
      (filtre === 'all' || e.categorie === filtre) &&
      (!q || simple([e.code, e.nom, e.batiment, e.local].filter(Boolean).join(' ')).includes(q)),
  );

  function puce(e: Equipement) {
    if (e.etat === 'anomalie') return { backgroundColor: c.signal };
    if (e.etat === 'hs') return { backgroundColor: c.accent, borderRadius: 5 };
    return { borderWidth: 1.5, borderColor: c.muted, borderRadius: 5 };
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.flex} edges={['top']}>
        <FlashList
          data={visibles}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ ...styles.scroll, paddingBottom: NAV_BAR_ESPACE + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl refreshing={chargement} onRefresh={() => charger()} tintColor={c.text} />
          }
          ItemSeparatorComponent={Espace}
          ListHeaderComponent={
            <View style={styles.entete}>
            <View style={styles.topRow}>
              <CompteButton />
            </View>

            <View style={styles.header}>
              <Text style={[styles.title, { color: c.text }]}>Registre</Text>
              {peutAjouter ? (
                <Pressable
                  onPress={() => router.push('/materiel/nouveau' as Href)}
                  accessibilityRole="button"
                  accessibilityLabel="Ajouter un matériel"
                  style={[styles.plus, { backgroundColor: c.accent }]}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.onAccent} strokeWidth={2.4} strokeLinecap="round">
                    <Path d="M12 5v14M5 12h14" />
                  </Svg>
                </Pressable>
              ) : null}
            </View>

            {/* Recherche */}
            <Glass style={styles.search}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2} strokeLinecap="round">
                <Circle cx={11} cy={11} r={7} />
                <Path d="m20 20-3.5-3.5" />
              </Svg>
              <TextInput
                value={recherche}
                onChangeText={setRecherche}
                placeholder="Nom, référence ou lieu"
                placeholderTextColor={c.muted}
                style={[styles.searchInput, { color: c.text }]}
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel="Rechercher"
              />
            </Glass>

            {/* Filtres */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {FILTRES.map((f) => {
                const on = f.k === filtre;
                return (
                  <Pressable
                    key={f.k}
                    hitSlop={CIBLE}
                    onPress={() => setFiltre(f.k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}>
                    {on ? (
                      <View style={[styles.chip, { backgroundColor: c.accent }]}>
                        <Text style={[styles.chipText, { color: c.onAccent }]}>{f.label}</Text>
                      </View>
                    ) : (
                      <Glass interactive style={styles.chip}>
                        <Text style={[styles.chipText, { color: c.text }]}>{f.label}</Text>
                      </Glass>
                    )}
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
                <Text style={[styles.empty, { color: c.muted }]}>
                  {liste.length === 0 ? 'Aucun matériel enregistré.' : 'Aucun résultat.'}
                </Text>
              </Glass>
            )
          }
          renderItem={({ item: e }) => {
            const lieu = [e.batiment, etageLabel(e.etage), e.local].filter(Boolean).join(' · ');
            return (
              <Pressable
                onPress={() => router.push(`/materiel/${e.id}` as Href)}
                accessibilityRole="button"
                accessibilityLabel={`${e.nom}, ${e.code}, ${ETAT_LABEL[e.etat]}`}>
                <Glass interactive style={styles.row}>
                  <View style={[styles.dot, puce(e)]} />
                  <View style={styles.flex}>
                    <Text style={[styles.nom, { color: c.text }]} numberOfLines={1}>
                      {e.nom}
                    </Text>
                    <Text style={[styles.kicker, { color: c.muted, marginTop: 4 }]} numberOfLines={1}>
                      {[e.code, lieu].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Text style={[styles.date, { color: c.muted }]}>{moisAn(e.derniere)}</Text>
                </Glass>
              </Pressable>
            );
          }}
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
  plus: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  search: {
    marginTop: 16,
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, paddingVertical: 0 },
  chips: { marginTop: 12, gap: 6, paddingRight: 22 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14 },
  entete: { paddingBottom: 16 },
  vide: { borderRadius: 20 },
  espace: { height: 8 },
  empty: { paddingVertical: 22, fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20 },
  dot: { width: 10, height: 10 },
  nom: { fontFamily: fonts.bodySemiBold, fontSize: 16 },
  date: { fontFamily: fonts.mono, fontSize: 12 },
});
