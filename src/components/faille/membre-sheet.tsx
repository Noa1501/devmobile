import { useState } from 'react';
import { Share, StyleSheet, Text } from 'react-native';

import {
  Sheet,
  SheetButton,
  SheetError,
  SheetKicker,
  SheetText,
  SheetTitle,
} from '@/components/faille/sheet';
import { modifierCompte, reinitialiserMotDePasse, type Membre } from '@/lib/admin';
import type { Role } from '@/providers/auth';
import { fonts, useFaille } from '@/theme/faille';

type Etape = 'menu' | 'confirm-mdp' | 'confirm-actif' | 'mdp';

type Props = {
  /** null = panneau fermé */
  membre: Membre | null;
  onClose: () => void;
  /** Après une modification : recharger la liste. */
  onChanged: () => void;
};

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  technicien: 'Technicien',
  signaleur: 'Signaleur',
};

/** Actions de l'admin sur un membre : nouveau mot de passe, désactiver / réactiver. */
export function MembreSheet({ membre, onClose, onChanged }: Props) {
  const { c } = useFaille();
  const [etape, setEtape] = useState<Etape>('menu');
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [motDePasse, setMotDePasse] = useState<string | null>(null);

  // À chaque ouverture : on repart du menu. On garde le dernier membre pendant le fondu de fermeture.
  const ouvert = membre !== null;
  const [etaitOuvert, setEtaitOuvert] = useState(false);
  const [dernier, setDernier] = useState<Membre | null>(null);
  if (ouvert !== etaitOuvert) {
    setEtaitOuvert(ouvert);
    if (ouvert) {
      setDernier(membre);
      setEtape('menu');
      setErreur(null);
      setMotDePasse(null);
    }
  }
  const m = membre ?? dernier;
  if (!m) return null;

  const prenom = m.nom.split(' ')[0];

  function aller(e: Etape) {
    setErreur(null);
    setEtape(e);
  }

  async function genererMotDePasse() {
    if (!m || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      const r = await reinitialiserMotDePasse(m.id);
      setMotDePasse(r.motDePasse);
      setEtape('mdp');
      onChanged();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function basculerActif() {
    if (!m || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      await modifierCompte(m.id, { actif: !m.actif });
      onChanged();
      onClose();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function partager() {
    if (!m || !motDePasse) return;
    await Share.share({
      message:
        `Bonjour ${prenom}, ton mot de passe Signalement GMAO a été réinitialisé.\n` +
        (m.email ? `Email : ${m.email}\n` : '') +
        `Mot de passe provisoire : ${motDePasse}\n` +
        `Tu choisiras ton propre mot de passe à la prochaine connexion.`,
    });
  }

  const etat = !m.actif ? ' · désactivé' : m.doit_changer_mdp ? ' · mot de passe provisoire' : '';

  return (
    <Sheet visible={ouvert} onClose={onClose} locked={busy || etape === 'mdp'}>
      {etape === 'menu' ? (
        <>
          {m.email ? <SheetKicker>{m.email}</SheetKicker> : null}
          <SheetTitle>{m.nom}</SheetTitle>
          <SheetText>
            {ROLE_LABEL[m.role]}
            {etat}
          </SheetText>
          <SheetButton label="Nouveau mot de passe" variant="glass" onPress={() => aller('confirm-mdp')} />
          <SheetButton
            label={m.actif ? 'Désactiver le compte' : 'Réactiver le compte'}
            variant="glass"
            onPress={() => aller('confirm-actif')}
          />
          <SheetButton label="Annuler" variant="plain" onPress={onClose} />
        </>
      ) : null}

      {etape === 'confirm-mdp' ? (
        <>
          <SheetKicker>{m.nom}</SheetKicker>
          <SheetTitle>Nouveau mot de passe ?</SheetTitle>
          <SheetText>L'ancien ne fonctionnera plus. Un nouveau sera choisi à la prochaine connexion.</SheetText>
          <SheetError message={erreur} />
          <SheetButton label="Générer" onPress={genererMotDePasse} busy={busy} />
          <SheetButton label="Retour" variant="plain" onPress={() => aller('menu')} disabled={busy} />
        </>
      ) : null}

      {etape === 'confirm-actif' ? (
        <>
          <SheetKicker>{m.nom}</SheetKicker>
          <SheetTitle>{m.actif ? `Désactiver ${prenom} ?` : `Réactiver ${prenom} ?`}</SheetTitle>
          <SheetText>
            {m.actif
              ? 'Ce compte ne pourra plus se connecter. Tu pourras le réactiver à tout moment.'
              : 'Ce compte pourra de nouveau se connecter.'}
          </SheetText>
          <SheetError message={erreur} />
          <SheetButton
            label={m.actif ? 'Désactiver' : 'Réactiver'}
            variant={m.actif ? 'signal' : 'accent'}
            onPress={basculerActif}
            busy={busy}
          />
          <SheetButton label="Retour" variant="plain" onPress={() => aller('menu')} disabled={busy} />
        </>
      ) : null}

      {etape === 'mdp' ? (
        <>
          <SheetKicker>Mot de passe provisoire · {m.nom}</SheetKicker>
          <Text style={[styles.password, { color: c.text }]} selectable accessibilityLabel={`Mot de passe ${motDePasse}`}>
            {motDePasse}
          </Text>
          <SheetText>Transmets-le à {prenom}. Il sera changé à la prochaine connexion.</SheetText>
          <SheetButton label="Partager" variant="glass" onPress={partager} />
          <SheetButton label="Terminé" onPress={onClose} />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  password: { marginTop: 8, fontFamily: fonts.stencil, fontSize: 44, letterSpacing: 3, textAlign: 'center' },
});
