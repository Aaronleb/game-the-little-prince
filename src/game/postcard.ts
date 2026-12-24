import { DEFAULT_QUOTE, POSTCARDS } from './constants';
import type { GameSave } from './types';

export function unlockedQuotes(save: GameSave): string[] {
  const quotes = POSTCARDS.filter((card) => save.postcards.includes(card.id)).map((card) => card.quote);
  return quotes.length > 0 ? quotes : [DEFAULT_QUOTE];
}

export function composePostcard(
  frame: HTMLCanvasElement,
  sunsets: number,
  quote: string,
): HTMLCanvasElement {
  const width = 1200;
  const height = 780;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#f4e6cc';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#efe0c4';
  ctx.fillRect(28, 28, width - 56, height - 56);

  const photoX = 64;
  const photoY = 64;
  const photoW = width - 128;
  const photoH = 500;
  ctx.fillStyle = '#1a1224';
  ctx.fillRect(photoX, photoY, photoW, photoH);

  const scale = Math.max(photoW / frame.width, photoH / frame.height);
  const dw = frame.width * scale;
  const dh = frame.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(photoX, photoY, photoW, photoH);
  ctx.clip();
  ctx.drawImage(frame, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 2, dw, dh);
  ctx.restore();

  ctx.strokeStyle = '#c9a36a';
  ctx.lineWidth = 6;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  ctx.fillStyle = '#6a4630';
  ctx.font = '28px "Songti SC", "Noto Serif SC", serif';
  ctx.fillText('B612 · 日落明信片', 72, 610);

  ctx.fillStyle = '#8a5a32';
  ctx.font = '22px "PingFang SC", "Noto Sans SC", sans-serif';
  wrapText(ctx, quote, 72, 652, width - 280, 32);

  ctx.save();
  ctx.translate(width - 150, 650);
  ctx.rotate(-0.12);
  ctx.strokeStyle = '#b85a3a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#b85a3a';
  ctx.font = '18px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('日落', 0, -8);
  ctx.font = '22px "PingFang SC", sans-serif';
  ctx.fillText(`${sunsets} 次`, 0, 20);
  ctx.restore();

  return canvas;
}

export function downloadPostcard(canvas: HTMLCanvasElement, sunsets: number): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `B612日落明信片-${sunsets}.png`;
    link.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): void {
  const chars = [...text];
  let line = '';
  let yy = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}
