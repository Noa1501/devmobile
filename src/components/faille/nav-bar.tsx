import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Glass } from '@/components/faille/glass';
import { usePanneauOuvert } from '@/lib/navbar';
import { useAlertes } from '@/providers/alertes';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

// ── Icônes ──
type I = { color: string };
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ListIcon = ({ color }: I) => (
  <Svg {...base} stroke={color}>
    <Path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
  </Svg>
);
const TeamIcon = ({ color }: I) => (
  <Svg {...base} stroke={color}>
    <Circle cx={9} cy={8} r={3.5} />
    <Path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
    <Path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.7 2.6 3 5.2" />
  </Svg>
);
const MapIcon = ({ color }: I) => (
  <Svg {...base} stroke={color}>
    <Path d="M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5z" />
    <Path d="M9 4v13.5M15 6.5V20" />
  </Svg>
);
const RegistreIcon = ({ color }: I) => (
  <Svg {...base} stroke={color}>
    <Rect x={3} y={3} width={7} height={7} rx={1} />
    <Rect x={14} y={3} width={7} height={7} rx={1} />
    <Rect x={3} y={14} width={7} height={7} rx={1} />
    <Path d="M14 14h7M14 17.5h7M14 21h7" />
  </Svg>
);
const BellIcon = ({ color }: I) => (
  <Svg {...base} stroke={color}>
    <Path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10z" />
    <Path d="M10 20a2 2 0 0 0 4 0" />
  </Svg>
);
const PlusIcon = ({ color }: I) => (
  <Svg {...base} stroke={color} strokeWidth={2.4}>
    <Path d="M12 5v14M5 12h14" />
  </Svg>
);

type Onglet = { href: string; label: string; Icon: (p: I) => React.JSX.Element; badge?: number };

/** Le clavier est-il ouvert ? (la barre se cache pour ne pas couvrir les champs) */
function useClavier() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setVisible(true),
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/** Barre d'onglets flottante (Liste/Tâches/Équipe · Carte · ＋ · Registre · Alertes). */
export function NavBar() {
  const { c } = useFaille();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const pathname = usePathname();
  const panneau = usePanneauOuvert();
  const clavier = useClavier();
  const { nonLues } = useAlertes();

  if (!profile || panneau || clavier) return null;

  const accueil: Onglet =
    profile.role === 'admin'
      ? { href: '/equipe', label: 'Équipe', Icon: TeamIcon }
      : profile.role === 'technicien'
        ? { href: '/taches', label: 'Tâches', Icon: ListIcon }
        : { href: '/accueil', label: 'Liste', Icon: ListIcon };

  const avant: Onglet[] = [accueil, { href: '/carte', label: 'Carte', Icon: MapIcon }];
  const apres: Onglet[] = [
    ...(profile.role !== 'signaleur' ? [{ href: '/registre', label: 'Registre', Icon: RegistreIcon }] : []),
    { href: '/alertes', label: 'Alertes', Icon: BellIcon, badge: nonLues },
  ];

  const bouton = (o: Onglet) => {
    const actif = pathname === o.href;
    return (
      <Pressable
        key={o.href}
        onPress={() => !actif && router.navigate(o.href as Href)}
        accessibilityRole="tab"
        accessibilityLabel={o.badge ? `${o.label}, ${o.badge} non lue${o.badge > 1 ? 's' : ''}` : o.label}
        accessibilityState={{ selected: actif }}
        style={[actif ? styles.actif : styles.icone, actif && { backgroundColor: c.accent }]}>
        <View>
          <o.Icon color={actif ? c.onAccent : c.muted} />
          {o.badge ? (
            <View style={[styles.badge, { backgroundColor: c.signal, borderColor: actif ? c.accent : c.bg }]}>
              <Text style={[styles.badgeText, { color: c.onSignal }]}>{o.badge > 9 ? '9+' : o.badge}</Text>
            </View>
          ) : null}
        </View>
        {actif ? <Text style={[styles.label, { color: c.onAccent }]}>{o.label}</Text> : null}
      </Pressable>
    );
  };

  return (
    <View style={[styles.wrap, { bottom: insets.bottom + 16 }]} pointerEvents="box-none">
      <Glass style={styles.barre}>
        <View style={styles.row} accessibilityRole="tablist">
          {avant.map(bouton)}
          <Pressable
            onPress={() => router.push('/signaler' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Nouveau signalement"
            style={[styles.icone, { backgroundColor: c.signal }]}>
            <PlusIcon color={c.onSignal} />
          </Pressable>
          {apres.map(bouton)}
        </View>
      </Glass>
    </View>
  );
}

/** Espace à laisser en bas des écrans pour que la barre ne cache pas le contenu. */
export const NAV_BAR_ESPACE = 64 + 16 + 24;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  barre: { height: 64, borderRadius: 32, padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  icone: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  actif: {
    height: 52,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: { fontFamily: fonts.bodyBold, fontSize: 14 },
  badge: {
    position: 'absolute',
    top: -7,
    right: -9,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 13 },
});
