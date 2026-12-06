import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompteButton } from '@/components/faille/compte-button';
import { Glass } from '@/components/faille/glass';
import { NAV_BAR_ESPACE } from '@/components/faille/nav-bar';
import { titreSignalement } from '@/components/faille/signalement-row';
import { etageLabel, REGION_DEFAUT, zoomSur, type Coord } from '@/lib/lieu';
import { chargerAvecCache, dateCacheTexte } from '@/lib/cache';
import { autoriserPosition, positionActuelle } from '@/lib/position';
import { useAuRetourDuReseau } from '@/lib/reseau';
import {
  CATEGORIES,
  depuis,
  ecouterSignalements,
  listerSignalements,
  numeroAffiche,
  positionDe,
  prendreSignalement,
  type Categorie,
  type Signalement,
} from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

type Filtre = 'all' | 'urgent' | Categorie;

const FILTRES: { k: Filtre; label: string }[] = [
  { k: 'all', label: 'Tout' },
  { k: 'urgent', label: 'Urgent' },
  ...CATEGORIES.map((c) => ({ k: c.k as Filtre, label: c.label })),
];

const correspond = (s: Signalement, f: Filtre) =>
  f === 'all' || (f === 'urgent' ? s.gravite === 'urgent' : s.categorie === f);

export default function CarteScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const carte = useRef<MapView>(null);

  const [liste, setListe] = useState<Signalement[]>([]);
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState<Filtre>('all');
  const [etage, setEtage] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [localise, setLocalise] = useState(false);
  const filtreChange = useRef(false);

  const uid = session?.user.id;
  const charger = useCallback(async () => {
    if (!uid) return;
    try {
      const r = await chargerAvecCache(uid, 'signalements', listerSignalements);
      setListe(r.data);
      setMessage(r.cache ? `Hors ligne · données du ${dateCacheTexte(r.cache)}` : null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Chargement impossible');
    } finally {
      setChargement(false);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      charger();
    }, [charger]),
  );
  useEffect(() => ecouterSignalements(charger), [charger]);

  // Retour du réseau → épingles à jour.
  useAuRetourDuReseau(charger);

  // Ta position réelle : point bleu + cadrage de départ.
  const [ici, setIci] = useState<Coord | null>(null);
  useEffect(() => {
    autoriserPosition()
      .then(async (ok) => {
        setLocalise(ok);
        if (!ok) return;
        const p = await positionActuelle();
        setIci({ latitude: p.latitude, longitude: p.longitude });
      })
      .catch(() => {});
  }, []);

  // Non résolus, avec la position du signalement ou de son matériel.
  const ouverts = liste.filter((s) => s.statut !== 'resolu');
  const placables = ouverts.flatMap((s) => {
    const p = positionDe(s);
    return p ? [{ s, p }] : [];
  });
  const sansPosition = ouverts.length - placables.length;
  const etageDe = (s: Signalement) => s.etage ?? s.equipement?.etage ?? null;
  // Étages réellement présents (+ « Non précisé » s'il y en a). '?' = non précisé.
  const etagesPresents = [...new Set(placables.map(({ s }) => etageDe(s) ?? '?'))].sort((a, b) =>
    a === '?' ? 1 : b === '?' ? -1 : Number(a) - Number(b),
  );
  const correspondEtage = (s: Signalement) => etage === null || (etageDe(s) ?? '?') === etage;
  const parEtage = placables.filter(({ s }) => correspondEtage(s));
  const estVisible = (s: Signalement) => correspondEtage(s) && correspond(s, filtre);
  const visibles = placables.filter(({ s }) => estVisible(s));
  const choisi = visibles.find(({ s }) => s.id === sel) ?? null;

  // Cadre la carte sur les épingles visibles + toi.
  const cadrer = useCallback((points: Coord[]) => {
    if (points.length === 0) return;
    if (points.length === 1) {
      carte.current?.animateToRegion(zoomSur(points[0]), 500);
      return;
    }
    carte.current?.fitToCoordinates(points, {
      edgePadding: { top: 230, right: 60, bottom: 280, left: 60 },
      animated: true,
    });
  }, []);
  const pointsACadrer = () => [...visibles.map(({ p }) => p), ...(ici ? [ici] : [])];

  // À l'ouverture, quand ta position arrive (une fois), et à chaque changement de filtre.
  const premierCadrage = useRef(false);
  const iciCadre = useRef(false);
  useEffect(() => {
    if (chargement || focus) return; // « Sur la carte » gère son propre zoom
    const iciNouveau = !!ici && !iciCadre.current;
    if (premierCadrage.current && !filtreChange.current && !iciNouveau) return;
    premierCadrage.current = true;
    filtreChange.current = false;
    if (ici) iciCadre.current = true;
    cadrer(pointsACadrer());
  });

  // Ouvert depuis « Sur la carte » : on zoome sur le signalement demandé.
  const focusFait = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || focusFait.current === focus) return;
    const cible = placables.find(({ s }) => s.id === focus);
    if (!cible) return;
    focusFait.current = focus;
    setFiltre('all');
    setEtage(null);
    setSel(focus);
    carte.current?.animateToRegion({ ...cible.p, latitudeDelta: 0.002, longitudeDelta: 0.002 }, 500);
  }, [focus, placables]);

  async function maPosition() {
    setMessage(null);
    try {
      const p = await positionActuelle();
      setLocalise(true);
      setIci({ latitude: p.latitude, longitude: p.longitude });
      carte.current?.animateToRegion(zoomSur(p), 500);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Position indisponible.');
    }
  }

  // Guidage façon AirTag vers l'épingle choisie, avec l'étage.
  function guider(s: Signalement, p: Coord) {
    const q = new URLSearchParams({ lat: String(p.latitude), lon: String(p.longitude), titre: titreSignalement(s) });
    const bat = s.batiment ?? s.equipement?.batiment;
    const et = etageDe(s);
    const pr = s.lieu ?? s.equipement?.local;
    if (bat) q.set('batiment', bat);
    if (et != null) q.set('etage', et);
    if (pr) q.set('precision', pr);
    if (s.precision_m != null) q.set('rayon', String(Math.round(s.precision_m)));
    if (s.photo_path) q.set('photo', s.photo_path);
    router.push(`/guidage?${q.toString()}` as Href);
  }

  async function prendre(s: Signalement) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const ok = await prendreSignalement(s.id);
      if (!ok) setMessage('Déjà pris par un collègue.');
      await charger();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  const couleur = (s: Signalement) =>
    s.gravite === 'urgent' && s.statut === 'ouvert' ? c.signal : s.statut === 'pris' ? '#9AA8A1' : c.accent;

  const tech = profile?.role === 'technicien' || profile?.role === 'admin';

  if (!session) return null;

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <MapView
        ref={carte}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        mapType="hybrid"
        initialRegion={REGION_DEFAUT}
        showsUserLocation={localise}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onPress={() => setSel(null)}>
        {placables.map(({ s, p }) => {
          const vu = estVisible(s);
          return (
            <Marker
              key={`${s.id}-${s.statut}-${s.gravite}`}
              coordinate={p}
              pinColor={couleur(s)}
              opacity={vu ? 1 : 0}
              title={vu ? titreSignalement(s) : undefined}
              onPress={(e) => {
                e.stopPropagation();
                if (vu) setSel(s.id);
              }}
            />
          );
        })}
      </MapView>

      {/* Haut : compte + filtres */}
      <SafeAreaView edges={['top']} style={styles.haut} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <CompteButton solide />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FILTRES.map((f) => {
            const on = f.k === filtre;
            const n = parEtage.filter(({ s }) => correspond(s, f.k)).length;
            return (
              <Pressable key={f.k} hitSlop={CIBLE} onPress={() => {
                  filtreChange.current = true;
                  setFiltre(f.k);
                }} accessibilityRole="button" accessibilityState={{ selected: on }}>
                {on ? (
                  <View style={[styles.chip, { backgroundColor: c.accent }]}>
                    <Text style={[styles.chipText, { color: c.onAccent }]}>
                      {f.label} {n}
                    </Text>
                  </View>
                ) : (
                  <Glass solide interactive style={styles.chip}>
                    <Text style={[styles.chipText, { color: c.text }]}>
                      {f.label} <Text style={{ color: c.muted }}>{n}</Text>
                    </Text>
                  </Glass>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[
            { v: null as string | null, label: 'Tous' },
            ...etagesPresents.map((v) => ({ v, label: v === '?' ? 'Non précisé' : (etageLabel(v) ?? v) })),
          ].map((e) => {
            const on = e.v === etage;
            return (
              <Pressable key={e.label} hitSlop={CIBLE} onPress={() => {
                  filtreChange.current = true;
                  setEtage(e.v);
                }} accessibilityRole="button" accessibilityState={{ selected: on }}>
                {on ? (
                  <View style={[styles.chip, { backgroundColor: c.signal }]}>
                    <Text style={[styles.chipText, { color: c.onSignal }]}>{e.label}</Text>
                  </View>
                ) : (
                  <Glass solide interactive style={styles.chip}>
                    <Text style={[styles.chipText, { color: c.text }]}>{e.label}</Text>
                  </Glass>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {chargement ? <ActivityIndicator color={c.text} style={styles.load} /> : null}
        {sansPosition > 0 ? (
          <Glass solide style={styles.info}>
            <Text style={[styles.kicker, { color: c.text }]}>
              {sansPosition} sans position (voir la liste)
            </Text>
          </Glass>
        ) : null}
        {!chargement && visibles.length === 0 && placables.length > 0 ? (
          <Glass solide style={styles.info}>
            <Text style={[styles.kicker, { color: c.text }]}>Aucune anomalie pour ces filtres · </Text>
            <Pressable
              onPress={() => {
                filtreChange.current = true;
                setFiltre('all');
                setEtage(null);
              }}
              accessibilityRole="button">
              <Text style={[styles.kicker, { color: c.accent }]}>Tout afficher</Text>
            </Pressable>
          </Glass>
        ) : null}
      </SafeAreaView>

      {/* Bas : boutons de position + panneau de l'épingle */}
      <View style={[styles.bas, { bottom: NAV_BAR_ESPACE + insets.bottom - 16 }]} pointerEvents="box-none">
        <View style={styles.posBtns} pointerEvents="box-none">
          <Pressable onPress={maPosition} accessibilityRole="button" accessibilityLabel="Ma position">
            <Glass solide interactive style={styles.rond}>
              <Text style={[styles.rondText, { color: c.text }]}>◎</Text>
            </Glass>
          </Pressable>
          <Pressable
            onPress={() => cadrer(pointsACadrer())}
            accessibilityRole="button"
            accessibilityLabel="Voir toutes les anomalies">
            <Glass solide interactive style={styles.tout}>
              <Text style={[styles.toutText, { color: c.text }]}>Tout</Text>
            </Glass>
          </Pressable>
        </View>

        {message ? (
          <Glass solide style={styles.info}>
            <Text style={[styles.kicker, { color: c.text }]}>■ {message}</Text>
          </Glass>
        ) : null}

        {choisi ? (
          <Glass solide style={styles.panneau}>
            <Text style={[styles.kicker, { color: c.muted }]}>
              {numeroAffiche(choisi.s.numero)} · {depuis(choisi.s.created_at)}
              {choisi.s.statut === 'pris' ? ' · pris en charge' : ''}
            </Text>
            <Text style={[styles.titre, { color: c.text }]} numberOfLines={2}>
              {titreSignalement(choisi.s)}
            </Text>
            <View style={styles.lieuRow}>
              {choisi.s.batiment ?? choisi.s.equipement?.batiment ? (
                <Text style={[styles.lieu, { color: c.text }]}>{choisi.s.batiment ?? choisi.s.equipement?.batiment}</Text>
              ) : null}
              <View
                style={[
                  styles.etage,
                  etageDe(choisi.s) ? { backgroundColor: c.signal } : { borderWidth: 1, borderColor: c.muted },
                ]}>
                <Text style={[styles.etageText, { color: etageDe(choisi.s) ? c.onSignal : c.muted }]}>
                  {etageLabel(etageDe(choisi.s), true) ?? 'Étage ?'}
                </Text>
              </View>
              {choisi.s.lieu ?? choisi.s.equipement?.local ? (
                <Text style={[styles.lieu, { color: c.muted }]} numberOfLines={1}>
                  {choisi.s.lieu ?? choisi.s.equipement?.local}
                </Text>
              ) : null}
            </View>
            <View style={styles.btns}>
              <Pressable onPress={() => router.push(`/signalement/${choisi.s.id}` as Href)} accessibilityRole="button">
                <Glass solide interactive style={styles.btn}>
                  <Text style={[styles.btnText, { color: c.text }]}>Fiche</Text>
                </Glass>
              </Pressable>
              <Pressable
                onPress={() => guider(choisi.s, choisi.p)}
                accessibilityRole="button"
                style={tech && choisi.s.statut === 'ouvert' ? undefined : styles.flex}>
                {tech && choisi.s.statut === 'ouvert' ? (
                  <Glass solide interactive style={styles.btn}>
                    <Text style={[styles.btnText, { color: c.text }]}>➜ Guider</Text>
                  </Glass>
                ) : (
                  <View style={[styles.btn, { backgroundColor: c.accent }]}>
                    <Text style={[styles.btnText, { color: c.onAccent }]}>➜ Guider</Text>
                  </View>
                )}
              </Pressable>
              {tech && choisi.s.statut === 'ouvert' ? (
                <Pressable
                  onPress={() => prendre(choisi.s)}
                  disabled={busy}
                  accessibilityRole="button"
                  style={[styles.btn, styles.flex, { backgroundColor: c.accent }]}>
                  {busy ? (
                    <ActivityIndicator color={c.onAccent} />
                  ) : (
                    <Text style={[styles.btnText, { color: c.onAccent }]}>Prendre</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          </Glass>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  haut: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 16 },
  topRow: { marginTop: 8, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'flex-end' },
  chips: { marginTop: 10, gap: 6, paddingHorizontal: 16 },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 14.5 },
  load: { marginTop: 12 },
  info: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', marginTop: 10, marginHorizontal: 16, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  bas: { position: 'absolute', left: 12, right: 12, gap: 8 },
  posBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  rond: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  rondText: { fontSize: 20 },
  tout: { height: 46, paddingHorizontal: 16, borderRadius: 23, justifyContent: 'center' },
  toutText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  panneau: { borderRadius: 28, padding: 16, gap: 8 },
  titre: { fontFamily: fonts.title, fontSize: 28, lineHeight: 28, textTransform: 'uppercase' },
  lieuRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  lieu: { fontFamily: fonts.bodySemiBold, fontSize: 14.5 },
  etage: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
  etageText: { fontFamily: fonts.titleBlack, fontSize: 16, textTransform: 'uppercase' },
  btns: { marginTop: 4, flexDirection: 'row', gap: 8 },
  btn: { height: 48, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 15 },
});
