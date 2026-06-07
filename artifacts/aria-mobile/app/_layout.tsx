import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { ClerkProvider, ClerkLoaded } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setBaseUrl } from "@workspace/api-client-react";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AriaProvider } from "@/context/AriaContext";

setBaseUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}`);

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav() {
  return <Stack screenOptions={{ headerShown: false }} />;
}

function NetworkErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.errorContainer}>
      <View style={styles.orb} />
      <Text style={styles.errorTitle}>Connection Failed</Text>
      <Text style={styles.errorMessage}>
        ARIA couldn't connect to authentication services.{"\n"}
        Check your connection and try again.
      </Text>
      <Pressable
        onPress={onRetry}
        style={({ pressed }) => [
          styles.retryButton,
          { opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Text style={styles.retryText}>Try Again</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [clerkNetworkError, setClerkNetworkError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const handler = (event: PromiseRejectionEvent) => {
        const msg = event?.reason?.message ?? "";
        if (msg.includes("ClerkJS") && msg.includes("Network error")) {
          event.preventDefault();
          setClerkNetworkError(true);
        }
      };
      window.addEventListener("unhandledrejection", handler);
      return () => window.removeEventListener("unhandledrejection", handler);
    }
  }, []);

  if (!fontsLoaded && !fontError) return null;

  if (clerkNetworkError) {
    return (
      <SafeAreaProvider>
        <NetworkErrorScreen
          onRetry={() => {
            setClerkNetworkError(false);
            setRetryKey((k) => k + 1);
          }}
        />
      </SafeAreaProvider>
    );
  }

  const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
  const proxyUrl = process.env.EXPO_PUBLIC_CLERK_PROXY_URL || undefined;

  return (
    <ClerkProvider
      key={retryKey}
      publishableKey={publishableKey}
      tokenCache={tokenCache}
      proxyUrl={proxyUrl}
    >
      <ClerkLoaded>
        <SafeAreaProvider>
          <ErrorBoundary>
            <QueryClientProvider client={queryClient}>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <KeyboardProvider>
                  <AriaProvider>
                    <RootLayoutNav />
                  </AriaProvider>
                </KeyboardProvider>
              </GestureHandlerRootView>
            </QueryClientProvider>
          </ErrorBoundary>
        </SafeAreaProvider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    backgroundColor: "#050c11",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 16,
  },
  orb: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#0d1f29",
    borderWidth: 2,
    borderColor: "#1a3a4a",
    marginBottom: 8,
  },
  errorTitle: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
  },
  errorMessage: {
    color: "#4a7a8a",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
  },
  retryButton: {
    marginTop: 8,
    backgroundColor: "#22d3ee",
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 8,
  },
  retryText: {
    color: "#050c11",
    fontWeight: "700",
    fontSize: 16,
  },
});
