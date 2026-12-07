import './style.css';
import { Experience } from './scene/Experience.js';
import { HandController } from './interaction/HandController.js';
import { Controls } from './ui/Controls.js';
import { setupMobileLandscape } from './ui/MobileLandscape.js';
import { PhotoStore } from './storage/PhotoStore.js';
import { readTreeShare, treeShareUrl } from './storage/TreeShare.js';
import { SoundEngine } from './audio/SoundEngine.js';

const canvas = document.getElementById('scene');
const errorOverlay = document.getElementById('webgl-error');
const errorTitle = document.getElementById('webgl-error-title');
const errorText = document.getElementById('webgl-error-text');
const sharedId = new URL(location.href).searchParams.get('s');
let sharedTree;

function showFatalError(msg) {
  errorText.textContent = msg;
  errorOverlay.classList.remove('hidden');
  if (sharedId === null) return;

  const fallback = document.getElementById('share-fallback');
  fallback.classList.remove('hidden');
  const makeTree = document.createElement('a');
  makeTree.href = treeShareUrl();
  makeTree.className = 'tool-btn';
  makeTree.textContent = '制作我的生日蛋糕';
  errorTitle.textContent = sharedTree?.greeting || '无法打开生日蛋糕分享';
  fallback.replaceChildren();
  if (sharedTree) {
    const blessing = document.createElement('p');
    blessing.textContent = [sharedTree.blessing?.to, ...(sharedTree.blessing?.lines || [])].filter(Boolean).join('\n');
    const grid = document.createElement('div');
    grid.className = 'photo-grid';
    for (const photo of sharedTree.photos) {
      const original = document.createElement('a');
      original.className = 'photo-thumb-card';
      original.href = photo.url;
      const img = document.createElement('img');
      img.src = photo.url;
      img.alt = '查看分享照片';
      img.loading = 'lazy';
      original.append(img);
      grid.append(original);
    }
    fallback.append(blessing, grid);
  }
  fallback.append(makeTree);
}

async function start() {
  if (sharedId !== null) {
    errorTitle.textContent = '正在打开生日蛋糕分享';
    errorText.textContent = '正在读取照片和祝福…';
    errorOverlay.classList.remove('hidden');
    sharedTree = await readTreeShare(sharedId);
    errorOverlay.classList.add('hidden');
  }
  let controls = null;
  let landscape;
  let experience = null;
  const syncPlayback = () => landscape?.setPlaying(
    !experience?.introCompleted || Boolean(controls?.openingPlaying) || experience?.photoFireworks?.playing
  );
  const sound = new SoundEngine();

  // 等待蛋糕粒子首帧开始渲染后再起播音乐；同时在 iOS / 移动端监听 touchend 等手势解锁
  let particlesReady = false;
  let gestureUnlockedPending = false;
  const unlockEvents = ['touchend', 'click', 'pointerup', 'pointerdown', 'touchstart', 'keydown'];
  const cleanupUnlockListeners = () => {
    for (const evt of unlockEvents) {
      window.removeEventListener(evt, tryUnlockAudio, { capture: true });
    }
  };
  const unlockMusic = ({ fromGesture = false } = {}) => {
    if (!sound.enabled) return Promise.resolve(false);
    if (sound.isPlaying) {
      cleanupUnlockListeners();
      return Promise.resolve(true);
    }
    return sound.unlock({ fromGesture }).then((ok) => {
      if (ok) cleanupUnlockListeners();
      return ok;
    });
  };
  const tryUnlockAudio = (e) => {
    if (e.target?.closest?.('#btn-sound, #btn-music-next')) return;
    if (!particlesReady) {
      gestureUnlockedPending = true;
      return;
    }
    unlockMusic({ fromGesture: true });
  };
  for (const evt of unlockEvents) {
    window.addEventListener(evt, tryUnlockAudio, { capture: true, passive: true });
  }
  document.addEventListener('WeixinJSBridgeReady', () => {
    if (!particlesReady) gestureUnlockedPending = true;
    else unlockMusic({ fromGesture: true });
  }, { once: true });
  document.addEventListener('visibilitychange', () => sound.setPageHidden(document.hidden));

  const photoStore = sharedTree ? null : new PhotoStore();

  experience = new Experience(canvas, {
    onStatus: (info) => controls?.updateStatus(info),
    onError: (msg) => showFatalError(msg),
    onSpark: (_point, ndcX = 0) => sound.playSpark(ndcX * 0.65),
    onFirstFrame: () => {
      particlesReady = true;
      unlockMusic({ fromGesture: gestureUnlockedPending }).then((ok) => {
        if (!ok && sound.enabled && !sound.isPlaying) {
          controls?.showAutoplayPrompt();
        }
      });
    },
    onFireworkSound: (type, detail) => sound.playFireworkEvent(type, detail),
    onIntroStart: () => {
      document.body.classList.add('intro-pending');
      controls?.cancelIntroPoetry();
      syncPlayback();
    },
    onIntroReveal: () => document.body.classList.remove('intro-pending'),
    onIntroComplete: () => {
      controls?.playIntroPoetry();
      syncPlayback();
      handController.schedulePreload();
    },
    onFocusChange: (photoId) => {
      controls?.syncModeUI();
      if (photoId) sound.playSfx('flip');
    },
    onReticleUpdate: (st) => controls?.updateReticle(st),
    onCanvasTap: () => landscape?.toggleControls(),
    onPhotoFireworksChange: (playing, failed) => {
      controls?.syncPhotoFireworksUI(playing, failed);
      syncPlayback();
    },
    playFireworksWithoutPhotos: (complete) => controls.playFireworksWithoutPhotos(complete),
  });

  const handController = new HandController({
    video: document.getElementById('webcam-video'),
    previewCanvas: document.getElementById('webcam-canvas'),
    onStateChange: (st) => controls?.handleCamState(st),
    onGestureLabel: (text, active) => controls?.handleGestureLabel(text, active),
    onFireworksGesture: () => controls?.startFireworks(),
    onModeCommand: (mode) => {
      if (experience.photoFireworks.playing) return;
      if (mode === 'SCATTER' && experience.mode === 'FOCUS') return;
      if (experience.mode !== mode) {
        experience.setMode(mode);
        controls?.syncModeUI();
        sound.playSfx(mode === 'SCATTER' ? 'explode' : 'gather');
      }
    },
    hasPhotos: () =>
      experience.photoWall.hasVisiblePhotos() &&
      (experience.mode === 'SCATTER' || experience.mode === 'FOCUS'),
    onPinchGrab: (ndcX, ndcY) => {
      experience.grabNearestPhoto(ndcX, ndcY, true);
    },
    onPinchRelease: () => experience.releasePinchedPhoto(),
    onPinchSpark: (ndcX, ndcY) => {
      experience.triggerSparkAtNDC(ndcX, ndcY);
    },
    onFrame: (handState, dt) => {
      experience.applyHandInput(handState, dt);
    },
  });

  controls = new Controls({
    experience,
    handController,
    photoStore,
    sharedTree,
    sound,
    onOpeningPlaybackChange: syncPlayback,
  });

  landscape = setupMobileLandscape(
    document.getElementById('btn-landscape'),
    document.getElementById('btn-toolbar-landscape'),
    experience.mobile,
    () => controls.setToolbarHidden(true)
  );
  syncPlayback();
  controls.updateStatus({
    count: experience.treeParticles.particleCount,
    mode: experience.mode,
    theme: experience.targetTheme.name,
  });
}

start().catch((err) => {
  console.error(err);
  showFatalError(err?.message || '初始化 WebGL 渲染环境失败，请检查浏览器硬件加速设置。');
});
