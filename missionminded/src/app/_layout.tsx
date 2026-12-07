import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { ScopeOne_400Regular } from '@expo-google-fonts/scope-one';
import { McLaren_400Regular } from '@expo-google-fonts/mclaren/400Regular';
import { BowlbyOne_400Regular } from '@expo-google-fonts/bowlby-one/400Regular';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import { Damion_400Regular } from '@expo-google-fonts/damion/400Regular';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthProvider, useAuth } from '@/data/auth';
import { MissionariesProvider } from '@/data/missionaries';
import { colors } from '@/theme/colors';

function RootStack() {
  const { user, loading } = useAuth();

  if (loading) return null;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, !user && styles.authSafeArea]}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FFFFFF' } }}>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="missionary/[id]" />
          <Stack.Screen name="mission-map" />
          <Stack.Screen name="add-missionary" />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)/login" />
        </Stack.Protected>
      </Stack>
    </SafeAreaView>
  );
}

/** In the browser, show the app inside a phone-sized frame so it previews like the mobile app. */
function PhoneFrame({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'web') return children;

  return (
    <View style={styles.webBackdrop}>
      <View style={styles.phone}>{children}</View>
    </View>
  );
}

export default function RootLayout() {
  // On the phone, a font only works if it's registered here under the exact name the styles use.
  // (The Google Fonts stylesheet below only exists in the browser.)
  const [fontsLoaded, fontError] = useFonts({
    ScopeOne: ScopeOne_400Regular,
    McLaren_400Regular,
    'Bowlby One': BowlbyOne_400Regular,
    'DM Sans': DMSans_400Regular,
    'DM Sans ExtraBold': DMSans_800ExtraBold,
    Damion: Damion_400Regular,
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href =
      'https://fonts.googleapis.com/css2?family=Bowlby+One&family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Damion&family=Happy+Monkey&family=McLaren&family=Scope+One&display=swap';
    document.head.appendChild(stylesheet);

    return () => {
      document.head.removeChild(stylesheet);
    };
  }, []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <AuthProvider>
        <MissionariesProvider>
          <PhoneFrame>
            <RootStack />
          </PhoneFrame>
        </MissionariesProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: colors.brandSurface,
  },
  authSafeArea: {
    backgroundColor: colors.brandBlue,
  },
  webBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E9EEF3',
  },
  phone: {
    width: '100%',
    maxWidth: 400,
    height: '100%',
    maxHeight: 860,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 28,
    backgroundColor: colors.white,
  },
});
