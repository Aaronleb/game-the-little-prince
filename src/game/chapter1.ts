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
  private introEl: HTMLElement;
  private stepsEl: HTMLElement;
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
        <strong>第 1 章 · 先画画，再回家</strong>
        <span>跟着下面的步骤做，做完就会飞回 B612</span>
        <div class="chapter-steps" id="chapter-steps"></div>
      </div>
      <div class="chapter-dialogue">
        <p id="chapter-line"></p>
        <div class="row" id="chapter-actions"></div>
      </div>
      <div class="modal hidden" id="chapter-intro"></div>
      <div class="modal hidden" id="chapter-book"></div>
    `;
    app.appendChild(this.root);
    this.lineEl = this.root.querySelector('#chapter-line')!;
    this.actionsEl = this.root.querySelector('#chapter-actions')!;
    this.bookEl = this.root.querySelector('#chapter-book')!;
    this.introEl = this.root.querySelector('#chapter-intro')!;
    this.stepsEl = this.root.querySelector('#chapter-steps')!;
    this.introEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.dataset.startStory === '1') this.beginStory();
    });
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
    this.introEl.classList.add('hidden');
    if (replay) {
      this.state.save.chapter1Beat = 'draw-boa';
      this.state.save.chapter1IntroSeen = false;
    }
    this.beat = this.state.save.chapter1Beat || 'draw-boa';
    if (replay) this.sahara.resetBox();
    if (!this.state.save.chapter1IntroSeen && this.beat === 'draw-boa') {
      this.sahara.setShot('drawing');
      this.renderSteps();
      this.say('先看一眼怎么玩，然后开始画画。', []);
      this.showIntro();
      return;
    }
    this.applyBeat();
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.sketch.close();
    this.bookEl.classList.add('hidden');
    this.bookEl.innerHTML = '';
    this.introEl.classList.add('hidden');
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
      this.say(`气孔亮起来了，还差 ${3 - holes} 个。请继续点画面里的木盒子。`, []);
    }
  }

  private showIntro(): void {
    this.introEl.innerHTML = `
      <div class="modal-card">
        <h2>欢迎来到小王子的故事</h2>
        <p>这不是点来点去的说明书。你要亲手做四件事，故事才会往前走。</p>
        <ol class="how-list">
          <li><strong>画画。</strong>打开画板，画出一条吞下大象的蟒蛇，再交给大人看。</li>
          <li><strong>遇见小王子。</strong>他会请你画三只绵羊。画得不像也没关系，他会告诉你哪里不对。</li>
          <li><strong>做盒子。</strong>直接点击画面里的木盒子，点出三个会发光的气孔。</li>
          <li><strong>回家。</strong>飞回 B612，给玫瑰浇水，转动星球看日落。</li>
        </ol>
        <p>现在只需要做第 1 步：点下面的按钮，打开画板。</p>
        <div class="row">
          <button type="button" data-start-story="1">开始第 1 步 · 打开画板</button>
        </div>
      </div>
    `;
    this.introEl.classList.remove('hidden');
  }

  private beginStory(): void {
    this.audio.unlock();
    this.state.save.chapter1IntroSeen = true;
    this.state.persist();
    this.introEl.classList.add('hidden');
    this.applyBeat();
    this.openBoaPad();
  }

  private applyBeat(): void {
    this.renderSteps();
    if (this.beat === 'draw-boa') {
      this.sahara.setShot('drawing');
      this.say('第 1 步：在画板上画出吞象的蟒蛇。画好后，点「给大人看」。', [
        { label: '打开画板，开始画画', action: () => this.openBoaPad() },
      ]);
      return;
    }
    if (this.beat === 'adult-reply') {
      this.sahara.setShot('hat');
      this.say('大人看了你的画，说：「嗯，这是一顶挺体面的礼帽！」可你知道，帽子里面还有秘密。', [
        { label: '看看帽子里面', action: () => this.setBeat('xray') },
      ]);
      return;
    }
    if (this.beat === 'xray') {
      this.sahara.setShot('xray');
      this.sahara.revealXray();
      this.say('二号作品亮起来了。帽子变得透明，里面原来睡着一头小象。下一步去沙漠里见小王子。', [
        { label: '去撒哈拉见小王子', action: () => this.setBeat('meet-prince') },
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
            label: sheepIndex >= 3 ? '下一步：给木盒点气孔' : `再画第 ${sheepIndex + 1} 只绵羊`,
            action: () => this.setBeat(sheepIndex >= 3 ? 'make-box' : `draw-sheep-${sheepIndex + 1}`),
          },
        ]);
        return;
      }
      const nextSheep = this.beat === 'meet-prince' ? 1 : sheepIndex;
      this.say(
        nextSheep === 1
          ? '小王子说：请你给我画一只绵羊。请打开画板画一只羊，再递给他。一共要画三只。'
          : `还要再画一只绵羊。这是第 ${nextSheep} 只，一共三只。`,
        [{ label: '打开画板画绵羊', action: () => this.openSheepPad(nextSheep) }],
      );
      return;
    }
    if (this.beat === 'make-box') {
      this.sahara.setShot('box');
      this.say('第 3 步：请直接点击画面中间发亮的木盒子。每点一下，就会多一个气孔。点满三个就完成。也可以拖动盒子转一转。', []);
      return;
    }
    if (this.beat === 'box-cheer') {
      this.sahara.setShot('box');
      this.audio.upgrade();
      this.say('正是我想要的！小羊在盒子里睡着了。下一步打开故事绘本，看看你画过的画。', [
        { label: '打开故事绘本', action: () => this.setBeat('picture-book') },
      ]);
      return;
    }
    if (this.beat === 'picture-book' || this.beat === 'done') {
      this.sahara.setShot('box');
      this.showBook();
    }
  }

  private renderSteps(): void {
    const step = this.currentStep();
    const labels = ['1 画画', '2 遇见小王子', '3 点木盒', '4 回家'];
    this.stepsEl.innerHTML = labels
      .map((label, index) => `<span class="${index + 1 === step ? 'on' : index + 1 < step ? 'done' : ''}">${label}</span>`)
      .join('');
  }

  private currentStep(): number {
    if (this.beat === 'draw-boa' || this.beat === 'adult-reply') return 1;
    if (this.beat === 'xray' || this.beat === 'meet-prince' || this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) return 2;
    if (this.beat === 'make-box' || this.beat === 'box-cheer') return 3;
    return 4;
  }

  private openBoaPad(): void {
    this.audio.unlock();
    this.sketch.open({
      title: '第 1 步 · 画出吞象的蟒蛇',
      submitLabel: '给大人看',
      guide: 'boa',
      hint: '用手指或鼠标在纸上画。虚线只是参考，画得不像也没关系。画了几笔之后，才能交给大人。',
      onSubmit: (url) => {
        this.state.save.chapter1Drawings.boa = url;
        this.audio.chime();
        this.setBeat('adult-reply');
        this.say('大人看了你的画，说：「嗯，这是一顶挺体面的礼帽！」可你知道，帽子里面还有秘密。', [
          { label: '看看帽子里面', action: () => this.setBeat('xray') },
        ]);
      },
    });
  }

  private openSheepPad(index: number): void {
    this.audio.unlock();
    this.sketch.open({
      title: `第 2 步 · 给小王子画第 ${index} 只绵羊`,
      submitLabel: '递给小王子',
      guide: 'sheep',
      hint: '照着虚线画一只羊就可以。小王子会告诉你这只羊哪里不对。',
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
        <p>亲子小问题：你觉得盒子里那只小羊是什么颜色，此刻正在做什么梦？可以不选。</p>
        <div class="row">
          ${DREAMS.map((tag) => `<button type="button" data-dream="${tag}">${tag}</button>`).join('')}
        </div>
        <p>${dream ? `你们选了：${dream}` : '想选的时候再选也可以。'}</p>
        <div class="row">
          ${viewOnly ? '<button type="button" data-close-book="1">关闭</button>' : '<button type="button" data-fly="1">第 4 步 · 飞回 B612 家园</button>'}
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
    if (index === 1) return '小王子说：这只小羊看起来病恹恹的。请再画一只。';
    if (index === 2) return '小王子笑了：这不像绵羊，倒像一只有角的公山羊。请再试一次。';
    return '小王子说：这只看起来太老啦。我想要一只可以陪我很久的小羊。我们换一个办法：做一个盒子。';
  }
}
