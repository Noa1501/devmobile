// Module natif absent sous Node : inutile pour la fonction testée ici.
jest.mock('expo-network', () => ({}));

import { estErreurReseau } from '@/lib/reseau';

describe('lib/reseau : reconnaître une coupure de réseau', () => {
  it('vrai pour une erreur de réseau', () => {
    expect(estErreurReseau(new Error('Network request failed'))).toBe(true);
    expect(estErreurReseau(new Error('TypeError: Failed to fetch'))).toBe(true);
  });

  it('faux pour un refus du serveur', () => {
    expect(estErreurReseau(new Error('Cette référence existe déjà.'))).toBe(false);
  });
});
