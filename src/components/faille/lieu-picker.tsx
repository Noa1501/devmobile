import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type MapPressEvent } from 'react-native-maps';

import { Glass } from '@/components/faille/glass';
import { distance, ETAGES, ETAGE_MAX, ETAGE_MIN, etageLabel, REGION_DEFAUT, ZONES, type Coord } from '@/lib/lieu';
import { usePosition } from '@/lib/position';
import { CIBLE, fonts, useFaille } from '@/theme/faille';

export type LieuSaisi = {
  batiment: string | null;
  etage: string | null;
  /** Salle, couloir, repère… (colonne `lieu`). */
  precision: string;
  coord: Coord | null;
  /** Précision GPS en mètres (null si placée à la main). */
  precision_m: number | null;
};

export const LIEU_VIDE: LieuSaisi = { batiment: null, etage: null, precision: '', coord: null, precision_m: null };

type Props = {
  value: LieuSaisi;
  onChange: (patch: Partial<LieuSaisi>) => void;
  /** Utiliser le GPS du téléphone (false si la position vient d'un matériel). */
  gps?: boolean;
  /** Afficher l'étage comme obligatoire. */
  etageRequis?: boolean;
};

const ZOOM = { latitudeDelta: 0.0025, longitudeDelta: 0.0025 };

/** Bloc « Où ? » : mini-carte avec épingle (GPS ou placée à la main), zone, étage, précision. */
export function LieuPicker({ value, onChange, gps = true, etageRequis }: Props) {
  const { c } = useFaille();
  const carte = useRef<MapView>(null);
  const { position, chargement, erreur, rafraichir } = usePosition(gps);

  // L'épingle suit le GPS tant qu'on ne l'a pas placée à la main.
  const suivre = useRef(!value.coord);

  useEffect(() => {
    if (!gps || !position || !suivre.current) return;
    onChange({ coord: { latitude: position.latitude, longitude: position.longitude }, precision_m: position.precision });
  }, [gps, position, onChange]);

  // La carte se recentre sur l'épingle seulement si elle a bougé de plus de 5 m.
  const centre = useRef<Coord | null>(null);
  const lat = value.coord?.latitude;
  const lng = value.coord?.longitude;
  useEffect(() => {
    if (lat == null || lng == null) return;
    const ici = { latitude: lat, longitude: lng };
    if (centre.current && distance(centre.current, ici) < 5) return;
    centre.current = ici;
    carte.current?.animateToRegion({ ...ici, ...ZOOM }, 400);
  }, [lat, lng]);

  function placer(coord: Coord) {
    suivre.current = false;
    onChange({ coord, precision_m: null });
  }

  function maPosition() {
    suivre.current = true;
    rafraichir();
  }

  function changerEtage(d: 1 | -1) {
    if (value.etage == null) {
      onChange({ etage: d > 0 ? '0' : '-1' });
      return;
    }
    const n = Math.min(ETAGE_MAX, Math.max(ETAGE_MIN, Number(value.etage) + d));
    onChange({ etage: String(n) });
  }
  const n = value.etage == null ? null : Number(value.etage);

  const viaGps = value.coord != null && value.precision_m != null;
  const affinage = chargement && (viaGps || !value.coord);
  const pastille = value.coord
    ? viaGps
      ? `${chargement ? 'Affinage…' : 'GPS'} ± ${Math.round(value.precision_m ?? 0)} m`
      : 'Placée à la main'
    : chargement
      ? 'Recherche de la position…'
      : 'Touchez la carte';

  return (
    <View>
      <Text style={[styles.section, { color: c.muted }]}>Où ?</Text>

      {/* Mini-carte */}
      <View style={[styles.carte, { borderColor: c.line }]}>
        <MapView
          ref={carte}
          style={StyleSheet.absoluteFill}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          mapType="hybrid"
          initialRegion={value.coord ? { ...value.coord, ...ZOOM } : REGION_DEFAUT}
          showsUserLocation={gps}
          showsMyLocationButton={false}
          toolbarEnabled={false}
          scrollEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          onPress={(e: MapPressEvent) => placer(e.nativeEvent.coordinate)}>
          {value.coord ? (
            <Marker
              coordinate={value.coord}
              draggable
              pinColor={c.accent}
              onDragEnd={(e) => placer(e.nativeEvent.coordinate)}
            />
          ) : null}
        </MapView>

        <Glass style={styles.pastille}>
          {affinage ? <ActivityIndicator size="small" color={c.text} /> : null}
          <Text style={[styles.pastilleText, { color: c.text }]}>{pastille}</Text>
        </Glass>

        {gps ? (
          <Pressable
            hitSlop={CIBLE}
            onPress={maPosition}
            accessibilityRole="button"
            accessibilityLabel="Revenir à ma position"
            style={styles.maPos}>
            <Glass interactive style={styles.maPosBtn}>
              <Text style={[styles.maPosText, { color: c.text }]}>◎ Ma position</Text>
            </Glass>
          </Pressable>
        ) : null}
      </View>
      {erreur ? <Text style={[styles.aide, { color: c.muted }]}>■ {erreur}</Text> : null}

      {/* Zone */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {ZONES.map((z) => {
          const on = z === value.batiment;
          return (
            <Pressable
              key={z}
              hitSlop={CIBLE}
              onPress={() => onChange({ batiment: on ? null : z })}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}>
              {on ? (
                <View style={[styles.chip, { backgroundColor: c.accent }]}>
                  <Text style={[styles.chipText, { color: c.onAccent }]}>{z}</Text>
                </View>
              ) : (
                <Glass interactive style={styles.chip}>
                  <Text style={[styles.chipText, { color: c.text }]}>{z}</Text>
                </Glass>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Étage */}
      <Text style={[styles.section, { color: c.muted }]}>
        Étage{etageRequis ? <Text style={{ color: c.signal }}> *</Text> : null}
      </Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => changerEtage(-1)}
          disabled={n !== null && n <= ETAGE_MIN}
          accessibilityRole="button"
          accessibilityLabel="Étage en dessous"
          style={[styles.rondEtage, { borderColor: c.line, opacity: n !== null && n <= ETAGE_MIN ? 0.35 : 1 }]}>
          <Text style={[styles.rondEtageText, { color: c.text }]}>−</Text>
        </Pressable>
        <View
          style={[
            styles.etageVal,
            value.etage != null ? { backgroundColor: c.signal } : { borderWidth: 1.5, borderColor: c.muted },
          ]}
          accessibilityLiveRegion="polite"
          accessibilityLabel={etageLabel(value.etage, true) ?? 'Étage non choisi'}>
          <Text style={[styles.etageValText, { color: value.etage != null ? c.onSignal : c.muted }]}>
            {etageLabel(value.etage, true) ?? 'Choisir l’étage'}
          </Text>
        </View>
        <Pressable
          onPress={() => changerEtage(1)}
          disabled={n !== null && n >= ETAGE_MAX}
          accessibilityRole="button"
          accessibilityLabel="Étage au-dessus"
          style={[styles.rondEtage, { borderColor: c.line, opacity: n !== null && n >= ETAGE_MAX ? 0.35 : 1 }]}>
          <Text style={[styles.rondEtageText, { color: c.text }]}>+</Text>
        </Pressable>
      </View>
      <View style={[styles.etages, styles.raccourcis]} accessibilityRole="radiogroup" accessibilityLabel="Étage">
        {ETAGES.map((e) => {
          const on = e.v === value.etage;
          return (
            <Pressable
              key={e.v}
              onPress={() => onChange({ etage: e.v })}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={styles.flex}>
              {on ? (
                <View style={[styles.etage, { backgroundColor: c.signal }]}>
                  <Text style={[styles.etageText, { color: c.onSignal }]}>{e.label}</Text>
                </View>
              ) : (
                <Glass interactive style={styles.etage}>
                  <Text style={[styles.etageText, { color: c.text }]}>{e.label}</Text>
                </Glass>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Précision */}
      <Glass style={styles.field}>
        <TextInput
          value={value.precision}
          onChangeText={(t) => onChange({ precision: t })}
          placeholder="Salle, couloir, repère…"
          placeholderTextColor={c.muted}
          style={[styles.input, { color: c.text }]}
          maxLength={120}
          accessibilityLabel="Précision du lieu"
        />
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginTop: 18, marginBottom: 8, fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3 },
  carte: { height: 190, borderRadius: 24, overflow: 'hidden', borderWidth: 1 },
  pastille: {
    position: 'absolute',
    top: 10,
    left: 10,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pastilleText: { fontFamily: fonts.mono, fontSize: 13 },
  maPos: { position: 'absolute', right: 10, bottom: 10 },
  maPosBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' },
  maPosText: { fontFamily: fonts.bodySemiBold, fontSize: 13 },
  aide: { marginTop: 8, marginLeft: 6, fontFamily: fonts.body, fontSize: 13 },
  chips: { marginTop: 10, gap: 6, paddingRight: 20 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 13.5 },
  etages: { flexDirection: 'row', gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rondEtage: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  rondEtageText: { fontFamily: fonts.bodyBold, fontSize: 24, lineHeight: 26 },
  etageVal: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  etageValText: { fontFamily: fonts.titleBlack, fontSize: 22, textTransform: 'uppercase', letterSpacing: 0.5 },
  raccourcis: { marginTop: 8 },
  etage: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  etageText: { fontFamily: fonts.bodyBold, fontSize: 13.5 },
  field: { marginTop: 10, minHeight: 50, borderRadius: 25, paddingHorizontal: 18, justifyContent: 'center' },
  input: { fontFamily: fonts.body, fontSize: 15, paddingVertical: 12 },
});
