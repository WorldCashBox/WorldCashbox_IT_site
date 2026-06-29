import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AssistantAudio } from '@/scripts/assistant/audio';
import {
  findActiveCue,
  probeAudioDuration,
  scaleLipsyncToDuration,
} from '@/scripts/assistant/lipsync';
import {
  ALL_VISEMES,
  MOOD_TARGETS,
  VISEME_MAP,
  type LipSyncData,
  type Mood,
} from '@/scripts/assistant/visemes';

function resolvePublicAsset(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}${normalized}`;
}

const MODEL_URL =
  import.meta.env.PUBLIC_ASSISTANT_MODEL_URL ?? resolvePublicAsset('models/avatar.glb');
const IDLE_URL =
  import.meta.env.PUBLIC_ASSISTANT_IDLE_URL ?? resolvePublicAsset('animations/Idle.fbx');
const AUDIO_JSON_BASE = import.meta.env.PUBLIC_ASSISTANT_AUDIO_URL ?? resolvePublicAsset('audio');

const MORPH_SMOOTHING = 0.35;
const BLINK_INTERVAL_MIN = 2.5;
const BLINK_INTERVAL_MAX = 5.5;
const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;
const ORBIT_TARGET_Y = 1.0;
const ORBIT_SENSITIVITY = 0.004;
const ORBIT_AZIMUTH_LIMIT = 0.55;
const ORBIT_POLAR_LIMIT = 0.22;

export type AvatarState = 'idle' | 'thinking' | 'speaking';

type MorphNode = THREE.Mesh & {
  morphTargetDictionary?: Record<string, number>;
  morphTargetInfluences?: number[];
};

function setMorph(
  node: MorphNode | undefined,
  name: string,
  value: number,
  smooth = true,
): void {
  if (!node?.morphTargetDictionary || !node.morphTargetInfluences) return;
  const index = node.morphTargetDictionary[name];
  if (index === undefined) return;

  node.morphTargetInfluences[index] = smooth
    ? THREE.MathUtils.lerp(node.morphTargetInfluences[index], value, MORPH_SMOOTHING)
    : value;
}

function resetVisemes(head?: MorphNode, teeth?: MorphNode): void {
  for (const viseme of ALL_VISEMES) {
    setMorph(head, viseme, 0);
    setMorph(teeth, viseme, 0);
  }
}

function applyMood(head: MorphNode | undefined, mood: Mood, intensity: number): void {
  const config = MOOD_TARGETS[mood];
  if (!head) return;

  for (const key of ['mouthSmile', 'browInnerUp', 'browDownLeft', 'browDownRight', 'mouthPucker']) {
    setMorph(head, key, 0);
  }

  for (const [target, weight] of Object.entries(config.targets)) {
    setMorph(head, target, weight * intensity);
  }
}

function getSpeechEndTime(activeAudio: HTMLAudioElement, lipsync: LipSyncData | null): number {
  const audioDuration = activeAudio.duration;
  if (Number.isFinite(audioDuration) && audioDuration > 0) {
    return audioDuration;
  }

  const lipsyncDuration = lipsync?.metadata.duration ?? 0;
  return Math.max(lipsyncDuration, activeAudio.currentTime + 0.2);
}

function applySpeakingMouth(
  head: MorphNode | undefined,
  teeth: MorphNode | undefined,
  activeAudio: HTMLAudioElement,
  lipsync: LipSyncData | null,
): void {
  resetVisemes(head, teeth);

  const currentTime = activeAudio.currentTime;
  const speechEndTime = getSpeechEndTime(activeAudio, lipsync);

  if (currentTime >= speechEndTime - 0.05) {
    setMorph(head, 'jawOpen', 0.06);
    return;
  }

  const activeCue = lipsync ? findActiveCue(lipsync, currentTime, speechEndTime) : null;

  if (!activeCue) {
    return;
  }

  const viseme = VISEME_MAP[activeCue.value];
  if (!viseme) {
    return;
  }

  setMorph(head, viseme, 1);
  setMorph(teeth, viseme, 1);
}

export class AssistantAvatar {
  private canvas: HTMLCanvasElement;
  private audio: AssistantAudio;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  private renderer: THREE.WebGLRenderer;
  private root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private head?: MorphNode;
  private teeth?: MorphNode;
  private headBone?: THREE.Object3D;
  private clock = new THREE.Clock();
  private animationId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private state: AvatarState = 'idle';
  private mood: Mood = 'neutral';
  private lipsync: LipSyncData | null = null;
  private lipsyncSource: LipSyncData | null = null;
  private lipsyncDuration = 0;
  private moodIntensity = 0;
  private blinkTimer = 0;
  private nextBlink = BLINK_INTERVAL_MIN;
  private renderSources = new Set<string>();
  private loopRunning = false;
  private lastRenderTime = 0;
  private orbitTarget = new THREE.Vector3(0, ORBIT_TARGET_Y, 0);
  private defaultOrbit = new THREE.Spherical();
  private orbit = new THREE.Spherical();
  private orbitDeltaTheta = 0;
  private orbitDeltaPhi = 0;
  private pointerId: number | null = null;
  private lastPointer = { x: 0, y: 0 };
  private orbitAbort: AbortController | null = null;

  constructor(canvas: HTMLCanvasElement, audio: AssistantAudio) {
    this.canvas = canvas;
    this.audio = audio;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera.position.set(0, 1.05, 1.2);
    this.camera.lookAt(this.orbitTarget);
    this.initOrbitFromCamera();

    this.scene.add(this.root);

    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(2, 4, 3);
    const fill = new THREE.DirectionalLight(0xa78bfa, 0.35);
    fill.position.set(-2, 2, -1);
    this.scene.add(ambient, key, fill);

    const resizeTarget = canvas.parentElement ?? canvas;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(resizeTarget);
    this.bindOrbitControls();
    this.resize();
    void this.loadAvatar();
  }

  setRenderSource(source: string, active: boolean): void {
    if (active) {
      this.renderSources.add(source);
    } else {
      this.renderSources.delete(source);
    }
    this.syncRenderLoop();
  }

  resize(): void {
    this.resizeRenderer();
  }

  setState(state: AvatarState, mood: Mood = 'neutral'): void {
    this.state = state;
    this.mood = mood;
  }

  async prepareSpeech(audioFile: string): Promise<void> {
    const jsonUrl = `${AUDIO_JSON_BASE}/${audioFile}.json`;
    const mp3Url = `${AUDIO_JSON_BASE}/${audioFile}.mp3`;

    try {
      const [response, duration] = await Promise.all([
        fetch(jsonUrl),
        probeAudioDuration(mp3Url),
      ]);

      if (!response.ok) {
        this.lipsync = null;
        this.lipsyncSource = null;
        this.lipsyncDuration = 0;
        return;
      }

      const raw = (await response.json()) as LipSyncData;
      this.lipsyncSource = raw;
      const targetDuration = duration > 0 ? duration : raw.metadata.duration;
      this.lipsync = scaleLipsyncToDuration(raw, targetDuration);
      this.lipsyncDuration = targetDuration;
    } catch {
      this.lipsync = null;
      this.lipsyncSource = null;
      this.lipsyncDuration = 0;
    }
  }

  private syncLipsyncToAudio(activeAudio: HTMLAudioElement): void {
    if (!this.lipsyncSource) return;

    const audioDuration = activeAudio.duration;
    if (!Number.isFinite(audioDuration) || audioDuration <= 0) return;
    if (Math.abs(audioDuration - this.lipsyncDuration) < 0.08) return;

    this.lipsync = scaleLipsyncToDuration(this.lipsyncSource, audioDuration);
    this.lipsyncDuration = audioDuration;
  }

  dispose(): void {
    this.disposed = true;
    this.orbitAbort?.abort();
    this.orbitAbort = null;
    this.stopRenderLoop();
    this.resizeObserver?.disconnect();
    this.mixer?.stopAllAction();
    this.renderer.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
  }

  private resizeRenderer(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private initOrbitFromCamera(): void {
    const offset = new THREE.Vector3().copy(this.camera.position).sub(this.orbitTarget);
    this.defaultOrbit.setFromVector3(offset);
    this.orbit.copy(this.defaultOrbit);
  }

  private applyOrbit(): void {
    const offset = new THREE.Vector3().setFromSpherical(this.orbit);
    this.camera.position.copy(this.orbitTarget).add(offset);
    this.camera.lookAt(this.orbitTarget);
  }

  private bindOrbitControls(): void {
    this.orbitAbort = new AbortController();
    const { signal } = this.orbitAbort;
    const wrap = this.canvas.parentElement;

    const setDragging = (active: boolean) => {
      this.canvas.classList.toggle('is-dragging', active);
      wrap?.classList.toggle('is-dragging', active);
    };

    const releasePointer = () => {
      if (this.pointerId === null) return;
      try {
        this.canvas.releasePointerCapture(this.pointerId);
      } catch {
        // Pointer may already be released.
      }
      this.pointerId = null;
      setDragging(false);
    };

    this.canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        if (!this.renderSources.has('panel') && !this.renderSources.has('hero')) return;
        this.pointerId = event.pointerId;
        this.lastPointer = { x: event.clientX, y: event.clientY };
        this.canvas.setPointerCapture(event.pointerId);
        setDragging(true);
      },
      { signal },
    );

    this.canvas.addEventListener(
      'pointermove',
      (event) => {
        if (this.pointerId !== event.pointerId) return;

        const dx = event.clientX - this.lastPointer.x;
        const dy = event.clientY - this.lastPointer.y;
        this.lastPointer = { x: event.clientX, y: event.clientY };

        this.orbitDeltaTheta = THREE.MathUtils.clamp(
          this.orbitDeltaTheta - dx * ORBIT_SENSITIVITY,
          -ORBIT_AZIMUTH_LIMIT,
          ORBIT_AZIMUTH_LIMIT,
        );
        this.orbitDeltaPhi = THREE.MathUtils.clamp(
          this.orbitDeltaPhi + dy * ORBIT_SENSITIVITY,
          -ORBIT_POLAR_LIMIT,
          ORBIT_POLAR_LIMIT,
        );

        this.orbit.theta = this.defaultOrbit.theta + this.orbitDeltaTheta;
        this.orbit.phi = THREE.MathUtils.clamp(
          this.defaultOrbit.phi + this.orbitDeltaPhi,
          0.12,
          Math.PI - 0.12,
        );
        this.orbit.radius = this.defaultOrbit.radius;
        this.applyOrbit();
      },
      { signal },
    );

    const endDrag = (event: PointerEvent) => {
      if (this.pointerId !== event.pointerId) return;
      releasePointer();
    };

    this.canvas.addEventListener('pointerup', endDrag, { signal });
    this.canvas.addEventListener('pointercancel', endDrag, { signal });
  }

  private syncRenderLoop(): void {
    if (this.disposed) return;

    const shouldRun = this.renderSources.size > 0;
    if (shouldRun && !this.loopRunning) {
      this.loopRunning = true;
      this.lastRenderTime = 0;
      this.clock.getDelta();
      this.animationId = requestAnimationFrame(this.animate);
    } else if (!shouldRun && this.loopRunning) {
      this.stopRenderLoop();
    }
  }

  private stopRenderLoop(): void {
    this.loopRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = 0;
    }
  }

  private async loadAvatar(): Promise<void> {
    const gltfLoader = new GLTFLoader();

    try {
      const gltf = await gltfLoader.loadAsync(MODEL_URL);
      if (this.disposed) return;

      const clone = cloneSkinnedScene(gltf.scene) as THREE.Object3D;
      clone.position.set(0, -2.0, 0);
      clone.scale.setScalar(1.85);
      this.root.add(clone);

      this.head = clone.getObjectByName('Wolf3D_Head') as MorphNode | undefined;
      this.teeth = clone.getObjectByName('Wolf3D_Teeth') as MorphNode | undefined;
      this.headBone = clone.getObjectByName('Head') ?? undefined;

      this.mixer = new THREE.AnimationMixer(clone);
      await this.loadIdleAnimation();
      this.canvas.parentElement?.setAttribute('data-avatar-ready', 'true');
      this.canvas.parentElement?.removeAttribute('data-loading');
      this.canvas.parentElement?.removeAttribute('data-avatar-fallback');
    } catch (error) {
      console.error('Assistant avatar model failed to load', MODEL_URL, error);
      this.canvas.parentElement?.setAttribute('data-avatar-fallback', 'true');
      this.canvas.parentElement?.removeAttribute('data-loading');
    }
  }

  private async loadIdleAnimation(): Promise<void> {
    if (!this.mixer) return;

    try {
      const fbx = await new FBXLoader().loadAsync(IDLE_URL);
      if (this.disposed || !fbx.animations[0]) return;

      const clip = fbx.animations[0];
      clip.name = 'Idle';
      const action = this.mixer.clipAction(clip);
      action.reset().fadeIn(0.5).play();
    } catch {
      // Idle animation is optional.
    }
  }

  private animate = (timestamp: number): void => {
    if (!this.loopRunning || this.disposed) return;
    this.animationId = requestAnimationFrame(this.animate);

    if (this.renderSources.size === 0) {
      this.stopRenderLoop();
      return;
    }

    if (this.lastRenderTime > 0 && timestamp - this.lastRenderTime < FRAME_INTERVAL_MS) {
      return;
    }
    this.lastRenderTime = timestamp;

    const delta = Math.min(this.clock.getDelta(), 0.05);

    if (this.mixer) this.mixer.update(delta);

    const activeAudio = this.audio.getActiveAudio();
    const audioActive = Boolean(
      activeAudio && !activeAudio.paused && !activeAudio.ended,
    );

    if (this.state === 'thinking') {
      this.moodIntensity = THREE.MathUtils.lerp(this.moodIntensity, 1, 0.08);
      applyMood(this.head, 'thinking', this.moodIntensity);
      resetVisemes(this.head, this.teeth);
    } else if (audioActive) {
      this.syncLipsyncToAudio(activeAudio!);
      this.moodIntensity = THREE.MathUtils.lerp(this.moodIntensity, 0.35, 0.05);
      applyMood(this.head, this.mood, 1 - this.moodIntensity * 0.5);
      applySpeakingMouth(this.head, this.teeth, activeAudio!, this.lipsync);
    } else {
      this.moodIntensity = THREE.MathUtils.lerp(this.moodIntensity, 0, 0.1);
      resetVisemes(this.head, this.teeth);
      applyMood(this.head, 'neutral', 1 - this.moodIntensity);
      this.animateBlink(delta);
    }

    if (this.headBone) {
      const targetY = audioActive ? 0.08 : 0;
      this.headBone.rotation.y = THREE.MathUtils.lerp(this.headBone.rotation.y, targetY, 0.02);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private animateBlink(delta: number): void {
    if (!this.head) return;

    this.blinkTimer += delta;
    if (this.blinkTimer < this.nextBlink) return;

    const blinkAmount = Math.min(1, (this.blinkTimer - this.nextBlink) * 12);
    const blink = blinkAmount < 0.15 ? blinkAmount / 0.15 : 1 - (blinkAmount - 0.15) / 0.1;

    if (blink > 0) {
      setMorph(this.head, 'eyeBlinkLeft', Math.max(0, blink), false);
      setMorph(this.head, 'eyeBlinkRight', Math.max(0, blink), false);
    }

    if (this.blinkTimer >= this.nextBlink + 0.25) {
      this.blinkTimer = 0;
      this.nextBlink = BLINK_INTERVAL_MIN + Math.random() * (BLINK_INTERVAL_MAX - BLINK_INTERVAL_MIN);
      setMorph(this.head, 'eyeBlinkLeft', 0, false);
      setMorph(this.head, 'eyeBlinkRight', 0, false);
    }
  }
}
