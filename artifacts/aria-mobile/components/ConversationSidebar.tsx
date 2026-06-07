import React from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import type { Conversation, Model } from "@/context/AriaContext";

const MODEL_COLORS: Record<Model, string> = {
  gpt: "#22d3ee",
  claude: "#f97316",
  gemini: "#a78bfa",
};

const MODEL_LABEL: Record<Model, string> = {
  gpt: "GPT",
  claude: "CLAUDE",
  gemini: "GEMINI",
};

interface Props {
  conversations: Conversation[];
  activeId: number | null;
  onSelect: (c: Conversation) => void;
  onNew: () => void;
  onDelete: (id: number, model: Model) => void;
  onClose: () => void;
}

export function ConversationSidebar({ conversations, activeId, onSelect, onNew, onDelete, onClose }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { backgroundColor: colors.card, paddingTop: insets.top || 44 }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>CONVERSATIONS</Text>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <Feather name="x" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onNew();
          onClose();
        }}
        style={[styles.newBtn, { borderColor: colors.primary }]}
      >
        <Feather name="plus" size={16} color={colors.primary} />
        <Text style={[styles.newBtnText, { color: colors.primary }]}>New Conversation</Text>
      </Pressable>

      <FlatList
        data={conversations}
        keyExtractor={(item) => `${item.model}-${item.id}`}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.mutedForeground }]}>No conversations yet</Text>
        }
        renderItem={({ item }) => {
          const active = item.id === activeId;
          return (
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onSelect(item);
                onClose();
              }}
              style={[
                styles.item,
                { borderColor: active ? MODEL_COLORS[item.model] : colors.border },
                active && { backgroundColor: colors.muted },
              ]}
            >
              <View style={styles.itemTop}>
                <View style={[styles.modelDot, { backgroundColor: MODEL_COLORS[item.model] }]} />
                <Text style={[styles.modelLabel, { color: MODEL_COLORS[item.model] }]}>
                  {MODEL_LABEL[item.model]}
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                    onDelete(item.id, item.model);
                  }}
                  style={styles.deleteBtn}
                  hitSlop={8}
                >
                  <Feather name="trash-2" size={14} color={colors.mutedForeground} />
                </Pressable>
              </View>
              <Text style={[styles.itemTitle, { color: colors.foreground }]} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={[styles.itemDate, { color: colors.mutedForeground }]}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: 300,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 2,
    fontFamily: "Inter_700Bold",
  },
  closeBtn: {
    padding: 4,
  },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: 12,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  newBtnText: {
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Inter_600SemiBold",
  },
  list: {
    padding: 12,
    gap: 8,
  },
  item: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  itemTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  modelDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modelLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    flex: 1,
    fontFamily: "Inter_700Bold",
  },
  deleteBtn: {
    padding: 2,
  },
  itemTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Inter_400Regular",
  },
  itemDate: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  empty: {
    textAlign: "center",
    marginTop: 40,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
});
