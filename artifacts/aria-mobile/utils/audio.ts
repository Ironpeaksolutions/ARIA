import { Audio } from "expo-av";

let currentSound: Audio.Sound | null = null;

export async function playTTS(baseUrl: string, text: string): Promise<void> {
  const trimmed = text.trim().slice(0, 2000);
  if (!trimmed) return;

  try {
    if (currentSound) {
      await currentSound.stopAsync().catch(() => {});
      await currentSound.unloadAsync().catch(() => {});
      currentSound = null;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    });

    const uri = `${baseUrl}/api/tts?text=${encodeURIComponent(trimmed)}`;
    const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
    currentSound = sound;

    await new Promise<void>((resolve) => {
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && (status.didJustFinish || !status.isPlaying && status.positionMillis > 0)) {
          sound.unloadAsync().catch(() => {});
          if (currentSound === sound) currentSound = null;
          resolve();
        }
      });
    });
  } catch (e) {
    console.error("playTTS error", e);
  }
}

export async function stopAudio(): Promise<void> {
  if (currentSound) {
    await currentSound.stopAsync().catch(() => {});
    await currentSound.unloadAsync().catch(() => {});
    currentSound = null;
  }
}
