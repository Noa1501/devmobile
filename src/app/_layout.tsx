import {
  AtkinsonHyperlegibleMono_500Medium,
} from '@expo-google-fonts/atkinson-hyperlegible-mono';
import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_500Medium,
  AtkinsonHyperlegibleNext_600SemiBold,
  AtkinsonHyperlegibleNext_700Bold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { BigShoulders_800ExtraBold, BigShoulders_900Black } from '@expo-google-fonts/big-shoulders';
import { BigShouldersStencil_800ExtraBold } from '@expo-google-fonts/big-shoulders-stencil';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { BandeauReseau } from '@/components/faille/bandeau-reseau';
import { AlertesProvider } from '@/providers/alertes';
import { AuthProvider } from '@/providers/auth';
import { SynchroProvider } from '@/providers/synchro';
import { useFaille } from '@/theme/faille';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { c, isDark } = useFaille();
  const [loaded, error] = useFonts({
    BigShoulders_800ExtraBold,
    BigShoulders_900Black,
    BigShouldersStencil_800ExtraBold,
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_700Bold,
    AtkinsonHyperlegibleMono_500Medium,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  const base = isDark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg } }}>
      <AuthProvider>
        <SynchroProvider>
          <AlertesProvider>
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
            <BandeauReseau />
          </AlertesProvider>
        </SynchroProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
