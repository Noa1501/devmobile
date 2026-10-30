import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { secureStorage } from './secure-storage';

export type BioKind = 'face' | 'finger' | 'none';
export type BioLock = 'on' | 'off' | 'unset';

const LOCK_KEY = 'faille.biometric_lock';
/** Date (ms) de la dernière connexion par email + mot de passe sur ce téléphone. */
const SINCE_KEY = 'faille.bio_since';

/** Pendant combien de jours la biométrie seule suffit après une connexion par mot de passe. */
export const BIO_VALIDITE_JOURS = 30;
const JOUR_MS = 24 * 60 * 60 * 1000;

/** Biométrie utilisable sur ce téléphone : capteur présent ET au moins un doigt ou visage enregistré. */
export async function getBiometricKind(): Promise<BioKind> {
  const [hasHardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  if (!hasHardware || !enrolled) return 'none';

  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const hasFinger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
  // iPhone : un seul des deux. Android : on privilégie l'empreinte si elle existe.
  return hasFace && (Platform.OS === 'ios' || !hasFinger) ? 'face' : 'finger';
}

export function bioLabel(kind: BioKind): string {
  if (kind === 'face') return Platform.OS === 'ios' ? 'Face ID' : 'la reconnaissance faciale';
  return "l'empreinte digitale";
}

/** Ouvre la fenêtre système. `cancelled` = l'utilisateur a simplement annulé. */
export async function authenticate(promptMessage: string) {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Annuler',
    disableDeviceFallback: true,
  });
  if (r.success) return { ok: true as const };
  const cancelled = r.error === 'user_cancel' || r.error === 'system_cancel' || r.error === 'app_cancel';
  return { ok: false as const, cancelled, error: r.error };
}

/**
 * Signature d'une clôture : biométrie, ou code du téléphone en secours.
 * Même réponse que authenticate().
 */
export async function signer(promptMessage = 'Signer la clôture') {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Annuler',
    fallbackLabel: 'Utiliser le code',
    disableDeviceFallback: false,
  });
  if (r.success) return { ok: true as const };
  const cancelled = r.error === 'user_cancel' || r.error === 'system_cancel' || r.error === 'app_cancel';
  return { ok: false as const, cancelled, error: r.error };
}

/** Traduit un code d'erreur du système en phrase lisible. */
export function bioErreur(code?: string): string {
  switch (code) {
    case 'lockout':
      return 'Trop d’essais. Réessayez dans un moment ou utilisez le mot de passe.';
    case 'not_enrolled':
      return 'Aucune empreinte ou visage enregistré sur ce téléphone.';
    case 'not_available':
      return 'Biométrie indisponible sur ce téléphone.';
    case 'passcode_not_set':
      return 'Définissez d’abord un code de verrouillage du téléphone.';
    case 'authentication_failed':
      return 'Non reconnu, réessayez.';
    case 'timeout':
      return 'Temps écoulé, réessayez.';
    default:
      return code ? `Échec (${code}), réessayez.` : 'Échec, réessayez.';
  }
}

/** Choix de l'utilisateur sur CE téléphone : activé, refusé, ou jamais demandé. */
export async function getBiometricLock(): Promise<BioLock> {
  const v = await secureStorage.getItem(LOCK_KEY);
  return v === 'on' || v === 'off' ? v : 'unset';
}

export async function setBiometricLock(value: 'on' | 'off'): Promise<void> {
  await secureStorage.setItem(LOCK_KEY, value);
}

/** À appeler après chaque connexion réussie par email + mot de passe : relance les 30 jours. */
export async function marquerConnexionMotDePasse(): Promise<void> {
  await secureStorage.setItem(SINCE_KEY, String(Date.now()));
}

/** true si la dernière connexion par mot de passe date de plus de 30 jours (ou est inconnue). */
export async function biometrieExpiree(): Promise<boolean> {
  const v = await secureStorage.getItem(SINCE_KEY);
  const depuis = v ? Number(v) : NaN;
  if (!Number.isFinite(depuis)) return true;
  return Date.now() - depuis > BIO_VALIDITE_JOURS * JOUR_MS;
}

/** Déconnexion complète : on oublie le choix et la date, tout sera redemandé. */
export async function resetBiometricLock(): Promise<void> {
  await Promise.all([secureStorage.removeItem(LOCK_KEY), secureStorage.removeItem(SINCE_KEY)]);
}
