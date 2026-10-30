import { Tabs } from 'expo-router';

import { NavBar } from '@/components/faille/nav-bar';
import { useFaille } from '@/theme/faille';

/** Écrans avec la barre d'onglets en bas. Les autres (Signaler, fiche, clôture…) s'ouvrent par-dessus. */
export default function OngletsLayout() {
  const { c } = useFaille();
  return (
    <Tabs
      tabBar={() => <NavBar />}
      backBehavior="history"
      screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="accueil" />
      <Tabs.Screen name="taches" />
      <Tabs.Screen name="equipe" />
      <Tabs.Screen name="carte" />
      <Tabs.Screen name="registre" />
      <Tabs.Screen name="alertes" />
    </Tabs>
  );
}
