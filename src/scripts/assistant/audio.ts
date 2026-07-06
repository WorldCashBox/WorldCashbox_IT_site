import type { Mood } from '@/scripts/assistant/visemes';

const STORAGE_KEY = 'wcb-assistant-voice';
const AUDIO_BASE = import.meta.env.PUBLIC_ASSISTANT_AUDIO_URL ?? '/audio';

export class AssistantAudio {
  private enabled = true;
  private audio: HTMLAudioElement | null = null;

  constructor() {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === '0') this.enabled = false;
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
    if (!value) this.stop();
  }

  getActiveAudio(): HTMLAudioElement | null {
    return this.audio;
  }

  stop(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.currentTime = 0;
    this.audio = null;
  }

  play(
    audioFile: string,
    callbacks: { onStart?: () => void; onEnd?: () => void } = {},
  ): void {
    this.stop();

    if (!this.enabled || !this.isSupported() || !audioFile) {
      callbacks.onEnd?.();
      return;
    }

    const audio = new Audio(`${AUDIO_BASE}/${audioFile}.mp3`);
    audio.preload = 'auto';
    this.audio = audio;

    const cleanup = () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleEnded);
      if (this.audio === audio) this.audio = null;
    };

    const handlePlay = () => callbacks.onStart?.();
    const handleEnded = () => {
      cleanup();
      callbacks.onEnd?.();
    };

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleEnded);

    audio.play().catch(() => {
      cleanup();
      callbacks.onEnd?.();
    });
  }

  playBase64(
    base64: string,
    callbacks: { onStart?: () => void; onEnd?: () => void } = {},
  ): void {
    this.stop();

    if (!this.enabled || !this.isSupported() || !base64) {
      callbacks.onEnd?.();
      return;
    }

    const audio = new Audio(`data:audio/mp3;base64,${base64}`);
    audio.preload = 'auto';
    this.audio = audio;

    const cleanup = () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleEnded);
      if (this.audio === audio) this.audio = null;
    };

    const handlePlay = () => callbacks.onStart?.();
    const handleEnded = () => {
      cleanup();
      callbacks.onEnd?.();
    };

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleEnded);

    audio.play().catch(() => {
      cleanup();
      callbacks.onEnd?.();
    });
  }
}

export type { Mood };
