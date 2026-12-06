// Module natif absent sous Node : inutile pour la fonction testée ici.
jest.mock('expo-location', () => ({}));

import { consigneEtage } from '@/lib/guidage';

describe('lib/guidage : consigne d’étage', () => {
  it('dit de monter quand l’anomalie est au-dessus', () => {
    expect(consigneEtage('2', 0).texte).toBe('Monte de 2 étages → 2e étage');
  });

  it('dit de descendre quand l’anomalie est en dessous', () => {
    expect(consigneEtage('-1', 0).texte).toBe('Descends d’1 étage → Sous-sol');
  });

  it('confirme le bon étage', () => {
    expect(consigneEtage('3', 3).bon).toBe(true);
  });
});
