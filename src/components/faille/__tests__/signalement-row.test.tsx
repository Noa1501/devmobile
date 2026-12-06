import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

jest.mock('expo-file-system', () => ({}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/faille/glass', () => {
  const { View } = jest.requireActual('react-native');
  return { Glass: ({ children }: { children: ReactNode }) => <View>{children}</View> };
});

import { SignalementRow } from '@/components/faille/signalement-row';
import type { Signalement } from '@/lib/signalements';

const signalement = {
  id: 'a1',
  numero: 42,
  categorie: 'eau',
  gravite: 'moyen',
  note: 'Fuite sous l’évier\nDepuis ce matin',
  lieu: null,
  batiment: 'Atelier',
  etage: '2',
  statut: 'ouvert',
  created_at: new Date().toISOString(),
  resolu_le: null,
  equipement: null,
} as unknown as Signalement;

describe('SignalementRow', () => {
  it('utilise la 1re ligne de la note comme titre', async () => {
    await render(<SignalementRow s={signalement} />);
    expect(screen.getByText('Fuite sous l’évier')).toBeTruthy();
  });

  it('affiche l’étage dans la pastille', async () => {
    await render(<SignalementRow s={signalement} />);
    expect(screen.getByText('2e')).toBeTruthy();
  });

  it('appelle onPress quand on touche la ligne', async () => {
    const onPress = jest.fn();
    await render(<SignalementRow s={signalement} onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
