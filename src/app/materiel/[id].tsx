import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { CategoryIcon, FingerprintIcon } from '@/components/faille/icons';
import { LieuBloc } from '@/components/faille/lieu-bloc';
import { SiteMap } from '@/components/faille/site-map';
import {
  ACTION_LABEL,
  ETAT_LABEL,
  historique,
  lireEquipement,
  type Equipement,
  type Evenement,
  type Historique,
} from '@/lib/equipements';
import { CATEGORIES, chargerAnnuaire, urlPhoto } from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

const PHOTO_H = 300;

/** « 26/10/26 » */
const jma = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;
};

/** « 3 j », « 12 mois », « 2 ans » */
function ilYa(iso: string | null) {
  if (!iso) return '—';
  const j = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
  if (j < 1) return "auj.";
  if (j < 31) return `${j} j`;
  if (j < 365) return `${Math.round(j / 30.4)} mois`;
  const a = Math.floor(j / 365);
  return `${a} an${a > 1 ? 's' : ''}`;
}

export default function MaterielScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const peutModifier = profile?.role === 'technicien' || profile?.role === 'admin';

  const [e, setE] = useState<Equipement | null | undefined>(undefined);
  const [h, setH] = useState<Historique | null>(null);
  const [noms, setNoms] = useState<Map<string, string>>(new Map());
  const [photo, setPhoto] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      const eq = await lireEquipement(id);
      setE(eq);
      if (!eq) return;
      const [hist, annuaire, url] = await Promise.all([
        historique(eq),
        chargerAnnuaire().catch(() => new Map<string, string>()),
        eq.photo_path ? urlPhoto(eq.photo_path) : Promise.resolve(null),
      ]);
      setH(hist);
      setNoms(annuaire);
      setPhoto(url);
      setErreur(null);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Chargement impossible');
      setE((v) => (v === undefined ? null : v));
    }
  }, [id]);

  // Recharge au retour (ex. après un signalement ou une clôture).
  useFocusEffect(
    useCallback(() => {
      charger();
    }, [charger]),
  );

  function retour() {
    if (router.canGoBack()) router.back();
    else router.replace('/registre' as Href);
  }

  const boutonRetour = (
    <Pressable
      onPress={retour}
      accessibilityRole="button"
      accessibilityLabel="Retour au registre"
      style={[styles.retour, { top: insets.top + 8 }]}>
      <Glass interactive style={styles.iconBtn}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="m15 6-6 6 6 6" />
        </Svg>
      </Glass>
    </Pressable>
  );

  if (!e) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: c.bg }]}>
        <SiteMap />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />
        {e === undefined ? (
          <ActivityIndicator color={c.text} />
        ) : (
          <Text style={[styles.vide, { color: c.muted }]}>{erreur ?? 'Matériel introuvable.'}</Text>
        )}
        {boutonRetour}
      </View>
    );
  }

  const coord = e.latitude != null && e.longitude != null ? { latitude: e.latitude, longitude: e.longitude } : null;
  const lieuIncomplet = !e.etage || !coord;
  const anomalies = h?.anomalies ?? 0;
  const ouvert = h?.evenements.find((v) => v.type === 'signalement' && v.statut !== 'resolu');
  const nom = (uid: string | null) => (uid ? (noms.get(uid) ?? '—') : 'Compte supprimé');

  const badge =
    anomalies > 0
      ? { texte: `${anomalies} anomalie${anomalies > 1 ? 's' : ''}`, bg: c.signal, fg: c.onSignal }
      : e.etat === 'hs'
        ? { texte: ETAT_LABEL.hs, bg: c.accent, fg: c.onAccent }
        : { texte: ETAT_LABEL.ok, bg: undefined, fg: c.text };

  function ligne(v: Evenement) {
    if (v.type === 'signalement') {
      const titre =
        v.note?.split('\n')[0].trim() || CATEGORIES.find((k) => k.k === v.categorie)?.label || 'Signalement';
      return {
        titre,
        sous: `Signalé par ${nom(v.par)} · ${v.statut === 'resolu' ? 'résolu' : v.statut === 'pris' ? 'en cours' : 'ouvert'}`,
        puce: v.statut === 'resolu' ? { backgroundColor: c.muted, opacity: 0.5 } : { backgroundColor: c.signal },
        signe: false,
        vers: v.id as string | null,
      };
    }
    if (v.type === 'intervention') {
      const pieces = v.pieces.map((p) => `${p.nom} ×${p.qte}`).join(', ');
      return {
        titre: [ACTION_LABEL[v.action], pieces].filter(Boolean).join(' · '),
        sous: nom(v.par),
        puce: { backgroundColor: c.accent, borderRadius: 6 },
        signe: true,
        vers: v.signalement_id,
      };
    }
    return {
      titre: 'Mise en service',
      sous: 'Registre',
      puce: { borderWidth: 1.5, borderColor: c.muted, borderRadius: 6 },
      signe: false,
      vers: null,
    };
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        showsVerticalScrollIndicator={false}>
        {/* Photo */}
        <View style={[styles.photo, { backgroundColor: c.surface }]}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Photo du matériel" />
          ) : (
            <View style={styles.photoVide}>
              <CategoryIcon cat={e.categorie} size={64} color={c.muted} strokeWidth={1.2} />
            </View>
          )}
          <Glass style={styles.code}>
            <Text style={[styles.codeText, { color: c.text }]}>{e.code}</Text>
          </Glass>
        </View>

        {/* Feuille */}
        <View style={[styles.sheet, { backgroundColor: c.bg }]}>
          <View style={styles.titreRow}>
            <View style={styles.flex}>
              <Text style={[styles.title, { color: c.text }]}>{e.nom}</Text>
            </View>
            <View
              style={[
                styles.badge,
                badge.bg ? { backgroundColor: badge.bg } : { borderWidth: 1, borderColor: c.line },
              ]}>
              <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.texte}</Text>
            </View>
          </View>

          <View style={styles.lieu}>
            <LieuBloc
              batiment={e.batiment}
              etage={e.etage}
              precision={e.local}
              coord={coord}
              photo={e.photo_path}
              titre={e.nom}
            />
          </View>
          {lieuIncomplet && peutModifier ? (
            <Text style={[styles.rappel, { color: c.text }]}>
              <Text style={{ color: c.signal }}>■ </Text>
              Ajoute l&apos;étage et la position avec « Modifier ».
            </Text>
          ) : null}

          {/* Chiffres clés */}
          <View style={[styles.stats, { borderColor: c.line }]}>
            {[
              { n: e.pose_le ? String(new Date(e.pose_le).getFullYear()) : '—', label: 'Posée' },
              { n: ilYa(h?.dernierControle ?? null), label: 'Contrôle' },
              { n: String(h?.interventions ?? 0), label: 'Interv.' },
            ].map((s) => (
              <View key={s.label} style={styles.stat}>
                <Text style={[styles.statN, { color: c.text }]}>{s.n}</Text>
                <Text style={[styles.kicker, { color: c.muted, marginTop: 4 }]}>{s.label}</Text>
              </View>
            ))}
          </View>

          {/* Historique */}
          <Text style={[styles.kicker, styles.section, { color: c.muted }]}>Historique</Text>
          {!h ? <ActivityIndicator color={c.text} style={styles.load} /> : null}
          {h?.evenements.map((v, i) => {
            const l = ligne(v);
            const dernier = i === h.evenements.length - 1;
            return (
              <Pressable
                key={`${v.type}-${v.id}`}
                onPress={l.vers ? () => router.push(`/signalement/${l.vers}` as Href) : undefined}
                disabled={!l.vers}
                accessibilityRole={l.vers ? 'button' : undefined}
                style={styles.evt}>
                <View style={styles.frise}>
                  <View style={[styles.evtDot, l.puce]} />
                  {!dernier ? <View style={[styles.trait, { backgroundColor: c.line }]} /> : null}
                </View>
                <View style={[styles.evtBody, !dernier && styles.evtEspace]}>
                  <View style={styles.flex}>
                    <Text style={[styles.evtTitre, { color: c.text }]} numberOfLines={2}>
                      {l.titre}
                    </Text>
                    <View style={styles.evtSous}>
                      {l.signe ? <FingerprintIcon size={13} color={c.accent} strokeWidth={1.6} /> : null}
                      <Text style={[styles.kicker, { color: c.muted }]}>{l.sous}</Text>
                    </View>
                  </View>
                  <Text style={[styles.evtDate, { color: c.muted }]}>
                    {v.type === 'service' && e.pose_le
                      ? `${String(new Date(v.date).getMonth() + 1).padStart(2, '0')}/${String(new Date(v.date).getFullYear()).slice(2)}`
                      : jma(v.date)}
                  </Text>
                </View>
              </Pressable>
            );
          })}

          {erreur ? (
            <Text style={[styles.erreur, { color: c.text }]}>
              <Text style={{ color: c.signal }}>■ </Text>
              {erreur}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      {boutonRetour}
      {peutModifier ? (
        <Pressable
          onPress={() => router.push(`/materiel/modifier/${e.id}` as Href)}
          accessibilityRole="button"
          accessibilityLabel="Modifier le matériel"
          style={[styles.modifier, { top: insets.top + 8 }]}>
          <Glass solide interactive style={styles.modifierBtn}>
            <Text style={[styles.modifierText, { color: c.text }]}>✎ Modifier</Text>
          </Glass>
        </Pressable>
      ) : null}

      {/* Actions */}
      <Glass style={[styles.bottomBar, { bottom: insets.bottom + 16 }]}>
        <View style={styles.bottomRow}>
          <Pressable
            onPress={() => router.push(`/signaler?equipement=${e.id}` as Href)}
            accessibilityRole="button"
            accessibilityLabel="Signaler une anomalie sur ce matériel"
            style={[styles.signaler, { backgroundColor: c.signal }, !ouvert && styles.flex]}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.onSignal} strokeWidth={2.4} strokeLinecap="round">
              <Path d="M12 5v14M5 12h14" />
            </Svg>
            {!ouvert ? <Text style={[styles.mainText, { color: c.onSignal }]}>Signaler</Text> : null}
          </Pressable>
          {ouvert ? (
            <Pressable
              onPress={() => router.push(`/signalement/${ouvert.id}` as Href)}
              accessibilityRole="button"
              style={[styles.main, { backgroundColor: c.accent }]}>
              <Text style={[styles.mainText, { color: c.onAccent }]}>Voir l&apos;anomalie</Text>
            </Pressable>
          ) : null}
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  vide: { fontFamily: fonts.body, fontSize: 15 },
  retour: { position: 'absolute', left: 16 },
  iconBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  photo: { height: PHOTO_H, overflow: 'hidden' },
  photoVide: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  code: { position: 'absolute', left: 16, bottom: 50, height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center' },
  codeText: { fontFamily: fonts.mono, fontSize: 13 },
  sheet: { marginTop: -34, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingHorizontal: 20, paddingTop: 24 },
  titreRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontFamily: fonts.title, fontSize: 40, lineHeight: 38, textTransform: 'uppercase' },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  badge: { marginTop: 4, height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  lieu: { marginTop: 16 },
  rappel: { marginTop: 10, fontFamily: fonts.bodyMedium, fontSize: 14 },
  modifier: { position: 'absolute', right: 16 },
  modifierBtn: { height: 46, paddingHorizontal: 16, borderRadius: 23, justifyContent: 'center' },
  modifierText: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  stats: { marginTop: 18, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, flexDirection: 'row' },
  stat: { flex: 1 },
  statN: { fontFamily: fonts.stencil, fontSize: 30, lineHeight: 32 },
  section: { marginTop: 20, marginBottom: 12 },
  load: { marginTop: 10 },
  evt: { flexDirection: 'row', gap: 14 },
  frise: { width: 12, alignItems: 'center' },
  evtDot: { marginTop: 5, width: 12, height: 12 },
  trait: { flex: 1, width: 2, marginTop: 4 },
  evtBody: { flex: 1, flexDirection: 'row', gap: 10 },
  evtEspace: { paddingBottom: 18 },
  evtTitre: { fontFamily: fonts.bodySemiBold, fontSize: 15.5 },
  evtSous: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 5 },
  evtDate: { fontFamily: fonts.mono, fontSize: 12, marginTop: 2 },
  erreur: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  bottomBar: { position: 'absolute', left: 12, right: 12, borderRadius: 34, padding: 6 },
  bottomRow: { flexDirection: 'row', gap: 6 },
  signaler: {
    height: 56,
    minWidth: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  main: { flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  mainText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
