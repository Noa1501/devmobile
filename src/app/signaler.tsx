import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/faille/glass';
import { LIEU_VIDE, LieuPicker, type LieuSaisi } from '@/components/faille/lieu-picker';
import { ArrowIcon, CameraIcon, CategoryIcon, CloseIcon, ImageIcon } from '@/components/faille/icons';
import { Sheet, SheetButton, SheetKicker, SheetText, SheetTitle } from '@/components/faille/sheet';
import { chargerAvecCache } from '@/lib/cache';
import { lireEquipement, listerEquipements } from '@/lib/equipements';
import { mettreEnAttente } from '@/lib/file-attente';
import { estErreurReseau, useEnLigne } from '@/lib/reseau';
import { homeFor } from '@/lib/routes';
import {
  CATEGORIES,
  creerSignalement,
  GRAVITES,
  uuid,
  type Categorie,
  type EquipementCourt,
  type Gravite,
  type NouveauSignalement,
} from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

const PHOTO_H = 300;

export default function SignalerScreen() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const { equipement: equipementId } = useLocalSearchParams<{ equipement?: string }>();

  const [photo, setPhoto] = useState<string | null>(null);
  const [cat, setCat] = useState<Categorie>('porte');
  const [grav, setGrav] = useState<Gravite>('moyen');
  const [note, setNote] = useState('');
  const [recherche, setRecherche] = useState('');
  const [lieuSaisi, setLieuSaisi] = useState<LieuSaisi>(LIEU_VIDE);
  const changerLieu = useCallback((p: Partial<LieuSaisi>) => setLieuSaisi((l) => ({ ...l, ...p })), []);
  const [equip, setEquip] = useState<EquipementCourt | null>(null);
  const [registre, setRegistre] = useState<EquipementCourt[]>([]);
  const [registreErreur, setRegistreErreur] = useState<string | null>(null);
  const [parcourir, setParcourir] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enFile, setEnFile] = useState(false);
  const enLigne = useEnLigne();
  const uid = session?.user.id;

  function rattacher(e: EquipementCourt) {
    setEquip(e);
    setParcourir(false);
    setRecherche('');
    setLieuSaisi((l) => ({
      batiment: e.batiment ?? l.batiment,
      etage: e.etage ?? l.etage,
      precision: e.local ?? l.precision,
      coord: e.latitude != null && e.longitude != null ? { latitude: e.latitude, longitude: e.longitude } : l.coord,
      precision_m: e.latitude != null ? null : l.precision_m,
    }));
  }

  // Ouvert depuis une fiche matériel : on le rattache et on reprend sa catégorie.
  useEffect(() => {
    if (!equipementId) return;
    let alive = true;
    lireEquipement(equipementId)
      .then((e) => {
        if (!alive || !e) return;
        rattacher({
          id: e.id, code: e.code, nom: e.nom, batiment: e.batiment, local: e.local,
          etage: e.etage, latitude: e.latitude, longitude: e.longitude,
        });
        setCat(e.categorie);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [equipementId]);

  // Registre chargé une fois (cache si hors ligne) : la recherche se fait ensuite sur le téléphone.
  useEffect(() => {
    if (!uid) return;
    chargerAvecCache(uid, 'equipements', listerEquipements)
      .then(({ data: l }) =>
        setRegistre(
          l.map((e) => ({
            id: e.id, code: e.code, nom: e.nom, batiment: e.batiment, local: e.local,
            etage: e.etage, latitude: e.latitude, longitude: e.longitude,
          })),
        ),
      )
      .catch((e) => setRegistreErreur(e instanceof Error ? e.message : 'Registre indisponible'));
  }, [uid]);

  if (!session) return <Redirect href={'/' as Href} />;

  const etageManquant = !equip && !lieuSaisi.etage;
  const valide = !!equip || (!!lieuSaisi.etage && (!!lieuSaisi.coord || !!lieuSaisi.batiment));

  // Minuscules sans accents.
  const simple = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = simple(recherche.trim());
  const suggestions =
    equip || (!q && !parcourir)
      ? []
      : registre
          .filter((e) => !q || simple([e.code, e.nom, e.batiment, e.local].filter(Boolean).join(' ')).includes(q))
          .slice(0, parcourir ? 50 : 6);

  async function choisirPhoto(source: 'camera' | 'galerie') {
    setErreur(null);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, exif: false };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setErreur("Autorisez l'appareil photo dans les réglages du téléphone.");
        return;
      }
    }
    const r =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets[0]) setPhoto(r.assets[0].uri);
  }

  function fermer() {
    if (router.canGoBack()) router.back();
    else if (profile) router.replace(homeFor(profile.role));
  }

  async function envoyer() {
    if (!valide || busy || !uid) return;
    setBusy(true);
    setErreur(null);
    // Identifiant choisi ici : un renvoi depuis la file ne créera jamais de doublon.
    const n: NouveauSignalement = {
      id: uuid(),
      categorie: cat,
      gravite: grav,
      note,
      lieu: lieuSaisi.precision,
      batiment: lieuSaisi.batiment,
      etage: lieuSaisi.etage,
      latitude: lieuSaisi.coord?.latitude ?? null,
      longitude: lieuSaisi.coord?.longitude ?? null,
      precision_m: lieuSaisi.precision_m,
      equipement_id: equip?.id ?? null,
      photoUri: photo,
    };
    try {
      if (!enLigne) {
        mettreEnAttente(uid, n);
        setEnFile(true);
        return;
      }
      await creerSignalement(n);
      fermer();
    } catch (e) {
      if (estErreurReseau(e)) {
        mettreEnAttente(uid, n);
        setEnFile(true);
      } else {
        setErreur(e instanceof Error ? e.message : "Échec de l'envoi");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          style={styles.flex}
          contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {/* ── Photo ── */}
          <Pressable
            onPress={() => choisirPhoto('camera')}
            accessibilityRole="button"
            accessibilityLabel={photo ? 'Reprendre la photo' : 'Prendre une photo'}
            style={[styles.photo, { backgroundColor: c.surface }]}>
            {photo ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <View style={styles.photoVide}>
                <CameraIcon size={34} color={c.muted} />
                <Text style={[styles.kicker, { color: c.muted }]}>Toucher pour prendre une photo</Text>
              </View>
            )}
          </Pressable>

          {/* ── Feuille ── */}
          <View style={[styles.sheet, { backgroundColor: c.bg }]}>
            <Text style={[styles.title, { color: c.text }]}>Signaler</Text>

            {/* Matériel concerné */}
            <Glass style={styles.field}>
              {equip ? (
                <View style={styles.equip}>
                  <Text style={[styles.code, { color: c.accent }]}>{equip.code}</Text>
                  <Text style={[styles.fieldText, { color: c.text }]} numberOfLines={1}>
                    {equip.nom}
                  </Text>
                  <Pressable
                    onPress={() => setEquip(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Retirer le matériel"
                    hitSlop={10}>
                    <CloseIcon size={16} color={c.muted} />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.lieuRow}>
                  <TextInput
                    value={recherche}
                    onChangeText={setRecherche}
                    placeholder="Matériel concerné (facultatif)"
                    accessibilityLabel="Rechercher le matériel concerné"
                    placeholderTextColor={c.muted}
                    style={[styles.input, styles.flex, { color: c.text }]}
                    autoCapitalize="sentences"
                    returnKeyType="next"
                  />
                  <Pressable
                    hitSlop={CIBLE}
                    onPress={() => setParcourir((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={parcourir ? 'Masquer le registre' : 'Choisir dans le registre'}
                    style={[styles.registreBtn, { backgroundColor: parcourir ? c.accent : c.line }]}>
                    <Text style={[styles.registreText, { color: parcourir ? c.onAccent : c.text }]}>Registre</Text>
                  </Pressable>
                </View>
              )}
            </Glass>
            {suggestions.length > 0 ? (
              <Glass style={styles.suggestions}>
                {suggestions.map((s, i) => (
                  <Pressable
                    key={s.id}
                    onPress={() => rattacher(s)}
                    accessibilityRole="button"
                    style={[styles.suggestion, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
                    <Text style={[styles.code, { color: c.accent }]}>{s.code}</Text>
                    <Text style={[styles.sugText, { color: c.text }]} numberOfLines={1}>
                      {s.nom}
                      {s.batiment ? <Text style={{ color: c.muted }}> · {s.batiment}</Text> : null}
                    </Text>
                  </Pressable>
                ))}
              </Glass>
            ) : null}
            {parcourir && !equip && suggestions.length === 0 ? (
              <Text style={[styles.aide, { color: c.muted }]}>
                {registre.length === 0 ? 'Le registre est vide.' : 'Aucun matériel ne correspond.'}
              </Text>
            ) : null}
            {registreErreur ? (
              <Text style={[styles.aide, { color: c.muted }]}>Registre indisponible : {registreErreur}</Text>
            ) : null}

            <LieuPicker
              value={lieuSaisi}
              onChange={changerLieu}
              gps={!(equip?.latitude != null)}
              etageRequis={!equip}
            />

            {/* Catégorie */}
            <View style={styles.grid}>
              {CATEGORIES.map((k) => {
                const on = k.k === cat;
                const fg = on ? c.onAccent : c.text;
                const contenu = (
                  <>
                    <CategoryIcon cat={k.k} color={fg} />
                    <Text style={[styles.tileText, { color: fg }]}>{k.label}</Text>
                  </>
                );
                return (
                  <Pressable
                    key={k.k}
                    onPress={() => setCat(k.k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={styles.tileWrap}>
                    {on ? (
                      <View style={[styles.tile, { backgroundColor: c.accent }]}>{contenu}</View>
                    ) : (
                      <Glass interactive style={styles.tile}>
                        {contenu}
                      </Glass>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Gravité */}
            <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Gravité">
              {GRAVITES.map((g) => {
                const on = g.k === grav;
                const bg = on ? (g.k === 'urgent' ? c.signal : c.text) : undefined;
                const fg = on ? (g.k === 'urgent' ? c.onSignal : c.bg) : c.muted;
                const contenu = (
                  <>
                    <View style={styles.bars}>
                      {[1, 2, 3].map((n) => (
                        <View
                          key={n}
                          style={[styles.bar, { backgroundColor: fg, opacity: n <= g.n ? 1 : 0.25 }]}
                        />
                      ))}
                    </View>
                    <Text style={[styles.levelText, { color: fg }]}>{g.label}</Text>
                  </>
                );
                return (
                  <Pressable
                    key={g.k}
                    onPress={() => setGrav(g.k)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={styles.flex}>
                    {on ? (
                      <View style={[styles.level, { backgroundColor: bg }]}>{contenu}</View>
                    ) : (
                      <Glass interactive style={styles.level}>
                        {contenu}
                      </Glass>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Note */}
            <Glass style={[styles.field, styles.noteField]}>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Une note ?"
                placeholderTextColor={c.muted}
                style={[styles.input, styles.noteInput, { color: c.text }]}
                multiline
                maxLength={1000}
                accessibilityLabel="Note"
              />
            </Glass>

            {etageManquant ? (
              <Text style={[styles.aide, { color: c.text }]}>
                <Text style={{ color: c.signal }}>■ </Text>
                Choisis l&apos;étage pour que le technicien sache où aller.
              </Text>
            ) : null}
            {erreur ? (
              <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
                <Text style={{ color: c.signal }}>■ </Text>
                {erreur}
              </Text>
            ) : null}
          </View>
        </ScrollView>

        {/* ── Boutons sur la photo ── */}
        <View style={[styles.topBar, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Pressable onPress={fermer} accessibilityRole="button" accessibilityLabel="Fermer">
            <Glass interactive style={styles.iconBtn}>
              <CloseIcon size={18} color={c.text} />
            </Glass>
          </Pressable>
          <Glass style={styles.photoActions}>
            <Pressable
              hitSlop={CIBLE}
              onPress={() => choisirPhoto('galerie')}
              accessibilityRole="button"
              accessibilityLabel="Choisir dans la galerie"
              style={styles.smallBtn}>
              <ImageIcon size={18} color={c.text} />
            </Pressable>
            {photo ? (
              <Pressable
                hitSlop={CIBLE}
                onPress={() => setPhoto(null)}
                accessibilityRole="button"
                accessibilityLabel="Retirer la photo"
                style={styles.smallBtn}>
                <CloseIcon size={16} color={c.text} />
              </Pressable>
            ) : null}
            <Pressable
              hitSlop={CIBLE}
              onPress={() => choisirPhoto('camera')}
              accessibilityRole="button"
              accessibilityLabel="Prendre une photo"
              style={[styles.smallBtn, { backgroundColor: c.accent }]}>
              <CameraIcon size={18} color={c.onAccent} />
            </Pressable>
          </Glass>
        </View>

        {/* ── Envoyer ── */}
        <Glass style={[styles.bottomBar, { bottom: insets.bottom + 16 }]}>
          <Pressable
            onPress={envoyer}
            disabled={!valide || busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !valide || busy }}
            style={[styles.send, { backgroundColor: c.accent, opacity: valide ? 1 : 0.45 }]}>
            {busy ? (
              <ActivityIndicator color={c.onAccent} />
            ) : (
              <>
                <Text style={[styles.sendText, { color: c.onAccent }]}>Envoyer</Text>
                <ArrowIcon size={18} color={c.onAccent} />
              </>
            )}
          </Pressable>
        </Glass>
      </KeyboardAvoidingView>

      <Sheet visible={enFile} onClose={fermer}>
        <SheetKicker>Hors ligne</SheetKicker>
        <SheetTitle>Enregistré sur le téléphone</SheetTitle>
        <SheetText>
          Il sera envoyé automatiquement dès le retour du réseau. Tu le retrouves dans « Mes signalements ».
        </SheetText>
        <SheetButton label="OK" onPress={fermer} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  photo: { height: PHOTO_H, overflow: 'hidden' },
  photoVide: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  sheet: {
    marginTop: -34,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  title: { fontFamily: fonts.title, fontSize: 50, lineHeight: 50, textTransform: 'uppercase' },
  field: { marginTop: 16, minHeight: 50, borderRadius: 25, paddingHorizontal: 18, justifyContent: 'center' },
  input: { fontFamily: fonts.body, fontSize: 15, paddingVertical: 12 },
  fieldText: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 15 },
  equip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  code: { fontFamily: fonts.mono, fontSize: 13 },
  suggestions: { marginTop: 6, borderRadius: 20, paddingHorizontal: 16 },
  lieuRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  registreBtn: { height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center' },
  registreText: { fontFamily: fonts.bodySemiBold, fontSize: 13 },
  aide: { marginTop: 8, marginLeft: 6, fontFamily: fonts.body, fontSize: 13 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  sugText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14.5 },
  grid: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tileWrap: { flexBasis: '30%', flexGrow: 1 },
  tile: { height: 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 6 },
  tileText: { fontFamily: fonts.bodySemiBold, fontSize: 13 },
  row: { marginTop: 14, flexDirection: 'row', gap: 8 },
  level: {
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  bars: { flexDirection: 'row', gap: 2 },
  bar: { width: 4, height: 12, borderRadius: 2 },
  levelText: { fontFamily: fonts.bodySemiBold, fontSize: 13.5 },
  noteField: { marginTop: 14, borderRadius: 22 },
  noteInput: { minHeight: 50, maxHeight: 140, textAlignVertical: 'top' },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14 },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  iconBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  photoActions: { flexDirection: 'row', gap: 5, padding: 5, borderRadius: 26 },
  smallBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bottomBar: { position: 'absolute', left: 12, right: 12, borderRadius: 34, padding: 6 },
  send: {
    height: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  sendText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
