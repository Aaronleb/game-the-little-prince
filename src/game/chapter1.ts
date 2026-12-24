import type { GameAudio } from './audio';
import type { SaharaScene } from './sahara';
import type { Sketchbook } from './sketchbook';
import type { GameState } from './state';
import type { StudyScene } from './study';

const CHAPTER1_PROMPTS = ['大人看见了帽子', '我看见了睡着的小象', '两种看法可以同时存在'];
const CHAPTER2_DREAMS = ['在吃星星草', '在追金色蝴蝶', '在打呼噜'];

type SpeakWho = 'narrator' | 'prince' | 'rose' | 'adult';
export type StoryView = 'chapter1' | 'chapter2';

const CHAPTER1_BEATS = new Set([
  'book',
  'draw-boa',
  'adult-hat',
  'xray',
  'adult-study',
  'grow-up',
  'to-sahara',
  'chapter1-book',
]);

export class Chapter1 {
  readonly root: HTMLElement;
  private lineEl: HTMLElement;
  private speakerEl: HTMLElement;
  private actionsEl: HTMLElement;
  private bookEl: HTMLElement;
  private introEl: HTMLElement;
  private trailEl: HTMLElement;
  private titleEl: HTMLElement;
  private beat = 'book';
  private flyWait = 0;
  private view: StoryView = 'chapter1';

  constructor(
    app: HTMLElement,
    private state: GameState,
    private study: StudyScene,
    private sahara: SaharaScene,
    private sketch: Sketchbook,
    private audio: GameAudio,
    private onEnterSahara: () => void,
    private onFlyHome: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'chapter-ui hidden';
    this.root.innerHTML = `
      <div class="chapter-banner story-banner">
        <strong id="chapter-title">第 1 章 · 6 岁的画册与吞象的蟒蛇</strong>
        <span id="chapter-trail">六岁那年，我在书房里读到一本奇怪的书……</span>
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
    this.titleEl = this.root.querySelector('#chapter-title')!;
    this.introEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.dataset.startStory === '1') this.beginStory();
    });
    this.bookEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.dataset.prompt) {
        this.state.save.chapter1Prompt = target.dataset.prompt;
        this.state.persist();
        this.showBook(this.view === 'chapter1' ? 1 : 2, true);
      }
      if (target.dataset.dream) {
        this.state.save.chapter1Dream = target.dataset.dream;
        this.state.persist();
        this.showBook(2, this.beat !== 'picture-book');
      }
      if (target.dataset.page) this.showBook(Number(target.dataset.page), true);
      if (target.dataset.toSahara === '1') this.beginSaharaFlight();
      if (target.dataset.fly === '1') this.beginStarJourney();
      if (target.dataset.closeBook === '1') this.bookEl.classList.add('hidden');
    });
  }

  currentView(): StoryView {
    return this.view;
  }

  start(which: StoryView, replay = false): void {
    this.root.classList.remove('hidden');
    this.bookEl.classList.add('hidden');
    this.introEl.classList.add('hidden');
    this.view = which;
    if (replay) {
      if (which === 'chapter1') {
        this.state.save.chapter1Beat = 'book';
        this.state.save.chapter1IntroSeen = false;
        this.study.resetFlight();
      } else {
        this.state.save.chapter2Beat = 'crash';
        this.sahara.resetBox();
      }
    }
    if (which === 'chapter1') {
      this.beat = this.state.save.chapter1Beat || 'book';
      this.audio.setAmbient('stars');
      if (!this.state.save.chapter1IntroSeen && this.beat === 'book') {
        this.study.setShot('desk');
        this.renderTrail();
        this.narrate('飞行员', '那时候我才六岁。窗外的黄昏很慢，桌上的灯却很暖。', []);
        this.showIntro();
        return;
      }
      this.applyBeat();
      return;
    }
    this.beat = this.state.save.chapter2Beat || 'crash';
    this.audio.setAmbient('desert');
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
    this.showBook(this.state.save.chapter2Complete ? 2 : 1, true);
  }

  update(_dt: number): void {
    if (this.beat === 'to-sahara' && this.study.flightProgress() > 0.94 && this.flyWait === 0) {
      this.flyWait = 1;
      window.setTimeout(() => this.finishChapter1(), 500);
    }
    if (this.beat !== 'star-fly') return;
    if (this.sahara.starFlyProgress() > 0.92 && this.flyWait === 0) {
      this.flyWait = 1;
      window.setTimeout(() => this.finishAndFly(), 700);
    }
  }

  handleCanvasClick(x: number, y: number): void {
    if (this.view === 'chapter1' && this.beat === 'book') {
      if (!this.study.pickBook(x, y)) return;
      this.audio.chime();
      this.setBeat('draw-boa');
      return;
    }
    if (this.view !== 'chapter2') return;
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
        <h2>六岁的书房</h2>
        <p>我在一本讲原始森林的书里，看见一条蟒蛇把猎物整个吞下去。后来我把这件事画了下来。</p>
        <p>请你替我翻开那本书，替我画出大人们看不懂的画。故事从黄昏的书桌开始。</p>
        <div class="row">
          <button type="button" data-start-story="1">我来看看那本书</button>
        </div>
      </div>
    `;
    this.introEl.classList.remove('hidden');
    this.audio.speak('我在一本讲原始森林的书里，看见一条蟒蛇把猎物整个吞下去。', 'narrator');
  }

  private beginStory(): void {
    this.audio.unlock();
    this.state.save.chapter1IntroSeen = true;
    this.state.persist();
    this.introEl.classList.add('hidden');
    this.applyBeat();
  }

  private applyBeat(): void {
    this.renderTrail();
    this.flyWait = 0;
    this.titleEl.textContent =
      this.view === 'chapter1' ? '第 1 章 · 6 岁的画册与吞象的蟒蛇' : '第 2 章 · 撒哈拉迫降与盒子里的小羊';

    if (this.view === 'chapter1') {
      this.applyChapter1();
      return;
    }
    this.applyChapter2();
  }

  private applyChapter1(): void {
    if (this.beat === 'book') {
      this.study.setShot('book');
      this.narrate(
        '飞行员',
        '六岁那年，我读到《真实的故事》。书里说，蟒蛇不嚼东西，就把猎物整个吞下去。请你点一点桌上那本发亮的书。',
        [{ label: '翻开《真实的故事》', action: () => this.setBeat('draw-boa') }],
      );
      return;
    }

    if (this.beat === 'draw-boa') {
      this.study.setShot('draw');
      this.narrate(
        '飞行员',
        '我想把心里看见的东西画下来。请你替我画第一号作品：一条吞下大象的蟒蛇。',
        [{ label: '打开我的画板', action: () => this.openBoaPad() }],
      );
      return;
    }

    if (this.beat === 'adult-hat') {
      this.study.setShot('desk');
      this.narrate(
        '大人',
        '一顶帽子有什么好怕的？快把画收起来，去学正经功课吧。',
        [
          { label: '再画一张剖面图给他们看', action: () => this.setBeat('xray') },
          { label: '把画轻轻收好，心里却不服气', action: () => this.setBeat('xray') },
        ],
        'adult',
      );
      return;
    }

    if (this.beat === 'xray') {
      this.study.revealXray();
      if (!this.state.save.chapter1Drawings.boaXray) {
        this.state.save.chapter1Drawings.boaXray = this.study.captureFrame();
        this.state.persist();
      }
      this.narrate(
        '飞行员',
        '于是我又画了第二号作品：一张剖面图。帽子变得透明，里面原来睡着一头小象。请你点一点，让大人们看清楚。',
        [{ label: '给大人看剖面图', action: () => this.setBeat('adult-study') }],
      );
      return;
    }

    if (this.beat === 'adult-study') {
      this.study.setShot('desk');
      this.narrate(
        '大人',
        '这些画解决不了问题。你还是去学地理、历史、算术和语法吧。',
        [{ label: '我把彩笔收了起来', action: () => this.setBeat('grow-up') }],
        'adult',
      );
      return;
    }

    if (this.beat === 'grow-up') {
      this.study.setShot('window');
      this.narrate(
        '飞行员',
        '我只好把彩笔收进抽屉。后来我长大了，学会了开飞机，飞过许多地方。',
        [{ label: '把这一页收进故事绘本', action: () => this.setBeat('chapter1-book') }],
      );
      return;
    }

    if (this.beat === 'chapter1-book') {
      this.study.setShot('desk');
      this.showBook(1, false);
      return;
    }

    if (this.beat === 'to-sahara') {
      this.study.beginWindowFlight();
      this.audio.starLift();
      this.narrate('飞行员', '窗外的星星亮起来。桌上的小飞机轻轻升起，故事要飞向沙漠了。', []);
    }
  }

  private applyChapter2(): void {
    if (this.beat === 'crash') {
      this.sahara.setShot('crash');
      this.audio.windGust();
      this.audio.engineSputter();
      this.narrate(
        '飞行员',
        '六年前，我的飞机在撒哈拉沙漠出了故障。黄昏的风吹过沙丘，引擎咳了一声。请你敲一敲螺旋桨。',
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
        this.narrate(
          '小王子',
          this.sheepReaction(sheepIndex),
          [
            {
              label: sheepIndex >= 3 ? '那我做一个盒子吧' : '好，我再画一只',
              action: () => this.setBeat(sheepIndex >= 3 ? 'make-box' : `draw-sheep-${sheepIndex + 1}`),
            },
          ],
          'prince',
        );
        return;
      }
      const nextSheep = this.beat === 'meet-prince' ? 1 : sheepIndex;
      this.sahara.setPrinceMood('inspect', 2);
      this.narrate(
        '小王子',
        nextSheep === 1 ? '请你……给我画一只羊！' : `再为我画一只绵羊吧。这是第 ${nextSheep} 只。`,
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
      this.showBook(2, false);
      return;
    }

    if (this.beat === 'star-fly') {
      this.sahara.beginStarFly();
      this.audio.starLift();
      this.audio.setAmbient('stars');
      this.narrate('小王子', '你看，我的星球就在那颗星星的方向。走吧，我带你回家。', [], 'prince');
      return;
    }

    if (this.beat === 'done') {
      this.sahara.setShot('box');
      this.showBook(2, true);
    }
  }

  private renderTrail(): void {
    const map: Record<string, string> = {
      book: '六岁那年，我在书房里读到一本奇怪的书……',
      'draw-boa': '我画出了第一号作品。',
      'adult-hat': '大人看见的，往往只是一顶帽子。',
      xray: '可我知道，里面睡着一头小象。',
      'adult-study': '大人们劝我去学地理、历史、算术和语法。',
      'grow-up': '我收起彩笔，后来成了飞行员。',
      'chapter1-book': '这一页，是六岁那年留下的。',
      'to-sahara': '小飞机朝着星光飞去。',
      crash: '六年前，我的飞机落进了撒哈拉。',
      'meet-surprise': '沙漠里忽然有了声音。',
      'meet-prince': '他说：请你给我画一只羊！',
      'make-box': '有些羊，要放在盒子里才看得见。',
      'box-cheer': '他笑了，围巾轻轻飘起来。',
      'picture-book': '这些画，是我们一起留下的。',
      'star-fly': '他指着一颗星星：家就在那边。',
      done: '故事还在继续。',
    };
    if (this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) {
      this.trailEl.textContent = '他说：请你给我画一只羊！';
      return;
    }
    this.trailEl.textContent = map[this.beat] ?? '故事还在继续。';
  }

  private openBoaPad(): void {
    this.audio.unlock();
    this.sketch.open({
      title: '一号作品 · 吞象的蟒蛇',
      submitLabel: '给大人看',
      guide: 'boa',
      hint: '不必画得很像。虚线只是记忆里的轮廓。画几笔后，就可以拿给大人看。',
      onSubmit: (url) => {
        this.state.save.chapter1Drawings.boa = url;
        this.audio.chime();
        this.setBeat('adult-hat');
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

  private showBook(page: number, viewOnly: boolean): void {
    const drawings = this.state.save.chapter1Drawings;
    if (page === 1) {
      const pics = [
        ['一号作品', drawings.boa],
        ['二号作品 · 剖面图', drawings.boaXray],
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
      const prompt = this.state.save.chapter1Prompt;
      this.bookEl.innerHTML = `
        <div class="modal-card story-card">
          <h2>故事绘本 · 第 1 章</h2>
          <p>六岁那年，我画出了大人们看不懂的蟒蛇。他们说那是帽子，可我知道里面有一头小象。</p>
          <div class="book-grid">${pics || '<p>还没有保存的画。</p>'}</div>
          <p>亲子小问题：同一幅画，为什么大人看见帽子，孩子却看见小象？</p>
          <div class="row">
            ${CHAPTER1_PROMPTS.map((tag) => `<button type="button" data-prompt="${tag}">${tag}</button>`).join('')}
          </div>
          <p>${prompt ? `你们选了：${prompt}` : '可以先不选，以后再想。'}</p>
          <div class="row">
            ${
              this.state.save.chapter2Complete || this.state.save.chapter1Drawings.sheep1
                ? '<button type="button" data-page="2">看第 2 章</button>'
                : ''
            }
            ${
              viewOnly
                ? '<button type="button" data-close-book="1">轻轻合上</button>'
                : '<button type="button" data-to-sahara="1">让小飞机飞向沙漠</button>'
            }
          </div>
        </div>
      `;
    } else {
      const pics = [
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
          <h2>故事绘本 · 第 2 章</h2>
          <p>沙漠里，小王子只要一只可以陪他很久的羊。最后，那只羊住进了有三个气孔的木盒子。</p>
          <div class="book-grid">${pics || '<p>还没有保存的画。</p>'}</div>
          <p>亲子小问题：盒子里的小羊，此刻正在做什么梦？</p>
          <div class="row">
            ${CHAPTER2_DREAMS.map((tag) => `<button type="button" data-dream="${tag}">${tag}</button>`).join('')}
          </div>
          <p>${dream ? `你们选了：${dream}` : '可以先不选，以后再想。'}</p>
          <div class="row">
            <button type="button" data-page="1">看第 1 章</button>
            ${
              viewOnly
                ? '<button type="button" data-close-book="1">轻轻合上</button>'
                : '<button type="button" data-fly="1">跟他去看那颗星星</button>'
            }
          </div>
        </div>
      `;
    }
    this.bookEl.classList.remove('hidden');
    if (!viewOnly) {
      this.audio.speak(page === 1 ? '这一页，是六岁那年留下的。' : '盒子里，还有一只睡着的小羊。', 'narrator');
    }
  }

  private beginSaharaFlight(): void {
    this.bookEl.classList.add('hidden');
    this.state.save.chapter1Complete = true;
    this.state.persist();
    this.setBeat('to-sahara');
  }

  private finishChapter1(): void {
    this.state.save.chapter1Complete = true;
    this.state.save.chapter1Beat = 'chapter1-book';
    this.state.save.chapter2Beat = this.state.save.chapter2Beat || 'crash';
    this.state.persist();
    this.onEnterSahara();
  }

  private beginStarJourney(): void {
    this.bookEl.classList.add('hidden');
    this.setBeat('star-fly');
  }

  private finishAndFly(): void {
    this.state.save.chapter2Complete = true;
    this.state.save.sheepBoxOnPlanet = true;
    this.state.save.chapter2Beat = 'done';
    this.state.persist();
    this.hide();
    this.onFlyHome();
  }

  private setBeat(beat: string): void {
    this.beat = beat;
    if (CHAPTER1_BEATS.has(beat) || this.view === 'chapter1') {
      this.state.save.chapter1Beat = beat;
    } else {
      this.state.save.chapter2Beat = beat;
    }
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
