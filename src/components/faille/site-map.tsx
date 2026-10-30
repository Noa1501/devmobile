import { StyleSheet } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { useFaille } from '@/theme/faille';

const BUILDINGS: [number, number, number, number][] = [
  [18, 40, 104, 100], [160, 40, 122, 92], [318, 40, 90, 92],
  [18, 160, 104, 120], [160, 150, 122, 130], [318, 150, 90, 130],
  [18, 322, 104, 160], [316, 322, 90, 268], [18, 500, 104, 90],
  [18, 632, 104, 150], [160, 632, 122, 130], [316, 632, 90, 150],
];

/** Plan du site, utilisé en fond derrière les panneaux en verre. */
export function SiteMap() {
  const { c } = useFaille();
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
      <Rect x={158} y={410} width={126} height={160} rx={4} fill={c.park} />
      <Path d="M-10 300H400M140-10V860M300-10V860M-10 610H400" fill="none" stroke={c.road} strokeWidth={20} />
      <G fill={c.building} stroke={c.buildingEdge} strokeWidth={1}>
        {BUILDINGS.map(([x, y, w, h]) => (
          <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={3} />
        ))}
      </G>
    </Svg>
  );
}
