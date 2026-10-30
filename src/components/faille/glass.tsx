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
};

/**
 * Panneau en verre.
 * iOS 26+ : vrai Liquid Glass natif (expo-glass-effect).
 * Ailleurs : flou + voile teinté + liseré clair, pour garder le même rendu.
 */
export function Glass({ children, style, interactive }: Props) {
  const { c, isDark } = useFaille();

  if (liquid) {
    return (
      <GlassView
        glassEffectStyle="regular"
        isInteractive={interactive}
        colorScheme={isDark ? 'dark' : 'light'}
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
  fallback: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 6,
  },
});
