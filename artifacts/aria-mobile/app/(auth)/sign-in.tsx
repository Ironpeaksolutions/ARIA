import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Link, useRouter } from "expo-router";
import { useSignIn } from "@clerk/expo";
import { Feather } from "@expo/vector-icons";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";

export default function SignInScreen() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");

  const loading = fetchStatus === "fetching";

  const handleSignIn = async () => {
    if (!email || !password || loading) return;
    const { error } = await signIn.password({ emailAddress: email, password });
    if (error) return;

    if (signIn.status === "complete") {
      await signIn.finalize({
        navigate: ({ decorateUrl }) => {
          const url = decorateUrl("/");
          if (url.startsWith("http")) {
            if (typeof window !== "undefined") window.location.href = url;
          } else {
            router.replace(url as any);
          }
        },
      });
    } else if (signIn.status === "needs_client_trust") {
      await signIn.mfa.sendEmailCode();
    }
  };

  const handleVerify = async () => {
    if (!code || loading) return;
    await signIn.mfa.verifyEmailCode({ code });

    if (signIn.status === "complete") {
      await signIn.finalize({
        navigate: ({ decorateUrl }) => {
          const url = decorateUrl("/");
          if (url.startsWith("http")) {
            if (typeof window !== "undefined") window.location.href = url;
          } else {
            router.replace(url as any);
          }
        },
      });
    }
  };

  const errorMsg =
    errors?.fields?.identifier?.message ||
    errors?.fields?.password?.message ||
    errors?.fields?.code?.message ||
    null;

  if (signIn.status === "needs_client_trust") {
    return (
      <View style={styles.root}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.container}
        >
          <View style={styles.orb} />
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>We sent a verification code to {email}</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            placeholder="6-digit code"
            placeholderTextColor="#4a7a8a"
            keyboardType="numeric"
            autoFocus
          />
          {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
          <Pressable
            style={[styles.btn, (!code || loading) && styles.btnDisabled]}
            onPress={handleVerify}
            disabled={!code || loading}
          >
            {loading ? (
              <ActivityIndicator color="#050c11" />
            ) : (
              <Text style={styles.btnText}>Verify</Text>
            )}
          </Pressable>
          <Pressable onPress={() => signIn.mfa.sendEmailCode()}>
            <Text style={styles.link}>Resend code</Text>
          </Pressable>
          <Pressable onPress={() => signIn.reset()}>
            <Text style={[styles.link, { color: "#4a7a8a" }]}>Start over</Text>
          </Pressable>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <View style={styles.orb} />
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to ARIA</Text>

        <GoogleAuthButton />
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="Email address"
          placeholderTextColor="#4a7a8a"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        <View style={styles.passwordRow}>
          <TextInput
            style={[styles.input, styles.passwordInput]}
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor="#4a7a8a"
            secureTextEntry={!showPassword}
            autoComplete="password"
          />
          <Pressable
            style={styles.eyeBtn}
            onPress={() => setShowPassword((v) => !v)}
          >
            <Feather
              name={showPassword ? "eye-off" : "eye"}
              size={18}
              color="#4a7a8a"
            />
          </Pressable>
        </View>

        {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

        <Pressable
          style={[styles.btn, (!email || !password || loading) && styles.btnDisabled]}
          onPress={handleSignIn}
          disabled={!email || !password || loading}
        >
          {loading ? (
            <ActivityIndicator color="#050c11" />
          ) : (
            <Text style={styles.btnText}>Sign in</Text>
          )}
        </Pressable>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Don't have an account? </Text>
          <Link href="/(auth)/sign-up">
            <Text style={styles.link}>Create one</Text>
          </Link>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050c11" },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
  },
  orb: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#22d3ee",
    opacity: 0.15,
    shadowColor: "#22d3ee",
    shadowRadius: 40,
    shadowOpacity: 1,
    marginBottom: 12,
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#f0f9ff",
    letterSpacing: 0.5,
  },
  subtitle: { fontSize: 14, color: "#4a7a8a", marginBottom: 8 },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    gap: 12,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: "#1a3a4a" },
  dividerText: { color: "#4a7a8a", fontSize: 13 },
  input: {
    width: "100%",
    height: 50,
    backgroundColor: "#0d1f29",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1a3a4a",
    paddingHorizontal: 16,
    color: "#e2e8f0",
    fontSize: 15,
  },
  passwordRow: { width: "100%", position: "relative" },
  passwordInput: { paddingRight: 48 },
  eyeBtn: { position: "absolute", right: 14, top: 16 },
  btn: {
    width: "100%",
    height: 50,
    borderRadius: 12,
    backgroundColor: "#22d3ee",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontSize: 15, fontWeight: "700", color: "#050c11" },
  footer: { flexDirection: "row", alignItems: "center", marginTop: 8 },
  footerText: { color: "#4a7a8a", fontSize: 14 },
  link: { color: "#22d3ee", fontSize: 14, fontWeight: "600" },
  error: { color: "#ef4444", fontSize: 13, textAlign: "center" },
});
