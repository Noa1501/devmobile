import { useEffect, useRef, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
};

/**
 * Conteneur des écrans avec formulaire :
 * le contenu remonte au-dessus du clavier (iOS et Android bord à bord) et reste défilable.
 */
export function KeyboardScreen({ children, contentStyle }: Props) {
  const scroll = useRef<ScrollView>(null);

  // Quand le clavier s'ouvre, on fait défiler jusqu'aux champs et au bouton (en bas du formulaire).
  useEffect(() => {
    const event = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(event, () => {
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaView style={styles.flex}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingBottom: 24 },
});
