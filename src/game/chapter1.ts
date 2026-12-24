import type { GameAudio } from './audio';
import type { SaharaScene } from './sahara';
import type { Sketchbook } from './sketchbook';
import type { GameState } from './state';

const DREAMS = ['在吃星星草', '在追金色蝴蝶', '在打呼噜'];

export class Chapter1 {
  readonly root: HTMLElement;
  private lineEl: HTMLElement;
  private actionsEl: HTMLElement;
  private bookEl: HTMLElement;
  private beat = 'draw-boa';

  constructor(
    app: HTMLElement,
    private state: GameState,
    private sahara: SaharaScene,
    private sketch: Sketchbook,
    private audio: GameAudio,
    private onFlyHome: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'chapter-ui hidden';
    this.root.innerHTML = `
      <div class="chapter-banner">
        <strong>第 1 章 · 吞象的蟒蛇与盒子里的小羊</strong>
        <span>先画画，再去沙漠里遇见小王子</span>
      </div>
      <div class="chapter-dialogue">
        <p id="chapter-line"></p>
        <div class="row" id="chapter-actions"></div>
      </div>
      <div class="modal hidden" id="chapter-book"></div>
    `;
    app.appendChild(this.root);
    this.lineEl = this.root.querySelector('#chapter-line')!;
    this.actionsEl = this.root.querySelector('#chapter-actions')!;
    this.bookEl = this.root.querySelector('#chapter-book')!;
    this.bookEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.dataset.dream) {
        this.state.save.chapter1Dream = target.dataset.dream;
        this.state.persist();
        this.showBook();
      }
      if (target.dataset.fly === '1') this.finishAndFly();
      if (target.dataset.closeBook === '1') this.bookEl.classList.add('hidden');
    });
  }

  start(replay = false): void {
    this.root.classList.remove('hidden');
    this.bookEl.classList.add('hidden');
    if (replay) {
      this.state.save.chapter1Beat = 'draw-boa';
    }
    this.beat = this.state.save.chapter1Beat || 'draw-boa';
    if (replay) this.sahara.resetBox();
    this.applyBeat();
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.sketch.close();
    this.bookEl.classList.add('hidden');
    this.bookEl.innerHTML = '';
  }

  showBookOnly(): void {
    this.root.classList.remove('hidden');
    this.showBook(true);
  }

  handleCanvasClick(x: number, y: number): void {
    if (this.beat !== 'make-box') return;
    if (!this.sahara.pickBox(x, y)) return;
    this.audio.woodTap();
    const holes = this.sahara.punchHole();
    if (holes >= 3) {
      this.setBeat('box-cheer');
    } else {
      this.say(`气孔亮起来了 · ${holes}/3`, [{ label: '继续点小盒子', action: () => undefined }]);
    }
  }

  private applyBeat(): void {
    if (this.beat === 'draw-boa' || this.beat === 'adult-reply') {
      this.sahara.setShot('drawing');
      this.say('请画出你的一号作品：一条吞下大象的蟒蛇。画好后，给大人看一看。', [
        { label: '打开自由手绘画板', action: () => this.openBoaPad() },
      ]);
      return;
    }
    if (this.beat === 'xray') {
      this.sahara.setShot('xray');
      this.sahara.revealXray();
      this.say('二号作品亮起来了。帽子变得透明，里面原来睡着一头小象。', [
        { label: '去撒哈拉看看', action: () => this.setBeat('meet-prince') },
      ]);
      return;
    }
    if (this.beat === 'meet-prince' || this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) {
      this.sahara.setShot('meet');
      const sheepIndex = this.currentSheepIndex();
      if (this.beat.startsWith('react-sheep')) {
        const drawing = this.sheepDrawing(sheepIndex);
        if (drawing) this.sahara.showDrawing(drawing);
        this.say(this.sheepReaction(sheepIndex), [
          {
            label: sheepIndex >= 3 ? '那我来做一个盒子' : '再画一只绵羊',
            action: () => this.setBeat(sheepIndex >= 3 ? 'make-box' : `draw-sheep-${sheepIndex + 1}`),
          },
        ]);
        return;
      }
      const nextSheep = this.beat === 'meet-prince' ? 1 : sheepIndex;
      this.say(nextSheep === 1 ? '请你……给我画一只绵羊好吗？' : '再为我画一只绵羊吧。', [
        { label: '打开自由手绘画板', action: () => this.openSheepPad(nextSheep) },
      ]);
      return;
    }
    if (this.beat === 'make-box') {
      this.sahara.setShot('box');
      this.say('小王子不太会看懂前三只羊。请在木盒子上点三下，打出三个会发光的气孔。也可以拖动盒子转一转。', [
        { label: '我来点盒子', action: () => undefined },
      ]);
      return;
    }
    if (this.beat === 'box-cheer') {
      this.sahara.setShot('box');
      this.audio.upgrade();
      this.say('正是我想要的！你看，它在盒子里睡着了。靠近气孔，能看见里面暖暖的星光。', [
        { label: '打开故事绘本', action: () => this.setBeat('picture-book') },
      ]);
      return;
    }
    if (this.beat === 'picture-book' || this.beat === 'done') {
      this.sahara.setShot('box');
      this.showBook();
    }
  }

  private openBoaPad(): void {
    this.audio.unlock();
    this.sketch.open({
      title: '一号作品 · 吞象的蟒蛇',
      submitLabel: '给大人看',
      guide: 'boa',
      onSubmit: (url) => {
        this.state.save.chapter1Drawings.boa = url;
        this.audio.chime();
        this.setBeat('adult-reply');
        this.say('嗯，这是一顶挺体面的礼帽！别画画了，去学算术吧。', [
          { label: '开启二号作品 · X光透视', action: () => this.setBeat('xray') },
        ]);
      },
    });
  }

  private openSheepPad(index: number): void {
    this.audio.unlock();
    this.sketch.open({
      title: `给小王子的绵羊 · 第 ${index} 只`,
      submitLabel: '递给小王子',
      guide: 'sheep',
      onSubmit: (url) => {
        if (index === 1) this.state.save.chapter1Drawings.sheep1 = url;
        if (index === 2) this.state.save.chapter1Drawings.sheep2 = url;
        if (index === 3) this.state.save.chapter1Drawings.sheep3 = url;
        this.sahara.showDrawing(url);
        this.audio.laugh();
        this.setBeat(`react-sheep-${index}`);
      },
    });
  }

  private showBook(viewOnly = false): void {
    const drawings = this.state.save.chapter1Drawings;
    const pics = [
      ['一号作品', drawings.boa],
      ['第一只羊', drawings.sheep1],
      ['第二只羊', drawings.sheep2],
      ['第三只羊', drawings.sheep3],
    ]
      .filter((item) => item[1])
      .map(
        ([title, url]) => `
        <div class="book-draw">
          <strong>${title}</strong>
          <img alt="${title}" src="${url}" />
        </div>
      `,
      )
      .join('');
    const dream = this.state.save.chapter1Dream;
    this.bookEl.innerHTML = `
      <div class="modal-card">
        <h2>故事绘本 · 第 1 页</h2>
        <p>这些是你亲手画下的画。大人也许看成了帽子，可你知道里面有一头小象，盒子里还有一只睡着的小羊。</p>
        <div class="book-grid">${pics || '<p>还没有保存的画。</p>'}</div>
        <p>亲子小问题：你觉得盒子里那只小羊是什么颜色，此刻正在做什么梦？</p>
        <div class="row">
          ${DREAMS.map((tag) => `<button type="button" data-dream="${tag}">${tag}</button>`).join('')}
        </div>
        <p>${dream ? `你们选了：${dream}` : '可以选一个梦，也可以先不选。'}</p>
        <div class="row">
          ${viewOnly ? '<button type="button" data-close-book="1">关闭</button>' : '<button type="button" data-fly="1">飞往 B612 星球</button>'}
        </div>
      </div>
    `;
    this.bookEl.classList.remove('hidden');
  }

  private finishAndFly(): void {
    this.state.save.chapter1Complete = true;
    this.state.save.sheepBoxOnPlanet = true;
    this.state.save.chapter1Beat = 'done';
    this.state.persist();
    this.hide();
    this.onFlyHome();
  }

  private setBeat(beat: string): void {
    this.beat = beat;
    this.state.save.chapter1Beat = beat;
    this.state.persist();
    this.applyBeat();
  }

  private say(text: string, actions: Array<{ label: string; action: () => void }>): void {
    this.lineEl.textContent = text;
    this.actionsEl.innerHTML = '';
    for (const item of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = item.label;
      btn.addEventListener('click', item.action);
      this.actionsEl.appendChild(btn);
    }
  }

  private currentSheepIndex(): number {
    const match = this.beat.match(/sheep-(\d)$/);
    if (match) return Number(match[1]);
    if (this.state.save.chapter1Drawings.sheep3) return 3;
    if (this.state.save.chapter1Drawings.sheep2) return 2;
    if (this.state.save.chapter1Drawings.sheep1) return 1;
    return 0;
  }

  private sheepDrawing(index: number): string | undefined {
    if (index === 1) return this.state.save.chapter1Drawings.sheep1;
    if (index === 2) return this.state.save.chapter1Drawings.sheep2;
    return this.state.save.chapter1Drawings.sheep3;
  }

  private sheepReaction(index: number): string {
    if (index === 1) return '这只小羊看起来病恹恹的，好像不太舒服……能再画一只吗？';
    if (index === 2) return '哈哈，这不是绵羊，倒像一只有角的公山羊！再试试？';
    return '这只看起来太老啦，我想要一只可以陪我很久很久的小羊。';
  }
}
