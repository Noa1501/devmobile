import { useColorScheme } from 'react-native';

/** Palette « plaques émaillées » : vert bouteille, vermillon, jaune de signalisation. */
export const palette = {
  dark: {
    bg: '#0F2A24',
    surface: '#163830',
    text: '#F1EBDD',
    muted: '#BCC8C0',
    line: 'rgba(241,235,221,0.16)',
    glass: 'rgba(22,56,48,0.86)',
    rim: 'rgba(255,255,255,0.32)',
    veil: 'rgba(15,42,36,0)',
    shadow: 'rgba(3,14,11,0.6)',
    building: '#183A33',
    buildingEdge: '#2A5148',
    road: '#22473F',
    park: '#1D4A36',
    accent: '#FF7448',
    onAccent: '#2A0E04',
    signal: '#FFD400',
    onSignal: '#111111',
  },
  light: {
    bg: '#EEF2EC',
    surface: '#FFFFFF',
    text: '#12302A',
    muted: '#3E524A',
    line: 'rgba(18,48,42,0.15)',
    glass: 'rgba(255,255,255,0.88)',
    rim: 'rgba(255,255,255,0.9)',
    veil: 'rgba(238,242,236,0)',
    shadow: 'rgba(18,48,42,0.22)',
    building: '#D2DDD4',
    buildingEdge: '#AFC2B3',
    road: '#FFFFFF',
    park: '#BFDCC2',
    accent: '#C23E17',
    onAccent: '#FFFFFF',
    signal: '#FFD400',
    onSignal: '#111111',
  },
} as const;

export type FaillePalette = { [K in keyof (typeof palette)['dark']]: string };

/** Marge de toucher pour les petits boutons (chips, pastilles) : zone touchable ≥ 48 px. */
export const CIBLE = { top: 8, bottom: 8, left: 4, right: 4 } as const;

/** Noms des polices chargées dans le layout racine. */
export const fonts = {
  title: 'BigShoulders_800ExtraBold',
  titleBlack: 'BigShoulders_900Black',
  stencil: 'BigShouldersStencil_800ExtraBold',
  body: 'AtkinsonHyperlegibleNext_400Regular',
  bodyMedium: 'AtkinsonHyperlegibleNext_500Medium',
  bodySemiBold: 'AtkinsonHyperlegibleNext_600SemiBold',
  bodyBold: 'AtkinsonHyperlegibleNext_700Bold',
  mono: 'AtkinsonHyperlegibleMono_500Medium',
} as const;

export function useFaille() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const c: FaillePalette = isDark ? palette.dark : palette.light;
  return { c, isDark };
}
