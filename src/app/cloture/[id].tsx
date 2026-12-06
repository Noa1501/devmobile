import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { LieuBloc } from '@/components/faille/lieu-bloc';
import { FaceIdIcon, FingerprintIcon } from '@/components/faille/icons';
import { Sheet, SheetButton, SheetKicker, SheetText, SheetTitle } from '@/components/faille/sheet';
import { titreSignalement } from '@/components/faille/signalement-row';
import { SiteMap } from '@/components/faille/site-map';
import { bioErreur, getBiometricKind, signer, type BioKind } from '@/lib/biometrics';
import { homeFor } from '@/lib/routes';
import {
  chargerAnnuaire,
  cloturer,
  lireSignalement,
  numeroAffiche,
  positionDe,
  urlPhoto,
  type Action,
  type Piece,
  type Signalement,
} from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

// ── Icônes des actions (propres à cet écran) ──
type I = { color: string };
const svg = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const WrenchIcon = ({ color }: I) => (
  <Svg {...svg} stroke={color}>
    <Path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5a1.8 1.8 0 0 0 2.5 2.5l5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.4-.4-2.1z" />
  </Svg>
);
const GearIcon = ({ color }: I) => (
  <Svg {...svg} stroke={color}>
    <Circle cx={12} cy={12} r={3} />
    <Path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
  </Svg>
);
const SwapIcon = ({ color }: I) => (
  <Svg {...svg} stroke={color}>
    <Path d="M7 4 3 8l4 4" />
    <Path d="M3 8h13" />
    <Path d="m17 20 4-4-4-4" />
    <Path d="M21 16H8" />
  </Svg>
);
const CheckIcon = ({ color }: I) => (
  <Svg {...svg} stroke={color}>
    <Circle cx={12} cy={12} r={9} />
    <Path d="m8 12.5 2.8 2.8L16.5 9.5" />
  </Svg>
);

const ACTIONS: { k: Action; label: string; Icon: (p: I) => React.JSX.Element }[] = [
  { k: 'repare', label: 'Réparé', Icon: WrenchIcon },
  { k: 'piece', label: 'Pièce', Icon: GearIcon },
  { k: 'change', label: 'Changé', Icon: SwapIcon },
  { k: 'controle', label: 'Contrôle', Icon: CheckIcon },
];

const DATE = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

export default function ClotureScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [s, setS] = useState<Signalement | null | undefined>(undefined);
  const [auteur, setAuteur] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [kind, setKind] = useState<BioKind>('finger');

  const [action, setAction] = useState<Action>('repare');
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [nouvelle, setNouvelle] = useState('');
  const [note, setNote] = useState('');

  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [signeA, setSigneA] = useState<Date | null>(null);

  const charger = useCallback(async () => {
    try {
      const r = await lireSignalement(id);
      setS(r);
      if (r) {
        const noms = await chargerAnnuaire().catch(() => new Map<string, string>());
        setAuteur(r.auteur_id ? (noms.get(r.auteur_id) ?? null) : 'Compte supprimé');
        if (r.photo_path) setPhoto(await urlPhoto(r.photo_path));
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Chargement impossible');
      setS(null);
    }
  }, [id]);

  useEffect(() => {
    charger();
    getBiometricKind().then((k) => k !== 'none' && setKind(k));
  }, [charger]);

  function retour() {
    if (router.canGoBack()) router.back();
    else if (profile) router.replace(homeFor(profile.role));
  }

  function terminer() {
    if (router.canDismiss()) router.dismissAll();
    else if (profile) router.replace(homeFor(profile.role));
  }

  // ── Pièces ──
  function ajouterPiece() {
    const nom = nouvelle.trim();
    if (!nom) return;
    setPieces((ps) => {
      const i = ps.findIndex((p) => p.nom.toLowerCase() === nom.toLowerCase());
      if (i >= 0) return ps.map((p, j) => (j === i ? { ...p, qte: p.qte + 1 } : p));
      return [...ps, { nom, qte: 1 }];
    });
    setNouvelle('');
  }

  function changerQte(i: number, d: number) {
    setPieces((ps) => ps.map((p, j) => (j === i ? { ...p, qte: p.qte + d } : p)).filter((p) => p.qte > 0));
  }

  // ── Signature ──
  async function signerEtCloturer() {
    if (!s || busy) return;
    setErreur(null);
    const r = await signer(`Signer la clôture de ${numeroAffiche(s.numero)}`);
    if (!r.ok) {
      if (!r.cancelled) setErreur(bioErreur(r.error));
      return;
    }
    setBusy(true);
    try {
      await cloturer({ signalement_id: s.id, action, pieces, note });
      setSigneA(new Date());
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec de la clôture, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  const moi = session?.user.id;
  const BioIcon = kind === 'face' ? FaceIdIcon : FingerprintIcon;

  const blocage = !s
    ? null
    : s.statut === 'resolu' && !signeA
      ? 'Ce signalement est déjà clôturé.'
      : s.statut === 'ouvert'
        ? "Prends d'abord ce signalement."
        : s.statut === 'pris' && s.technicien_id !== moi
          ? 'Ce signalement est pris par un collègue.'
          : null;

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
        <View style={[styles.etat, { backgroundColor: c.accent }]} />
      </View>
    </View>
  );

  if (!s) {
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

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <SafeAreaView style={styles.flex} edges={['top']}>
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.scroll, { paddingBottom: 120 + insets.bottom }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}>
            {haut}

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
                compact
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

            {/* Rappel du signalement */}
            <View style={styles.rappel}>
              {photo ? <Image source={{ uri: photo }} style={styles.vignette} contentFit="cover" accessibilityLabel="Photo du signalement" /> : null}
              <View style={styles.flex}>
                {s.note ? (
                  <Text style={[styles.rappelNote, { color: c.text }]} numberOfLines={2}>
                    « {s.note} »
                  </Text>
                ) : null}
                <Text style={[styles.kicker, { color: c.muted, marginTop: 4 }]}>
                  {[auteur, DATE.format(new Date(s.created_at)).replace(',', '')].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>

            {blocage ? (
              <Text style={[styles.erreur, { color: c.text }]}>
                <Text style={{ color: c.signal }}>■ </Text>
                {blocage}
              </Text>
            ) : (
              <>
                {/* Action */}
                <Text style={[styles.section, { color: c.muted }]}>Action</Text>
                <View style={styles.actions} accessibilityRole="radiogroup" accessibilityLabel="Action réalisée">
                  {ACTIONS.map((a) => {
                    const on = a.k === action;
                    const fg = on ? c.onAccent : c.text;
                    const contenu = (
                      <>
                        <a.Icon color={fg} />
                        <Text style={[styles.actionText, { color: fg }]}>{a.label}</Text>
                      </>
                    );
                    return (
                      <Pressable
                        key={a.k}
                        onPress={() => setAction(a.k)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={styles.flex}>
                        {on ? (
                          <View style={[styles.action, { backgroundColor: c.accent }]}>{contenu}</View>
                        ) : (
                          <Glass interactive style={styles.action}>
                            {contenu}
                          </Glass>
                        )}
                      </Pressable>
                    );
                  })}
                </View>

                {/* Pièces */}
                <Text style={[styles.section, { color: c.muted }]}>Pièces</Text>
                {pieces.map((p, i) => (
                  <Glass key={p.nom} style={styles.piece}>
                    <Text style={[styles.pieceNom, { color: c.text }]} numberOfLines={1}>
                      {p.nom}
                    </Text>
                    <Pressable
                      onPress={() => changerQte(i, -1)}
                      accessibilityRole="button"
                      accessibilityLabel={`Retirer un ${p.nom}`}
                      style={[styles.rond, { borderColor: c.line }]}>
                      <Text style={[styles.rondText, { color: c.text }]}>−</Text>
                    </Pressable>
                    <Text style={[styles.qte, { color: c.text }]}>×{p.qte}</Text>
                    <Pressable
                      onPress={() => changerQte(i, 1)}
                      accessibilityRole="button"
                      accessibilityLabel={`Ajouter un ${p.nom}`}
                      style={[styles.rond, { borderColor: c.line }]}>
                      <Text style={[styles.rondText, { color: c.text }]}>+</Text>
                    </Pressable>
                  </Glass>
                ))}
                <Glass style={styles.piece}>
                  <TextInput
                    value={nouvelle}
                    onChangeText={setNouvelle}
                    onSubmitEditing={ajouterPiece}
                    placeholder="Ajouter une pièce…"
                    accessibilityLabel="Ajouter une pièce"
                    placeholderTextColor={c.muted}
                    returnKeyType="done"
                    blurOnSubmit={false}
                    style={[styles.pieceInput, { color: c.text }]}
                  />
                  <Pressable
                    onPress={ajouterPiece}
                    disabled={!nouvelle.trim()}
                    accessibilityRole="button"
                    accessibilityLabel="Ajouter la pièce"
                    style={[styles.rond, { borderColor: c.line, opacity: nouvelle.trim() ? 1 : 0.4 }]}>
                    <Text style={[styles.rondText, { color: c.text }]}>+</Text>
                  </Pressable>
                </Glass>

                {/* Note */}
                <Text style={[styles.section, { color: c.muted }]}>Note</Text>
                <Glass style={styles.noteField}>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder="Ce qui a été fait…"
                    placeholderTextColor={c.muted}
                    multiline
                    maxLength={1000}
                    style={[styles.noteInput, { color: c.text }]}
                    accessibilityLabel="Note"
                  />
                </Glass>

                {erreur ? (
                  <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
                    <Text style={{ color: c.signal }}>■ </Text>
                    {erreur}
                  </Text>
                ) : null}
              </>
            )}
          </ScrollView>

          {/* Signer et clôturer */}
          {!blocage ? (
            <Glass style={[styles.bottomBar, { bottom: insets.bottom + 16 }]}>
              <Pressable
                onPress={signerEtCloturer}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Signer et clôturer"
                style={[styles.signer, { backgroundColor: c.accent }]}>
                <View style={styles.signerIcon}>
                  {busy ? <ActivityIndicator color={c.onAccent} /> : <BioIcon size={28} color={c.onAccent} />}
                </View>
                <Text style={[styles.signerText, { color: c.onAccent }]}>Signer et clôturer</Text>
              </Pressable>
            </Glass>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Confirmation */}
      <Sheet visible={signeA !== null} onClose={terminer} locked>
        <SheetKicker>{numeroAffiche(s.numero)}</SheetKicker>
        <SheetTitle>Clôturé</SheetTitle>
        <SheetText>
          Signé par {profile?.nom.split(' ')[0] ?? 'toi'}
          {signeA ? ` · ${HEURE.format(signeA)}` : ''}
        </SheetText>
        <SheetButton label="Terminé" onPress={terminer} />
      </Sheet>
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
  rappel: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  vignette: { width: 52, height: 52, borderRadius: 16 },
  rappelNote: { fontFamily: fonts.bodyMedium, fontSize: 16 },
  section: { marginTop: 22, marginBottom: 10, fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { height: 76, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionText: { fontFamily: fonts.bodySemiBold, fontSize: 13 },
  piece: {
    marginBottom: 8,
    minHeight: 58,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 29,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pieceNom: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 16 },
  pieceInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, paddingVertical: 12 },
  qte: { minWidth: 38, textAlign: 'center', fontFamily: fonts.stencil, fontSize: 24 },
  rond: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  rondText: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 22 },
  noteField: { borderRadius: 22, paddingHorizontal: 18 },
  noteInput: { minHeight: 50, maxHeight: 140, paddingVertical: 12, fontFamily: fonts.body, fontSize: 15, textAlignVertical: 'top' },
  erreur: { marginTop: 16, fontFamily: fonts.bodyMedium, fontSize: 14 },
  bottomBar: { position: 'absolute', left: 12, right: 12, borderRadius: 40, padding: 8 },
  signer: { height: 64, borderRadius: 32, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8 },
  signerIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(0,0,0,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  signerText: { fontFamily: fonts.title, fontSize: 26, textTransform: 'uppercase' },
});
