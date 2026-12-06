import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Glass } from '@/components/faille/glass';
import { CameraIcon, CategoryIcon, CloseIcon, ImageIcon } from '@/components/faille/icons';
import { KeyboardScreen } from '@/components/faille/keyboard-screen';
import { LIEU_VIDE, LieuPicker, type LieuSaisi } from '@/components/faille/lieu-picker';
import { SiteMap } from '@/components/faille/site-map';
import { creerEquipement, lireEquipement, modifierEquipement } from '@/lib/equipements';
import { CATEGORIES, urlPhoto, type Categorie } from '@/lib/signalements';
import { useAuth } from '@/providers/auth';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

/** « 0319 » → « 03/19 », « 032019 » → « 03/2019 » */
function formaterMois(t: string) {
  const chiffres = t.replace(/\D/g, '').slice(0, 6);
  return chiffres.length > 2 ? `${chiffres.slice(0, 2)}/${chiffres.slice(2)}` : chiffres;
}

/** « 03/2019 » → « 2019-03-01 » ; '' → null ; invalide → undefined */
function versDate(t: string): string | null | undefined {
  if (!t.trim()) return null;
  const m = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(t.trim());
  if (!m) return undefined;
  const annee = Number(m[2]);
  if (annee < 1950 || annee > new Date().getFullYear()) return undefined;
  return `${m[2]}-${m[1]}-01`;
}

/** Formulaire du matériel : création (sans id) ou modification (avec id). */
export function FormulaireMateriel({ id }: { id?: string }) {
  const edition = !!id;
  const { c } = useFaille();
  const { session, profile } = useAuth();

  const [photo, setPhoto] = useState<string | null>(null);
  const [cat, setCat] = useState<Categorie>('porte');
  const [nom, setNom] = useState('');
  const [code, setCode] = useState('');
  const [lieuSaisi, setLieuSaisi] = useState<LieuSaisi>(LIEU_VIDE);
  const changerLieu = useCallback((p: Partial<LieuSaisi>) => setLieuSaisi((l) => ({ ...l, ...p })), []);
  const [pose, setPose] = useState('');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [photoExistante, setPhotoExistante] = useState<string | null>(null);
  const [photoRetiree, setPhotoRetiree] = useState(false);
  const [charge, setCharge] = useState(!edition);

  // Préremplissage en modification
  useEffect(() => {
    if (!id) return;
    let alive = true;
    lireEquipement(id)
      .then(async (e) => {
        if (!alive) return;
        if (!e) {
          setErreur('Matériel introuvable.');
          return;
        }
        setCat(e.categorie);
        setNom(e.nom);
        setCode(e.code);
        setPose(e.pose_le ? `${e.pose_le.slice(5, 7)}/${e.pose_le.slice(0, 4)}` : '');
        setLieuSaisi({
          batiment: e.batiment,
          etage: e.etage,
          precision: e.local ?? '',
          coord: e.latitude != null && e.longitude != null ? { latitude: e.latitude, longitude: e.longitude } : null,
          precision_m: null,
        });
        if (e.photo_path) setPhotoExistante(await urlPhoto(e.photo_path));
      })
      .catch((err) => alive && setErreur(err instanceof Error ? err.message : 'Chargement impossible'))
      .finally(() => alive && setCharge(true));
    return () => {
      alive = false;
    };
  }, [id]);

  if (!session || (profile && profile.role === 'signaleur')) return <Redirect href={'/' as Href} />;

  // Ce qui manque, en clair (affiché si on appuie sur Enregistrer).
  const manque = [
    nom.trim().length < 2 ? 'le nom' : null,
    code.trim().length < 3 ? 'la référence (3 caractères min.)' : null,
    !lieuSaisi.etage ? 'l’étage (dans « Où ? »)' : null,
  ].filter((m): m is string => m !== null);
  const valide = manque.length === 0;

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
      source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets[0]) setPhoto(r.assets[0].uri);
  }

  // Vignette : la nouvelle photo, sinon l'actuelle (si elle n'a pas été retirée)
  const vignette = photo ?? (photoRetiree ? null : photoExistante);
  function retirerPhoto() {
    if (photo) setPhoto(null);
    else setPhotoRetiree(true);
  }

  function fermer() {
    if (router.canGoBack()) router.back();
    else router.replace('/registre' as Href);
  }

  async function enregistrer() {
    if (busy) return;
    if (!valide) {
      setErreur(`Il manque : ${manque.join(', ')}.`);
      return;
    }
    const pose_le = versDate(pose);
    if (pose_le === undefined) {
      setErreur('Date de pose : MM/AAAA');
      return;
    }
    setBusy(true);
    setErreur(null);
    try {
      const donnees = {
        code,
        categorie: cat,
        nom,
        batiment: lieuSaisi.batiment ?? undefined,
        local: lieuSaisi.precision,
        etage: lieuSaisi.etage,
        latitude: lieuSaisi.coord?.latitude ?? null,
        longitude: lieuSaisi.coord?.longitude ?? null,
        pose_le,
      };
      if (id) {
        await modifierEquipement(id, { ...donnees, photoUri: photo ? photo : photoRetiree ? null : undefined });
        fermer(); // retour à la fiche
      } else {
        const e = await creerEquipement({ ...donnees, photoUri: photo });
        router.replace(`/materiel/${e.id}` as Href);
      }
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Échec de l'enregistrement");
    } finally {
      setBusy(false);
    }
  }

  const champs: {
    label: string;
    value: string;
    set: (v: string) => void;
    placeholder: string;
    props?: Partial<React.ComponentProps<typeof TextInput>>;
  }[] = [
    { label: 'Nom', value: nom, set: setNom, placeholder: 'Porte coupe-feu' },
    {
      label: 'Référence',
      value: code,
      set: (v) => setCode(v.toUpperCase()),
      placeholder: 'PCF-B-012',
      props: { autoCapitalize: 'characters', autoCorrect: false },
    },
    {
      label: 'Posé en',
      value: pose,
      set: (v) => setPose(formaterMois(v)),
      placeholder: 'MM/AAAA',
      props: { keyboardType: 'number-pad', maxLength: 7 },
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <SiteMap />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />

      <KeyboardScreen contentStyle={styles.scroll}>
        <Pressable onPress={fermer} accessibilityRole="button" accessibilityLabel="Annuler">
          <Glass interactive style={styles.close}>
            <CloseIcon size={18} color={c.text} />
          </Glass>
        </Pressable>

        <Text style={[styles.title, { color: c.text }]}>{edition ? 'Modifier\nmatériel' : 'Nouveau\nmatériel'}</Text>

        {/* Photo */}
        <View style={styles.photoRow}>
          {vignette ? (
            <View>
              <Image source={{ uri: vignette }} style={styles.vignette} contentFit="cover" accessibilityLabel="Photo du matériel" />
              <Pressable
                onPress={retirerPhoto}
                accessibilityRole="button"
                accessibilityLabel="Retirer la photo"
                style={[styles.retirer, { backgroundColor: c.bg }]}>
                <CloseIcon size={12} color={c.text} />
              </Pressable>
            </View>
          ) : null}
          <Pressable onPress={() => choisirPhoto('camera')} accessibilityRole="button" style={styles.flex}>
            <Glass interactive style={styles.photoBtn}>
              <CameraIcon size={20} color={c.text} />
              <Text style={[styles.photoText, { color: c.text }]}>Photo</Text>
            </Glass>
          </Pressable>
          <Pressable onPress={() => choisirPhoto('galerie')} accessibilityRole="button" style={styles.flex}>
            <Glass interactive style={styles.photoBtn}>
              <ImageIcon size={20} color={c.text} />
              <Text style={[styles.photoText, { color: c.text }]}>Galerie</Text>
            </Glass>
          </Pressable>
        </View>

        {/* Type */}
        <Text style={[styles.kicker, styles.section, { color: c.muted }]}>Type</Text>
        <View style={styles.types}>
          {CATEGORIES.map((k) => {
            const on = k.k === cat;
            const fg = on ? c.onAccent : c.text;
            const contenu = (
              <>
                <CategoryIcon cat={k.k} size={16} color={fg} />
                <Text style={[styles.typeText, { color: fg }]}>{k.label}</Text>
              </>
            );
            return (
              <Pressable
                key={k.k}
                hitSlop={CIBLE}
                onPress={() => setCat(k.k)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}>
                {on ? (
                  <View style={[styles.type, { backgroundColor: c.accent }]}>{contenu}</View>
                ) : (
                  <Glass interactive style={styles.type}>
                    {contenu}
                  </Glass>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Champs */}
        <Glass style={styles.form}>
          {champs.map((f, i) => (
            <View key={f.label} style={[styles.field, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
              <Text style={[styles.kicker, styles.fieldLabel, { color: c.muted }]}>{f.label}</Text>
              <TextInput
                value={f.value}
                onChangeText={f.set}
                placeholder={f.placeholder}
                placeholderTextColor={c.muted}
                style={[styles.input, { color: c.text }]}
                accessibilityLabel={f.label}
                {...f.props}
              />
            </View>
          ))}
        </Glass>

        {charge ? (
          <LieuPicker value={lieuSaisi} onChange={changerLieu} etageRequis />
        ) : (
          <ActivityIndicator color={c.text} style={styles.chargement} />
        )}

        {erreur ? (
          <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
            <Text style={{ color: c.signal }}>■ </Text>
            {erreur}
          </Text>
        ) : null}

        <Pressable
          onPress={enregistrer}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={[styles.primary, { backgroundColor: c.accent, opacity: valide ? 1 : 0.45 }]}>
          {busy ? (
            <ActivityIndicator color={c.onAccent} />
          ) : (
            <Text style={[styles.primaryText, { color: c.onAccent }]}>Enregistrer</Text>
          )}
        </Pressable>
      </KeyboardScreen>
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
    fontSize: 58,
    lineHeight: 52,
    textTransform: 'uppercase',
  },
  photoRow: { marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  vignette: { width: 56, height: 56, borderRadius: 18 },
  retirer: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtn: { height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  photoText: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  section: { marginTop: 20, marginBottom: 8 },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  type: { height: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 6 },
  typeText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  form: { marginTop: 18, borderRadius: 26, paddingHorizontal: 18 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  fieldLabel: { width: 82 },
  input: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 16, paddingVertical: 12 },
  chargement: { marginTop: 24 },
  erreur: { marginTop: 14, fontFamily: fonts.bodyMedium, fontSize: 14 },
  primary: { marginTop: 22, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
