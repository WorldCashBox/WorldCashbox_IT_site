const VISEME_CYCLE = ['D', 'C', 'E', 'F', 'B'];

function round2(value) {
  return Math.round(value * 100) / 100;
}

export function estimateDurationFromText(text, audioByteLength) {
  if (audioByteLength > 0) {
    const estimated = audioByteLength / 4000;
    return Math.max(1, Math.min(estimated, 120));
  }

  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.5, words * 0.42);
}

export function buildLipsyncFromText(text, duration) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || duration <= 0) {
    return {
      metadata: { soundFile: 'dynamic', duration },
      mouthCues: [{ start: 0, end: round2(duration), value: 'X' }],
    };
  }

  const weights = words.map((word) => Math.max(1, word.replace(/[^\p{L}\p{N}]/gu, '').length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const mouthCues = [];
  let cursor = 0;

  for (let index = 0; index < words.length; index += 1) {
    const segment = (weights[index] / totalWeight) * duration * 0.96;
    const start = cursor;
    const end = Math.min(duration, cursor + segment);
    mouthCues.push({
      start: round2(start),
      end: round2(end),
      value: VISEME_CYCLE[index % VISEME_CYCLE.length],
    });
    cursor = end;
  }

  if (mouthCues.length > 0) {
    mouthCues[mouthCues.length - 1].end = round2(duration);
  }

  return {
    metadata: { soundFile: 'dynamic', duration: round2(duration) },
    mouthCues,
  };
}
