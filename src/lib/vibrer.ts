import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

/**
 * Vibrations du guidage.
 * Android : vibreur standard à pleine puissance (expo-haptics y est trop faible : 60 ms à ~27 %).
 * iPhone : moteur haptique (expo-haptics).
 */

/** Une pulsation : courte (loin) ou forte (tout près). */
export function toc(fort = false) {
  if (Platform.OS === 'android') {
    Vibration.vibrate(fort ? 90 : 40);
    return;
  }
  Haptics.impactAsync(fort ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Arrivée : « bzz — bzz-bzz ». */
export function succes() {
  if (Platform.OS === 'android') {
    Vibration.vibrate([0, 120, 90, 220]);
    return;
  }
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Coupe une vibration en cours (en quittant l'écran). */
export function stopVibration() {
  Vibration.cancel();
}
