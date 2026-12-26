import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { ComicPage, ComicProject } from '../types/comic';
import { PAPER_TONE_STYLES } from './layouts';
import { renderPanelIllustrationUrl } from './comicArtRenderer';

const CANVAS_W = 1200;
const CANVAS_H = 1600;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = src;
  });
}

function drawCoverFit(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / (img.height || 1);
  const boxRatio = w / (h || 1);
  let dw = w;
  let dh = h;
  let dx = x;
  let dy = y;
  if (imgRatio > boxRatio) {
    dh = h;
    dw = h * imgRatio;
    dx = x - (dw - w) / 2;
  } else {
    dw = w;
    dh = w / imgRatio;
    dy = y - (dh - h) / 2;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderCoverToCanvas(project: ComicProject): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18181B';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const src =
    project.cover.imageUrl ||
    renderPanelIllustrationUrl(
      project.cover.sceneSpec,
      project.characters,
      project.artStyle,
      900,
      1200,
      `cover_${project.id}`
    );

  try {
    const img = await loadImage(src);
    drawCoverFit(ctx, img, 0, 0, CANVAS_W, CANVAS_H);
  } catch {
    ctx.fillStyle = project.cover.accentColor || '#D93829';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // Top gradient scrim for title contrast
  const topGrad = ctx.createLinearGradient(0, 0, 0, 520);
  topGrad.addColorStop(0, 'rgba(15,15,20,0.88)');
  topGrad.addColorStop(0.65, 'rgba(15,15,20,0.45)');
  topGrad.addColorStop(1, 'rgba(15,15,20,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, CANVAS_W, 520);

  // Bottom scrim for tagline & credit
  const botGrad = ctx.createLinearGradient(0, CANVAS_H - 320, 0, CANVAS_H);
  botGrad.addColorStop(0, 'rgba(15,15,20,0)');
  botGrad.addColorStop(1, 'rgba(15,15,20,0.88)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, CANVAS_H - 320, CANVAS_W, 320);

  // Accent bar
  ctx.fillStyle = project.cover.accentColor || '#D93829';
  ctx.fillRect(68, 66, 92, 10);

  // Issue & Genre meta
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(`${project.cover.issueNumber || '#01'} · ${project.genre.toUpperCase()}`, 180, 82);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 104px "Bricolage Grotesque", sans-serif';
  const titleLines = wrapLines(ctx, project.cover.title.toUpperCase(), CANVAS_W - 136);
  titleLines.slice(0, 3).forEach((line, i) => {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    ctx.fillText(line, 68, 200 + i * 108);
  });
  ctx.shadowBlur = 0;

  if (project.cover.subtitle) {
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(project.cover.subtitle, 68, 200 + Math.min(3, titleLines.length) * 108 - 30);
  }

  // Tagline & Author at bottom
  if (project.cover.tagline) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
    const tagLines = wrapLines(ctx, project.cover.tagline, CANVAS_W - 140);
    tagLines.slice(0, 2).forEach((line, i) => {
      ctx.fillText(line, 68, CANVAS_H - 140 + i * 44);
    });
  }

  ctx.fillStyle = 'rgba(244,244,245,0.82)';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillText(`BY ${project.cover.author || 'INKFRAME STUDIO'}`.toUpperCase(), 68, CANVAS_H - 56);

  // Outer comic border
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, CANVAS_W - 10, CANVAS_H - 10);

  return canvas;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function computePanelRects(page: ComicPage, innerX: number, innerY: number, innerW: number, innerH: number): Rect[] {
  const g = page.gutter * 1.5;
  const n = page.panels.length;
  if (n === 0) return [];
  if (page.layout === 'splash-full' || n === 1) {
    return [{ x: innerX, y: innerY, w: innerW, h: innerH }];
  }
  if (page.layout === 'wide-strips') {
    const ph = (innerH - g * (n - 1)) / n;
    return page.panels.map((_, i) => ({ x: innerX, y: innerY + i * (ph + g), w: innerW, h: ph }));
  }
  if (page.layout === 'hero-top' && n >= 4) {
    const h1 = innerH * 0.36;
    const h2 = innerH * 0.32;
    const h3 = innerH - h1 - h2 - g * 2;
    const halfW = (innerW - g) / 2;
    return [
      { x: innerX, y: innerY, w: innerW, h: h1 },
      { x: innerX, y: innerY + h1 + g, w: halfW, h: h2 },
      { x: innerX + halfW + g, y: innerY + h1 + g, w: halfW, h: h2 },
      { x: innerX, y: innerY + h1 + h2 + g * 2, w: innerW, h: h3 },
    ];
  }
  if (page.layout === 'manga-split' && n >= 4) {
    const topH = innerH * 0.65;
    const botH = innerH - topH - g;
    const leftW = (innerW - g) * 0.53;
    const rightW = innerW - leftW - g;
    const halfTopH = (topH - g) / 2;
    return [
      { x: innerX, y: innerY, w: leftW, h: topH },
      { x: innerX + leftW + g, y: innerY, w: rightW, h: halfTopH },
      { x: innerX + leftW + g, y: innerY + halfTopH + g, w: rightW, h: halfTopH },
      { x: innerX, y: innerY + topH + g, w: innerW, h: botH },
    ];
  }

  const cols = 2;
  const rows = Math.ceil(n / cols);
  const pw = (innerW - g * (cols - 1)) / cols;
  const ph = (innerH - g * (rows - 1)) / rows;
  return page.panels.map((_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const isLastOdd = n % 2 === 1 && i === n - 1;
    return {
      x: innerX + c * (pw + g),
      y: innerY + r * (ph + g),
      w: isLastOdd ? innerW : pw,
      h: ph,
    };
  });
}

export async function renderPageToCanvas(project: ComicProject, page: ComicPage): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d')!;
  const tone = PAPER_TONE_STYLES[page.paperTone] ?? PAPER_TONE_STYLES.white;

  ctx.fillStyle = tone.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const margin = 56;
  const headerH = 54;
  const footerH = page.showPageNumber ? 48 : 16;

  // Header
  ctx.fillStyle = tone.text;
  ctx.globalAlpha = 0.72;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(page.sceneTitle || project.title, margin, 48);
  ctx.textAlign = 'right';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(project.title.toUpperCase(), CANVAS_W - margin, 48);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;

  const rects = computePanelRects(
    page,
    margin,
    margin + headerH,
    CANVAS_W - margin * 2,
    CANVAS_H - margin * 2 - headerH - footerH
  );

  for (let i = 0; i < page.panels.length; i++) {
    const panel = page.panels[i];
    const r = rects[i];
    if (!r) continue;

    ctx.fillStyle = '#18181B';
    ctx.fillRect(r.x, r.y, r.w, r.h);

    const src =
      panel.imageUrl ||
      renderPanelIllustrationUrl(panel.sceneSpec, project.characters, project.artStyle, 900, 620, panel.id);
    try {
      const img = await loadImage(src);
      drawCoverFit(ctx, img, r.x, r.y, r.w, r.h);
    } catch {
      ctx.fillStyle = '#27272A';
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }

    // Narration box
    if (panel.narration.trim()) {
      ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
      const maxCapW = r.w - 36;
      const lines = wrapLines(ctx, panel.narration, maxCapW - 24);
      const boxH = lines.length * 28 + 20;
      const boxW = Math.min(maxCapW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32);
      const bx = r.x + 16;
      const by = panel.narrationPosition === 'bottom' ? r.y + r.h - boxH - 16 : r.y + 16;
      ctx.fillStyle = tone.captionBg;
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = tone.border;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.fillStyle = tone.captionText;
      lines.forEach((line, li) => {
        ctx.fillText(line, bx + 16, by + 32 + li * 28);
      });
    }

    // Speech bubbles
    for (const bubble of panel.bubbles) {
      if (!bubble.text.trim()) continue;
      const bxCenter = r.x + (bubble.x / 100) * r.w;
      const byCenter = r.y + (bubble.y / 100) * r.h;
      const maxBW = Math.max(170, (bubble.widthPct / 100) * r.w);
      ctx.font = bubble.style === 'shout' ? '800 22px "Bricolage Grotesque", sans-serif' : '600 20px "Plus Jakarta Sans", sans-serif';
      const lines = wrapLines(ctx, bubble.text, maxBW - 32);
      const bw = Math.min(maxBW, Math.max(110, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 38));
      const bh = lines.length * 26 + 30;
      const bx = Math.min(r.x + r.w - bw - 12, Math.max(r.x + 12, bxCenter - bw / 2));
      const by = Math.min(r.y + r.h - bh - 12, Math.max(r.y + 12, byCenter - bh / 2));

      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = bubble.style === 'whisper' ? 2 : 3.5;
      if (bubble.style === 'thought' || bubble.style === 'whisper') {
        ctx.setLineDash([7, 5]);
      }
      roundRectPath(ctx, bx, by, bw, bh, bubble.style === 'shout' ? 8 : 24);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#18181B';
      ctx.textAlign = 'center';
      lines.forEach((line, li) => {
        ctx.fillText(line, bx + bw / 2, by + 34 + li * 26);
      });
      ctx.restore();
    }

    // SFX lettering
    if (panel.sfx.trim()) {
      const sx = r.x + (panel.sfxX / 100) * r.w;
      const sy = r.y + (panel.sfxY / 100) * r.h;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.14);
      ctx.font = '800 44px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#18181B';
      ctx.strokeText(panel.sfx.toUpperCase(), 0, 0);
      ctx.fillStyle = panel.sfxColor || '#F59E0B';
      ctx.fillText(panel.sfx.toUpperCase(), 0, 0);
      ctx.restore();
    }

    // Panel border
    ctx.strokeStyle = tone.border;
    ctx.lineWidth = Math.max(2, page.borderWidth * 2);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  }

  if (page.showPageNumber) {
    ctx.fillStyle = tone.text;
    ctx.globalAlpha = 0.65;
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`— ${page.pageNumber} —`, CANVAS_W / 2, CANVAS_H - 34);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  return canvas;
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'comic';
}

export async function downloadPageAsPng(
  project: ComicProject,
  target: 'cover' | string
): Promise<void> {
  const canvas =
    target === 'cover'
      ? await renderCoverToCanvas(project)
      : await renderPageToCanvas(
          project,
          project.pages.find((p) => p.id === target) ?? project.pages[0]
        );
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  const label = target === 'cover' ? 'cover' : `page-${project.pages.find((p) => p.id === target)?.pageNumber ?? 1}`;
  a.href = url;
  a.download = `${slugify(project.title)}-${label}.png`;
  a.click();
}

export async function exportComicAsPdf(
  project: ComicProject,
  onProgress?: (label: string) => void
): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: [CANVAS_W, CANVAS_H] });

  onProgress?.('Rendering cover...');
  const coverCanvas = await renderCoverToCanvas(project);
  pdf.addImage(coverCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, CANVAS_W, CANVAS_H);

  for (let i = 0; i < project.pages.length; i++) {
    const page = project.pages[i];
    onProgress?.(`Rendering page ${page.pageNumber} of ${project.pages.length}...`);
    const pageCanvas = await renderPageToCanvas(project, page);
    pdf.addPage([CANVAS_W, CANVAS_H], 'portrait');
    pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, CANVAS_W, CANVAS_H);
  }

  onProgress?.('Saving PDF...');
  pdf.save(`${slugify(project.title)}.pdf`);
}

export async function exportAllPagesAsZip(
  project: ComicProject,
  onProgress?: (label: string) => void
): Promise<void> {
  const zip = new JSZip();

  onProgress?.('Packing cover...');
  const coverCanvas = await renderCoverToCanvas(project);
  const coverData = coverCanvas.toDataURL('image/png').split(',')[1];
  zip.file(`00-cover.png`, coverData, { base64: true });

  for (let i = 0; i < project.pages.length; i++) {
    const page = project.pages[i];
    onProgress?.(`Packing page ${page.pageNumber} of ${project.pages.length}...`);
    const canvas = await renderPageToCanvas(project, page);
    const base64 = canvas.toDataURL('image/png').split(',')[1];
    zip.file(`${String(page.pageNumber).padStart(2, '0')}-page-${page.pageNumber}.png`, base64, {
      base64: true,
    });
  }

  onProgress?.('Generating archive...');
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(project.title)}-pages.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
