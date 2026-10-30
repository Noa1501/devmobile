import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { fonts, useFaille } from '@/theme/faille';

/** Logo texte « GMAO. » (point jaune signal). */
export function Logo({ style }: { style?: StyleProp<TextStyle> }) {
  const { c } = useFaille();
  return (
    <Text style={[styles.logo, { color: c.text }, style]} accessibilityRole="header" accessibilityLabel="GMAO">
      GMAO<Text style={{ color: c.signal }}>.</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  logo: { fontFamily: fonts.stencil, fontSize: 30, letterSpacing: 0.5 },
});
