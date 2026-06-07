import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { VoiceButton } from "@/components/VoiceButton";

interface ChatInputProps {
  onSend: (text: string) => void;
  onVoicePressIn: () => void;
  onVoicePressOut: () => void;
  isRecording: boolean;
  disabled?: boolean;
}

export function ChatInput({ onSend, onVoicePressIn, onVoicePressOut, isRecording, disabled }: ChatInputProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
  const inputRef = useRef<TextInput>(null);

  function handleSend() {
    if (!text.trim() || disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSend(text.trim());
    setText("");
  }

  const paddingBottom = Platform.OS === "web" ? 34 : insets.bottom + 8;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom }]}>
      <View style={styles.row}>
        <VoiceButton
          onPressIn={onVoicePressIn}
          onPressOut={onVoicePressOut}
          isRecording={isRecording}
          disabled={disabled && !isRecording}
        />
        <View style={[styles.inputRow, { backgroundColor: colors.muted, borderColor: colors.border }]}>
          <TextInput
            ref={inputRef}
            style={[styles.input, { color: colors.foreground }]}
            value={text}
            onChangeText={setText}
            placeholder="Message ARIA..."
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={2000}
            onSubmitEditing={handleSend}
            returnKeyType="send"
            blurOnSubmit
            editable={!disabled}
          />
          <Pressable
            onPress={handleSend}
            disabled={!text.trim() || disabled}
            style={({ pressed }) => [
              styles.sendBtn,
              { backgroundColor: text.trim() && !disabled ? colors.primary : colors.border },
              pressed && styles.pressed,
            ]}
          >
            <Feather name="send" size={18} color={text.trim() && !disabled ? colors.primaryForeground : colors.mutedForeground} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
  inputRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    maxHeight: 120,
    paddingTop: 4,
    paddingBottom: 4,
    fontFamily: "Inter_400Regular",
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  pressed: {
    opacity: 0.7,
  },
});
