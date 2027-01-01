/** An image and its numbered areas drawn as one picture, ready for a message. */
import { compressForChat, fitWithin, type ChatImage } from './chat-image';
import type { ImageMark } from './image-marks';

export type MarkColours = { line: string; ink: string };

/** Of a picture 1000 px long: a larger one gets larger marks, a smaller one keeps readable numbers. */
const LINE = 3;
const HALO = 1.5;
const BADGE_RADIUS = 13;

type Context = Pick<CanvasRenderingContext2D,
  'drawImage' | 'strokeRect' | 'beginPath' | 'arc' | 'fill' | 'stroke' | 'fillText'
  | 'strokeStyle' | 'fillStyle' | 'lineWidth' | 'lineJoin' | 'font' | 'textAlign' | 'textBaseline'>;

export function drawMarks(ctx: Context, width: number, height: number, marks: readonly ImageMark[], { line, ink }: MarkColours): void {
  const unit = Math.max(1, Math.max(width, height) / 1000);
  const radius = BADGE_RADIUS * unit;
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(14 * unit)}px sans-serif`;
  for (const mark of marks) {
    // The wider line under the other one keeps it visible on a picture of its colour.
    for (const [style, thickness] of [[ink, LINE + 2 * HALO], [line, LINE]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = thickness * unit;
      ctx.strokeRect(mark.x * width, mark.y * height, mark.width * width, mark.height * height);
    }
  }
  // After every line: no area crosses out the number of another.
  marks.forEach((mark, i) => {
    const edge = radius + HALO * unit;
    const x = Math.min(width - edge, Math.max(edge, mark.x * width));
    const y = Math.min(height - edge, Math.max(edge, mark.y * height));
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = line;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = HALO * unit;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText(String(i + 1), x, y);
  });
}

/** At its own size, within what a message carries, and encoded as any image of the composer. */
export async function flattenMarks(image: HTMLImageElement, marks: readonly ImageMark[], colours: MarkColours): Promise<ChatImage> {
  const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d unavailable');
  ctx.drawImage(image, 0, 0, width, height);
  drawMarks(ctx, width, height, marks, colours);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('the image could not be encoded');
  return compressForChat(new File([blob], 'annotated.png', { type: 'image/png' }));
}
