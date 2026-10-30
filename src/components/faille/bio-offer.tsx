import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FaceIdIcon, FingerprintIcon } from '@/components/faille/icons';
import { Sheet, SheetButton, SheetError, SheetText, SheetTitle } from '@/components/faille/sheet';
import { authenticate, bioErreur, bioLabel, setBiometricLock, type BioKind } from '@/lib/biometrics';
import { useFaille } from '@/theme/faille';

type Props = {
  kind: BioKind;
  /** Appelé quand l'utilisateur a choisi (activé ou plus tard). */
  onDone: () => void;
};

/** Panneau « Activer Face ID / l'empreinte ? » affiché après une connexion par mot de passe. */
export function BioOffer({ kind, onDone }: Props) {
  const { c } = useFaille();
  const Icon = kind === 'face' ? FaceIdIcon : FingerprintIcon;
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function enable() {
    setBusy(true);
    setErreur(null);
    const r = await authenticate(`Activer ${bioLabel(kind)}`);
    setBusy(false);
    if (!r.ok) {
      // Annulé : il peut réessayer ou choisir « Plus tard ». Autre échec : on dit pourquoi.
      if (!r.cancelled) setErreur(bioErreur(r.error));
      return;
    }
    await setBiometricLock('on');
    onDone();
  }

  async function later() {
    await setBiometricLock('off');
    onDone();
  }

  return (
    <Sheet visible onClose={later} locked>
      <View style={[styles.icon, { borderColor: c.line }]}>
        <Icon size={44} color={c.accent} />
      </View>
      <SheetTitle>Activer {bioLabel(kind)} ?</SheetTitle>
      <SheetText>Déverrouille l'app sans mot de passe.</SheetText>
      <SheetError message={erreur} />
      <SheetButton label="Activer" onPress={enable} busy={busy} />
      <SheetButton label="Plus tard" variant="plain" onPress={later} disabled={busy} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
});
