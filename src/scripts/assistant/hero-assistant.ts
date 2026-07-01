import { AssistantAudio } from '@/scripts/assistant/audio';
import type { AssistantAvatar } from '@/scripts/assistant/avatar';
import { initHeroDirectionsConsult } from '@/scripts/assistant/hero-consult';
import { initHeroDirectionsGuide } from '@/scripts/assistant/hero-guide';

export function bootHeroAssistant(root: HTMLElement): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('#hero-guide-avatar-canvas');
  const wrap = root.querySelector<HTMLElement>('#hero-guide-avatar-wrap');
  if (!canvas || !wrap) return () => undefined;

  const audio = new AssistantAudio();
  let avatar: AssistantAvatar | null = null;
  let avatarPromise: Promise<AssistantAvatar | null> | null = null;

  const ensureAvatar = async (): Promise<AssistantAvatar | null> => {
    if (avatar) return avatar;

    if (!avatarPromise) {
      wrap.setAttribute('data-loading', 'true');
      wrap.removeAttribute('data-avatar-ready');
      wrap.removeAttribute('data-avatar-fallback');
      avatarPromise = import('@/scripts/assistant/avatar')
        .then(({ AssistantAvatar: AvatarClass }) => {
          avatar = new AvatarClass(canvas, audio);
          avatar.setRenderSource('hero', true);
          avatar.setCursorTrackElement(root);
          return avatar;
        })
        .catch((error) => {
          console.error('Hero guide avatar failed to load', error);
          avatarPromise = null;
          wrap.setAttribute('data-avatar-fallback', 'true');
          wrap.removeAttribute('data-loading');
          wrap.removeAttribute('data-avatar-ready');
          return null;
        });
    }

    return avatarPromise;
  };

  const cleanupConsult = initHeroDirectionsConsult(root);
  const cleanupGuide = initHeroDirectionsGuide({
    root,
    audio,
    ensureAvatar,
    isPanelOpen: () => document.body.classList.contains('assistant-open'),
  });

  void ensureAvatar();

  return () => {
    cleanupConsult();
    cleanupGuide();
    audio.stop();
    avatar?.dispose();
    avatar = null;
    avatarPromise = null;
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHeroAssistantFromDom, { once: true });
} else {
  initHeroAssistantFromDom();
}

function initHeroAssistantFromDom(): void {
  const root = document.getElementById('hero-guide-root');
  if (!root) return;
  bootHeroAssistant(root);
}
