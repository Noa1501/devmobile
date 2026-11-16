import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useFaille } from '@/theme/faille';

const liquid = isLiquidGlassAvailable();

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Réagit au toucher (effet « liquide » natif sur iOS 26). */
  interactive?: boolean;
  /** Fond plein, sans transparence (ex. posé sur la carte satellite). */
  solide?: boolean;
};

/**
 * Panneau en verre.
 * iOS 26+ : vrai Liquid Glass natif (expo-glass-effect).
 * Ailleurs : flou + voile teinté + liseré clair, pour garder le même rendu.
 */
export function Glass({ children, style, interactive, solide }: Props) {
  const { c, isDark } = useFaille();

  if (solide) {
    return (
      <View
        style={[
          styles.clip,
          styles.solide,
          { backgroundColor: c.surface, borderColor: c.line, shadowColor: c.shadow },
          style,
        ]}>
        {children}
      </View>
    );
  }

  if (liquid) {
    return (
      <GlassView
        glassEffectStyle="regular"
        isInteractive={interactive}
        colorScheme={isDark ? 'dark' : 'light'}
        tintColor={isDark ? 'rgba(22,56,48,0.55)' : 'rgba(255,255,255,0.55)'}
        style={[styles.clip, style]}>
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        styles.clip,
        styles.fallback,
        { borderColor: c.rim, shadowColor: c.shadow },
        style,
      ]}>
      {Platform.OS === 'ios' || Platform.OS === 'web' ? (
        <BlurView intensity={40} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.glass }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  solide: {
    borderWidth: 1,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 14,
    elevation: 8,
  },
  fallback: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 6,
  },
});
