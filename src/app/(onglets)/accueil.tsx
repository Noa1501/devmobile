import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompteButton } from '@/components/faille/compte-button';
import { Glass } from '@/components/faille/glass';
import { NAV_BAR_ESPACE } from '@/components/faille/nav-bar';
import { EnAttente } from '@/components/faille/en-attente';
import { SignalementRow } from '@/components/faille/signalement-row';
import { SiteMap } from '@/components/faille/site-map';
import { HorsLigne, InfoCache } from '@/components/faille/etat-donnees';
import { chargerAvecCache, HorsLigneSansCache } from '@/lib/cache';
import { useAuRetourDuReseau } from '@/lib/reseau';
import { ecouterSignalements, listerSignalements, type Signalement } from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

type Onglet = 'ouverts' | 'miens' | 'resolus';

const ONGLETS: { k: Onglet; label: string }[] = [
  { k: 'ouverts', label: 'Ouverts' },
  { k: 'miens', label: 'Mes signalements' },
  { k: 'resolus', label: 'Résolus' },
];

const VIDE: Record<Onglet, string> = {
  ouverts: 'Aucun signalement ouvert.',
  miens: "Tu n'as encore rien signalé.",
  resolus: "Rien de résolu pour l'instant.",
};

export default function AccueilScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const [liste, setListe] = useState<Signalement[]>([]);
  const [onglet, setOnglet] = useState<Onglet>('ouverts');
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [cache, setCache] = useState<Date | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const uid = session?.user.id;

  const charger = useCallback(
    async (silencieux = false) => {
      if (!uid) return;
      if (!silencieux) setChargement(true);
      try {
        const r = await chargerAvecCache(uid, 'signalements', listerSignalements);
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

  // Recharge à chaque retour sur l'écran (ex. après « Signaler »).
  useFocusEffect(
    useCallback(() => {
      charger(true);
    }, [charger]),
  );

  // Temps réel : un collègue signale ou un technicien prend en charge → liste à jour.
  useEffect(() => ecouterSignalements(() => charger(true)), [charger]);

  // Retour du réseau → liste à jour sans geste.
  useAuRetourDuReseau(() => charger(true));

  if (!session) return <Redirect href={'/' as Href} />;

  const moi = session.user.id;
  const parOnglet: Record<Onglet, Signalement[]> = {
    ouverts: liste.filter((s) => s.statut !== 'resolu'),
    miens: liste.filter((s) => s.auteur_id === moi),
    resolus: liste.filter((s) => s.statut === 'resolu'),
  };
  const visibles = parOnglet[onglet];

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.flex} edges={['top']}>
        <FlashList
          data={visibles}
          keyExtractor={(s) => s.id}
          extraData={onglet}
          contentContainerStyle={{ ...styles.scroll, paddingBottom: NAV_BAR_ESPACE + insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={chargement} onRefresh={() => charger()} tintColor={c.text} />
          }
          ItemSeparatorComponent={Espace}
          ListHeaderComponent={
            <View style={styles.entete}>
              {/* Compte */}
              <View style={styles.topRow}>
                <CompteButton />
              </View>

              <Text style={[styles.title, { color: c.text }]}>Signalements</Text>

              {/* Onglets */}
              <View style={[styles.tabs, { borderBottomColor: c.line }]} accessibilityRole="tablist">
                {ONGLETS.map((o) => {
                  const on = o.k === onglet;
                  return (
                    <Pressable
                      key={o.k}
                      onPress={() => setOnglet(o.k)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      style={[styles.tab, { borderBottomColor: on ? c.accent : 'transparent' }]}>
                      <Text style={[styles.tabN, { color: on ? c.text : c.muted }]}>{parOnglet[o.k].length}</Text>
                      <Text style={[styles.kicker, { color: on ? c.text : c.muted, marginTop: 6 }]}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {erreur ? (
                <Text style={[styles.erreur, { color: c.text }]}>
                  <Text style={{ color: c.signal }}>■ </Text>
                  {erreur}
                </Text>
              ) : null}
              <InfoCache date={cache} />
              {onglet !== 'resolus' ? <EnAttente /> : null}
            </View>
          }
          ListEmptyComponent={
            horsLigne ? (
              <HorsLigne />
            ) : chargement ? null : (
              <Glass style={styles.vide}>
                <Text style={[styles.empty, { color: c.muted }]}>{VIDE[onglet]}</Text>
              </Glass>
            )
          }
          renderItem={({ item: s }) => (
            <SignalementRow
              s={s}
              onPress={() => router.push(`/signalement/${s.id}` as Href)}
              extra={
                onglet === 'miens' && s.statut === 'pris'
                  ? 'pris en charge'
                  : onglet === 'miens' && s.statut === 'resolu'
                    ? 'résolu'
                    : undefined
              }
            />
          )}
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
  title: { marginTop: 14, fontFamily: fonts.title, fontSize: 52, lineHeight: 52, textTransform: 'uppercase' },
  tabs: { marginTop: 18, flexDirection: 'row', gap: 18, borderBottomWidth: 1 },
  tab: { paddingBottom: 10, marginBottom: -1, borderBottomWidth: 2 },
  tabN: { fontFamily: fonts.stencil, fontSize: 44, lineHeight: 42 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14 },
  entete: { paddingBottom: 16 },
  vide: { borderRadius: 20 },
  espace: { height: 8 },
  empty: { paddingVertical: 22, fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
});
