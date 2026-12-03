import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { LieuBloc } from '@/components/faille/lieu-bloc';
import { CategoryIcon } from '@/components/faille/icons';
import { titreSignalement } from '@/components/faille/signalement-row';
import { SiteMap } from '@/components/faille/site-map';
import {
  CATEGORIES,
  chargerAnnuaire,
  confirmerSignalement,
  ecouterSignalements,
  GRAVITES,
  lireSignalement,
  numeroAffiche,
  positionDe,
  prendreSignalement,
  urlPhoto,
  type Signalement,
} from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const quand = (iso: string | null) => (iso ? DATE.format(new Date(iso)).replace(',', '') : null);

export default function SignalementScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [s, setS] = useState<Signalement | null | undefined>(undefined); // undefined = chargement
  const [noms, setNoms] = useState<Map<string, string>>(new Map());
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      setS(await lireSignalement(id));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Chargement impossible');
      setS((v) => (v === undefined ? null : v));
    }
  }, [id]);

  useEffect(() => {
    charger();
    chargerAnnuaire().then(setNoms).catch(() => {});
  }, [charger]);

  useEffect(() => ecouterSignalements(charger), [charger]);

  // Lien temporaire vers la photo.
  const photoPath = s?.photo_path ?? null;
  useEffect(() => {
    if (!photoPath) return;
    let alive = true;
    urlPhoto(photoPath).then((u) => alive && setPhoto(u));
    return () => {
      alive = false;
    };
  }, [photoPath]);

  function retour() {
    if (router.canGoBack()) router.back();
    else router.replace('/' as Href);
  }

  const moi = session?.user.id;
  const tech = profile?.role === 'technicien' || profile?.role === 'admin';

  async function prendre() {
    if (!s || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      const ok = await prendreSignalement(s.id);
      if (!ok) setErreur('Déjà pris par un collègue.');
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmer() {
    if (!s || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      await confirmerSignalement(s.id);
      setConfirme(true);
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  // ── Barre du haut (commune à tous les états) ──
  const haut = (
    <View style={styles.top}>
      <Pressable onPress={retour} accessibilityRole="button" accessibilityLabel="Retour">
        <Glass interactive style={styles.iconBtn}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m15 6-6 6 6 6" />
          </Svg>
        </Glass>
      </Pressable>
      <Text style={[styles.kicker, { color: c.text }]}>{s ? numeroAffiche(s.numero) : ''}</Text>
      <View style={styles.iconBtn}>
        {s ? (
          <View
            accessibilityLabel={s.statut === 'resolu' ? 'Résolu' : s.statut === 'pris' ? 'Pris en charge' : 'Ouvert'}
            style={[
              styles.etat,
              s.statut === 'resolu'
                ? { backgroundColor: c.muted, opacity: 0.5 }
                : s.statut === 'pris'
                  ? { backgroundColor: c.accent }
                  : { borderWidth: 1.5, borderColor: c.muted },
            ]}
          />
        ) : null}
      </View>
    </View>
  );

  if (s === undefined || s === null) {
    return (
      <View style={[styles.root, { backgroundColor: c.bg }]}>
        <SiteMap />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />
        <SafeAreaView style={styles.safe}>
          {haut}
          <View style={styles.centre}>
            {s === undefined ? (
              <ActivityIndicator color={c.text} />
            ) : (
              <Text style={[styles.vide, { color: c.muted }]}>{erreur ?? 'Signalement introuvable.'}</Text>
            )}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const cat = CATEGORIES.find((k) => k.k === s.categorie);
  const grav = GRAVITES.find((g) => g.k === s.gravite);
  const nb = s.confirmations[0]?.count ?? 0;
  const nom = (uid: string | null) => (uid ? (noms.get(uid) ?? '—') : 'Compte supprimé');

  const lignes: { label: string; valeur: string; icone?: boolean; fort?: boolean }[] = [
    { label: 'Catégorie', valeur: cat?.label ?? s.categorie, icone: true },
    { label: 'Gravité', valeur: grav?.label ?? s.gravite, fort: s.gravite === 'urgent' },
    { label: 'Signalé', valeur: `${nom(s.auteur_id)} · ${quand(s.created_at)}` },
    { label: 'Pris en charge', valeur: s.pris_le ? `${nom(s.technicien_id)} · ${quand(s.pris_le)}` : '—' },
    { label: 'Résolu', valeur: quand(s.resolu_le) ?? '—' },
    { label: 'Confirmations', valeur: String(nb) },
  ];

  // Bouton du bas selon le rôle et l'état.
  let action: { label: string; onPress: () => void; style: 'accent' | 'glass' } | null = null;
  if (tech && s.statut === 'ouvert') action = { label: 'Prendre', onPress: prendre, style: 'accent' };
  else if (s.statut === 'pris' && s.technicien_id === moi)
    action = { label: 'Compte rendu', onPress: () => router.push(`/cloture/${s.id}` as Href), style: 'accent' };
  else if (s.statut !== 'resolu' && s.auteur_id !== moi && !confirme)
    action = { label: 'Je confirme', onPress: confirmer, style: 'glass' };

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: (action ? 110 : 40) + insets.bottom }]}
          showsVerticalScrollIndicator={false}>
          {haut}

          {photo ? (
            <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" accessibilityLabel="Photo jointe" />
          ) : null}

          <Text style={[styles.title, { color: c.text }]}>{titreSignalement(s)}</Text>

          {s.equipement ? (
            <Glass style={styles.equip}>
              <Text style={[styles.code, { color: c.accent }]}>{s.equipement.code}</Text>
              <Text style={[styles.equipNom, { color: c.text }]} numberOfLines={1}>
                {s.equipement.nom}
              </Text>
            </Glass>
          ) : null}

          <View style={styles.lieu}>
            <LieuBloc
              batiment={s.batiment ?? s.equipement?.batiment}
              etage={s.etage ?? s.equipement?.etage}
              precision={s.lieu ?? s.equipement?.local}
              coord={positionDe(s)}
              rayon={s.precision_m}
              photo={s.photo_path}
              titre={titreSignalement(s)}
              signalementId={s.id}
            />
          </View>

          <Glass style={styles.infos}>
            {lignes.map((l, i) => (
              <View key={l.label} style={[styles.ligne, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
                <Text style={[styles.kicker, { color: c.muted }]}>{l.label}</Text>
                <View style={styles.valeur}>
                  {l.icone ? <CategoryIcon cat={s.categorie} size={16} color={c.text} /> : null}
                  <Text
                    style={[styles.valeurText, { color: l.fort ? c.signal : c.text }]}
                    numberOfLines={1}>
                    {l.valeur}
                  </Text>
                </View>
              </View>
            ))}
          </Glass>

          {s.note ? <Text style={[styles.note, { color: c.text }]}>« {s.note} »</Text> : null}

          {erreur ? (
            <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
              <Text style={{ color: c.signal }}>■ </Text>
              {erreur}
            </Text>
          ) : null}
          {confirme ? <Text style={[styles.merci, { color: c.muted }]}>Merci, confirmation enregistrée.</Text> : null}
        </ScrollView>
      </SafeAreaView>

      {action ? (
        <Glass style={[styles.bottomBar, { bottom: insets.bottom + 16 }]}>
          <Pressable onPress={action.onPress} disabled={busy} accessibilityRole="button">
            {action.style === 'accent' ? (
              <View style={[styles.main, { backgroundColor: c.accent }]}>
                {busy ? (
                  <ActivityIndicator color={c.onAccent} />
                ) : (
                  <Text style={[styles.mainText, { color: c.onAccent }]}>{action.label}</Text>
                )}
              </View>
            ) : (
              <Glass interactive style={styles.main}>
                {busy ? (
                  <ActivityIndicator color={c.text} />
                ) : (
                  <Text style={[styles.mainText, { color: c.text }]}>{action.label}</Text>
                )}
              </Glass>
            )}
          </Pressable>
        </Glass>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  safe: { flex: 1, paddingHorizontal: 20 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  vide: { fontFamily: fonts.body, fontSize: 15 },
  scroll: { paddingHorizontal: 20, paddingTop: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  etat: { width: 10, height: 10, borderRadius: 5 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  photo: { marginTop: 16, height: 220, borderRadius: 26 },
  title: { marginTop: 18, fontFamily: fonts.title, fontSize: 46, lineHeight: 44, textTransform: 'uppercase' },
  equip: {
    marginTop: 14,
    alignSelf: 'flex-start',
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  code: { fontFamily: fonts.mono, fontSize: 13 },
  equipNom: { maxWidth: 200, fontFamily: fonts.bodyMedium, fontSize: 14 },
  lieu: { marginTop: 16 },
  infos: { marginTop: 18, borderRadius: 26, paddingHorizontal: 16 },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 13 },
  valeur: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  valeurText: { flexShrink: 1, fontFamily: fonts.bodySemiBold, fontSize: 15 },
  note: { marginTop: 18, fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 23 },
  erreur: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  merci: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  bottomBar: { position: 'absolute', left: 12, right: 12, borderRadius: 34, padding: 6 },
  main: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  mainText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
