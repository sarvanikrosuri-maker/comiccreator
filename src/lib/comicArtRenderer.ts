import type {
  ArtStyle,
  Character,
  PanelCharacterPlacement,
  PanelSceneSpec,
  PropType,
} from '../types/comic';

function esc(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shadeHex(hex: string, amount: number): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '334155';
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getStrokeWidth(style: ArtStyle): number {
  if (style === 'cartoon') return 4.2;
  if (style === 'anime') return 2.1;
  return 3.0;
}

function getInkColor(style: ArtStyle): string {
  if (style === 'graphic-novel') return '#121216';
  if (style === 'anime') return '#1E1B2E';
  return '#18181B';
}

function renderEnvironment(
  spec: PanelSceneSpec,
  style: ArtStyle,
  w: number,
  h: number,
  rand: () => number
): string {
  const ink = getInkColor(style);
  const sw = Math.max(1.4, getStrokeWidth(style) * 0.7);
  const darkBase = shadeHex(spec.skyBottom, -110);
  const midBase = shadeHex(spec.skyTop, -45);
  const glow = spec.accentGlow || '#F59E0B';
  const parts: string[] = [];

  // Celestial element
  if (spec.lighting === 'moonlit' || spec.lighting === 'neon-night' || spec.lighting === 'stormy') {
    const mx = w * (0.2 + rand() * 0.6);
    const my = h * 0.22;
    parts.push(`<circle cx="${mx}" cy="${my}" r="${style === 'anime' ? 56 : 44}" fill="#FEF3C7" opacity="0.16" />`);
    parts.push(`<circle cx="${mx}" cy="${my}" r="28" fill="#FEF9C3" opacity="0.92" />`);
    for (let i = 0; i < (style === 'anime' ? 28 : 14); i++) {
      parts.push(
        `<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h * 0.52).toFixed(1)}" r="${(0.8 + rand() * 1.8).toFixed(1)}" fill="#FFFFFF" opacity="${(0.35 + rand() * 0.55).toFixed(2)}" />`
      );
    }
  } else if (spec.lighting === 'sunset' || spec.lighting === 'foggy-dawn' || spec.lighting === 'daylight') {
    const sx = w * (0.25 + rand() * 0.5);
    const sy = spec.lighting === 'daylight' ? h * 0.2 : h * 0.5;
    parts.push(`<circle cx="${sx}" cy="${sy}" r="110" fill="${glow}" opacity="0.2" />`);
    parts.push(`<circle cx="${sx}" cy="${sy}" r="48" fill="#FEF3C7" opacity="0.88" />`);
  }

  // Stylized clouds for daytime/cartoon/anime
  if (spec.lighting !== 'warm-interior' && spec.environment !== 'ancient-library' && spec.environment !== 'lab-interior') {
    const cloudColor = style === 'cartoon' ? '#FFFFFF' : shadeHex(spec.skyBottom, 28);
    const cloudOp = style === 'cartoon' ? 0.85 : 0.28;
    for (let i = 0; i < 4; i++) {
      const cx = (i * w) / 3.4 + rand() * 60;
      const cy = h * (0.14 + rand() * 0.2);
      const cw = 90 + rand() * 70;
      parts.push(
        `<path d="M${cx},${cy} Q${cx + cw * 0.2},${cy - 28} ${cx + cw * 0.5},${cy - 18} Q${cx + cw * 0.8},${cy - 34} ${cx + cw},${cy} Z" fill="${cloudColor}" opacity="${cloudOp}" ${style === 'cartoon' ? `stroke="${ink}" stroke-width="2.5"` : ''} />`
      );
    }
  }

  switch (spec.environment) {
    case 'city-rooftop':
    case 'harbor-docks': {
      // Distant skyline
      for (let layer = 0; layer < 2; layer++) {
        const yBase = layer === 0 ? h * 0.66 : h * 0.78;
        const col = layer === 0 ? midBase : darkBase;
        let x = -20;
        while (x < w + 40) {
          const bw = 46 + rand() * 68;
          const bh = (layer === 0 ? 120 : 85) + rand() * 145;
          parts.push(`<rect x="${x.toFixed(1)}" y="${(yBase - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh + 180}" fill="${col}" stroke="${ink}" stroke-width="${layer === 0 ? 1.2 : sw}" />`);
          // Pagoda-style or sloped roof detail occasionally
          if (rand() > 0.68) {
            parts.push(`<polygon points="${x - 10},${yBase - bh} ${x + bw / 2},${yBase - bh - 24} ${x + bw + 10},${yBase - bh}" fill="${shadeHex(col, -20)}" stroke="${ink}" stroke-width="${sw * 0.8}" />`);
          }
          // Lit windows
          for (let wy = yBase - bh + 18; wy < yBase - 12; wy += 24) {
            for (let wx = x + 10; wx < x + bw - 14; wx += 18) {
              if (rand() > 0.55) {
                parts.push(`<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="7" height="10" fill="${glow}" opacity="${(0.45 + rand() * 0.5).toFixed(2)}" />`);
              }
            }
          }
          x += bw - 6;
        }
      }
      // Foreground rooftop ledge
      parts.push(`<polygon points="0,${h * 0.8} ${w},${h * 0.76} ${w},${h} 0,${h}" fill="${shadeHex(darkBase, -18)}" stroke="${ink}" stroke-width="${sw + 1}" />`);
      if (spec.environment === 'harbor-docks') {
        parts.push(`<rect x="0" y="${h * 0.72}" width="${w}" height="${h * 0.08}" fill="${shadeHex(spec.skyTop, -30)}" opacity="0.7" />`);
        for (let i = 0; i < 6; i++) {
          const rx = rand() * w;
          parts.push(`<line x1="${rx}" y1="${h * 0.74}" x2="${rx + 45}" y2="${h * 0.74}" stroke="${glow}" stroke-width="2" opacity="0.5" />`);
        }
      } else {
        // Railing posts
        for (let rx = 20; rx < w; rx += 110) {
          parts.push(`<rect x="${rx}" y="${h * 0.72}" width="6" height="58" fill="${shadeHex(darkBase, 12)}" stroke="${ink}" stroke-width="1.5" />`);
        }
        parts.push(`<line x1="0" y1="${h * 0.74}" x2="${w}" y2="${h * 0.70}" stroke="${ink}" stroke-width="4" />`);
      }
      break;
    }

    case 'rainy-alley': {
      // Perspective walls left and right
      parts.push(`<polygon points="0,0 ${w * 0.34},${h * 0.32} ${w * 0.34},${h * 0.74} 0,${h}" fill="${darkBase}" stroke="${ink}" stroke-width="${sw}" />`);
      parts.push(`<polygon points="${w},0 ${w * 0.66},${h * 0.32} ${w * 0.66},${h * 0.74} ${w},${h}" fill="${shadeHex(darkBase, 10)}" stroke="${ink}" stroke-width="${sw}" />`);
      // Wet cobbled street floor
      parts.push(`<polygon points="0,${h} ${w * 0.34},${h * 0.74} ${w * 0.66},${h * 0.74} ${w},${h}" fill="${shadeHex(darkBase, -26)}" stroke="${ink}" stroke-width="${sw}" />`);
      // Neon / lantern signs on walls
      const signCoords = [
        [w * 0.14, h * 0.25, 34, 88],
        [w * 0.8, h * 0.22, 32, 92],
        [w * 0.26, h * 0.38, 22, 54],
        [w * 0.71, h * 0.36, 22, 56],
      ];
      signCoords.forEach(([sx, sy, swidth, sheight], i) => {
        const sc = i % 2 === 0 ? glow : '#F97316';
        parts.push(`<rect x="${sx}" y="${sy}" width="${swidth}" height="${sheight}" rx="6" fill="${sc}" opacity="0.22" />`);
        parts.push(`<rect x="${sx + 4}" y="${sy + 4}" width="${swidth - 8}" height="${sheight - 8}" rx="4" fill="${shadeHex(sc, 40)}" stroke="${ink}" stroke-width="2" />`);
        // Street puddle reflection
        parts.push(`<ellipse cx="${sx + swidth * 0.5}" cy="${h * (0.86 + (i % 2) * 0.05)}" rx="28" ry="8" fill="${sc}" opacity="0.28" />`);
      });
      // Overhead cables
      parts.push(`<path d="M0,${h * 0.14} Q${w * 0.5},${h * 0.32} ${w},${h * 0.16}" fill="none" stroke="${ink}" stroke-width="2" opacity="0.8" />`);
      parts.push(`<path d="M0,${h * 0.2} Q${w * 0.5},${h * 0.36} ${w},${h * 0.24}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.7" />`);
      break;
    }

    case 'clocktower':
    case 'ancient-library': {
      // Warm arched windows / towering gears or bookshelves
      parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${darkBase}" opacity="0.45" />`);
      const archCount = 3;
      for (let i = 0; i < archCount; i++) {
        const ax = w * (0.18 + i * 0.32);
        parts.push(`<path d="M${ax - 75},${h * 0.8} L${ax - 75},${h * 0.28} A75,75 0 0 1 ${ax + 75},${h * 0.28} L${ax + 75},${h * 0.8} Z" fill="${spec.skyTop}" stroke="${ink}" stroke-width="${sw}" opacity="0.85" />`);
      }
      if (spec.environment === 'clocktower') {
        // Giant gear silhouettes
        for (const [gx, gy, gr] of [
          [w * 0.18, h * 0.26, 95],
          [w * 0.84, h * 0.42, 120],
        ]) {
          parts.push(`<circle cx="${gx}" cy="${gy}" r="${gr}" fill="none" stroke="${shadeHex(glow, -40)}" stroke-width="14" opacity="0.35" stroke-dasharray="22 14" />`);
          parts.push(`<circle cx="${gx}" cy="${gy}" r="${gr * 0.65}" fill="none" stroke="${ink}" stroke-width="${sw}" opacity="0.4" />`);
        }
      } else {
        // Bookcase shelves
        for (let sx = 0; sx < w; sx += 160) {
          parts.push(`<rect x="${sx}" y="${h * 0.12}" width="26" height="${h * 0.72}" fill="${shadeHex(darkBase, -12)}" stroke="${ink}" stroke-width="2" />`);
        }
        for (let sy = h * 0.2; sy < h * 0.75; sy += 60) {
          parts.push(`<rect x="0" y="${sy}" width="${w}" height="10" fill="${shadeHex(darkBase, -20)}" stroke="${ink}" stroke-width="1.5" />`);
        }
      }
      // Floor
      parts.push(`<rect x="0" y="${h * 0.78}" width="${w}" height="${h * 0.22}" fill="${shadeHex(darkBase, -24)}" stroke="${ink}" stroke-width="${sw}" />`);
      break;
    }

    case 'forest-path':
    case 'mountain-peak': {
      // Mountain ranges
      parts.push(`<polygon points="0,${h * 0.72} ${w * 0.22},${h * 0.34} ${w * 0.48},${h * 0.64} ${w * 0.74},${h * 0.28} ${w},${h * 0.66} ${w},${h} 0,${h}" fill="${midBase}" stroke="${ink}" stroke-width="${sw}" />`);
      parts.push(`<polygon points="0,${h * 0.78} ${w * 0.3},${h * 0.52} ${w * 0.58},${h * 0.72} ${w * 0.88},${h * 0.46} ${w},${h * 0.75} ${w},${h} 0,${h}" fill="${darkBase}" stroke="${ink}" stroke-width="${sw}" />`);
      if (spec.environment === 'forest-path') {
        for (let i = 0; i < 6; i++) {
          const tx = i < 3 ? 25 + i * 70 : w - 25 - (i - 3) * 70;
          const tw = 24 + rand() * 18;
          parts.push(`<rect x="${tx}" y="${h * 0.1}" width="${tw}" height="${h * 0.78}" fill="${shadeHex(darkBase, -20)}" stroke="${ink}" stroke-width="${sw}" />`);
          parts.push(`<circle cx="${tx + tw / 2}" cy="${h * 0.18}" r="${60 + rand() * 30}" fill="${shadeHex(midBase, 12)}" stroke="${ink}" stroke-width="${sw * 0.7}" opacity="0.85" />`);
        }
        parts.push(`<polygon points="${w * 0.38},${h * 0.76} ${w * 0.62},${h * 0.76} ${w * 0.86},${h} ${w * 0.14},${h}" fill="${shadeHex(spec.skyBottom, -55)}" opacity="0.8" />`);
      }
      break;
    }

    case 'space-station':
    case 'lab-interior': {
      // Sci-fi bulkhead panels & viewport
      parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${darkBase}" opacity="0.35" />`);
      parts.push(`<rect x="${w * 0.1}" y="${h * 0.1}" width="${w * 0.8}" height="${h * 0.58}" rx="18" fill="${spec.skyTop}" stroke="${ink}" stroke-width="${sw + 2}" />`);
      // Planet arc inside viewport
      parts.push(`<circle cx="${w * 0.7}" cy="${h * 0.8}" r="${h * 0.62}" fill="${spec.skyBottom}" opacity="0.45" />`);
      parts.push(`<circle cx="${w * 0.7}" cy="${h * 0.8}" r="${h * 0.62}" fill="none" stroke="${glow}" stroke-width="5" opacity="0.65" />`);
      // Console grid floor
      parts.push(`<polygon points="0,${h} ${w * 0.14},${h * 0.74} ${w * 0.86},${h * 0.74} ${w},${h}" fill="${shadeHex(darkBase, -20)}" stroke="${ink}" stroke-width="${sw}" />`);
      for (let gx = 0.2; gx <= 0.8; gx += 0.15) {
        parts.push(`<line x1="${w * gx}" y1="${h * 0.74}" x2="${w * (gx + (gx - 0.5) * 0.55)}" y2="${h}" stroke="${glow}" stroke-width="1.5" opacity="0.35" />`);
      }
      break;
    }

    case 'coffee-shop':
    case 'school-courtyard': {
      // Warm architectural interior / sunlit courtyard
      parts.push(`<rect x="0" y="${h * 0.14}" width="${w}" height="${h * 0.62}" fill="${shadeHex(spec.skyBottom, -20)}" opacity="0.4" />`);
      for (let wx = 48; wx < w - 80; wx += 230) {
        parts.push(`<rect x="${wx}" y="${h * 0.14}" width="160" height="${h * 0.46}" fill="${spec.skyTop}" stroke="${ink}" stroke-width="${sw}" opacity="0.85" />`);
        parts.push(`<line x1="${wx + 80}" y1="${h * 0.14}" x2="${wx + 80}" y2="${h * 0.6}" stroke="${ink}" stroke-width="2.5" />`);
        parts.push(`<line x1="${wx}" y1="${h * 0.37}" x2="${wx + 160}" y2="${h * 0.37}" stroke="${ink}" stroke-width="2.5" />`);
      }
      parts.push(`<rect x="0" y="${h * 0.74}" width="${w}" height="${h * 0.26}" fill="${shadeHex(darkBase, -10)}" stroke="${ink}" stroke-width="${sw}" />`);
      break;
    }

    case 'desert-ruins':
    default: {
      // Sweeping dunes + ancient monoliths
      parts.push(`<path d="M0,${h * 0.68} Q${w * 0.3},${h * 0.56} ${w * 0.62},${h * 0.68} T${w},${h * 0.62} L${w},${h} L0,${h} Z" fill="${midBase}" stroke="${ink}" stroke-width="${sw}" />`);
      for (const [px, ph] of [
        [w * 0.18, 175],
        [w * 0.78, 220],
        [w * 0.88, 130],
      ]) {
        parts.push(`<rect x="${px}" y="${h * 0.7 - ph}" width="36" height="${ph}" fill="${darkBase}" stroke="${ink}" stroke-width="${sw}" />`);
      }
      parts.push(`<path d="M0,${h * 0.8} Q${w * 0.45},${h * 0.68} ${w},${h * 0.82} L${w},${h} L0,${h} Z" fill="${shadeHex(darkBase, -14)}" stroke="${ink}" stroke-width="${sw}" />`);
      break;
    }
  }

  return parts.join('');
}

function renderProp(prop: PropType, x: number, y: number, glow: string, ink: string): string {
  switch (prop) {
    case 'lantern':
      return `<g transform="translate(${x},${y})">
        <circle cx="0" cy="14" r="36" fill="${glow}" opacity="0.32" />
        <line x1="0" y1="-10" x2="0" y2="2" stroke="${ink}" stroke-width="2.5" />
        <ellipse cx="0" cy="16" rx="13" ry="18" fill="${glow}" stroke="${ink}" stroke-width="2.5" />
        <ellipse cx="0" cy="16" rx="7" ry="13" fill="#FEF9C3" opacity="0.85" />
        <rect x="-8" y="-2" width="16" height="5" fill="#27272A" />
        <rect x="-8" y="31" width="16" height="5" fill="#27272A" />
      </g>`;
    case 'compass':
      return `<g transform="translate(${x},${y})">
        <circle cx="0" cy="0" r="18" fill="${glow}" opacity="0.28" />
        <circle cx="0" cy="0" r="11" fill="#FDE68A" stroke="${ink}" stroke-width="2.2" />
        <polygon points="0,-7 3,0 0,7 -3,0" fill="#DC2626" />
      </g>`;
    case 'book':
      return `<g transform="translate(${x},${y}) rotate(-10)">
        <rect x="-15" y="-11" width="30" height="22" rx="2" fill="#FEF3C7" stroke="${ink}" stroke-width="2.2" />
        <line x1="0" y1="-11" x2="0" y2="11" stroke="${ink}" stroke-width="2" />
      </g>`;
    case 'sword':
      return `<g transform="translate(${x},${y}) rotate(-28)">
        <rect x="-3" y="-56" width="6" height="54" fill="#E2E8F0" stroke="${ink}" stroke-width="2" />
        <rect x="-12" y="-4" width="24" height="5" fill="${glow}" stroke="${ink}" stroke-width="1.8" />
        <rect x="-3" y="1" width="6" height="16" fill="#3F3F46" stroke="${ink}" stroke-width="1.8" />
      </g>`;
    case 'hologram':
      return `<g transform="translate(${x},${y})">
        <polygon points="-24,-10 0,-36 24,-10 0,16" fill="${glow}" opacity="0.4" stroke="${glow}" stroke-width="2" />
        <circle cx="0" cy="-10" r="9" fill="#FFFFFF" opacity="0.7" />
      </g>`;
    case 'umbrella':
      return `<g transform="translate(${x},${y - 34})">
        <line x1="0" y1="0" x2="0" y2="56" stroke="${ink}" stroke-width="3" />
        <path d="M-48,0 Q0,-46 48,0 Z" fill="#D93829" stroke="${ink}" stroke-width="2.5" />
      </g>`;
    case 'key':
      return `<g transform="translate(${x},${y}) rotate(20)">
        <circle cx="-10" cy="0" r="8" fill="${glow}" stroke="${ink}" stroke-width="2" />
        <line x1="-2" y1="0" x2="18" y2="0" stroke="${ink}" stroke-width="3" />
        <line x1="12" y1="0" x2="12" y2="7" stroke="${ink}" stroke-width="2.5" />
      </g>`;
    default:
      return '';
  }
}

function renderCharacterFigure(
  character: Character,
  placement: PanelCharacterPlacement,
  style: ArtStyle,
  cx: number,
  baseY: number,
  scale: number,
  prop: PropType,
  accentGlow: string
): string {
  const dna = character.visualDNA;
  const ink = getInkColor(style);
  const sw = getStrokeWidth(style);
  const flip = placement.facing === 'left' ? -1 : 1;
  const shoulderW = dna.build === 'broad' ? 46 : dna.build === 'slender' ? 32 : dna.build === 'elder' ? 36 : 39;
  const headR = style === 'cartoon' ? 31 : style === 'anime' ? 27 : 26;
  const headY = -126;

  // Dynamic pose tilt & arm angles
  const bodyRotate =
    placement.pose === 'running'
      ? 11
      : placement.pose === 'action-leap'
        ? -14
        : placement.pose === 'thinking'
          ? -3
          : 0;

  const leftArm =
    placement.pose === 'holding-item'
      ? `M${-shoulderW * 0.85},-82 L${-shoulderW - 14},-52 L${-shoulderW - 2},-22`
      : placement.pose === 'running' || placement.pose === 'action-leap'
        ? `M${-shoulderW * 0.85},-82 L${-shoulderW - 26},-60 L${-shoulderW - 38},-86`
        : `M${-shoulderW * 0.85},-82 L${-shoulderW - 8},-34 L${-shoulderW + 4},8`;

  const rightArm =
    placement.pose === 'pointing'
      ? `M${shoulderW * 0.85},-82 L${shoulderW + 30},-86 L${shoulderW + 58},-92`
      : placement.pose === 'holding-item'
        ? `M${shoulderW * 0.85},-82 L${shoulderW + 28},-98 L${shoulderW + 42},-128`
        : placement.pose === 'thinking'
          ? `M${shoulderW * 0.85},-82 L${shoulderW + 18},-96 L14,${headY + 18}`
          : placement.pose === 'running' || placement.pose === 'action-leap'
            ? `M${shoulderW * 0.85},-82 L${shoulderW + 34},-72 L${shoulderW + 48},-46`
            : `M${shoulderW * 0.85},-82 L${shoulderW + 10},-34 L${shoulderW - 2},8`;

  // Eyes & Mouth by expression
  const eyeY = headY + 2;
  const eyeH = style === 'anime' ? 7.5 : style === 'cartoon' ? 6.5 : 4.5;
  const browTilt =
    placement.expression === 'determined' || placement.expression === 'angry'
      ? 5
      : placement.expression === 'worried'
        ? -4
        : placement.expression === 'curious'
          ? 2
          : 0;

  let mouthPath = `M-8,${headY + 17} Q0,${headY + 20} 8,${headY + 17}`;
  if (placement.expression === 'smiling') {
    mouthPath = `M-9,${headY + 15} Q0,${headY + 25} 9,${headY + 15}`;
  } else if (placement.expression === 'surprised') {
    mouthPath = `M-5,${headY + 17} A5,6 0 1 0 5,${headY + 17} A5,6 0 1 0 -5,${headY + 17}`;
  } else if (placement.expression === 'angry') {
    mouthPath = `M-10,${headY + 20} Q0,${headY + 13} 10,${headY + 20}`;
  } else if (placement.expression === 'worried') {
    mouthPath = `M-8,${headY + 20} Q0,${headY + 15} 8,${headY + 20}`;
  }

  // Hair SVG layers
  const hairBack =
    dna.hairStyle === 'long'
      ? `<path d="M${-headR - 6},${headY - 4} Q${-headR - 14},${headY + 52} ${-headR + 8},${headY + 72} L${headR - 8},${headY + 72} Q${headR + 14},${headY + 52} ${headR + 6},${headY - 4} Z" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />`
      : dna.hairStyle === 'bob'
        ? `<path d="M${-headR - 5},${headY - 4} Q${-headR - 9},${headY + 26} ${-headR + 4},${headY + 34} L${headR - 4},${headY + 34} Q${headR + 9},${headY + 26} ${headR + 5},${headY - 4} Z" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />`
        : '';

  let hairFront = '';
  switch (dna.hairStyle) {
    case 'spiky':
      hairFront = `<path d="M${-headR - 2},${headY - 4} L${-headR - 8},${headY - 26} L${-12},${headY - 22} L0,${headY - 42} L12,${headY - 22} L${headR + 8},${headY - 28} L${headR + 2},${headY - 4} Q0,${headY - 12} ${-headR - 2},${headY - 4} Z" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />`;
      break;
    case 'curly':
      hairFront = `<g fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.8}">
        <circle cx="-18" cy="${headY - 16}" r="14" />
        <circle cx="0" cy="${headY - 24}" r="16" />
        <circle cx="18" cy="${headY - 16}" r="14" />
        <circle cx="-24" cy="${headY - 2}" r="10" />
        <circle cx="24" cy="${headY - 2}" r="10" />
      </g>`;
      break;
    case 'bun':
      hairFront = `<circle cx="0" cy="${headY - headR - 8}" r="13" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />
        <path d="M${-headR},${headY - 4} A${headR},${headR} 0 0 1 ${headR},${headY - 4} Q0,${headY - 15} ${-headR},${headY - 4} Z" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />`;
      break;
    case 'bald-elder':
      hairFront = `<path d="M${-headR - 1},${headY - 2} Q${-headR - 4},${headY + 12} ${-headR + 4},${headY + 16}" fill="none" stroke="${dna.hairColor}" stroke-width="6" stroke-linecap="round" />
        <path d="M${headR + 1},${headY - 2} Q${headR + 4},${headY + 12} ${headR - 4},${headY + 16}" fill="none" stroke="${dna.hairColor}" stroke-width="6" stroke-linecap="round" />`;
      break;
    case 'swept':
      hairFront = `<path d="M${-headR},${headY - 2} Q${-headR - 4},${headY - 34} ${headR + 12},${headY - 28} Q${headR + 4},${headY - 6} ${headR},${headY - 2} Q6,${headY - 18} ${-headR},${headY - 2} Z" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />`;
      break;
    case 'bob':
    case 'long':
    case 'short-neat':
    default:
      hairFront = `<path d="M${-headR - 1},${headY - 2} A${headR + 1},${headR + 2} 0 0 1 ${headR + 1},${headY - 2} Q12,${headY - 14} 0,${headY - 8} Q-12,${headY - 16} ${-headR - 1},${headY - 2} Z" fill="${dna.hairColor}" stroke="${ink}" stroke-width="${sw * 0.85}" />`;
      break;
  }

  // Accessories
  let accessorySvg = '';
  if (dna.accessory === 'goggles') {
    accessorySvg = `<g transform="translate(0,${headY - 14})">
      <line x1="${-headR}" y1="0" x2="${headR}" y2="0" stroke="${ink}" stroke-width="4" />
      <circle cx="-11" cy="0" r="9" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2.5" />
      <circle cx="11" cy="0" r="9" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2.5" />
      <circle cx="-11" cy="0" r="5" fill="#93C5FD" opacity="0.75" />
      <circle cx="11" cy="0" r="5" fill="#93C5FD" opacity="0.75" />
    </g>`;
  } else if (dna.accessory === 'glasses') {
    accessorySvg = `<g transform="translate(0,${eyeY})">
      <circle cx="-10" cy="0" r="8" fill="#FFFFFF" fill-opacity="0.25" stroke="${dna.accessoryColor}" stroke-width="2.4" />
      <circle cx="10" cy="0" r="8" fill="#FFFFFF" fill-opacity="0.25" stroke="${dna.accessoryColor}" stroke-width="2.4" />
      <line x1="-2" y1="0" x2="2" y2="0" stroke="${dna.accessoryColor}" stroke-width="2.4" />
    </g>`;
  } else if (dna.accessory === 'scarf') {
    accessorySvg = `<path d="M-24,-96 Q0,-86 24,-96 L20,-78 Q0,-70 -20,-78 Z" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2.4" />
      <path d="M8,-80 L28,-38 L12,-34 L-2,-76 Z" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2.2" />`;
  } else if (dna.accessory === 'hat') {
    accessorySvg = `<ellipse cx="0" cy="${headY - 18}" rx="${headR + 16}" ry="6" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2.5" />
      <rect x="${-headR + 6}" y="${headY - 40}" width="${(headR - 6) * 2}" height="22" rx="4" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2.5" />`;
  } else if (dna.accessory === 'headset') {
    accessorySvg = `<path d="M${-headR - 2},${headY} A${headR + 2},${headR + 4} 0 0 1 ${headR + 2},${headY}" fill="none" stroke="${dna.accessoryColor}" stroke-width="5" />
      <rect x="${-headR - 7}" y="${headY - 8}" width="9" height="18" rx="4" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2" />
      <rect x="${headR - 2}" y="${headY - 8}" width="9" height="18" rx="4" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="2" />`;
  } else if (dna.accessory === 'necklace') {
    accessorySvg = `<path d="M-14,-90 Q0,-66 14,-90" fill="none" stroke="${dna.accessoryColor}" stroke-width="2.4" />
      <circle cx="0" cy="-76" r="5" fill="${dna.accessoryColor}" stroke="${ink}" stroke-width="1.6" />`;
  }

  // Flowing cape/cloak behind body
  const cloakBack =
    dna.outfitStyle === 'cloak' || dna.outfitStyle === 'trenchcoat'
      ? `<path d="M${-shoulderW * 0.9},-86 L${-shoulderW - 22},32 L${shoulderW + 18},32 L${shoulderW * 0.9},-86 Z" fill="${shadeHex(dna.outfitPrimary, -25)}" stroke="${ink}" stroke-width="${sw}" />`
      : '';

  // Torso shape by outfit style
  const outfitTorso = `
    <path d="M${-shoulderW * 0.85},-88 Q0,-98 ${shoulderW * 0.85},-88 L${shoulderW * 0.72},4 L${-shoulderW * 0.72},4 Z" fill="${dna.outfitPrimary}" stroke="${ink}" stroke-width="${sw}" />
    ${
      dna.outfitStyle === 'kimono'
        ? `<path d="M-14,-90 L16,-24 L6,-20 L-22,-86 Z" fill="${dna.outfitSecondary}" stroke="${ink}" stroke-width="2" />
           <rect x="${-shoulderW * 0.76}" y="-28" width="${shoulderW * 1.52}" height="14" fill="${dna.outfitSecondary}" stroke="${ink}" stroke-width="2" />`
        : dna.outfitStyle === 'windbreaker' || dna.outfitStyle === 'hoodie'
          ? `<line x1="0" y1="-90" x2="0" y2="4" stroke="${ink}" stroke-width="2.5" />
             <rect x="${-shoulderW * 0.48}" y="-60" width="14" height="10" rx="2" fill="${dna.outfitSecondary}" stroke="${ink}" stroke-width="1.6" />`
          : dna.outfitStyle === 'armor'
            ? `<polygon points="${-shoulderW * 0.65},-82 ${shoulderW * 0.65},-82 ${shoulderW * 0.42},-32 ${-shoulderW * 0.42},-32" fill="${dna.outfitSecondary}" stroke="${ink}" stroke-width="2.2" />`
            : `<polygon points="-12,-90 0,-60 12,-90" fill="${dna.outfitSecondary}" stroke="${ink}" stroke-width="1.8" />`
    }
  `;

  // Legs
  const legSpread = placement.pose === 'running' || placement.pose === 'action-leap' ? 28 : 13;
  const legs = `
    <path d="M${-shoulderW * 0.35},2 L${-legSpread - 8},96" stroke="${shadeHex(dna.outfitSecondary, -18)}" stroke-width="20" stroke-linecap="round" />
    <path d="M${-shoulderW * 0.35},2 L${-legSpread - 8},96" stroke="${ink}" stroke-width="2" fill="none" opacity="0.6" />
    <path d="M${shoulderW * 0.35},2 L${legSpread + 8},${placement.pose === 'action-leap' ? 72 : 96}" stroke="${shadeHex(dna.outfitSecondary, -18)}" stroke-width="20" stroke-linecap="round" />
  `;

  // Held prop if holding-item or character carries lantern
  const heldProp =
    placement.pose === 'holding-item' && prop !== 'none'
      ? renderProp(prop, shoulderW + 44, -124, accentGlow, ink)
      : dna.accessory === 'lantern'
        ? renderProp('lantern', shoulderW + 14, -12, accentGlow, ink)
        : '';

  return `<g transform="translate(${cx.toFixed(1)},${baseY.toFixed(1)}) scale(${(flip * scale).toFixed(2)},${scale.toFixed(2)}) rotate(${bodyRotate})">
    ${cloakBack}
    ${legs}
    <!-- Arms -->
    <path d="${leftArm}" fill="none" stroke="${ink}" stroke-width="${sw + 14}" stroke-linecap="round" stroke-linejoin="round" />
    <path d="${leftArm}" fill="none" stroke="${dna.outfitPrimary}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />
    ${outfitTorso}
    <path d="${rightArm}" fill="none" stroke="${ink}" stroke-width="${sw + 14}" stroke-linecap="round" stroke-linejoin="round" />
    <path d="${rightArm}" fill="none" stroke="${dna.outfitPrimary}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />
    ${heldProp}
    <!-- Neck -->
    <rect x="-8" y="-108" width="16" height="22" fill="${dna.skinTone}" stroke="${ink}" stroke-width="${sw * 0.7}" />
    ${hairBack}
    <!-- Head -->
    <circle cx="0" cy="${headY}" r="${headR}" fill="${dna.skinTone}" stroke="${ink}" stroke-width="${sw}" />
    <!-- Shading crescent on face for graphic novel depth -->
    ${
      style === 'graphic-novel'
        ? `<path d="M${-headR + 3},${headY - 8} A${headR - 2},${headR - 2} 0 0 0 ${-4},${headY + headR - 3} Q${-headR + 10},${headY + 4} ${-headR + 3},${headY - 8} Z" fill="#18181B" opacity="0.18" />`
        : ''
    }
    <!-- Eyes -->
    <ellipse cx="-9.5" cy="${eyeY}" rx="4.5" ry="${eyeH}" fill="#FFFFFF" stroke="${ink}" stroke-width="1.8" />
    <circle cx="-8.5" cy="${eyeY}" r="${style === 'anime' ? 3.8 : 2.6}" fill="${dna.eyeColor}" />
    <circle cx="-7.2" cy="${eyeY - 1.5}" r="1.2" fill="#FFFFFF" />
    <ellipse cx="10.5" cy="${eyeY}" rx="4.5" ry="${eyeH}" fill="#FFFFFF" stroke="${ink}" stroke-width="1.8" />
    <circle cx="11.5" cy="${eyeY}" r="${style === 'anime' ? 3.8 : 2.6}" fill="${dna.eyeColor}" />
    <circle cx="12.8" cy="${eyeY - 1.5}" r="1.2" fill="#FFFFFF" />
    <!-- Brows -->
    <line x1="-16" y1="${eyeY - 10 - browTilt * 0.5}" x2="-3" y2="${eyeY - 10 + browTilt * 0.5}" stroke="${dna.hairColor}" stroke-width="2.8" stroke-linecap="round" />
    <line x1="4" y1="${eyeY - 10 + browTilt * 0.5}" x2="17" y2="${eyeY - 10 - browTilt * 0.5}" stroke="${dna.hairColor}" stroke-width="2.8" stroke-linecap="round" />
    <!-- Nose & Mouth -->
    <path d="M2,${eyeY + 3} L0,${eyeY + 10} L3,${eyeY + 11}" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.65" />
    <path d="${mouthPath}" fill="${placement.expression === 'surprised' ? '#7F1D1D' : 'none'}" stroke="${ink}" stroke-width="2.2" stroke-linecap="round" />
    ${hairFront}
    ${accessorySvg}
  </g>`;
}

function renderWeather(weather: PanelSceneSpec['weather'], w: number, h: number, rand: () => number): string {
  if (weather === 'none') return '';
  const items: string[] = [];
  if (weather === 'rain') {
    for (let i = 0; i < 42; i++) {
      const rx = rand() * w;
      const ry = rand() * h;
      items.push(`<line x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${(rx - 14).toFixed(1)}" y2="${(ry + 44).toFixed(1)}" stroke="#E0F2FE" stroke-width="1.6" opacity="${(0.28 + rand() * 0.35).toFixed(2)}" />`);
    }
  } else if (weather === 'snow') {
    for (let i = 0; i < 36; i++) {
      items.push(`<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h).toFixed(1)}" r="${(1.8 + rand() * 3.2).toFixed(1)}" fill="#FFFFFF" opacity="0.72" />`);
    }
  } else if (weather === 'embers') {
    for (let i = 0; i < 28; i++) {
      items.push(`<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h).toFixed(1)}" r="${(1.8 + rand() * 3.5).toFixed(1)}" fill="#F59E0B" opacity="${(0.45 + rand() * 0.5).toFixed(2)}" />`);
    }
  } else if (weather === 'petals') {
    for (let i = 0; i < 22; i++) {
      const px = rand() * w;
      const py = rand() * h;
      items.push(`<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="6" ry="3" transform="rotate(${Math.round(rand() * 180)} ${px.toFixed(1)} ${py.toFixed(1)})" fill="#FBCFE8" opacity="0.82" />`);
    }
  } else if (weather === 'dust') {
    for (let i = 0; i < 30; i++) {
      items.push(`<circle cx="${(rand() * w).toFixed(1)}" cy="${(rand() * h).toFixed(1)}" r="${(1.2 + rand() * 2.4).toFixed(1)}" fill="#FEF3C7" opacity="0.4" />`);
    }
  }
  return items.join('');
}

function renderSpeedLines(w: number, h: number, rand: () => number, color: string): string {
  const cx = w * 0.5;
  const cy = h * 0.45;
  const lines: string[] = [];
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + rand() * 0.08;
    const inner = Math.min(w, h) * (0.28 + rand() * 0.14);
    const outer = Math.max(w, h) * 0.8;
    lines.push(
      `<line x1="${(cx + Math.cos(angle) * inner).toFixed(1)}" y1="${(cy + Math.sin(angle) * inner).toFixed(1)}" x2="${(cx + Math.cos(angle) * outer).toFixed(1)}" y2="${(cy + Math.sin(angle) * outer).toFixed(1)}" stroke="${color}" stroke-width="${(1 + rand() * 2.2).toFixed(1)}" opacity="0.32" />`
    );
  }
  return lines.join('');
}

export function renderPanelIllustrationSvg(
  spec: PanelSceneSpec,
  characters: Character[],
  artStyle: ArtStyle,
  width = 800,
  height = 520,
  seedKey = 'panel'
): string {
  const rand = seededRandom(hashSeed(seedKey + spec.environment + spec.lighting + spec.cameraAngle));
  const gradId = `sky_${hashSeed(seedKey)}`;
  const glowId = `glow_${hashSeed(seedKey)}`;
  const dotId = `dots_${hashSeed(seedKey)}`;

  // Camera framing transforms
  let camTransform = '';
  let charScaleMod = 1;
  let charBaseY = height * 0.9;
  if (spec.cameraAngle === 'close-up') {
    charScaleMod = 1.65;
    charBaseY = height * 1.16;
  } else if (spec.cameraAngle === 'medium-shot') {
    charScaleMod = 1.25;
    charBaseY = height * 0.98;
  } else if (spec.cameraAngle === 'establishing-wide') {
    charScaleMod = 0.82;
    charBaseY = height * 0.86;
  } else if (spec.cameraAngle === 'dutch-tilt') {
    camTransform = `rotate(-4 ${width / 2} ${height / 2}) scale(1.06)`;
  } else if (spec.cameraAngle === 'low-angle') {
    charScaleMod = 1.18;
    charBaseY = height * 0.94;
  }

  const charMap = new Map(characters.map((c) => [c.id, c]));
  const posX: Record<string, number> = {
    left: width * 0.28,
    center: width * 0.5,
    right: width * 0.72,
  };

  const renderedChars = (spec.characters ?? [])
    .map((placement) => {
      const ch = charMap.get(placement.characterId);
      if (!ch) return '';
      return renderCharacterFigure(
        ch,
        placement,
        artStyle,
        posX[placement.position] ?? width * 0.5,
        charBaseY,
        (placement.scale || 1) * charScaleMod * (height / 520) * 1.1,
        spec.prop,
        spec.accentGlow
      );
    })
    .join('');

  // Standalone prop if no characters holding it
  const standaloneProp =
    spec.characters.length === 0 && spec.prop !== 'none'
      ? renderProp(spec.prop, width * 0.5, height * 0.58, spec.accentGlow, getInkColor(artStyle))
      : '';

  const halftoneOp =
    artStyle === 'graphic-novel'
      ? Math.max(0.18, spec.halftoneIntensity * 0.35)
      : artStyle === 'cartoon'
        ? 0.1
        : Math.min(0.16, spec.halftoneIntensity * 0.2);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${esc(spec.skyTop)}" />
        <stop offset="100%" stop-color="${esc(spec.skyBottom)}" />
      </linearGradient>
      <radialGradient id="${glowId}" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="${esc(spec.accentGlow)}" stop-opacity="0.32" />
        <stop offset="100%" stop-color="${esc(spec.accentGlow)}" stop-opacity="0" />
      </radialGradient>
      <pattern id="${dotId}" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r="${artStyle === 'graphic-novel' ? 1.8 : 1.3}" fill="#121216" />
      </pattern>
    </defs>
    <g transform="${camTransform}">
      <rect x="-40" y="-40" width="${width + 80}" height="${height + 80}" fill="url(#${gradId})" />
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#${glowId})" />
      ${renderEnvironment(spec, artStyle, width, height, rand)}
      ${spec.speedLines ? renderSpeedLines(width, height, rand, artStyle === 'anime' ? '#FFFFFF' : spec.accentGlow) : ''}
      ${standaloneProp}
      ${renderedChars}
      ${renderWeather(spec.weather, width, height, rand)}
      <!-- Style atmosphere overlays -->
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#${dotId})" opacity="${halftoneOp.toFixed(2)}" />
      ${
        artStyle === 'graphic-novel'
          ? `<rect x="0" y="0" width="${width}" height="${height}" fill="none" stroke="#121216" stroke-width="18" opacity="0.22" />`
          : ''
      }
      ${
        spec.lighting === 'action-flash'
          ? `<polygon points="${width * 0.5},${height * 0.45} 0,0 ${width * 0.2},0" fill="#FFFFFF" opacity="0.2" />
             <polygon points="${width * 0.5},${height * 0.45} ${width},0 ${width * 0.8},0" fill="#FFFFFF" opacity="0.2" />`
          : ''
      }
    </g>
  </svg>`;

  return svg;
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function renderPanelIllustrationUrl(
  spec: PanelSceneSpec,
  characters: Character[],
  artStyle: ArtStyle,
  width = 800,
  height = 520,
  seedKey = 'panel'
): string {
  return svgToDataUrl(renderPanelIllustrationSvg(spec, characters, artStyle, width, height, seedKey));
}

export function renderCharacterPortraitUrl(character: Character, artStyle: ArtStyle): string {
  const accent = character.visualDNA.outfitPrimary || '#D93829';
  const spec: PanelSceneSpec = {
    environment: 'city-rooftop',
    lighting: artStyle === 'cartoon' ? 'daylight' : artStyle === 'anime' ? 'sunset' : 'foggy-dawn',
    cameraAngle: 'close-up',
    skyTop: artStyle === 'cartoon' ? '#DBEAFE' : artStyle === 'anime' ? '#312E81' : '#27272A',
    skyBottom: artStyle === 'cartoon' ? '#FEF3C7' : artStyle === 'anime' ? '#F59E0B' : shadeHex(accent, -10),
    accentGlow: accent,
    weather: artStyle === 'anime' ? 'petals' : 'none',
    speedLines: false,
    halftoneIntensity: artStyle === 'graphic-novel' ? 0.45 : 0.15,
    prop: 'none',
    focalDetail: character.name,
    characters: [
      {
        characterId: character.id,
        position: 'center',
        pose: 'standing',
        expression: 'determined',
        facing: 'right',
        scale: 1.05,
      },
    ],
  };
  return renderPanelIllustrationUrl(spec, [character], artStyle, 400, 400, `portrait_${character.id}`);
}
