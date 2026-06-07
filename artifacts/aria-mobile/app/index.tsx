import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Orb } from "@/components/Orb";
import { ModelSwitcher } from "@/components/ModelSwitcher";
import { MessageBubble } from "@/components/MessageBubble";
import { ChatInput } from "@/components/ChatInput";
import { ConversationSidebar } from "@/components/ConversationSidebar";
import { TimerWidget } from "@/components/TimerWidget";
import { useAria } from "@/context/AriaContext";
import { useColors } from "@/hooks/useColors";

const MODEL_SUBTITLE: Record<string, string> = {
  auto: "Routes to the best AI — or ask about weather, news, set timers",
  gpt: "Powered by GPT — great for code & technical questions",
  claude: "Powered by Claude — great for writing & analysis",
  gemini: "Powered by Gemini — great for math & science",
};

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    model, setModel, orbState, messages, conversations,
    activeConversationId, isStreaming, isRecording, isSpeaking,
    ttsEnabled, autoListenEnabled, timer,
    toggleTts, toggleAutoListen, dismissTimer,
    sendTextMessage, startRecording, stopRecording,
    startNewConversation, loadConversation, fetchConversations, deleteConversation,
  } = useAria();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarAnim = useRef(new Animated.Value(-300)).current;

  useEffect(() => { fetchConversations(); }, []);

  useEffect(() => {
    Animated.timing(sidebarAnim, {
      toValue: sidebarOpen ? 0 : -300,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [sidebarOpen]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const orbLabel = isRecording
    ? "Listening..."
    : isStreaming
    ? "Thinking..."
    : isSpeaking
    ? "Speaking..."
    : null;

  const isBusy = isStreaming || isRecording || isSpeaking;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={0}>

        {/* Header */}
        <View style={[styles.header, { paddingTop: topPad + 8, borderBottomColor: colors.border }]}>
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSidebarOpen(true); }}
            style={styles.headerBtn} testID="sidebar-open"
          >
            <Feather name="menu" size={22} color={colors.mutedForeground} />
          </Pressable>

          <Text style={[styles.logo, { color: colors.primary }]}>ARIA</Text>

          <View style={styles.headerRight}>
            {/* Hands-free toggle */}
            <Pressable
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); toggleAutoListen(); }}
              style={styles.headerBtn} testID="auto-listen-toggle"
            >
              <Feather
                name="radio"
                size={19}
                color={autoListenEnabled ? colors.primary : colors.mutedForeground}
              />
            </Pressable>
            {/* TTS toggle */}
            <Pressable
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); toggleTts(); }}
              style={styles.headerBtn} testID="tts-toggle"
            >
              <Feather
                name={ttsEnabled ? "volume-2" : "volume-x"}
                size={20}
                color={ttsEnabled ? colors.primary : colors.mutedForeground}
              />
            </Pressable>
            {/* New conversation */}
            <Pressable
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startNewConversation(); }}
              style={styles.headerBtn} testID="new-conversation"
            >
              <Feather name="edit-2" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>
        </View>

        {/* Hands-free banner */}
        {autoListenEnabled && (
          <View style={[styles.handsFreeBanner, { backgroundColor: colors.muted, borderColor: colors.primary }]}>
            <Feather name="radio" size={12} color={colors.primary} />
            <Text style={[styles.handsFreeText, { color: colors.primary }]}>Hands-free mode on — ARIA listens after each response</Text>
          </View>
        )}

        <ModelSwitcher model={model} onSelect={setModel} />

        {/* Active timer */}
        {timer && (
          <TimerWidget
            secondsLeft={timer.secondsLeft}
            label={timer.label}
            isFinished={timer.isFinished}
            onDismiss={dismissTimer}
          />
        )}

        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <Orb state={orbState} size={150} />
            {orbLabel ? (
              <Text style={[styles.orbLabel, { color: colors.primary }]}>{orbLabel}</Text>
            ) : (
              <>
                <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                  {model === "auto" ? "Ask me anything" : "How can I help?"}
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                  {MODEL_SUBTITLE[model]}
                </Text>
                {model === "auto" && (
                  <View style={[styles.routerBadge, { borderColor: colors.border, backgroundColor: colors.muted }]}>
                    <View style={[styles.dot, { backgroundColor: "#22d3ee" }]} />
                    <Text style={[styles.routerText, { color: colors.mutedForeground }]}>GPT</Text>
                    <View style={[styles.dot, { backgroundColor: "#f97316" }]} />
                    <Text style={[styles.routerText, { color: colors.mutedForeground }]}>Claude</Text>
                    <View style={[styles.dot, { backgroundColor: "#a78bfa" }]} />
                    <Text style={[styles.routerText, { color: colors.mutedForeground }]}>Gemini</Text>
                  </View>
                )}
                <View style={styles.hints}>
                  {["What time is it?", "Set a timer for 5 minutes", "What's the weather?", "Tell me a joke"].map((hint) => (
                    <Pressable
                      key={hint}
                      onPress={() => sendTextMessage(hint)}
                      style={[styles.hintChip, { borderColor: colors.border, backgroundColor: colors.muted }]}
                    >
                      <Text style={[styles.hintText, { color: colors.mutedForeground }]}>{hint}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(m) => m.id}
            inverted
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!!messages.length}
            ListHeaderComponent={
              isBusy && messages[0]?.role === "assistant" ? (
                <View style={styles.orbMini}>
                  <Orb state={orbState} size={28} />
                  {orbLabel && <Text style={[styles.miniLabel, { color: colors.mutedForeground }]}>{orbLabel}</Text>}
                </View>
              ) : null
            }
            renderItem={({ item }) => <MessageBubble message={item} />}
          />
        )}

        <ChatInput
          onSend={sendTextMessage}
          onVoicePressIn={startRecording}
          onVoicePressOut={stopRecording}
          isRecording={isRecording}
          disabled={isStreaming && !isRecording}
        />
      </KeyboardAvoidingView>

      {sidebarOpen && <Pressable style={styles.overlay} onPress={() => setSidebarOpen(false)} />}
      <Animated.View style={[styles.sidebar, { transform: [{ translateX: sidebarAnim }] }]}>
        <ConversationSidebar
          conversations={conversations}
          activeId={activeConversationId}
          onSelect={loadConversation}
          onNew={startNewConversation}
          onDelete={deleteConversation}
          onClose={() => setSidebarOpen(false)}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerBtn: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  headerRight: { flexDirection: "row", alignItems: "center" },
  logo: { fontSize: 18, fontWeight: "700", letterSpacing: 4, fontFamily: "Inter_700Bold" },
  handsFreeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  handsFreeText: { fontSize: 11, fontFamily: "Inter_400Regular", flex: 1 },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingHorizontal: 28,
  },
  emptyTitle: { fontSize: 22, fontWeight: "600", textAlign: "center", fontFamily: "Inter_600SemiBold" },
  emptySubtitle: { fontSize: 13, textAlign: "center", lineHeight: 19, fontFamily: "Inter_400Regular" },
  orbLabel: { fontSize: 16, fontWeight: "600", letterSpacing: 1, fontFamily: "Inter_600SemiBold" },
  routerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  routerText: { fontSize: 11, fontWeight: "700", letterSpacing: 1, fontFamily: "Inter_700Bold" },
  hints: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 4 },
  hintChip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  hintText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  messageList: { padding: 16, gap: 8 },
  orbMini: { alignItems: "center", gap: 6, marginBottom: 8 },
  miniLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.5)", zIndex: 10 },
  sidebar: { position: "absolute", top: 0, left: 0, bottom: 0, width: 300, zIndex: 20 },
});
