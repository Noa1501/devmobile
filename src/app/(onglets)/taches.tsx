import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompteButton } from '@/components/faille/compte-button';
import { EnAttente } from '@/components/faille/en-attente';
import { Glass } from '@/components/faille/glass';
import { LieuBloc } from '@/components/faille/lieu-bloc';
import { NAV_BAR_ESPACE } from '@/components/faille/nav-bar';
import { ArrowIcon } from '@/components/faille/icons';
import { SignalementRow, titreSignalement } from '@/components/faille/signalement-row';
import { SiteMap } from '@/components/faille/site-map';
import {
  ecouterSignalements,
  listerSignalements,
  numeroAffiche,
  positionDe,
  prendreSignalement,
  type Signalement,
} from '@/lib/signalements';
import { HorsLigne, InfoCache } from '@/components/faille/etat-donnees';
import { chargerAvecCache, HorsLigneSansCache } from '@/lib/cache';
import { useAuRetourDuReseau } from '@/lib/reseau';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

type Onglet = 'afaire' | 'encours' | 'faites';

const ONGLETS: { k: Onglet; label: string }[] = [
  { k: 'afaire', label: 'À faire' },
  { k: 'encours', label: 'En cours' },
  { k: 'faites', label: 'Faites' },
];

const VIDE: Record<Onglet, string> = {
  afaire: 'Rien à prendre pour le moment.',
  encours: "Tu n'as aucune tâche en cours.",
  faites: "Aucune tâche clôturée pour l'instant.",
};

/** Urgents d'abord, puis les plus récents. */
function tri(a: Signalement, b: Signalement) {
  const u = (s: Signalement) => (s.gravite === 'urgent' ? 0 : 1);
  return u(a) - u(b) || b.created_at.localeCompare(a.created_at);
}

export default function TachesScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const [liste, setListe] = useState<Signalement[]>([]);
  const [onglet, setOnglet] = useState<Onglet>('afaire');
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [prise, setPrise] = useState<string | null>(null);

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

  useFocusEffect(
    useCallback(() => {
      charger(true);
    }, [charger]),
  );

  useEffect(() => ecouterSignalements(() => charger(true)), [charger]);

  // Retour du réseau → liste à jour sans geste.
  useAuRetourDuReseau(() => charger(true));

  if (!session) return <Redirect href={'/' as Href} />;

  const moi = session.user.id;
  const parOnglet: Record<Onglet, Signalement[]> = {
    afaire: liste.filter((s) => s.statut === 'ouvert').sort(tri),
    encours: liste.filter((s) => s.statut === 'pris' && s.technicien_id === moi),
    faites: liste.filter((s) => s.statut === 'resolu' && s.technicien_id === moi),
  };
  const visibles = parOnglet[onglet];

  // Tâche en cours la plus ancienne, mise en avant dans « À faire ».
  const enCours = [...parOnglet.encours].sort((a, b) => (a.pris_le ?? '').localeCompare(b.pris_le ?? ''))[0];

  const ouvrir = (s: Signalement) => router.push(`/signalement/${s.id}` as Href);

  async function prendre(s: Signalement) {
    if (prise) return;
    setPrise(s.id);
    setErreur(null);
    try {
      const ok = await prendreSignalement(s.id);
      if (!ok) setErreur('Déjà pris par un collègue.');
      await charger(true);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setPrise(null);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.flex} edges={['top']}>
        <FlashList
          data={visibles}
          keyExtractor={(s) => s.id}
          extraData={{ onglet, prise }}
          contentContainerStyle={{ ...styles.scroll, paddingBottom: NAV_BAR_ESPACE + insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={chargement} onRefresh={() => charger()} tintColor={c.text} />
          }
          ItemSeparatorComponent={Espace}
          ListHeaderComponent={
            <View style={styles.entete}>
              <View style={styles.topRow}>
                <CompteButton />
              </View>

              <Text style={[styles.title, { color: c.text }]}>Tâches</Text>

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
                <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
                  <Text style={{ color: c.signal }}>■ </Text>
                  {erreur}
                </Text>
              ) : null}
              <InfoCache date={cache} />
              <EnAttente />

              {/* Carte « En cours » */}
              {onglet === 'afaire' && enCours ? (
                <Glass style={styles.card}>
                  <View style={styles.cardHead}>
                    <View style={[styles.cardDot, { backgroundColor: c.accent }]} />
                    <Text style={[styles.kicker, { color: c.muted }]}>En cours · {numeroAffiche(enCours.numero)}</Text>
                  </View>
                  <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={2}>
                    {titreSignalement(enCours)}
                  </Text>
                  {enCours.equipement?.code ? (
                    <Text style={[styles.kicker, { color: c.muted, marginTop: 6 }]}>{enCours.equipement.code}</Text>
                  ) : null}
                  <View style={styles.cardLieu}>
                    <LieuBloc
                      compact
                      batiment={enCours.batiment ?? enCours.equipement?.batiment}
                      etage={enCours.etage ?? enCours.equipement?.etage}
                      precision={enCours.lieu ?? enCours.equipement?.local}
                      coord={positionDe(enCours)}
                      rayon={enCours.precision_m}
                      photo={enCours.photo_path}
                      titre={titreSignalement(enCours)}
                      signalementId={enCours.id}
                    />
                  </View>
                  <View style={styles.cardBtns}>
                    <Pressable onPress={() => ouvrir(enCours)} accessibilityRole="button" accessibilityLabel="Fiche du signalement">
                      <Glass interactive style={styles.cardIcon}>
                        <Text style={[styles.cardIconText, { color: c.text }]}>Fiche</Text>
                      </Glass>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(`/cloture/${enCours.id}` as Href)}
                      accessibilityRole="button"
                      style={[styles.cardMain, { backgroundColor: c.accent }]}>
                      <Text style={[styles.cardMainText, { color: c.onAccent }]}>Compte rendu</Text>
                      <ArrowIcon size={16} color={c.onAccent} />
                    </Pressable>
                  </View>
                </Glass>
              ) : null}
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
              onPress={() => ouvrir(s)}
              right={
                onglet === 'afaire' ? (
                  <Pressable
                    onPress={() => prendre(s)}
                    disabled={!!prise}
                    accessibilityRole="button"
                    accessibilityLabel={`Prendre ${titreSignalement(s)}`}
                    hitSlop={6}
                    style={[styles.prendre, { backgroundColor: c.accent, opacity: prise && prise !== s.id ? 0.5 : 1 }]}>
                    {prise === s.id ? (
                      <ActivityIndicator size="small" color={c.onAccent} />
                    ) : (
                      <Text style={[styles.prendreText, { color: c.onAccent }]}>Prendre</Text>
                    )}
                  </Pressable>
                ) : undefined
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
  title: { marginTop: 14, fontFamily: fonts.title, fontSize: 58, lineHeight: 58, textTransform: 'uppercase' },
  tabs: { marginTop: 18, flexDirection: 'row', gap: 22, borderBottomWidth: 1 },
  tab: { paddingBottom: 10, marginBottom: -1, borderBottomWidth: 2 },
  tabN: { fontFamily: fonts.stencil, fontSize: 44, lineHeight: 42 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14 },
  card: { marginTop: 18, borderRadius: 28, padding: 16 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardDot: { width: 8, height: 8, borderRadius: 4 },
  cardTitle: { marginTop: 10, fontFamily: fonts.title, fontSize: 34, lineHeight: 32, textTransform: 'uppercase' },
  cardLieu: { marginTop: 12 },
  cardBtns: { marginTop: 14, flexDirection: 'row', gap: 8 },
  cardIcon: { height: 48, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  cardIconText: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  cardMain: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cardMainText: { fontFamily: fonts.bodyBold, fontSize: 15 },
  entete: { paddingBottom: 16 },
  vide: { borderRadius: 20 },
  espace: { height: 8 },
  empty: { paddingVertical: 22, fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
  prendre: { height: 34, minWidth: 84, paddingHorizontal: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  prendreText: { fontFamily: fonts.bodyBold, fontSize: 13 },
});
