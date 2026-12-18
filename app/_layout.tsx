// ─────────────────────────────────────────────────────────────
//  Universal CRM — Root Layout
//  Loads Manrope font, sets up SafeAreaProvider, QueryClient,
//  and routes the user to the correct flow based on auth state.
// ─────────────────────────────────────────────────────────────

import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { QueryClientProvider } from '@tanstack/react-query';
import { useAppStore } from '../src/store/appStore';
import { colors } from '../src/theme';

import { queryClient, useAuthBootstrap } from '../src/services/auth/bootstrap';
import { AuthFeedback } from '../src/components/AuthFeedback';

function RootNavigator() {
  useAuthBootstrap();
  const status = useAppStore(s=>s.status);
  if (status==='loading') return <View style={styles.splash}><ActivityIndicator color={colors.primary}/></View>;
  if (!['guest','onboarding','ready'].includes(status)) return <AuthFeedback/>;
  return (
    <Stack screenOptions={{headerShown:false}}>
      <Stack.Screen name="index"/>
      <Stack.Protected guard={status==='guest'}><Stack.Screen name="(auth)"/></Stack.Protected>
      <Stack.Protected guard={status==='onboarding'}><Stack.Screen name="(onboarding)"/></Stack.Protected>
      <Stack.Protected guard={status==='ready'}><Stack.Screen name="(crm)"/></Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
