import type { Href } from 'expo-router';

import type { Role } from '@/providers/auth';

/** Écran d'accueil de chaque rôle. */
export function homeFor(role: Role): Href {
  switch (role) {
    case 'admin':
      return '/equipe' as Href;
    case 'technicien':
      return '/taches' as Href;
    default:
      return '/accueil' as Href;
  }
}
