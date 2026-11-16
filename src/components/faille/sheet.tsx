import { useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/faille/glass';
import { panneauFerme, panneauOuvert } from '@/lib/navbar';
import { fonts, useFaille } from '@/theme/faille';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Empêche la fermeture (pendant un appel au serveur). */
  locked?: boolean;
};

/** Panneau en verre qui monte du bas, au-dessus de tout l'écran. */
export function Sheet({ visible, onClose, children, locked }: SheetProps) {
  const { isDark } = useFaille();
  const insets = useSafeAreaInsets();
  const fermer = () => {
    if (!locked) onClose();
  };

  // Un panneau qui s'ouvre ferme le clavier et cache la barre d'onglets.
  useEffect(() => {
    if (!visible) return;
    Keyboard.dismiss();
    panneauOuvert();
    return panneauFerme;
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={fermer}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? 'rgba(5,18,15,0.7)' : 'rgba(18,48,42,0.4)' }]}
        onPress={fermer}
        accessibilityRole="button"
        accessibilityLabel="Fermer"
      />
      <KeyboardAvoidingView behavior="padding" style={styles.flex} pointerEvents="box-none">
        <View style={[styles.wrap, { paddingBottom: insets.bottom + 10 }]} pointerEvents="box-none">
          <Glass style={styles.sheet}>{children}</Glass>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetKicker({ children }: { children: ReactNode }) {
  const { c } = useFaille();
  return <Text style={[styles.kicker, { color: c.muted }]}>{children}</Text>;
}

export function SheetTitle({ children }: { children: ReactNode }) {
  const { c } = useFaille();
  return <Text style={[styles.title, { color: c.text }]}>{children}</Text>;
}

export function SheetText({ children }: { children: ReactNode }) {
  const { c } = useFaille();
  return <Text style={[styles.text, { color: c.muted }]}>{children}</Text>;
}

export function SheetError({ message }: { message: string | null }) {
  const { c } = useFaille();
  if (!message) return null;
  return (
    <Text style={[styles.erreur, { color: c.text }]} accessibilityLiveRegion="polite">
      <Text style={{ color: c.signal }}>■ </Text>
      {message}
    </Text>
  );
}

type Variant = 'accent' | 'signal' | 'glass' | 'plain';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  busy?: boolean;
  disabled?: boolean;
  /** Couleur du texte (ex. muted pour une action secondaire). */
  color?: string;
};

export function SheetButton({ label, onPress, variant = 'accent', busy, disabled, color }: ButtonProps) {
  const { c } = useFaille();
  const bg = variant === 'accent' ? c.accent : variant === 'signal' ? c.signal : undefined;
  const fg = color ?? (variant === 'accent' ? c.onAccent : variant === 'signal' ? c.onSignal : c.text);
  const off = !!(disabled || busy);

  const contenu = busy ? (
    <ActivityIndicator color={fg} />
  ) : (
    <Text style={[variant === 'plain' ? styles.plainText : styles.btnText, { color: fg }]}>{label}</Text>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: !!busy }}
      style={[styles.btnWrap, variant === 'plain' && styles.plainWrap]}>
      {variant === 'glass' ? (
        <Glass interactive style={styles.btn}>
          {contenu}
        </Glass>
      ) : (
        <View style={[variant === 'plain' ? styles.plain : styles.btn, bg ? { backgroundColor: bg } : null]}>
          {contenu}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10 },
  sheet: { borderRadius: 40, paddingHorizontal: 24, paddingTop: 26, paddingBottom: 14, alignItems: 'center' },
  kicker: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 0.3, textAlign: 'center' },
  title: {
    marginTop: 8,
    fontFamily: fonts.title,
    fontSize: 34,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  text: { marginTop: 6, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  erreur: { marginTop: 12, fontFamily: fonts.bodyMedium, fontSize: 14, textAlign: 'center' },
  btnWrap: { alignSelf: 'stretch', marginTop: 8 },
  plainWrap: { marginTop: 4 },
  btn: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 16 },
  plain: { height: 48, alignItems: 'center', justifyContent: 'center' },
  plainText: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
});
