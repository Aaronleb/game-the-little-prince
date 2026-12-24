import type { GameAudio } from './audio';
import type { SaharaScene } from './sahara';
import type { Sketchbook } from './sketchbook';
import type { GameState } from './state';

const DREAMS = ['在吃星星草', '在追金色蝴蝶', '在打呼噜'];

type SpeakWho = 'narrator' | 'prince' | 'rose' | 'adult';

export class Chapter1 {
  readonly root: HTMLElement;
  private lineEl: HTMLElement;
  private speakerEl: HTMLElement;
  private actionsEl: HTMLElement;
  private bookEl: HTMLElement;
  private introEl: HTMLElement;
  private trailEl: HTMLElement;
  private beat = 'draw-boa';
  private flyWait = 0;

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
      <div class="chapter-banner story-banner">
        <strong>第 1 章 · 飞行员的记忆</strong>
        <span id="chapter-trail">六岁那年，我画了人生中的第一幅画……</span>
      </div>
      <div class="chapter-dialogue story-dialogue">
        <div class="speaker" id="chapter-speaker">飞行员</div>
        <p id="chapter-line"></p>
        <div class="row" id="chapter-actions"></div>
      </div>
      <div class="modal hidden" id="chapter-intro"></div>
      <div class="modal hidden" id="chapter-book"></div>
    `;
    app.appendChild(this.root);
    this.lineEl = this.root.querySelector('#chapter-line')!;
    this.speakerEl = this.root.querySelector('#chapter-speaker')!;
    this.actionsEl = this.root.querySelector('#chapter-actions')!;
    this.bookEl = this.root.querySelector('#chapter-book')!;
    this.introEl = this.root.querySelector('#chapter-intro')!;
    this.trailEl = this.root.querySelector('#chapter-trail')!;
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
      if (target.dataset.fly === '1') this.beginStarJourney();
      if (target.dataset.closeBook === '1') this.bookEl.classList.add('hidden');
    });
  }

  start(replay = false): void {
    this.root.classList.remove('hidden');
    this.bookEl.classList.add('hidden');
    this.introEl.classList.add('hidden');
    this.audio.setAmbient('desert');
    if (replay) {
      this.state.save.chapter1Beat = 'draw-boa';
      this.state.save.chapter1IntroSeen = false;
    }
    this.beat = this.state.save.chapter1Beat || 'draw-boa';
    if (replay) this.sahara.resetBox();
    if (!this.state.save.chapter1IntroSeen && this.beat === 'draw-boa') {
      this.sahara.setShot('drawing');
      this.renderTrail();
      this.narrate(
        '飞行员',
        '那时候我还很小。我想把心里看见的东西画下来，可大人总是看不懂。',
        [],
      );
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
    this.audio.stopSpeech();
  }

  showBookOnly(): void {
    this.root.classList.remove('hidden');
    this.showBook(true);
  }

  update(_dt: number): void {
    if (this.beat !== 'star-fly') return;
    if (this.sahara.starFlyProgress() > 0.92 && this.flyWait === 0) {
      this.flyWait = 1;
      window.setTimeout(() => this.finishAndFly(), 700);
    }
  }

  handleCanvasClick(x: number, y: number): void {
    if (this.beat === 'crash') {
      if (!this.sahara.pickPlane(x, y)) return;
      this.audio.wrench();
      this.audio.engineSputter();
      this.setBeat('meet-surprise');
      return;
    }
    if (this.beat !== 'make-box') return;
    if (!this.sahara.pickBox(x, y)) return;
    this.audio.woodTap();
    const holes = this.sahara.punchHole();
    if (holes >= 3) {
      this.setBeat('box-cheer');
    } else {
      this.narrate('飞行员', `气孔亮了一下。还差 ${3 - holes} 个。我继续轻轻点着木盒。`, []);
    }
  }

  private showIntro(): void {
    this.introEl.innerHTML = `
      <div class="modal-card story-card">
        <h2>飞行员的第一幅画</h2>
        <p>六岁那年，我在一本关于原始森林的书里，看见一条蟒蛇吞下一头巨兽。我把那幅画画了下来。</p>
        <p>后来我长大了，开着飞机飞过沙漠。故事就从这里开始——请你替我画，替我遇见，替我回家。</p>
        <div class="row">
          <button type="button" data-start-story="1">我来画那幅画</button>
        </div>
      </div>
    `;
    this.introEl.classList.remove('hidden');
    this.audio.speak('六岁那年，我在一本关于原始森林的书里，看见一条蟒蛇吞下一头巨兽。我把那幅画画了下来。', 'narrator');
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
    this.renderTrail();
    this.flyWait = 0;

    if (this.beat === 'draw-boa') {
      this.sahara.setShot('drawing');
      this.narrate(
        '飞行员',
        '六岁那年，我画了人生中的第一幅画：一条吞下大象的蟒蛇。请你替我画下来，再拿给大人看。',
        [{ label: '打开我的画板', action: () => this.openBoaPad() }],
      );
      return;
    }

    if (this.beat === 'adult-reply') {
      this.sahara.setShot('hat');
      this.narrate(
        '大人',
        '嗯，这是一顶挺体面的礼帽！别画画了，去学算术吧。',
        [
          {
            label: '无奈叹气，画一张透视图给他看',
            action: () => this.setBeat('xray'),
          },
          {
            label: '把画收起来，心里却不服气',
            action: () => this.setBeat('xray'),
          },
        ],
        'adult',
      );
      return;
    }

    if (this.beat === 'xray') {
      this.sahara.setShot('xray');
      this.sahara.revealXray();
      this.narrate(
        '飞行员',
        '于是我又画了一张透视图。帽子变得透明——里面原来睡着一头小象。可大人还是摇头。',
        [{ label: '很多年后，我的飞机落进沙漠……', action: () => this.setBeat('crash') }],
      );
      return;
    }

    if (this.beat === 'crash') {
      this.sahara.setShot('crash');
      this.audio.windGust();
      this.audio.engineSputter();
      this.narrate(
        '飞行员',
        '黄昏的风吹过沙丘。引擎咳了一声，冒出白烟。请你敲一敲螺旋桨，看看还能不能修好。',
        [],
      );
      return;
    }

    if (this.beat === 'meet-surprise') {
      this.sahara.setShot('meet');
      this.sahara.setPrinceMood('wave', 2.2);
      this.narrate(
        '飞行员',
        '身后忽然传来一个很轻的声音。我转过身，看见一个金色头发的孩子。',
        [
          { label: '你……你从哪儿来的？', action: () => this.setBeat('meet-prince') },
          { label: '愣住，不知该说什么', action: () => this.setBeat('meet-prince') },
        ],
      );
      return;
    }

    if (this.beat === 'meet-prince' || this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) {
      this.sahara.setShot('meet');
      const sheepIndex = this.currentSheepIndex();
      if (this.beat.startsWith('react-sheep')) {
        const drawing = this.sheepDrawing(sheepIndex);
        if (drawing) this.sahara.showDrawing(drawing);
        this.sahara.setPrinceMood(sheepIndex >= 3 ? 'inspect' : 'reject', 2);
        this.narrate('小王子', this.sheepReaction(sheepIndex), [
          {
            label: sheepIndex >= 3 ? '那我做一个盒子吧' : '好，我再画一只',
            action: () => this.setBeat(sheepIndex >= 3 ? 'make-box' : `draw-sheep-${sheepIndex + 1}`),
          },
        ], 'prince');
        return;
      }
      const nextSheep = this.beat === 'meet-prince' ? 1 : sheepIndex;
      this.sahara.setPrinceMood('inspect', 2);
      this.narrate(
        '小王子',
        nextSheep === 1
          ? '请你……给我画一只绵羊好吗？'
          : `再为我画一只绵羊吧。这是第 ${nextSheep} 只。`,
        [{ label: '打开画板，画一只绵羊', action: () => this.openSheepPad(nextSheep) }],
        'prince',
      );
      return;
    }

    if (this.beat === 'make-box') {
      this.sahara.setShot('box');
      this.sahara.setPrinceMood('inspect', 3);
      this.narrate(
        '飞行员',
        '他看不懂我的羊。于是我做了一个木盒子。请你在盒子上点出三个会发光的气孔。也可以拖着它转一转。',
        [],
      );
      return;
    }

    if (this.beat === 'box-cheer') {
      this.sahara.setShot('box');
      this.sahara.setPrinceMood('joy', 2.8);
      this.audio.upgrade();
      this.narrate(
        '小王子',
        '正是我想要的！你看，它在盒子里睡着了。靠近气孔，能听见很轻很轻的呼吸。',
        [{ label: '把这些画收进故事绘本', action: () => this.setBeat('picture-book') }],
        'prince',
      );
      return;
    }

    if (this.beat === 'picture-book') {
      this.sahara.setShot('box');
      this.showBook();
      return;
    }

    if (this.beat === 'star-fly') {
      this.sahara.beginStarFly();
      this.audio.starLift();
      this.audio.setAmbient('stars');
      this.narrate(
        '小王子',
        '你看，我的星球就在那颗星星的方向。走吧，我带你回家。',
        [],
        'prince',
      );
      return;
    }

    if (this.beat === 'done') {
      this.sahara.setShot('box');
      this.showBook(true);
    }
  }

  private renderTrail(): void {
    const map: Record<string, string> = {
      'draw-boa': '六岁那年，我画了人生中的第一幅画……',
      'adult-reply': '大人看见的，往往只是一顶礼帽。',
      xray: '可我知道，里面睡着一头小象。',
      crash: '后来，我的飞机落进了撒哈拉。',
      'meet-surprise': '沙漠里忽然有了声音。',
      'meet-prince': '他说：请你给我画一只绵羊。',
      'make-box': '有些羊，要放在盒子里才看得见。',
      'box-cheer': '他笑了，围巾轻轻飘起来。',
      'picture-book': '这些画，是我们一起留下的。',
      'star-fly': '他指着一颗星星：家就在那边。',
      done: '故事还在继续。',
    };
    if (this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) {
      this.trailEl.textContent = '他说：请你给我画一只绵羊。';
      return;
    }
    this.trailEl.textContent = map[this.beat] ?? '故事还在继续。';
  }

  private openBoaPad(): void {
    this.audio.unlock();
    this.sketch.open({
      title: '我的一号作品 · 吞象的蟒蛇',
      submitLabel: '给大人看',
      guide: 'boa',
      hint: '不必画得很像。虚线只是记忆里的轮廓。画几笔后，就可以拿给大人看。',
      onSubmit: (url) => {
        this.state.save.chapter1Drawings.boa = url;
        this.audio.chime();
        this.setBeat('adult-reply');
      },
    });
  }

  private openSheepPad(index: number): void {
    this.audio.unlock();
    this.sketch.open({
      title: `给小王子的绵羊 · 第 ${index} 只`,
      submitLabel: '递给他',
      guide: 'sheep',
      hint: '画得不像也没关系。他会告诉你哪里不对。',
      onSubmit: (url) => {
        if (index === 1) this.state.save.chapter1Drawings.sheep1 = url;
        if (index === 2) this.state.save.chapter1Drawings.sheep2 = url;
        if (index === 3) this.state.save.chapter1Drawings.sheep3 = url;
        this.sahara.showDrawing(url);
        this.sahara.setPrinceMood('inspect', 1.2);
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
      <div class="modal-card story-card">
        <h2>故事绘本 · 第 1 页</h2>
        <p>这些是你亲手画下的。大人也许看成了帽子，可你知道里面有一头小象；盒子里，还有一只睡着的小羊。</p>
        <div class="book-grid">${pics || '<p>还没有保存的画。</p>'}</div>
        <p>亲子小问题：盒子里的小羊，此刻正在做什么梦？</p>
        <div class="row">
          ${DREAMS.map((tag) => `<button type="button" data-dream="${tag}">${tag}</button>`).join('')}
        </div>
        <p>${dream ? `你们选了：${dream}` : '可以先不选，以后再想。'}</p>
        <div class="row">
          ${
            viewOnly
              ? '<button type="button" data-close-book="1">轻轻合上</button>'
              : '<button type="button" data-fly="1">跟他去看那颗星星</button>'
          }
        </div>
      </div>
    `;
    this.bookEl.classList.remove('hidden');
    if (!viewOnly) {
      this.audio.speak('这些是你亲手画下的。大人也许看成了帽子，可你知道里面有一头小象。', 'narrator');
    }
  }

  private beginStarJourney(): void {
    this.bookEl.classList.add('hidden');
    this.setBeat('star-fly');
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

  private narrate(
    speaker: string,
    text: string,
    actions: Array<{ label: string; action: () => void }>,
    who: SpeakWho = speaker === '小王子' ? 'prince' : speaker === '大人' ? 'adult' : 'narrator',
  ): void {
    this.speakerEl.textContent = speaker;
    this.lineEl.textContent = text;
    this.actionsEl.innerHTML = '';
    for (const item of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = item.label;
      btn.addEventListener('click', item.action);
      this.actionsEl.appendChild(btn);
    }
    this.audio.speak(text, who);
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
    if (index === 1) return '这只小羊看起来病恹恹的……能再画一只吗？';
    if (index === 2) return '哈哈，这不像绵羊，倒像一只有角的公山羊！再试试？';
    return '这只看起来太老啦。我想要一只可以陪我很久很久的小羊。也许……做一个盒子更好。';
  }
}
