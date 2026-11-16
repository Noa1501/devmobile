import { useLocalSearchParams } from 'expo-router';

import { FormulaireMateriel } from '@/components/faille/formulaire-materiel';

export default function ModifierMaterielScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FormulaireMateriel id={id} />;
}
