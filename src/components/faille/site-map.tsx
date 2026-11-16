import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useFaille } from '@/theme/faille';

/**
 * Fond des écrans : uni, avec deux halos de couleur très doux.
 * (Nom conservé : utilisé derrière tous les écrans.)
 */
export function SiteMap() {
  const { c, isDark } = useFaille();
  const fort = isDark ? 1 : 0.6; // halos plus discrets en clair

  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 200" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id="orange" cx="95" cy="8" r="70" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={c.accent} stopOpacity={0.22 * fort} />
          <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="vert" cx="0" cy="190" r="90" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={isDark ? '#2E6B57' : '#9CCBB4'} stopOpacity={0.55 * fort} />
          <Stop offset="1" stopColor={isDark ? '#2E6B57' : '#9CCBB4'} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="jaune" cx="10" cy="95" r="35" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={c.signal} stopOpacity={0.07 * fort} />
          <Stop offset="1" stopColor={c.signal} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={100} height={200} fill={c.bg} />
      <Rect x={0} y={0} width={100} height={200} fill="url(#vert)" />
      <Rect x={0} y={0} width={100} height={200} fill="url(#orange)" />
      <Rect x={0} y={0} width={100} height={200} fill="url(#jaune)" />
    </Svg>
  );
}
