import './style.css';
import { GameAudio } from './game/audio';
import { Chapter1 } from './game/chapter1';
import { ExplorerInput } from './game/explorer';
import { Hud } from './game/hud';
import { composePostcard, downloadPostcard, unlockedQuotes } from './game/postcard';
import { SaharaScene } from './game/sahara';
import { PlanetScene } from './game/scene';
import { Sketchbook } from './game/sketchbook';
import { GameState } from './game/state';
import { pickLine, ROSE_LINES, WHISPERS } from './game/story';
import { StudyScene } from './game/study';
import type { DestinationId } from './game/types';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('找不到应用根节点');

const stage = document.createElement('div');
stage.id = 'stage';
app.appendChild(stage);

const state = new GameState();
const audio = new GameAudio();
audio.setMuted(state.save.muted);
audio.setSpeechEnabled(state.save.speechEnabled);
const scene = new PlanetScene(stage);
const sahara = new SaharaScene(stage);
const study = new StudyScene(stage);
const sketch = new Sketchbook(app);
const input = new ExplorerInput(app);

type View = 'chapter1' | 'chapter2' | 'b612';

function startingView(): View {
  if (state.save.chapter2Complete) return 'b612';
  if (state.save.chapter1Complete) return 'chapter2';
  return 'chapter1';
}

let view: View = startingView();
let pendingPostcard: HTMLCanvasElement | null = null;
let saveTimer = 0;
let offlineShown = false;
let roseLineIndex = 0;

const hud = new Hud(app, {
  onUpgrade: () => {
    audio.unlock();
    const result = state.upgradeRose();
    if (result.ok) {
      audio.upgrade();
      const line = pickLine(ROSE_LINES.upgrade, roseLineIndex++);
      hud.whisper(line);
      audio.speak(line, 'rose');
      persist();
    } else {
      hud.toast(result.message);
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
    if (!state.save.muted) {
      audio.setAmbient(view === 'chapter2' ? 'desert' : 'stars');
    }
    persist();
  },
  onToggleSpeech: () => {
    state.save.speechEnabled = !state.save.speechEnabled;
    audio.setSpeechEnabled(state.save.speechEnabled);
    hud.toast(state.save.speechEnabled ? '语音朗读已打开。故事会轻轻读给你听。' : '语音朗读已关闭。');
    if (state.save.speechEnabled) {
      audio.unlock();
      audio.speak('语音朗读已打开。故事会轻轻读给你听。', 'narrator');
    }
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
  onReplayChapter: () => showChapter1(true),
  onGoChapter: () => showChapter1(false),
  onGoChapter2: () => showChapter2(false),
  onGoHome: () => showHome(),
});

const chapter = new Chapter1(
  app,
  state,
  study,
  sahara,
  sketch,
  audio,
  () => showChapter2(false),
  () => showHome(),
);

scene.onSunset = () => {
  if (view !== 'b612') return;
  const result = state.noteSunset();
  audio.chime();
  const line = pickLine(WHISPERS.sunset, state.save.sunsets);
  hud.whisper(line, 3800);
  audio.speak(line, 'narrator');
  hud.toast(`你看见了一次日落 · 第 ${state.save.sunsets} 次`);
  if (result.milestone) hud.showMilestone();
  persist();
};

function bindCanvas(canvas: HTMLCanvasElement): void {
  canvas.addEventListener('pointerdown', () => audio.unlock());
}

bindCanvas(scene.canvas);
bindCanvas(sahara.canvas);
bindCanvas(study.canvas);

function hideWorlds(): void {
  chapter.hide();
  scene.setActive(false);
  sahara.setActive(false);
  study.setActive(false);
  input.setEnabled(false);
  hud.setPrompt(null);
  hud.closeModal();
}

function showChapter1(replay: boolean): void {
  view = 'chapter1';
  hideWorlds();
  study.setActive(true);
  hud.setView('chapter1', state.save.chapter2Complete);
  audio.setAmbient('stars');
  input.attach(study.canvas);
  input.setEnabled(true);
  chapter.start('chapter1', replay);
}

function showChapter2(replay: boolean): void {
  view = 'chapter2';
  hideWorlds();
  sahara.setActive(true);
  hud.setView('chapter2', state.save.chapter2Complete);
  audio.setAmbient('desert');
  input.attach(sahara.canvas);
  input.setEnabled(true);
  chapter.start('chapter2', replay);
}

function showHome(): void {
  view = 'b612';
  hideWorlds();
  scene.setActive(true);
  hud.setView('b612', state.save.chapter2Complete);
  audio.setAmbient('stars');
  input.attach(scene.canvas);
  input.setEnabled(true);
  hud.setObjective('在星球上走走。靠近玫瑰、火山、幼苗或椅子，就可以轻轻互动。');
  if (state.offline && !offlineShown) {
    hud.showOffline(state);
    offlineShown = true;
  } else if (!state.save.homeGuideDone) {
    state.save.homeGuideDone = true;
    state.save.onboardingDone = true;
    persist();
  }
}

if (view === 'chapter1') showChapter1(false);
else if (view === 'chapter2') showChapter2(false);
else showHome();
hud.render(state);

function interactNearest(): void {
  if (view === 'chapter1') {
    const near = study.nearest();
    if (near) chapter.interact(near.id);
    return;
  }
  if (view === 'chapter2') {
    const near = sahara.nearest();
    if (near) chapter.interact(near.id);
    return;
  }
  const near = scene.nearest();
  if (!near) return;
  if (near.id === 'rose') {
    handleRose();
    return;
  }
  if (near.id.startsWith('baobab:')) {
    handlePickKind('baobab', near.id.slice(7));
    return;
  }
  if (near.id.startsWith('volcano:')) {
    handlePickKind('volcano', near.id.slice(8));
    return;
  }
  if (near.id === 'sheepbox') {
    handlePickKind('sheepbox', 'sheepbox');
    return;
  }
  if (near.id === 'chair') {
    scene.moveChair();
    const line = '我把椅子挪了几步。日落又慢慢来了，像是专门等我坐下。';
    hud.whisper(line);
    audio.speak(line, 'narrator');
  }
}

function handleRose(): void {
  if (!scene.roseWasWatered()) {
    scene.markRoseWatered();
    handlePickKind('rose', 'rose');
    return;
  }
  if (!scene.roseHasDome()) {
    scene.placeDome();
    const line = '玻璃罩轻轻落下。玫瑰说，风大的时候，她也想被好好护着。';
    hud.whisper(line, 3600);
    audio.speak(line, 'rose');
    return;
  }
  const line = pickLine(ROSE_LINES.proud, roseLineIndex++);
  hud.whisper(line);
  audio.speak(line, 'rose');
}

function handlePickKind(kind: 'rose' | 'baobab' | 'volcano' | 'sheepbox' | 'prince', id: string): void {
  handlePickHit({ kind, id });
}

function handlePick(x: number, y: number): void {
  const hit = scene.pick(x, y);
  if (!hit) return;
  handlePickHit(hit);
}

function handlePickHit(hit: { kind: string; id: string }): void {
  const x = window.innerWidth / 2;
  const y = window.innerHeight / 2;
  if (hit.kind === 'rose') {
    const result = state.waterRose();
    if (result.ok) {
      scene.pulseRose();
      audio.chime();
      hud.floatStarlight(result.starlightDelta ?? 0, x, y);
      const pool = Math.random() < 0.35 ? ROSE_LINES.breeze : Math.random() < 0.5 ? ROSE_LINES.water : ROSE_LINES.thorns;
      const line = pickLine(pool, roseLineIndex++);
      hud.whisper(line, 3600);
      audio.speak(line, 'rose');
      persist();
    } else {
      const line = pickLine(ROSE_LINES.proud, roseLineIndex++);
      hud.whisper(line);
      audio.speak(line, 'rose');
    }
    return;
  }
  if (hit.kind === 'baobab') {
    const result = state.uprootBaobab(hit.id);
    if (result.ok) {
      scene.popBaobab(hit.id);
      audio.pop();
      hud.floatStarlight(result.starlightDelta ?? 0, x, y);
      const line = pickLine(WHISPERS.baobab, Date.now());
      hud.whisper(line);
      audio.speak(line, 'narrator');
      persist();
    } else {
      hud.toast(result.message);
    }
    return;
  }
  if (hit.kind === 'volcano') {
    const result = state.cleanVolcano(hit.id);
    if (result.ok) {
      scene.burstVolcano(hit.id);
      audio.whoosh();
      const line = pickLine(WHISPERS.volcano, Date.now());
      hud.whisper(line);
      audio.speak(line, 'narrator');
      persist();
    } else {
      hud.toast(result.message);
    }
    return;
  }
  if (hit.kind === 'prince') {
    const line = state.traveling ? '小王子正跟着候鸟远行。' : pickLine(WHISPERS.princeWalk, Date.now());
    hud.whisper(line);
    audio.speak(line, 'narrator');
  }
  if (hit.kind === 'sheepbox') {
    const line = pickLine(WHISPERS.sheepBox, Date.now());
    hud.whisper(line);
    audio.speak(line, 'narrator');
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
  const busy = view === 'b612' ? sketch.isOpen() : chapter.isBusy();
  study.setPaused(busy);
  sahara.setPaused(busy);
  scene.setPaused(busy);
  input.setEnabled(!busy);

  const click = input.consumeClick();
  if (click && !busy) {
    if (view === 'chapter1') {
      if (study.nearest()) interactNearest();
      else study.clickWorld(click.x, click.y);
    } else if (view === 'chapter2') {
      if (sahara.nearest()) interactNearest();
      else sahara.clickWorld(click.x, click.y);
    } else if (scene.nearest()) {
      interactNearest();
    } else {
      const hit = scene.pick(click.x, click.y);
      if (hit && hit.kind !== 'prince') handlePick(click.x, click.y);
      else scene.clickWorld(click.x, click.y);
    }
  }
  if (!busy && input.consumeInteract()) interactNearest();

  if (view === 'b612') {
    const tick = state.tick();
    if (tick.events.includes('baobab')) {
      const line = '猴面包树幼苗探出了头。很小的坏种子，也要趁早拔掉。';
      hud.whisper(line);
      audio.speak(line, 'narrator');
    }
    for (const event of tick.events) {
      if (event !== 'baobab') hud.toast(event);
    }
    scene.sync(state, dt, now / 1000);
    scene.updateExplore(dt, now / 1000, input, state.traveling);
    scene.render();
    const near = scene.nearest();
    hud.setPrompt(near?.label ?? null, () => interactNearest());
  } else if (view === 'chapter1') {
    chapter.update(dt);
    study.updateExplore(dt, now / 1000, input);
    study.update(dt, now / 1000);
    study.render();
    hud.setObjective(chapter.objective());
    const near = study.nearest();
    hud.setPrompt(near?.label ?? null, () => interactNearest());
  } else {
    chapter.update(dt);
    sahara.updateExplore(dt, now / 1000, input);
    sahara.update(dt, now / 1000);
    sahara.render();
    hud.setObjective(chapter.objective());
    const near = sahara.nearest();
    hud.setPrompt(near?.label ?? null, () => interactNearest());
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
    __b612?: {
      state: GameState;
      scene: PlanetScene;
      sahara: SaharaScene;
      study: StudyScene;
      chapter: Chapter1;
      audio: GameAudio;
      input: ExplorerInput;
      interactNearest: () => void;
    };
  }
}

window.__b612 = { state, scene, sahara, study, chapter, audio, input, interactNearest };
