import { EdgeTTS } from 'edge-tts-universal';
import { buildLipsyncFromText, estimateDurationFromText } from './visemes.mjs';

const TTS_ENABLED = (process.env.TTS_ENABLED ?? 'true').toLowerCase() !== 'false';
const TTS_VOICE = process.env.TTS_VOICE ?? 'ru-RU-SvetlanaNeural';

export function isTtsEnabled() {
  return TTS_ENABLED;
}

export async function synthesizeSpeech(text) {
  if (!TTS_ENABLED || !text.trim()) {
    return null;
  }

  try {
    const tts = new EdgeTTS(text.trim(), TTS_VOICE);
    const { audio } = await tts.synthesize();
    const buffer = Buffer.from(await audio.arrayBuffer());
    const duration = estimateDurationFromText(text, buffer.length);
    const lipsync = buildLipsyncFromText(text, duration);

    return {
      audioBase64: buffer.toString('base64'),
      lipsync,
    };
  } catch (error) {
    console.error('TTS synthesis failed:', error);
    return null;
  }
}
