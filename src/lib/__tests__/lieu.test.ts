import { distanceTexte, etageLabel, lieuTexte } from '@/lib/lieu';

describe('lib/lieu : affichage des étages et du lieu', () => {
  it('etageLabel : RDC, 1er, 2e étage, sous-sol, vide', () => {
    expect(etageLabel('0')).toBe('RDC');
    expect(etageLabel('1')).toBe('1er');
    expect(etageLabel('2', true)).toBe('2e étage');
    expect(etageLabel('-1')).toBe('Sous-sol');
    expect(etageLabel(null)).toBeNull();
  });

  it('lieuTexte : assemble zone, étage et précision', () => {
    expect(lieuTexte({ batiment: 'Atelier', etage: '2', precision: 'Salle 104' })).toBe('Atelier · 2e · Salle 104');
    expect(lieuTexte({ batiment: 'Parking' })).toBe('Parking');
  });

  it('distanceTexte : mètres arrondis, puis kilomètres', () => {
    expect(distanceTexte(84)).toBe('à 80 m');
    expect(distanceTexte(1200)).toBe('à 1,2 km');
  });
});
