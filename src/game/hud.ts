import { DESTINATIONS, POSTCARDS, ROSE_WATER_COOLDOWN_MS, upgradeCost } from './constants';
import { formatDuration, formatStarlight } from './math';
import type { GameState } from './state';
import type { DestinationId } from './types';

export interface HudHandlers {
  onUpgrade: () => void;
  onTravel: (id: DestinationId) => void;
  onMute: () => void;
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
  onGoHome: () => void;
}

export class Hud {
  readonly root: HTMLElement;
  private starlightEl: HTMLElement;
  private rateEl: HTMLElement;
  private sunsetEl: HTMLElement;
  private roseEl: HTMLElement;
  private toastEl: HTMLElement;
  private hintEl: HTMLElement;
  private modalEl: HTMLElement;
  private floatersEl: HTMLElement;
  private muteBtn: HTMLButtonElement;
  private toastTimer = 0;

  constructor(app: HTMLElement, handlers: HudHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="topbar">
        <div class="brand">
          <h1 id="brand-title">B612 · 小王子的星球</h1>
          <p id="brand-copy">轻轻转动星球，看一场日落</p>
          <div class="row switcher">
            <button id="go-chapter" type="button">故事</button>
            <button id="go-home" type="button">回家 B612</button>
          </div>
        </div>
        <div class="top-actions">
          <div class="stat">
            <span>星光</span>
            <strong id="starlight">0</strong>
            <span id="rate">每秒 0</span>
          </div>
          <div class="stat">
            <span>日落</span>
            <strong id="sunsets">0</strong>
            <span>目标 44 次</span>
          </div>
          <button class="icon-btn" id="mute" type="button">声音开</button>
        </div>
      </div>
      <div class="mid">
        <div class="side">
          <div class="panel">
            <h2 id="rose-title">玫瑰</h2>
            <p id="rose-copy">照料玻璃罩里的那一朵。</p>
            <div class="row">
              <button id="upgrade" type="button">升级玫瑰</button>
            </div>
          </div>
        </div>
        <div class="side">
          <div class="panel">
            <h2>星球手记</h2>
            <p>点玫瑰浇水，拔掉猴面包树，清扫火山。</p>
            <div class="row">
              <button id="open-travel" type="button">乘候鸟远行</button>
              <button id="open-album" type="button">明信片图鉴</button>
              <button id="open-book" type="button">故事绘本</button>
              <button id="replay-chapter" type="button">重温第 1 章</button>
            </div>
          </div>
        </div>
      </div>
      <div class="dock">
        <button id="snapshot" type="button">拍一张日落明信片</button>
        <button id="boosts" type="button">星光助力</button>
      </div>
      <div class="hint" id="hint">拖动星球看日落 · 点击玫瑰浇水 · 点幼苗拔除</div>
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
    this.hintEl = this.root.querySelector('#hint')!;
    this.modalEl = this.root.querySelector('#modal')!;
    this.floatersEl = this.root.querySelector('#floaters')!;
    this.muteBtn = this.root.querySelector('#mute')!;

    this.root.querySelector('#upgrade')!.addEventListener('click', handlers.onUpgrade);
    this.root.querySelector('#open-travel')!.addEventListener('click', handlers.onOpenTravel);
    this.root.querySelector('#open-album')!.addEventListener('click', handlers.onOpenAlbum);
    this.root.querySelector('#boosts')!.addEventListener('click', handlers.onOpenBoosts);
    this.root.querySelector('#snapshot')!.addEventListener('click', handlers.onSnapshot);
    this.muteBtn.addEventListener('click', handlers.onMute);
    this.root.querySelector('#open-book')!.addEventListener('click', handlers.onOpenBook);
    this.root.querySelector('#replay-chapter')!.addEventListener('click', handlers.onReplayChapter);
    this.root.querySelector('#go-chapter')!.addEventListener('click', handlers.onGoChapter);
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

  setView(view: 'chapter1' | 'b612', chapterComplete = false): void {
    this.root.classList.toggle('chapter-mode', view === 'chapter1');
    const title = this.root.querySelector('#brand-title')!;
    const copy = this.root.querySelector('#brand-copy')!;
    const homeBtn = this.root.querySelector('#go-home') as HTMLButtonElement;
    if (view === 'chapter1') {
      title.textContent = '第 1 章 · 撒哈拉';
      copy.textContent = '按步骤画画、遇见小王子，再回家';
      homeBtn.textContent = chapterComplete ? '回家 B612' : '做完故事再回家';
    } else {
      title.textContent = 'B612 · 小王子的星球';
      copy.textContent = '拖动星球看日落，点击玫瑰浇水';
      homeBtn.textContent = '回家 B612';
    }
  }

  showHomeGuide(onStart: () => void): void {
    this.openModal(`
      <h2>欢迎回家 · B612</h2>
      <p>故事讲完了。这里是你要照料的小星球，先做这四件事就够了。</p>
      <ol class="how-list">
        <li><strong>转动星球。</strong>按住画面拖动，或用手指滑动，就能看见日落。</li>
        <li><strong>给玫瑰浇水。</strong>点击玻璃罩里的那一朵，会得到星光。</li>
        <li><strong>升级玫瑰。</strong>左边写着需要多少星光，够了就点「升级玫瑰」。</li>
        <li><strong>清理星球。</strong>冒出猴面包树幼苗就点掉；火山冒烟就点一下清扫。</li>
      </ol>
      <p>候鸟远行和明信片可以以后再玩。现在先去点一下玫瑰。</p>
      <div class="row"><button data-home-guide="1" type="button">我知道了，先给玫瑰浇水</button></div>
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
      roseCopy.textContent = '她已经是宇宙里独一无二的那一朵。点击玻璃罩可以浇水。';
    } else {
      roseCopy.textContent = `升级需要 ${upgradeCost(state.save.roseLevel)} 星光。点击玫瑰可浇水，获得额外星光。`;
    }
    this.muteBtn.textContent = state.save.muted ? '声音关' : '声音开';
    this.hintEl.classList.toggle('hidden', state.save.onboardingDone);

    const travelBtn = this.root.querySelector('#open-travel') as HTMLButtonElement;
    if (state.traveling && state.save.travel.destId) {
      const dest = state.destination(state.save.travel.destId);
      travelBtn.textContent = `${dest.name} · ${formatDuration(state.save.travel.endsAt - now)}`;
    } else {
      travelBtn.textContent = '乘候鸟远行';
    }
  }

  toast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('hidden'), 2600);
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
    this.modalEl.innerHTML = `<div class="modal-card">${html}</div>`;
    this.modalEl.classList.remove('hidden');
  }
}
