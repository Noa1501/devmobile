import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// SecureStore limite chaque valeur à ~2 Ko : la session Supabase est plus grosse,
// on la découpe donc en morceaux de 1800 caractères.
const CHUNK = 1800;

// Les clés SecureStore n'acceptent que lettres, chiffres, « . », « - » et « _ ».
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

/** Téléphone : coffre-fort chiffré du système (Trousseau iOS / Keystore Android). */
const nativeStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safe(key);
    const count = await SecureStore.getItemAsync(`${k}.n`);
    if (!count) return null;
    let value = '';
    for (let i = 0; i < Number(count); i++) {
      const part = await SecureStore.getItemAsync(`${k}.${i}`);
      if (part == null) return null;
      value += part;
    }
    return value;
  },

  async setItem(key: string, value: string): Promise<void> {
    const k = safe(key);
    await nativeStorage.removeItem(key);
    const parts = Math.ceil(value.length / CHUNK) || 1;
    for (let i = 0; i < parts; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(`${k}.n`, String(parts));
  },

  async removeItem(key: string): Promise<void> {
    const k = safe(key);
    const count = await SecureStore.getItemAsync(`${k}.n`);
    if (count) {
      for (let i = 0; i < Number(count); i++) {
        await SecureStore.deleteItemAsync(`${k}.${i}`);
      }
    }
    await SecureStore.deleteItemAsync(`${k}.n`);
  },
};

/**
 * Web : SecureStore n'existe pas.
 * Dans le navigateur → localStorage ; pendant le pré-affichage d'Expo Router (Node, pas de window) → mémoire.
 */
const memory = new Map<string, string>();
const webStorage = {
  async getItem(key: string): Promise<string | null> {
    if (typeof window === 'undefined') return memory.get(key) ?? null;
    return window.localStorage.getItem(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof window === 'undefined') memory.set(key, value);
    else window.localStorage.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (typeof window === 'undefined') memory.delete(key);
    else window.localStorage.removeItem(key);
  },
};

export const secureStorage = Platform.OS === 'web' ? webStorage : nativeStorage;
