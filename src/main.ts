import './style.css';
import { GameAudio } from './game/audio';
import { Chapter1 } from './game/chapter1';
import { Hud } from './game/hud';
import { composePostcard, downloadPostcard, unlockedQuotes } from './game/postcard';
import { SaharaScene } from './game/sahara';
import { PlanetScene } from './game/scene';
import { Sketchbook } from './game/sketchbook';
import { GameState } from './game/state';
import type { DestinationId } from './game/types';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('找不到应用根节点');

const stage = document.createElement('div');
stage.id = 'stage';
app.appendChild(stage);

const state = new GameState();
const audio = new GameAudio();
audio.setMuted(state.save.muted);
const scene = new PlanetScene(stage);
const sahara = new SaharaScene(stage);
const sketch = new Sketchbook(app);

let view: 'chapter1' | 'b612' = state.save.chapter1Complete ? 'b612' : 'chapter1';
let pendingPostcard: HTMLCanvasElement | null = null;
let saveTimer = 0;
let pointerDown: { x: number; y: number } | null = null;
let offlineShown = false;

const hud = new Hud(app, {
  onUpgrade: () => {
    audio.unlock();
    const result = state.upgradeRose();
    hud.toast(result.message);
    if (result.ok) {
      audio.upgrade();
      persist();
    }
  },
  onTravel: (id: DestinationId) => {
    audio.unlock();
    const result = state.startTravel(id);
    hud.toast(result.message);
    if (result.ok) {
      hud.closeModal();
      persist();
    }
  },
  onMute: () => {
    state.save.muted = !state.save.muted;
    audio.setMuted(state.save.muted);
    persist();
  },
  onOpenTravel: () => hud.showTravel(state),
  onOpenAlbum: () => hud.showAlbum(state),
  onOpenBoosts: () => hud.showBoosts(state),
  onSnapshot: () => takePostcard(),
  onDismissHint: () => {
    state.save.onboardingDone = true;
    persist();
  },
  onClaimOffline: (double) => {
    const before = state.save.starlight;
    const result = state.claimOffline(double);
    hud.toast(result.message);
    if (result.ok) {
      hud.closeModal();
      if (double) {
        hud.floatStarlight(state.save.starlight - before, window.innerWidth / 2, window.innerHeight / 2);
      }
      persist();
    }
  },
  onBoost: (kind) => {
    audio.unlock();
    const result =
      kind === 'sunset' ? state.useSunsetBoost() : kind === 'travel' ? state.useInstantTravel() : state.useCleanPlanet();
    hud.toast(result.message);
    if (result.ok) {
      if (kind === 'clean') audio.pop();
      if (kind === 'travel') audio.chime();
      hud.closeModal();
      persist();
    }
  },
  onDownloadPostcard: () => {
    if (pendingPostcard) downloadPostcard(pendingPostcard, state.save.sunsets);
  },
  onCloseModal: () => hud.closeModal(),
  onOpenBook: () => chapter.showBookOnly(),
  onReplayChapter: () => showChapter(true),
  onGoChapter: () => showChapter(false),
  onGoHome: () => {
    if (!state.save.chapter1Complete) {
      hud.toast('先把第 1 章做完：画画、遇见小王子、点亮木盒，然后才能回家。');
      return;
    }
    showHome();
  },
});

const chapter = new Chapter1(app, state, sahara, sketch, audio, () => showHome());

scene.onSunset = () => {
  if (view !== 'b612') return;
  const result = state.noteSunset();
  audio.chime();
  hud.toast(`你看见了一次日落 · 第 ${state.save.sunsets} 次`);
  if (result.milestone) hud.showMilestone();
  persist();
};

function bindCanvas(canvas: HTMLCanvasElement): void {
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = { x: event.clientX, y: event.clientY };
    audio.unlock();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    pointerDown = null;
    if (Math.hypot(dx, dy) > 8) return;
    if (view === 'chapter1') chapter.handleCanvasClick(event.clientX, event.clientY);
    else handlePick(event.clientX, event.clientY);
  });
}

bindCanvas(scene.canvas);
bindCanvas(sahara.canvas);

function showChapter(replay: boolean): void {
  view = 'chapter1';
  scene.setActive(false);
  sahara.setActive(true);
  hud.setView('chapter1', state.save.chapter1Complete);
  hud.closeModal();
  chapter.start(replay);
}

function showHome(): void {
  view = 'b612';
  chapter.hide();
  sahara.setActive(false);
  scene.setActive(true);
  hud.setView('b612', state.save.chapter1Complete);
  if (state.offline && !offlineShown) {
    hud.showOffline(state);
    offlineShown = true;
  } else if (!state.save.homeGuideDone) {
    hud.showHomeGuide(() => {
      state.save.homeGuideDone = true;
      state.save.onboardingDone = true;
      hud.closeModal();
      hud.toast('点玻璃罩里的玫瑰，就可以浇水。');
      persist();
    });
  }
}

if (view === 'chapter1') showChapter(false);
else showHome();
hud.render(state);

function handlePick(x: number, y: number): void {
  const hit = scene.pick(x, y);
  if (!hit) return;
  if (hit.kind === 'rose') {
    const result = state.waterRose();
    hud.toast(result.message);
    if (result.ok) {
      scene.pulseRose();
      audio.chime();
      hud.floatStarlight(result.starlightDelta ?? 0, x, y);
      persist();
    }
    return;
  }
  if (hit.kind === 'baobab') {
    const result = state.uprootBaobab(hit.id);
    hud.toast(result.message);
    if (result.ok) {
      scene.popBaobab(hit.id);
      audio.pop();
      hud.floatStarlight(result.starlightDelta ?? 0, x, y);
      persist();
    }
    return;
  }
  if (hit.kind === 'volcano') {
    const result = state.cleanVolcano(hit.id);
    hud.toast(result.message);
    if (result.ok) {
      scene.burstVolcano(hit.id);
      audio.whoosh();
      persist();
    }
    return;
  }
  if (hit.kind === 'prince') {
    hud.toast(state.traveling ? '小王子正跟着候鸟远行。' : '小王子正在星球上慢慢散步。');
  }
  if (hit.kind === 'sheepbox') {
    hud.toast('盒子里的小羊还在轻轻呼吸，星光一闪一闪。');
  }
}

function takePostcard(): void {
  const quotes = unlockedQuotes(state.save);
  const quote = quotes[state.save.sunsets % quotes.length];
  const frame = scene.captureFrame();
  pendingPostcard = composePostcard(frame, state.save.sunsets, quote);
  hud.showPostcard(pendingPostcard.toDataURL('image/png'), quote);
}

function persist(): void {
  state.persist();
}

function loop(now: number): void {
  const dt = scene.getDelta();
  if (view === 'b612') {
    const tick = state.tick();
    if (tick.events.includes('baobab')) hud.toast('猴面包树幼苗探出了头，记得及时拔掉。');
    for (const event of tick.events) {
      if (event !== 'baobab') hud.toast(event);
    }
    scene.sync(state, dt, now / 1000);
    scene.render();
  } else {
    sahara.update(dt, now / 1000);
    sahara.render();
  }
  hud.render(state);
  saveTimer += dt;
  if (saveTimer > 4) {
    persist();
    saveTimer = 0;
  }
  requestAnimationFrame(loop);
}

window.addEventListener('beforeunload', persist);
requestAnimationFrame(loop);

declare global {
  interface Window {
    __b612?: { state: GameState; scene: PlanetScene; sahara: SaharaScene };
  }
}

window.__b612 = { state, scene, sahara };
