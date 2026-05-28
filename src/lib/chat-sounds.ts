export const CHAT_SOUND_PATHS = {
  ringtone: "/sounds/ringtone.mp3",
  message: "/sounds/message.mp3",
  callEnded: "/sounds/call-ended.mp3",
  callStart: "/sounds/call-start.mp3",
} as const;

type ChatSoundName = keyof typeof CHAT_SOUND_PATHS;
let soundsUnlocked = false;

type PlayChatSoundOptions = {
  loop?: boolean;
  volume?: number;
  gain?: number;
};

const CHAT_SOUND_GAIN: Record<ChatSoundName, number> = {
  ringtone: 1,
  message: 2.4,
  callEnded: 1,
  callStart: 1,
};

function boostAudio(audio: HTMLAudioElement, gain: number) {
  const windowWithWebAudio = window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioContextConstructor =
    window.AudioContext || windowWithWebAudio.webkitAudioContext;
  if (!AudioContextConstructor || gain <= 1) return;

  try {
    const context = new AudioContextConstructor();
    const source = context.createMediaElementSource(audio);
    const gainNode = context.createGain();

    gainNode.gain.value = gain;
    source.connect(gainNode);
    gainNode.connect(context.destination);
  } catch {
    // Fall back to regular HTML audio volume if Web Audio is unavailable.
  }
}

export function playChatSound(
  name: ChatSoundName,
  options: PlayChatSoundOptions = {},
) {
  if (typeof window === "undefined") return null;

  const audio = new Audio(CHAT_SOUND_PATHS[name]);
  audio.preload = "auto";
  audio.loop = options.loop ?? false;
  audio.volume = options.volume ?? 1;
  boostAudio(audio, options.gain ?? CHAT_SOUND_GAIN[name]);

  const playPromise = audio.play();
  if (playPromise) {
    playPromise.catch(() => {
      // Browsers can block autoplay until the user interacts with the page.
    });
  }

  return audio;
}

export function initializeChatSounds() {
  if (typeof window === "undefined" || soundsUnlocked) return;

  const unlock = () => {
    if (soundsUnlocked) return;
    soundsUnlocked = true;

    Object.values(CHAT_SOUND_PATHS).forEach((src) => {
      const audio = new Audio(src);
      audio.muted = true;
      audio.volume = 0;

      const playPromise = audio.play();
      if (playPromise) {
        playPromise
          .then(() => {
            audio.pause();
            audio.currentTime = 0;
          })
          .catch(() => {
            // Missing files or unsupported browser unlock behavior should not affect chat.
          });
      }
    });

    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    window.removeEventListener("touchstart", unlock);
  };

  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  window.addEventListener("touchstart", unlock, { once: true });
}

export function stopChatSound(audio: HTMLAudioElement | null) {
  if (!audio) return;

  audio.pause();
  audio.currentTime = 0;
}
