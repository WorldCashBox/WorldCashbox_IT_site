import type { LipSyncData } from '@/scripts/assistant/visemes';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function fillCueGaps(lipsync: LipSyncData, endTime?: number): LipSyncData {
  const duration = endTime ?? lipsync.metadata.duration;
  const cues = lipsync.mouthCues.map((cue) => ({ ...cue }));

  for (let index = 0; index < cues.length - 1; index += 1) {
    cues[index].end = Math.max(cues[index].end, cues[index + 1].start);
  }

  if (cues.length > 0) {
    const last = cues[cues.length - 1];
    last.end = Math.max(last.end, duration - 0.04);
  }

  return {
    metadata: { ...lipsync.metadata, duration },
    mouthCues: cues,
  };
}

export function scaleLipsyncToDuration(lipsync: LipSyncData, targetDuration: number): LipSyncData {
  const sourceDuration = lipsync.metadata.duration;

  if (!sourceDuration || !targetDuration || targetDuration <= 0) {
    return fillCueGaps(lipsync);
  }

  if (Math.abs(targetDuration - sourceDuration) < 0.08) {
    return fillCueGaps(lipsync, targetDuration);
  }

  const scale = targetDuration / sourceDuration;
  const scaled: LipSyncData = {
    metadata: {
      ...lipsync.metadata,
      duration: targetDuration,
    },
    mouthCues: lipsync.mouthCues.map((cue) => ({
      start: round2(cue.start * scale),
      end: round2(cue.end * scale),
      value: cue.value,
    })),
  };

  return fillCueGaps(scaled, targetDuration);
}

export function probeAudioDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';

    const finish = (duration: number) => {
      audio.src = '';
      resolve(duration);
    };

    audio.addEventListener(
      'loadedmetadata',
      () => {
        finish(Number.isFinite(audio.duration) ? audio.duration : 0);
      },
      { once: true },
    );

    audio.addEventListener('error', () => finish(0), { once: true });
    audio.src = url;
  });
}

export function findActiveCue(
  lipsync: LipSyncData,
  currentTime: number,
  speechEndTime: number,
): LipSyncData['mouthCues'][number] | null {
  if (currentTime >= speechEndTime - 0.05) {
    return null;
  }

  for (const cue of lipsync.mouthCues) {
    if (currentTime < cue.start) {
      break;
    }

    if (currentTime >= cue.start && currentTime < cue.end) {
      if (cue.value === 'X' && currentTime < speechEndTime - 0.1) {
        continue;
      }
      return cue;
    }
  }

  let lastSpeechCue: LipSyncData['mouthCues'][number] | null = null;
  for (const cue of lipsync.mouthCues) {
    if (cue.value === 'X') continue;
    if (cue.start <= currentTime) {
      lastSpeechCue = cue;
    }
  }

  return lastSpeechCue;
}
