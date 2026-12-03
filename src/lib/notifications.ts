import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Alerte } from './alertes';
import { secureStorage } from './secure-storage';

const CANAL = 'alertes';
const K_NOTIF = 'gmao.notifications';
const K_URGENCES = 'gmao.urgences_seules';

// Afficher la bannière même quand l'app est à l'écran.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export type Reglages = {
  /** Notifications du téléphone activées (oui par défaut). */
  notifications: boolean;
  /** Ne pas notifier les nouveaux signalements non urgents. */
  urgencesSeules: boolean;
};

export async function lireReglages(): Promise<Reglages> {
  const [n, u] = await Promise.all([secureStorage.getItem(K_NOTIF), secureStorage.getItem(K_URGENCES)]);
  return { notifications: n !== 'off', urgencesSeules: u === 'on' };
}

export async function ecrireReglages(r: Partial<Reglages>): Promise<void> {
  if (r.notifications !== undefined) await secureStorage.setItem(K_NOTIF, r.notifications ? 'on' : 'off');
  if (r.urgencesSeules !== undefined) await secureStorage.setItem(K_URGENCES, r.urgencesSeules ? 'on' : 'off');
}

/** Crée le canal Android et demande la permission. true si les notifications sont autorisées. */
export async function autoriserNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Alertes',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#FF7448',
    });
  }
  const actuel = await Notifications.getPermissionsAsync();
  if (actuel.granted) return true;
  if (!actuel.canAskAgain) return false;
  const r = await Notifications.requestPermissionsAsync();
  return r.granted;
}

/** Affiche une notification locale pour une nouvelle alerte (selon les réglages). */
export async function notifier(a: Alerte, r: Reglages): Promise<void> {
  if (Platform.OS === 'web' || !r.notifications) return;
  if (r.urgencesSeules && a.type === 'nouveau') return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: a.titre,
      body: a.texte ?? undefined,
      data: { signalement_id: a.signalement_id, alerte_id: a.id },
    },
    // Android : dans le canal « Alertes » ; iOS : tout de suite.
    trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
  });
}

export type EtatPermission = 'autorisees' | 'refusees' | 'a-demander' | 'indisponible';

/** État de la permission du téléphone, pour l'afficher dans les réglages. */
export async function etatPermission(): Promise<EtatPermission> {
  if (Platform.OS === 'web') return 'indisponible';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'autorisees';
  return p.canAskAgain ? 'a-demander' : 'refusees';
}

/** Notification de test, affichée tout de suite (sans tenir compte des réglages). */
export async function notificationTest(): Promise<void> {
  if (!(await autoriserNotifications())) throw new Error('Notifications refusées par le téléphone.');
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Test GMAO', body: 'Les notifications fonctionnent sur ce téléphone.' },
    trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
  });
}

/** Une seule notification qui résume plusieurs alertes. */
export async function notifierResume(liste: Alerte[], r: Reglages): Promise<void> {
  if (Platform.OS === 'web' || !r.notifications || liste.length === 0) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  const urgences = liste.filter((a) => a.type === 'urgence').length;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${liste.length} nouvelles alertes${urgences ? ` dont ${urgences} urgence${urgences > 1 ? 's' : ''}` : ''}`,
      body: liste.slice(0, 3).map((a) => a.titre).join(' · '),
      data: { resume: true },
    },
    trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
  });
}

/** « 2 signalements envoyés » après la synchronisation (respecte le réglage Notifications). */
export async function notifierEnvoi(n: number): Promise<void> {
  const r = await lireReglages();
  if (!r.notifications) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: n > 1 ? `${n} signalements envoyés` : 'Signalement envoyé',
      body: n > 1 ? 'Ils étaient en attente de réseau.' : 'Il était en attente de réseau.',
    },
    trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
  });
}
