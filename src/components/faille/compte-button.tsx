import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ConfirmCompte } from '@/components/faille/confirm-compte';
import { Glass } from '@/components/faille/glass';
import { useAuth } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

type Props = {
  /** Prévenu à l'ouverture / fermeture du menu (ex. pour cacher un bouton flottant). */
  onOpenChange?: (ouvert: boolean) => void;
  /** Fond plein (ex. sur la carte satellite). */
  solide?: boolean;
};

/** Pastille « (S) Simon ⌄ » : ouvre le menu Compte (se déconnecter, changer de compte). */
export function CompteButton({ onOpenChange, solide }: Props) {
  const { c } = useFaille();
  const { profile } = useAuth();
  const [ouvert, setOuvert] = useState(false);

  const prenom = profile?.nom.split(' ')[0] ?? 'Compte';
  const initiale = prenom.charAt(0).toUpperCase();

  function changer(v: boolean) {
    setOuvert(v);
    onOpenChange?.(v);
  }

  return (
    <>
      <Pressable onPress={() => changer(true)} accessibilityRole="button" accessibilityLabel={`Compte de ${prenom}`}>
        <Glass interactive solide={solide} style={styles.compte}>
          <View style={[styles.avatar, { backgroundColor: c.accent }]}>
            <Text style={[styles.avatarText, { color: c.onAccent }]}>{initiale}</Text>
          </View>
          <Text style={[styles.text, { color: c.text }]} numberOfLines={1}>
            {prenom}
          </Text>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m6 9 6 6 6-6" />
          </Svg>
        </Glass>
      </Pressable>
      <ConfirmCompte action={ouvert ? 'compte' : null} onClose={() => changer(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  compte: {
    height: 44,
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.stencil, fontSize: 18 },
  text: { maxWidth: 140, fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
