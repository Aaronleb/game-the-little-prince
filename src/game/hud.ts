import { DESTINATIONS, POSTCARDS, ROSE_WATER_COOLDOWN_MS, upgradeCost } from './constants';
import { formatDuration, formatStarlight } from './math';
import type { GameState } from './state';
import type { DestinationId } from './types';

export interface HudHandlers {
  onUpgrade: () => void;
  onTravel: (id: DestinationId) => void;
  onMute: () => void;
  onToggleSpeech: () => void;
  onOpenTravel: () => void;
  onOpenAlbum: () => void;
  onOpenBoosts: () => void;
  onSnapshot: () => void;
  onDismissHint: () => void;
  onClaimOffline: (double: boolean) => void;
  onBoost: (kind: 'sunset' | 'travel' | 'clean') => void;
  onDownloadPostcard: () => void;
  onCloseModal: () => void;
  onOpenBook: () => void;
  onReplayChapter: () => void;
  onGoChapter: () => void;
  onGoChapter2: () => void;
  onGoHome: () => void;
}

export class Hud {
  readonly root: HTMLElement;
  private starlightEl: HTMLElement;
  private rateEl: HTMLElement;
  private sunsetEl: HTMLElement;
  private roseEl: HTMLElement;
  private toastEl: HTMLElement;
  private whisperEl: HTMLElement;
  private hintEl: HTMLElement;
  private promptEl: HTMLButtonElement;
  private modalEl: HTMLElement;
  private promptHandler: (() => void) | null = null;
  private floatersEl: HTMLElement;
  private muteBtn: HTMLButtonElement;
  private speechBtn: HTMLButtonElement;
  private toastTimer = 0;
  private whisperTimer = 0;
  private objectiveTimer = 0;
  private objectiveText = '';

  constructor(app: HTMLElement, handlers: HudHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'hud storybook-hud';
    this.root.innerHTML = `
      <div class="topbar">
        <div class="brand parchment compact-brand">
          <div class="row switcher">
            <button id="go-chapter" type="button">童年书房</button>
            <button id="go-chapter2" type="button">撒哈拉</button>
            <button id="go-home" type="button">B612</button>
          </div>
        </div>
        <div class="top-actions">
          <div class="stat parchment compact home-stat">
            <span>星光</span>
            <strong id="starlight">0</strong>
            <span id="rate">每秒 0</span>
          </div>
          <div class="stat parchment compact home-stat">
            <span>日落</span>
            <strong id="sunsets">0</strong>
            <span>慢慢看</span>
          </div>
          <button class="icon-btn" id="open-book" type="button">故事绘本</button>
          <button class="icon-btn home-only" id="open-travel" type="button">远行</button>
          <button class="icon-btn" id="mute" type="button">声音开</button>
          <button class="icon-btn" id="speech" type="button">语音朗读关</button>
        </div>
      </div>
      <div class="mid hidden">
        <div class="side">
          <div class="panel parchment soft-panel">
            <h2 id="rose-title">玫瑰</h2>
            <p id="rose-copy">她有一点点骄傲，也有一点点怕风。</p>
            <div class="row">
              <button id="upgrade" type="button">升级玫瑰</button>
            </div>
          </div>
        </div>
        <div class="side">
          <div class="panel parchment soft-panel">
            <h2>星球手记</h2>
            <p>照料玫瑰，拔幼苗，清火山，看日落。</p>
            <div class="row">
              <button id="open-album" type="button">明信片图鉴</button>
              <button id="replay-chapter" type="button">重温第 1 章</button>
              <button id="replay-chapter2" type="button">重温第 2 章</button>
            </div>
          </div>
        </div>
      </div>
      <div class="dock hidden">
        <button id="snapshot" type="button">拍一张日落明信片</button>
        <button id="boosts" type="button">星光助力</button>
      </div>
      <div class="hint parchment" id="hint">WASD 行走 · 拖动转镜头 · 靠近发亮处按 E</div>
      <button class="prompt hidden" id="prompt" type="button">[E / 点击] 互动</button>
      <div class="whisper hidden" id="whisper"></div>
      <div class="toast hidden" id="toast"></div>
      <div class="floaters" id="floaters"></div>
      <div class="modal hidden" id="modal"></div>
    `;
    app.appendChild(this.root);

    this.starlightEl = this.root.querySelector('#starlight')!;
    this.rateEl = this.root.querySelector('#rate')!;
    this.sunsetEl = this.root.querySelector('#sunsets')!;
    this.roseEl = this.root.querySelector('#rose-title')!;
    this.toastEl = this.root.querySelector('#toast')!;
    this.whisperEl = this.root.querySelector('#whisper')!;
    this.hintEl = this.root.querySelector('#hint')!;
    this.promptEl = this.root.querySelector('#prompt')!;
    this.modalEl = this.root.querySelector('#modal')!;
    this.floatersEl = this.root.querySelector('#floaters')!;
    this.muteBtn = this.root.querySelector('#mute')!;
    this.speechBtn = this.root.querySelector('#speech')!;

    this.root.querySelector('#upgrade')!.addEventListener('click', handlers.onUpgrade);
    this.root.querySelector('#open-travel')!.addEventListener('click', handlers.onOpenTravel);
    this.root.querySelector('#open-album')!.addEventListener('click', handlers.onOpenAlbum);
    this.root.querySelector('#boosts')!.addEventListener('click', handlers.onOpenBoosts);
    this.root.querySelector('#snapshot')!.addEventListener('click', handlers.onSnapshot);
    this.promptEl.addEventListener('click', () => this.promptHandler?.());
    this.muteBtn.addEventListener('click', handlers.onMute);
    this.speechBtn.addEventListener('click', handlers.onToggleSpeech);
    this.root.querySelector('#open-book')!.addEventListener('click', handlers.onOpenBook);
    this.root.querySelector('#replay-chapter')!.addEventListener('click', handlers.onReplayChapter);
    this.root.querySelector('#replay-chapter2')!.addEventListener('click', handlers.onGoChapter2);
    this.root.querySelector('#go-chapter')!.addEventListener('click', handlers.onGoChapter);
    this.root.querySelector('#go-chapter2')!.addEventListener('click', handlers.onGoChapter2);
    this.root.querySelector('#go-home')!.addEventListener('click', handlers.onGoHome);
    this.hintEl.addEventListener('click', handlers.onDismissHint);
    this.modalEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.dataset.close === '1' || target === this.modalEl) handlers.onCloseModal();
      const dest = target.dataset.travel as DestinationId | undefined;
      if (dest) handlers.onTravel(dest);
      if (target.dataset.offline) handlers.onClaimOffline(target.dataset.offline === 'double');
      if (target.dataset.boost === 'sunset') handlers.onBoost('sunset');
      if (target.dataset.boost === 'travel') handlers.onBoost('travel');
      if (target.dataset.boost === 'clean') handlers.onBoost('clean');
      if (target.dataset.download === '1') handlers.onDownloadPostcard();
    });
  }

  setView(view: 'chapter1' | 'chapter2' | 'b612', _chapterComplete = false): void {
    this.root.classList.toggle('chapter-mode', view !== 'b612');
    const title = this.root.querySelector('#brand-title');
    const copy = this.root.querySelector('#brand-copy');
    void title;
    void copy;
    this.root.classList.toggle('home-mode', view === 'b612');
  }

  setObjective(text: string, fade = false): void {
    if (this.objectiveText === text && (!fade || this.hintEl.classList.contains('fading') || this.hintEl.classList.contains('hidden'))) {
      return;
    }
    this.objectiveText = text;
    window.clearTimeout(this.objectiveTimer);
    this.hintEl.classList.remove('fading');
    if (!text) {
      this.hintEl.classList.add('hidden');
      return;
    }
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('hidden');
    this.hintEl.style.opacity = '';
    if (fade) {
      this.objectiveTimer = window.setTimeout(() => {
        this.hintEl.classList.add('fading');
        window.setTimeout(() => {
          if (this.objectiveText === text) this.hintEl.classList.add('hidden');
        }, 700);
      }, 3800);
    }
  }

  setPrompt(label: string | null, onClick?: () => void): void {
    this.promptHandler = onClick ?? null;
    if (!label) {
      this.promptEl.classList.add('hidden');
      return;
    }
    this.promptEl.textContent = label;
    this.promptEl.classList.remove('hidden');
  }

  showHomeGuide(onStart: () => void): void {
    this.openModal(`
      <h2>欢迎回家 · B612</h2>
      <p>沙漠的故事告一段落。这里是你要守望的小星球。</p>
      <ol class="how-list">
        <li><strong>转动星球。</strong>拖动画面，陪它看一场日落。</li>
        <li><strong>听玫瑰说话。</strong>点击玻璃罩，给她浇水，听她轻轻开口。</li>
        <li><strong>照料星球。</strong>拔掉猴面包树幼苗，清扫火山。</li>
        <li><strong>慢慢陪伴。</strong>星光会自己生长，不必着急。</li>
      </ol>
      <div class="row"><button data-home-guide="1" type="button">好，我去看看玫瑰</button></div>
    `);
    const button = this.modalEl.querySelector('[data-home-guide]');
    button?.addEventListener('click', onStart);
  }

  render(state: GameState, now = Date.now()): void {
    this.starlightEl.textContent = formatStarlight(state.save.starlight);
    this.rateEl.textContent = `每秒 ${state.lastRate.toFixed(1)}`;
    this.sunsetEl.textContent = `${state.save.sunsets}`;
    const stage = state.rose;
    this.roseEl.textContent = `Lv.${stage.level} ${stage.name}`;
    const roseCopy = this.root.querySelector('#rose-copy')!;
    if (state.save.roseLevel >= 5) {
      roseCopy.textContent = '她已经是宇宙里独一无二的那一朵。';
    } else {
      roseCopy.textContent = `继续照料她，升级需要 ${upgradeCost(state.save.roseLevel)} 星光。`;
    }
    this.muteBtn.textContent = state.save.muted ? '声音关' : '声音开';
    this.speechBtn.textContent = state.save.speechEnabled ? '语音朗读开' : '语音朗读关';
    void state.save.onboardingDone;

    const travelBtn = this.root.querySelector('#open-travel') as HTMLButtonElement;
    if (state.traveling && state.save.travel.destId) {
      const dest = state.destination(state.save.travel.destId);
      travelBtn.textContent = `${dest.name} · ${formatDuration(state.save.travel.endsAt - now)}`;
    } else {
      travelBtn.textContent = '远行';
    }
  }

  toast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('hidden'), 2800);
  }

  whisper(message: string, lasting = 3200): void {
    this.whisperEl.textContent = message;
    this.whisperEl.classList.remove('hidden');
    window.clearTimeout(this.whisperTimer);
    this.whisperTimer = window.setTimeout(() => this.whisperEl.classList.add('hidden'), lasting);
  }

  floatStarlight(amount: number, x: number, y: number): void {
    const node = document.createElement('div');
    node.className = 'floater';
    node.textContent = `+${formatStarlight(amount)} 星光`;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    this.floatersEl.appendChild(node);
    window.setTimeout(() => node.remove(), 1100);
  }

  showOffline(state: GameState): void {
    if (!state.offline) return;
    const minutes = Math.max(1, Math.round(state.offline.seconds / 60));
    this.openModal(`
      <h2>欢迎回到 B612</h2>
      <p>你离开了约 ${minutes} 分钟，玫瑰积攒了 ${formatStarlight(state.offline.earned)} 星光。
      ${state.offline.capped ? `离线收益已按 ${state.offlineHours()} 小时上限结算。` : ''}</p>
      <div class="row">
        <button data-offline="normal" type="button">收下星光</button>
        <button data-offline="double" type="button">离线收益 ×2（今日 ${3 - state.save.daily.offlineDouble}/3）</button>
      </div>
    `);
  }

  showTravel(state: GameState): void {
    const rows = DESTINATIONS.map((dest) => {
      const locked = state.save.roseLevel < dest.unlockLevel;
      const done = state.collectedCount(dest.id) >= 4;
      const collected = state.collectedCount(dest.id);
      const disabled = locked || done || state.traveling;
      return `
        <div class="postcard-item">
          <strong>${dest.name}</strong>
          <p>解锁：玫瑰 Lv.${dest.unlockLevel} · 花费 ${dest.cost} 星光 · ${Math.round(dest.durationMs / 1000)} 秒<br>
          明信片 ${collected}/4 · ${dest.rewardText}</p>
          <button data-travel="${dest.id}" type="button" ${disabled ? 'disabled' : ''}>
            ${done ? '已集齐' : locked ? '尚未解锁' : '出发'}
          </button>
        </div>
      `;
    }).join('');
    this.openModal(`
      <h2>乘候鸟远行</h2>
      <p>每次远行带回一张不重复的明信片。集齐一处风景后，B612 会多一件小小的纪念。</p>
      ${rows}
      <div class="row"><button data-close="1" type="button">关闭</button></div>
    `);
  }

  showAlbum(state: GameState): void {
    const items = POSTCARDS.map((card) => {
      const owned = state.save.postcards.includes(card.id);
      return `
        <div class="postcard-item">
          <strong>${owned ? card.title : '尚未收到的明信片'}</strong>
          <p>${owned ? card.quote : '乘候鸟远行后，这句话会从远方寄来。'}</p>
        </div>
      `;
    }).join('');
    this.openModal(`
      <h2>明信片图鉴 ${state.save.postcards.length}/12</h2>
      ${items}
      <div class="row"><button data-close="1" type="button">关闭</button></div>
    `);
  }

  showBoosts(state: GameState): void {
    this.openModal(`
      <h2>星光助力</h2>
      <p>这些按钮用来体验日后广告助力的节奏，都有每日次数限制。</p>
      <div class="postcard-item">
        <strong>44 次日落加速</strong>
        <p>30 分钟产出 ×2 · 今日剩余 ${2 - state.save.daily.sunsetBoost}/2</p>
        <button data-boost="sunset" type="button">开启加速</button>
      </div>
      <div class="postcard-item">
        <strong>候鸟顺风速达</strong>
        <p>立即完成当前旅行 · 今日剩余 ${3 - state.save.daily.instantTravel}/3</p>
        <button data-boost="travel" type="button">立刻归来</button>
      </div>
      <div class="postcard-item">
        <strong>一键清扫星球</strong>
        <p>拔除幼苗并清扫火山 · 今日剩余 ${2 - state.save.daily.cleanPlanet}/2</p>
        <button data-boost="clean" type="button">清扫</button>
      </div>
      <div class="row"><button data-close="1" type="button">关闭</button></div>
    `);
  }

  showPostcard(dataUrl: string, quote: string): void {
    this.openModal(`
      <h2>日落明信片</h2>
      <p>${quote}</p>
      <img alt="日落明信片预览" src="${dataUrl}" />
      <div class="row">
        <button data-download="1" type="button">保存 PNG</button>
        <button data-close="1" type="button">关闭</button>
      </div>
    `);
  }

  showMilestone(): void {
    this.openModal(`
      <h2>四十四次日落</h2>
      <p>你已经陪这颗星球看过四十四次日落。有些日子，只要看看夕阳就够了。</p>
      <div class="row"><button data-close="1" type="button">继续守望</button></div>
    `);
  }

  closeModal(): void {
    this.modalEl.classList.add('hidden');
    this.modalEl.innerHTML = '';
  }

  waterReady(state: GameState, now = Date.now()): boolean {
    return now - state.save.roseWaterAt >= ROSE_WATER_COOLDOWN_MS;
  }

  private openModal(html: string): void {
    this.modalEl.innerHTML = `<div class="modal-card story-card">${html}</div>`;
    this.modalEl.classList.remove('hidden');
  }
}
