/**
 * Disposable prototype boot: 3D avatar only (no guide chips / consult).
 * Lazy: idle or near-visible — do not block first paint of claim/CTA.
 */
import type { AssistantAvatar } from '@/scripts/assistant/avatar';
import { AssistantAudio } from '@/scripts/assistant/audio';

function bootFlagshipAvatar(root: HTMLElement): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-flagship-avatar-canvas]');
  const wrap = root.querySelector<HTMLElement>('[data-flagship-avatar-wrap]');
  if (!canvas || !wrap) return () => undefined;

  const audio = new AssistantAudio();
  let avatar: AssistantAvatar | null = null;
  let avatarPromise: Promise<AssistantAvatar | null> | null = null;
  let cancelled = false;

  const ensureAvatar = async (): Promise<AssistantAvatar | null> => {
    if (cancelled) return null;
    if (avatar) return avatar;

    if (!avatarPromise) {
      wrap.setAttribute('data-loading', 'true');
      wrap.removeAttribute('data-avatar-ready');
      wrap.removeAttribute('data-avatar-fallback');
      avatarPromise = import('@/scripts/assistant/avatar')
        .then(({ AssistantAvatar: AvatarClass }) => {
          if (cancelled) return null;
          avatar = new AvatarClass(canvas, audio);
          avatar.setRenderSource('flagship-proto', true);
          avatar.setCursorTrackElement(root);
          wrap.setAttribute('data-avatar-ready', 'true');
          wrap.removeAttribute('data-loading');
          return avatar;
        })
        .catch((error) => {
          console.error('Flagship prototype avatar failed', error);
          avatarPromise = null;
          wrap.setAttribute('data-avatar-fallback', 'true');
          wrap.removeAttribute('data-loading');
          wrap.removeAttribute('data-avatar-ready');
          return null;
        });
    }

    return avatarPromise;
  };

  const scheduleLoad = () => {
    const run = () => {
      void ensureAvatar();
    };

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: 1800 });
    } else {
      window.setTimeout(run, 400);
    }
  };

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          scheduleLoad();
        }
      },
      { rootMargin: '120px' },
    );
    io.observe(wrap);
  } else {
    scheduleLoad();
  }

  return () => {
    cancelled = true;
    audio.stop();
    avatar?.dispose();
    avatar = null;
    avatarPromise = null;
  };
}

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-flagship-proto]');
  if (!root) return;
  bootFlagshipAvatar(root);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
