import type { GameAudio } from './audio';
import type { Hud } from './hud';
import { migrateJourneyBeat } from './journey';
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
  private dialogueOpen = false;
  private objectiveText = '在书房里走走，靠近发亮的地方。';
  private beatTimer = 0;
  private crashSpoken = false;
  private meetSpoken = false;
  private togetherSpoken = false;
  private lookBackSpoken = false;
  private farewellSpoken = false;
  private boxHold = 0;

  constructor(
    app: HTMLElement,
    private state: GameState,
    private study: StudyScene,
    private sahara: SaharaScene,
    private sketch: Sketchbook,
    private audio: GameAudio,
    private hud: Hud,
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
      <div class="chapter-dialogue story-dialogue hidden">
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
    this.introEl.addEventListener('click', () => {
      this.introEl.classList.add('hidden');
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
    this.hideDialogue();
    this.clearBeatTimer();
    this.view = which;
    this.crashSpoken = false;
    this.meetSpoken = false;
    this.togetherSpoken = false;
    this.lookBackSpoken = false;
    this.farewellSpoken = false;
    this.boxHold = 0;
    if (replay) {
      if (which === 'chapter1') {
        this.state.save.chapter1Beat = 'book';
        this.state.save.chapter1IntroSeen = true;
        this.study.resetExplore();
      } else {
        this.state.save.chapter2Beat = 'crash';
        this.sahara.resetBox();
        this.sahara.restoreJourney('crash');
      }
    } else if (which === 'chapter1') {
      this.study.resetExplore();
    } else {
      this.sahara.restoreJourney(migrateJourneyBeat(this.state.save.chapter2Beat));
    }
    if (which === 'chapter1') {
      this.beat = this.state.save.chapter1Beat || 'book';
      this.audio.setAmbient('stars');
      this.state.save.chapter1IntroSeen = true;
      this.applyBeat();
      return;
    }
    this.beat = migrateJourneyBeat(this.state.save.chapter2Beat);
    this.audio.setAmbient('desert');
    this.applyBeat();
  }

  isBusy(): boolean {
    if (this.view === 'chapter2') {
      return this.sketch.isOpen() || !this.bookEl.classList.contains('hidden');
    }
    return this.dialogueOpen || this.sketch.isOpen() || !this.bookEl.classList.contains('hidden');
  }

  currentBeat(): string {
    return this.beat;
  }

  objectiveFades(): boolean {
    return this.view === 'chapter2';
  }

  objective(): string {
    return this.objectiveText;
  }

  closeDialogue(): void {
    this.hideDialogue();
  }

  interact(id: string): void {
    if (this.isBusy() && id !== 'box') return;
    if (this.view === 'chapter1') {
      this.interactChapter1(id);
      return;
    }
    this.interactChapter2(id);
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.sketch.close();
    this.bookEl.classList.add('hidden');
    this.bookEl.innerHTML = '';
    this.introEl.classList.add('hidden');
    this.hideDialogue();
    this.clearBeatTimer();
    this.audio.stopSpeech();
  }

  showBookOnly(): void {
    this.root.classList.remove('hidden');
    this.showBook(this.state.save.chapter2Complete ? 2 : 1, true);
  }

  update(dt: number): void {
    if (this.view === 'chapter2') this.updateChapter2(dt);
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

  handleSaharaClick(x: number, y: number): boolean {
    if (this.view !== 'chapter2' || this.isBusy()) return false;
    if (this.beat === 'make-box' && this.sahara.pickBox(x, y)) {
      this.audio.woodTap();
      this.sahara.punchHole();
      return true;
    }
    return false;
  }

  handleCanvasClick(_x: number, _y: number): void {
    // Exploration clicks are handled by the walker and proximity prompt.
  }

  private interactChapter1(id: string): void {
    if (id === 'globe') {
      this.narrate('飞行员', '地球仪慢慢转着。那时候我以为，只要把地名背熟，世界就会变得清楚。', [
        { label: '继续走走', action: () => this.hideDialogue() },
      ]);
      return;
    }
    if (id === 'shelf') {
      this.narrate('飞行员', '书架上有地理、历史、算术和语法。它们很整齐，却装不下我心里那头小象。', [
        { label: '继续走走', action: () => this.hideDialogue() },
      ]);
      return;
    }
    if (id === 'plane') {
      this.narrate('飞行员', '木制小飞机停在侧桌上。螺旋桨轻轻一拨，黄昏就好像要起飞。', [
        { label: '继续走走', action: () => this.hideDialogue() },
      ]);
      return;
    }
    if (id === 'book' || id === 'desk') {
      if (this.beat === 'book' || this.beat === 'draw-boa') {
        this.audio.chime();
        this.setBeat('draw-boa');
        this.openBoaPad();
        return;
      }
    }
    if (id === 'xray' && (this.beat === 'adult-hat' || this.beat === 'xray')) {
      this.setBeat('adult-study');
      return;
    }
    if (id === 'window' && (this.beat === 'grow-up' || this.beat === 'chapter1-book' || this.beat === 'adult-study')) {
      this.beginSaharaFlight();
    }
  }

  private interactChapter2(_id: string): void {
    // Chapter 2 story beats follow location and movement, not labeled prompts.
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
    this.study.setInteractEnabled('book', this.beat === 'book' || this.beat === 'draw-boa');
    this.study.setInteractEnabled('desk', this.beat === 'draw-boa');
    this.study.setInteractEnabled('xray', this.beat === 'adult-hat' || this.beat === 'xray');
    this.study.setWindowReady(this.beat === 'grow-up' || this.beat === 'chapter1-book' || this.beat === 'adult-study');

    if (this.beat === 'book') {
      this.objectiveText = '走到书桌旁，翻开那本发亮的《真实的故事》。';
      return;
    }

    if (this.beat === 'draw-boa') {
      this.objectiveText = '在画板上画出吞下大象的蟒蛇。';
      return;
    }

    if (this.beat === 'adult-hat') {
      this.study.revealXray();
      this.objectiveText = '大人说那是帽子。再走近书桌，给她们看剖面图。';
      this.narrate(
        '大人',
        '一顶帽子有什么好怕的？快把画收起来，去学正经功课吧。',
        [{ label: '继续走走', action: () => this.hideDialogue() }],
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
      this.objectiveText = '剖面图亮起来了。走近书桌，给大人看里面的小象。';
      return;
    }

    if (this.beat === 'adult-study') {
      this.objectiveText = '窗边有星尘在聚拢。走过去，让小飞机飞向黄昏。';
      this.narrate(
        '大人',
        '这些画解决不了问题。你还是去学地理、历史、算术和语法吧。',
        [{ label: '继续走走', action: () => this.hideDialogue() }],
        'adult',
      );
      this.study.setWindowReady(true);
      return;
    }

    if (this.beat === 'grow-up' || this.beat === 'chapter1-book') {
      this.study.setWindowReady(true);
      this.objectiveText = '星尘聚在窗边。走过去，让小飞机飞向撒哈拉。';
      return;
    }

    if (this.beat === 'to-sahara') {
      this.study.beginWindowFlight();
      this.audio.starLift();
      this.objectiveText = '小飞机朝着星光飞去。';
      this.narrate('飞行员', '窗外的星星亮起来。侧桌上的小飞机轻轻升起，故事要飞向沙漠了。', []);
    }
  }

  private applyChapter2(): void {
    this.hideDialogue();
    this.sahara.hideStoryBeacons();

    if (this.beat === 'crash') {
      this.sahara.setJourneyMode('crash');
      this.objectiveText = '';
      if (!this.crashSpoken) {
        this.crashSpoken = true;
        this.audio.windGust();
        this.audio.engineSputter();
        this.say('飞行员', '黄昏把沙子染成暖色。飞机安静地卧在沙丘之间。', 4200);
      }
      return;
    }

    if (this.beat === 'follow-light') {
      this.sahara.setJourneyMode('follow');
      this.objectiveText = '';
      this.say('飞行员', '远处有一线暖光，像有人在沙上轻轻走过。', 3800);
      return;
    }

    if (this.beat === 'meet') {
      this.sahara.setJourneyMode('meet');
      this.objectiveText = '';
      if (!this.meetSpoken) {
        this.meetSpoken = true;
        this.audio.chime();
        this.say('小王子', '请你……给我画一只羊。', 4200, 'prince');
        this.queueBeat('together', 3400);
      }
      return;
    }

    if (this.beat === 'together') {
      this.sahara.setJourneyMode('together');
      this.objectiveText = '';
      if (!this.togetherSpoken) {
        this.togetherSpoken = true;
        this.say('飞行员', '他走在我旁边，围巾被风轻轻托起来。', 3600);
      }
      return;
    }

    if (this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) {
      const sheepIndex = this.currentSheepIndex();
      this.sahara.setJourneyMode('draw');
      this.objectiveText = '';
      if (this.beat.startsWith('react-sheep')) {
        const drawing = this.sheepDrawing(sheepIndex);
        if (drawing) this.sahara.showDrawing(drawing);
        this.sahara.setPrinceMood(sheepIndex >= 3 ? 'inspect' : 'reject', 2.2);
        this.say('小王子', this.sheepReaction(sheepIndex), 3800, 'prince');
        this.queueBeat(sheepIndex >= 3 ? 'make-box' : `draw-sheep-${sheepIndex + 1}`, 2800);
        return;
      }
      const nextSheep = Math.max(1, sheepIndex || 1);
      this.sahara.setPrinceMood('inspect', 2);
      if (nextSheep > 1) this.say('小王子', '再为我画一只小羊吧。', 2800, 'prince');
      if (!this.sketch.isOpen()) {
        this.queueBeat(this.beat, 900, () => this.openSheepPad(nextSheep));
      }
      return;
    }

    if (this.beat === 'make-box') {
      this.sahara.setJourneyMode('box');
      this.sahara.setPrinceMood('inspect', 3);
      this.objectiveText = '';
      this.boxHold = 0;
      this.say('小王子', '也许……做一个盒子更好。', 3400, 'prince');
      return;
    }

    if (this.beat === 'farewell' || this.beat === 'star-fly' || this.beat === 'box-cheer' || this.beat === 'picture-book') {
      this.beat = 'farewell';
      this.state.save.chapter2Beat = 'farewell';
      this.sahara.setJourneyMode('farewell');
      this.sahara.setPrinceMood('joy', 3.2);
      this.audio.upgrade();
      this.audio.starLift();
      this.audio.setAmbient('stars');
      this.objectiveText = '';
      if (!this.farewellSpoken) {
        this.farewellSpoken = true;
        this.say('小王子', '你听，盒子里有很轻很轻的呼吸。星星也亮起来了。', 4600, 'prince');
      }
      return;
    }

    if (this.beat === 'done') {
      this.objectiveText = '';
    }
  }

  private updateChapter2(dt: number): void {
    if (this.isBusy()) return;
    if (this.beat === 'crash' && (this.sahara.crashElapsed() > 3.2 || this.sahara.walkedFromCrash() > 3.6)) {
      this.setBeat('follow-light');
      return;
    }
    if (this.beat === 'follow-light' && this.sahara.nearMeeting()) {
      this.setBeat('meet');
      return;
    }
    if (this.beat === 'together') {
      if (this.sahara.companionWaiting() && !this.lookBackSpoken) {
        this.lookBackSpoken = true;
        this.say('飞行员', '他停下来回头看我，等我走近。', 3200);
      }
      if (this.sahara.nearHollow()) {
        this.setBeat('draw-sheep-1');
      }
      return;
    }
    if (this.beat === 'make-box' && this.sahara.boxHoles() >= 3) {
      this.boxHold += dt;
      if (this.boxHold > 3.2) this.setBeat('farewell');
      return;
    }
    if (this.beat === 'farewell' && this.sahara.farewellProgress() > 0.96 && this.flyWait === 0) {
      this.flyWait = 1;
      window.setTimeout(() => this.finishAndFly(), 400);
    }
  }

  private say(speaker: string, text: string, lasting = 3600, who: SpeakWho = speaker === '小王子' ? 'prince' : 'narrator'): void {
    this.hud.whisper(`${speaker}：${text}`, lasting);
    this.audio.speak(text, who);
  }

  private queueBeat(beat: string, delay: number, then?: () => void): void {
    this.clearBeatTimer();
    this.beatTimer = window.setTimeout(() => {
      this.beatTimer = 0;
      if (then) then();
      else this.setBeat(beat);
    }, delay);
  }

  private clearBeatTimer(): void {
    if (this.beatTimer) {
      window.clearTimeout(this.beatTimer);
      this.beatTimer = 0;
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
      'follow-light': '远处有一线暖光。',
      meet: '请你……给我画一只羊。',
      together: '我们在沙丘上一起走。',
      'make-box': '有些羊，要放在盒子里才看得见。',
      farewell: '星星亮起来了。',
      done: '故事还在继续。',
    };
    if (this.beat.startsWith('draw-sheep') || this.beat.startsWith('react-sheep')) {
      this.trailEl.textContent = '请你……给我画一只羊。';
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
    this.setBeat('farewell');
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
    this.clearBeatTimer();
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
    this.dialogueOpen = true;
    this.root.querySelector('.chapter-dialogue')?.classList.remove('hidden');
  }

  private hideDialogue(): void {
    this.dialogueOpen = false;
    this.root.querySelector('.chapter-dialogue')?.classList.add('hidden');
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
    if (index === 1) return '这只小羊看起来没什么精神……能再画一只吗？';
    if (index === 2) return '这不像绵羊，倒像长了角。再试一次好不好？';
    return '这只看起来太老啦。我想要一只可以陪我很久的小羊。也许……做一个盒子更好。';
  }
}
