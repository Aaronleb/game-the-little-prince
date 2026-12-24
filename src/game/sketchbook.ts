export type GuideKind = 'boa' | 'sheep';

const COLORS = ['#c45c3e', '#e0a14a', '#6f9a45', '#3f6f8c', '#5a3a28'];
const SIZES = [4, 9, 16];
const PAPER = '#f6edd8';

export class Sketchbook {
  readonly root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private guide: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private guideCtx: CanvasRenderingContext2D;
  private color = COLORS[0];
  private size = SIZES[1];
  private drawing = false;
  private last: { x: number; y: number } | null = null;
  private undoStack: ImageData[] = [];
  private guideOn = true;
  private guideKind: GuideKind = 'boa';
  private onSubmit: ((dataUrl: string) => void) | null = null;

  constructor(app: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'sketch-overlay hidden';
    this.root.innerHTML = `
      <div class="sketch-card">
        <div class="sketch-head">
          <strong id="sketch-title">自由手绘画板</strong>
          <button type="button" id="sketch-guide">参考虚线：开</button>
        </div>
        <p class="sketch-hint" id="sketch-hint">在纸上画几笔，画好后才能交出去。</p>
        <div class="sketch-stage">
          <canvas id="sketch-canvas" width="720" height="480"></canvas>
          <canvas id="sketch-guide-canvas" width="720" height="480"></canvas>
        </div>
        <div class="sketch-tools">
          <div class="swatches" id="sketch-colors"></div>
          <div class="row" id="sketch-sizes"></div>
          <div class="row">
            <button type="button" id="sketch-undo">撤销</button>
            <button type="button" id="sketch-clear">清空</button>
            <button type="button" id="sketch-submit">完成</button>
          </div>
        </div>
      </div>
    `;
    app.appendChild(this.root);

    this.canvas = this.root.querySelector('#sketch-canvas')!;
    this.guide = this.root.querySelector('#sketch-guide-canvas')!;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    const guideCtx = this.guide.getContext('2d');
    if (!ctx || !guideCtx) throw new Error('画板无法启动');
    this.ctx = ctx;
    this.guideCtx = guideCtx;
    this.paintPaper();

    const colors = this.root.querySelector('#sketch-colors')!;
    COLORS.forEach((color, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.style.background = color;
      btn.setAttribute('aria-label', `颜色 ${index + 1}`);
      btn.addEventListener('click', () => {
        this.color = color;
      });
      colors.appendChild(btn);
    });

    const sizes = this.root.querySelector('#sketch-sizes')!;
    SIZES.forEach((size, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = index === 0 ? '细笔' : index === 1 ? '中笔' : '粗笔';
      btn.addEventListener('click', () => {
        this.size = size;
      });
      sizes.appendChild(btn);
    });

    this.root.querySelector('#sketch-undo')!.addEventListener('click', () => this.undo());
    this.root.querySelector('#sketch-clear')!.addEventListener('click', () => this.clear());
    this.root.querySelector('#sketch-guide')!.addEventListener('click', () => {
      this.guideOn = !this.guideOn;
      this.drawGuide();
      (this.root.querySelector('#sketch-guide') as HTMLButtonElement).textContent =
        this.guideOn ? '参考虚线：开' : '参考虚线：关';
    });
    this.root.querySelector('#sketch-submit')!.addEventListener('click', () => this.submit());

    this.canvas.addEventListener('pointerdown', (event) => this.start(event));
    this.canvas.addEventListener('pointermove', (event) => this.move(event));
    this.canvas.addEventListener('pointerup', () => this.end());
    this.canvas.addEventListener('pointercancel', () => this.end());
  }

  open(options: {
    title: string;
    submitLabel: string;
    guide: GuideKind;
    hint?: string;
    onSubmit: (dataUrl: string) => void;
  }): void {
    this.guideKind = options.guide;
    this.onSubmit = options.onSubmit;
    (this.root.querySelector('#sketch-title') as HTMLElement).textContent = options.title;
    const submit = this.root.querySelector('#sketch-submit') as HTMLButtonElement;
    submit.dataset.label = options.submitLabel;
    submit.textContent = options.submitLabel;
    (this.root.querySelector('#sketch-hint') as HTMLElement).textContent =
      options.hint ?? '在纸上画几笔，画好后才能交出去。';
    this.clear(false);
    this.drawGuide();
    this.refreshSubmit();
    this.root.classList.remove('hidden');
    document.body.classList.add('sketch-open');
  }

  close(): void {
    this.root.classList.add('hidden');
    document.body.classList.remove('sketch-open');
    this.onSubmit = null;
  }

  isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  hasInk(): boolean {
    const data = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] < 230 || data[i + 1] < 220 || data[i + 2] < 190) ink += 1;
      if (ink > 40) return true;
    }
    return false;
  }

  private submit(): void {
    if (!this.hasInk()) return;
    const url = this.canvas.toDataURL('image/jpeg', 0.74);
    this.onSubmit?.(url);
    this.close();
  }

  private start(event: PointerEvent): void {
    this.canvas.setPointerCapture(event.pointerId);
    this.pushUndo();
    this.drawing = true;
    this.last = this.point(event);
    this.dot(this.last.x, this.last.y);
  }

  private move(event: PointerEvent): void {
    if (!this.drawing || !this.last) return;
    const next = this.point(event);
    this.ctx.strokeStyle = this.color;
    this.ctx.lineWidth = this.size;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.beginPath();
    this.ctx.moveTo(this.last.x, this.last.y);
    this.ctx.lineTo(next.x, next.y);
    this.ctx.stroke();
    this.last = next;
  }

  private end(): void {
    this.drawing = false;
    this.last = null;
    this.refreshSubmit();
  }

  private refreshSubmit(): void {
    const submit = this.root.querySelector('#sketch-submit') as HTMLButtonElement;
    const ready = this.hasInk();
    submit.disabled = !ready;
    submit.textContent = ready ? submit.dataset.label || submit.textContent : '先在纸上画几笔';
    if (ready && submit.dataset.label) submit.textContent = submit.dataset.label;
  }

  private dot(x: number, y: number): void {
    this.ctx.fillStyle = this.color;
    this.ctx.beginPath();
    this.ctx.arc(x, y, this.size / 2, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private point(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  private pushUndo(): void {
    this.undoStack.push(this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height));
    if (this.undoStack.length > 24) this.undoStack.shift();
  }

  private undo(): void {
    const prev = this.undoStack.pop();
    if (prev) this.ctx.putImageData(prev, 0, 0);
    this.refreshSubmit();
  }

  private clear(saveUndo = true): void {
    if (saveUndo) this.pushUndo();
    this.paintPaper();
    this.refreshSubmit();
  }

  private paintPaper(): void {
    this.ctx.fillStyle = PAPER;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private drawGuide(): void {
    this.guideCtx.clearRect(0, 0, this.guide.width, this.guide.height);
    if (!this.guideOn) return;
    this.guideCtx.save();
    this.guideCtx.strokeStyle = 'rgba(120, 84, 52, 0.38)';
    this.guideCtx.lineWidth = 3;
    this.guideCtx.setLineDash([8, 10]);
    if (this.guideKind === 'boa') {
      this.guideCtx.beginPath();
      this.guideCtx.moveTo(88, 338);
      this.guideCtx.bezierCurveTo(168, 358, 268, 362, 360, 360);
      this.guideCtx.bezierCurveTo(452, 362, 552, 358, 632, 338);
      this.guideCtx.quadraticCurveTo(656, 322, 628, 308);
      this.guideCtx.lineTo(534, 300);
      this.guideCtx.bezierCurveTo(522, 248, 468, 128, 360, 122);
      this.guideCtx.bezierCurveTo(252, 128, 198, 248, 186, 300);
      this.guideCtx.lineTo(92, 308);
      this.guideCtx.quadraticCurveTo(64, 322, 88, 338);
      this.guideCtx.stroke();
    } else {
      this.guideCtx.beginPath();
      this.guideCtx.ellipse(340, 260, 120, 78, 0, 0, Math.PI * 2);
      this.guideCtx.stroke();
      this.guideCtx.beginPath();
      this.guideCtx.ellipse(470, 230, 42, 36, 0, 0, Math.PI * 2);
      this.guideCtx.stroke();
      this.guideCtx.beginPath();
      this.guideCtx.moveTo(280, 320);
      this.guideCtx.lineTo(270, 370);
      this.guideCtx.moveTo(330, 328);
      this.guideCtx.lineTo(330, 378);
      this.guideCtx.moveTo(380, 322);
      this.guideCtx.lineTo(390, 372);
      this.guideCtx.stroke();
    }
    this.guideCtx.restore();
  }
}
