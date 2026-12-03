import { useState } from 'react';

import {
  Sheet,
  SheetButton,
  SheetError,
  SheetKicker,
  SheetText,
  SheetTitle,
} from '@/components/faille/sheet';
import { bioErreur, signer } from '@/lib/biometrics';
import { supabase } from '@/lib/supabase';
import { useAuth, type Role } from '@/providers/auth';

/** 'compte' = menu (Se déconnecter / Changer de compte), puis confirmation. */
export type CompteAction = 'compte' | 'logout' | 'switch' | 'password' | 'quitter' | 'supprimer';
type Confirmation = Exclude<CompteAction, 'compte'>;

type Props = {
  /** null = panneau fermé */
  action: CompteAction | null;
  onClose: () => void;
};

const TEXTES: Record<Confirmation, { titre: string; texte: string; bouton: string; fort: boolean }> = {
  logout: {
    titre: 'Se déconnecter ?',
    texte: "L'app se verrouille sur ce téléphone.",
    bouton: 'Se déconnecter',
    fort: false,
  },
  switch: {
    titre: 'Changer de compte ?',
    texte: 'Ta session et ton déverrouillage biométrique seront effacés de ce téléphone.',
    bouton: 'Changer de compte',
    fort: true,
  },
  password: {
    titre: 'Utiliser le mot de passe ?',
    texte: 'Tu te reconnecteras avec ton email et ton mot de passe.',
    bouton: 'Continuer',
    fort: false,
  },
  quitter: {
    titre: 'Quitter ?',
    texte: 'Tu devras te reconnecter avec le mot de passe provisoire.',
    bouton: 'Quitter',
    fort: true,
  },
  supprimer: {
    titre: 'Supprimer ton compte ?',
    texte:
      'Ton compte, ton nom et ton email seront effacés définitivement. ' +
      'Tes signalements et interventions restent pour l’historique du matériel, marqués « Compte supprimé ». ' +
      'C’est irréversible.',
    bouton: 'Supprimer définitivement',
    fort: true,
  },
};

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  technicien: 'Technicien',
  signaleur: 'Signaleur',
};

/** Menu du compte et confirmations (se déconnecter, changer de compte, quitter…). */
export function ConfirmCompte({ action, onClose }: Props) {
  const { profile, logout, signOut, supprimerCompte } = useAuth();
  const [choix, setChoix] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // À chaque ouverture, on repart du menu.
  const ouvert = action !== null;
  const [etaitOuvert, setEtaitOuvert] = useState(false);
  if (ouvert !== etaitOuvert) {
    setEtaitOuvert(ouvert);
    if (ouvert) {
      setChoix(null);
      setErreur(null);
    }
  }

  const depuisMenu = action === 'compte';
  const etape: Confirmation | 'menu' = depuisMenu ? (choix ?? 'menu') : (action ?? 'logout');

  function fermer() {
    setErreur(null);
    onClose();
  }

  function choisir(c: Confirmation | null) {
    setErreur(null);
    setChoix(c);
  }

  async function confirmer() {
    if (etape === 'menu' || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      if (etape === 'supprimer') {
        // Confirmation forte : empreinte / visage, ou code du téléphone.
        const r = await signer('Confirmer la suppression du compte');
        const pasDeVerrou = !r.ok && ['not_enrolled', 'passcode_not_set', 'not_available'].includes(r.error ?? '');
        if (!r.ok && !pasDeVerrou) {
          if (!r.cancelled) setErreur(bioErreur(r.error));
          return;
        }
        await supprimerCompte();
      } else if (etape === 'logout') await logout();
      else if (etape === 'password') await supabase.auth.signOut(); // garde le choix biométrique
      else await signOut(); // switch, quitter : tout est effacé
      fermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Échec, réessayez.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={ouvert} onClose={fermer} locked={busy}>
      {etape === 'menu' ? (
        <>
          {profile?.email ? <SheetKicker>{profile.email}</SheetKicker> : null}
          <SheetTitle>{profile?.nom ?? 'Compte'}</SheetTitle>
          {profile ? <SheetText>{ROLE_LABEL[profile.role]}</SheetText> : null}
          <SheetButton label="Se déconnecter" variant="glass" onPress={() => choisir('logout')} />
          <SheetButton label="Changer de compte" variant="glass" onPress={() => choisir('switch')} />
          <SheetButton label="Supprimer mon compte…" variant="plain" onPress={() => choisir('supprimer')} />
          <SheetButton label="Annuler" variant="plain" onPress={fermer} />
        </>
      ) : (
        <>
          {profile ? <SheetKicker>{profile.nom}</SheetKicker> : null}
          <SheetTitle>{TEXTES[etape].titre}</SheetTitle>
          <SheetText>{TEXTES[etape].texte}</SheetText>
          <SheetError message={erreur} />
          <SheetButton
            label={TEXTES[etape].bouton}
            onPress={confirmer}
            variant={TEXTES[etape].fort ? 'signal' : 'accent'}
            busy={busy}
          />
          <SheetButton
            label={depuisMenu ? 'Retour' : 'Annuler'}
            variant="plain"
            onPress={depuisMenu ? () => choisir(null) : fermer}
            disabled={busy}
          />
        </>
      )}
    </Sheet>
  );
}
