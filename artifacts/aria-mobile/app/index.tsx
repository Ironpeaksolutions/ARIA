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
import { useAria } from "@/context/AriaContext";
import { useColors } from "@/hooks/useColors";

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    model,
    setModel,
    orbState,
    messages,
    conversations,
    activeConversationId,
    isStreaming,
    sendTextMessage,
    startNewConversation,
    loadConversation,
    fetchConversations,
    deleteConversation,
  } = useAria();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarAnim = useRef(new Animated.Value(-300)).current;

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    Animated.timing(sidebarAnim, {
      toValue: sidebarOpen ? 0 : -300,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [sidebarOpen]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <View style={[styles.header, { paddingTop: topPad + 8, borderBottomColor: colors.border }]}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSidebarOpen(true);
            }}
            style={styles.headerBtn}
            testID="sidebar-open"
          >
            <Feather name="menu" size={22} color={colors.mutedForeground} />
          </Pressable>

          <Text style={[styles.logo, { color: colors.primary }]}>ARIA</Text>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              startNewConversation();
            }}
            style={styles.headerBtn}
            testID="new-conversation"
          >
            <Feather name="edit-2" size={20} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <ModelSwitcher model={model} onSelect={setModel} />

        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <Orb state={orbState} size={160} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              How can I help you?
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
              Ask me anything — I use {model === "gpt" ? "GPT" : model === "claude" ? "Claude" : "Gemini"} to respond.
            </Text>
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
              isStreaming ? (
                <View style={styles.orbMini}>
                  <Orb state={orbState} size={32} />
                </View>
              ) : null
            }
            renderItem={({ item }) => <MessageBubble message={item} />}
          />
        )}

        <ChatInput onSend={sendTextMessage} disabled={isStreaming} />
      </KeyboardAvoidingView>

      {sidebarOpen && (
        <Pressable style={styles.overlay} onPress={() => setSidebarOpen(false)} />
      )}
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
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 4,
    fontFamily: "Inter_700Bold",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "600",
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    fontFamily: "Inter_400Regular",
  },
  messageList: {
    padding: 16,
    gap: 8,
  },
  orbMini: {
    alignItems: "center",
    marginBottom: 8,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    zIndex: 10,
  },
  sidebar: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: 300,
    zIndex: 20,
  },
});
