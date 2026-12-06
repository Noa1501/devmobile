import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-network', () => ({}));
jest.mock('@/components/faille/glass', () => {
  const { View } = jest.requireActual('react-native');
  return { Glass: ({ children }: { children: ReactNode }) => <View>{children}</View> };
});

import { HorsLigne, InfoCache } from '@/components/faille/etat-donnees';

describe('États hors-ligne des écrans de données', () => {
  it('InfoCache : rien quand les données viennent du serveur', async () => {
    await render(<InfoCache date={null} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('InfoCache : affiche la date des données enregistrées', async () => {
    await render(<InfoCache date={new Date(2026, 11, 3, 14, 20)} />);
    expect(screen.getByText(/Données du 03\/12 à 14:20/)).toBeTruthy();
  });

  it('HorsLigne : affiche le 5e état, annoncé comme alerte', async () => {
    await render(<HorsLigne />);
    expect(screen.getByRole('alert')).toHaveTextContent('Hors ligne');
  });
});
