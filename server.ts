import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import * as promClient from 'prom-client';
import { jsonrepair } from 'jsonrepair';
import {
  authRateLimit,
  createUser,
  findUserByEmail,
  issueToken,
  requireAuth,
  revokeToken,
  toPublicUser,
  validateEmail,
  validatePassword,
  verifyPassword,
  type AuthenticatedRequest,
} from './server-auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const TEXT_MODEL = 'gemini-helium';
async function generateAIText(request: {
  input: string;
  system_instruction?: string;
  response_format?: any;
}): Promise<string> {
  // First attempt: Gemini
  try {
    console.log('[AI] Trying Gemini...');
const geminiStartTime = process.hrtime();

    const interaction = await ai.interactions.create({
      model: TEXT_MODEL,
      input: request.input,
      system_instruction: request.system_instruction,
      store: false,
      response_format: request.response_format,
    });

    aiRequestDuration.observe(
  { provider: 'gemini' },
  process.hrtime(geminiStartTime)[0] +
    process.hrtime(geminiStartTime)[1] / 1e9
);

    const output = interaction.output_text?.trim();
    if (!output) throw new Error('Gemini returned an empty response.');

    JSON.parse(output);
    aiRequestsTotal.inc({ provider: 'gemini', status: 'success' });
    console.log('[AI] Gemini generation successful.');
    return output;
  } catch (geminiError) {
    aiRequestsTotal.inc({ provider: 'gemini', status: 'error' });
    console.warn(
      '[AI] Gemini failed. Switching to Groq:',
      geminiError instanceof Error ? geminiError.message : geminiError
    );

    if (!process.env.GROQ_API_KEY) {
      throw new Error('Gemini failed and GROQ_API_KEY is not configured.');
    }

    // Keep the fallback prompt compact. Sending the full nested JSON schema
    // alongside the comic instructions pushed this request over Groq's 8K TPM limit.
    const systemPrompt = `${request.system_instruction || 'You are a creative comic book assistant.'}

IMPORTANT OUTPUT RULES:
- Return exactly one complete JSON object, with no Markdown or surrounding text.
- Use valid JSON syntax, double-quoted keys and strings, and correctly escaped characters.
- Follow this compact structure exactly; include all listed fields:
  Top level: title, subtitle, tagline, logline, accentColor, coverArtPrompt, coverSceneSpec, characters, chapters.
  Character: name, role, description, personality, visualDNA.
  visualDNA: skinTone, hairStyle, hairColor, eyeColor, outfitStyle, outfitPrimary, outfitSecondary, accessory, accessoryColor, build.
  Chapter: number, title, summary, pages.
  Page: sceneTitle, layout, panels.
  Panel: title, description, artPrompt, narration, narrationPosition, sfx, sfxColor, bubbles, sceneSpec.
  Bubble: speakerName, text, style, x, y, tailDirection.
  sceneSpec: environment, lighting, cameraAngle, skyTop, skyBottom, accentGlow, weather, speedLines, halftoneIntensity, prop, focalDetail, characters.
  sceneSpec character: characterName, position, pose, expression, facing, scale.
- Keep every nested object and array complete. Do not omit required fields.`;

    const groqStartTime = process.hrtime();
    const groqResponse = await fetch(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: request.input },
          ],
          // Ask Groq to enforce valid JSON instead of relying on repair.
          response_format: { type: 'json_object' },
          temperature: 0.2,
          max_completion_tokens: 6000,
        }),
      }
    );

    const groqData: any = await groqResponse.json();
    if (!groqResponse.ok) {
      aiRequestDuration.observe(
        { provider: 'groq' },
        process.hrtime(groqStartTime)[0] +
          process.hrtime(groqStartTime)[1] / 1e9
      );
      aiRequestsTotal.inc({ provider: 'groq', status: 'error' });
      const errorMessage = groqData.error?.message || 'Unknown error';
      console.error('[AI] Groq API request failed:', {
        status: groqResponse.status,
        message: errorMessage,
        failed_generation: groqData.error?.failed_generation,
      });
      throw new Error(`Groq API error (${groqResponse.status}): ${errorMessage}`);
    }
    aiRequestDuration.observe(
      { provider: 'groq' },
      process.hrtime(groqStartTime)[0] +
        process.hrtime(groqStartTime)[1] / 1e9
    );
    const rawOutput = groqData.choices?.[0]?.message?.content?.trim();
    if (!rawOutput) throw new Error('Groq returned an empty response.');

    // Diagnostic details help identify truncated or malformed Groq responses.
    console.log('[AI] Groq finish reason:', groqData.choices?.[0]?.finish_reason);
    console.log('[AI] Groq response length:', rawOutput.length);

    // Accept plain JSON and JSON wrapped in accidental Markdown fences.
    let output = rawOutput
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    // If the model adds a short preamble, isolate the outer JSON object.
    if (!output.startsWith('{')) {
      const firstBrace = output.indexOf('{');
      const lastBrace = output.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        output = output.slice(firstBrace, lastBrace + 1);
      }
    }

    try {
      JSON.parse(output);
    } catch (parseError) {
      console.warn('[AI] Groq returned malformed JSON. Attempting local repair...');

      try {
        output = jsonrepair(output);
        JSON.parse(output);
        console.log('[AI] JSON repaired successfully using local repair.');
      } catch (repairError) {
        console.error('[AI] Local JSON repair failed:', repairError);

        const repairPosition =
          typeof repairError === 'object' && repairError !== null && 'position' in repairError
            ? Number((repairError as { position: unknown }).position)
            : -1;

                if (repairPosition >= 0) {
          console.log(
            '[AI] Exact invalid JSON context:',
            JSON.stringify(
              output.slice(
                Math.max(0, repairPosition - 300),
                repairPosition + 300
              )
            )
          );
        }

        console.log('[AI] Groq response ending:', output.slice(-500));
        throw new Error(
          'Groq returned malformed or incomplete JSON. Please try generating again.'
        );
      }
    }

    aiRequestsTotal.inc({ provider: 'groq', status: 'success' });

    if (groqData.usage) {
      aiTokensTotal.inc(
        { provider: 'groq', type: 'prompt' },
        groqData.usage.prompt_tokens || 0
      );

      aiTokensTotal.inc(
        { provider: 'groq', type: 'completion' },
        groqData.usage.completion_tokens || 0
      );
    }
    console.log('[AI] Groq fallback generation successful.');
    return output;
  }
}

const ENVIRONMENTS = [
  'city-rooftop',
  'rainy-alley',
  'ancient-library',
  'forest-path',
  'space-station',
  'clocktower',
  'coffee-shop',
  'harbor-docks',
  'mountain-peak',
  'lab-interior',
  'school-courtyard',
  'desert-ruins',
] as const;

const LIGHTING_MOODS = [
  'daylight',
  'sunset',
  'neon-night',
  'moonlit',
  'stormy',
  'foggy-dawn',
  'warm-interior',
  'action-flash',
] as const;

const CAMERA_ANGLES = [
  'establishing-wide',
  'medium-shot',
  'close-up',
  'low-angle',
  'high-angle',
  'dutch-tilt',
  'over-shoulder',
] as const;

const HAIR_STYLES = ['bob', 'spiky', 'long', 'bun', 'curly', 'short-neat', 'swept', 'bald-elder'] as const;
const OUTFIT_STYLES = ['windbreaker', 'kimono', 'trenchcoat', 'armor', 'hoodie', 'uniform', 'cloak', 'suit'] as const;
const ACCESSORIES = ['goggles', 'glasses', 'scarf', 'lantern', 'hat', 'headset', 'necklace', 'none'] as const;
const POSES = ['standing', 'running', 'pointing', 'thinking', 'holding-item', 'action-leap', 'looking-up', 'sitting'] as const;
const EXPRESSIONS = ['determined', 'surprised', 'smiling', 'worried', 'calm', 'angry', 'curious'] as const;
const WEATHER = ['none', 'rain', 'snow', 'embers', 'petals', 'dust'] as const;
const PROPS = ['none', 'lantern', 'compass', 'book', 'sword', 'hologram', 'umbrella', 'key'] as const;
const BUBBLE_STYLES = ['speech', 'thought', 'shout', 'whisper'] as const;
const LAYOUTS = ['classic-2x2', 'hero-top', 'wide-strips', 'manga-split', 'grid-2x3', 'splash-full'] as const;

const VISUAL_DNA_SCHEMA = {
  type: 'object',
  properties: {
    skinTone: { type: 'string', description: 'Hex skin color like #F2C9A5 or #A87451' },
    hairStyle: { type: 'string', enum: [...HAIR_STYLES] },
    hairColor: { type: 'string', description: 'Hex hair color' },
    eyeColor: { type: 'string', description: 'Hex eye color' },
    outfitStyle: { type: 'string', enum: [...OUTFIT_STYLES] },
    outfitPrimary: { type: 'string', description: 'Hex primary outfit color' },
    outfitSecondary: { type: 'string', description: 'Hex secondary outfit color' },
    accessory: { type: 'string', enum: [...ACCESSORIES] },
    accessoryColor: { type: 'string', description: 'Hex accessory color' },
    build: { type: 'string', enum: ['slender', 'athletic', 'broad', 'elder'] },
  },
  required: [
    'skinTone',
    'hairStyle',
    'hairColor',
    'eyeColor',
    'outfitStyle',
    'outfitPrimary',
    'outfitSecondary',
    'accessory',
    'accessoryColor',
    'build',
  ],
};

const SCENE_SPEC_SCHEMA = {
  type: 'object',
  properties: {
    environment: { type: 'string', enum: [...ENVIRONMENTS] },
    lighting: { type: 'string', enum: [...LIGHTING_MOODS] },
    cameraAngle: { type: 'string', enum: [...CAMERA_ANGLES] },
    skyTop: { type: 'string', description: 'Hex color for top of sky/background gradient' },
    skyBottom: { type: 'string', description: 'Hex color for horizon/bottom of background gradient' },
    accentGlow: { type: 'string', description: 'Hex color for key light/energy glow' },
    weather: { type: 'string', enum: [...WEATHER] },
    speedLines: { type: 'boolean' },
    halftoneIntensity: { type: 'number', description: 'Between 0 and 0.8' },
    prop: { type: 'string', enum: [...PROPS] },
    focalDetail: { type: 'string', description: 'Short 5-10 word visual focal detail' },
    characters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          characterName: { type: 'string' },
          position: { type: 'string', enum: ['left', 'center', 'right'] },
          pose: { type: 'string', enum: [...POSES] },
          expression: { type: 'string', enum: [...EXPRESSIONS] },
          facing: { type: 'string', enum: ['left', 'right'] },
          scale: { type: 'number', description: 'Between 0.85 and 1.2' },
        },
        required: ['characterName', 'position', 'pose', 'expression', 'facing', 'scale'],
      },
    },
  },
  required: [
    'environment',
    'lighting',
    'cameraAngle',
    'skyTop',
    'skyBottom',
    'accentGlow',
    'weather',
    'speedLines',
    'halftoneIntensity',
    'prop',
    'focalDetail',
    'characters',
  ],
};

const COMIC_GENERATION_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subtitle: { type: 'string' },
    tagline: { type: 'string' },
    logline: { type: 'string' },
    accentColor: { type: 'string', description: 'Hex accent color fitting the genre' },
    coverArtPrompt: { type: 'string' },
    coverSceneSpec: SCENE_SPEC_SCHEMA,
    characters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          role: { type: 'string' },
          description: { type: 'string' },
          personality: { type: 'string' },
          visualDNA: VISUAL_DNA_SCHEMA,
        },
        required: ['name', 'role', 'description', 'personality', 'visualDNA'],
      },
    },
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer' },
          title: { type: 'string' },
          summary: { type: 'string' },
          pages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sceneTitle: { type: 'string' },
                layout: { type: 'string', enum: [...LAYOUTS] },
                panels: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      description: { type: 'string' },
                      artPrompt: { type: 'string' },
                      narration: { type: 'string' },
                      narrationPosition: { type: 'string', enum: ['top', 'bottom'] },
                      sfx: { type: 'string', description: 'Short comic sound effect like WHOOSH! or empty string' },
                      sfxColor: { type: 'string' },
                      bubbles: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            speakerName: { type: 'string' },
                            text: { type: 'string' },
                            style: { type: 'string', enum: [...BUBBLE_STYLES] },
                            x: { type: 'number' },
                            y: { type: 'number' },
                            tailDirection: {
                              type: 'string',
                              enum: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'none'],
                            },
                          },
                          required: ['speakerName', 'text', 'style', 'x', 'y', 'tailDirection'],
                        },
                      },
                      sceneSpec: SCENE_SPEC_SCHEMA,
                    },
                    required: [
                      'title',
                      'description',
                      'artPrompt',
                      'narration',
                      'narrationPosition',
                      'sfx',
                      'sfxColor',
                      'bubbles',
                      'sceneSpec',
                    ],
                  },
                },
              },
              required: ['sceneTitle', 'layout', 'panels'],
            },
          },
        },
        required: ['number', 'title', 'summary', 'pages'],
      },
    },
  },
  required: [
    'title',
    'subtitle',
    'tagline',
    'logline',
    'accentColor',
    'coverArtPrompt',
    'coverSceneSpec',
    'characters',
    'chapters',
  ],
};

function safeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function clamp(n: number, min: number, max: number): number {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

function handleApiError(err: unknown, res: Response, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : fallbackMessage;
  console.error('[Inkframe API Error]', message);
  const status =
    message.includes('API_KEY_INVALID') || message.includes('401')
      ? 401
      : message.includes('PERMISSION_DENIED') || message.includes('403')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
          ? 429
          : 500;
  res.status(status).json({ error: message || fallbackMessage });
}

function mapSceneSpec(rawSpec: any, nameToId: Map<string, string>) {
  const chars = Array.isArray(rawSpec?.characters)
    ? rawSpec.characters
        .map((c: any) => {
          const key = String(c?.characterName ?? '').trim().toLowerCase();
          let matchedId = nameToId.get(key);
          if (!matchedId) {
            for (const [k, v] of nameToId.entries()) {
              if (k.includes(key) || key.includes(k)) {
                matchedId = v;
                break;
              }
            }
          }
          if (!matchedId) return null;
          return {
            characterId: matchedId,
            position: ['left', 'center', 'right'].includes(c.position) ? c.position : 'center',
            pose: POSES.includes(c.pose) ? c.pose : 'standing',
            expression: EXPRESSIONS.includes(c.expression) ? c.expression : 'determined',
            facing: c.facing === 'left' ? 'left' : 'right',
            scale: clamp(Number(c.scale) || 1, 0.8, 1.25),
          };
        })
        .filter(Boolean)
    : [];

  return {
    environment: ENVIRONMENTS.includes(rawSpec?.environment) ? rawSpec.environment : 'city-rooftop',
    lighting: LIGHTING_MOODS.includes(rawSpec?.lighting) ? rawSpec.lighting : 'sunset',
    cameraAngle: CAMERA_ANGLES.includes(rawSpec?.cameraAngle) ? rawSpec.cameraAngle : 'medium-shot',
    skyTop: typeof rawSpec?.skyTop === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawSpec.skyTop) ? rawSpec.skyTop : '#1E293B',
    skyBottom:
      typeof rawSpec?.skyBottom === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawSpec.skyBottom) ? rawSpec.skyBottom : '#D97757',
    accentGlow:
      typeof rawSpec?.accentGlow === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawSpec.accentGlow) ? rawSpec.accentGlow : '#F59E0B',
    weather: WEATHER.includes(rawSpec?.weather) ? rawSpec.weather : 'none',
    speedLines: Boolean(rawSpec?.speedLines),
    halftoneIntensity: clamp(Number(rawSpec?.halftoneIntensity ?? 0.25), 0, 0.85),
    prop: PROPS.includes(rawSpec?.prop) ? rawSpec.prop : 'none',
    focalDetail: String(rawSpec?.focalDetail ?? 'Dramatic comic scene').slice(0, 120),
    characters: chars,
  };
}

const app = express();
const register = new promClient.Registry();

promClient.collectDefaultMetrics({
  register,
  prefix: 'comiccreator_',
});

const httpRequestsTotal = new promClient.Counter({
  name: 'comiccreator_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpRequestDuration = new promClient.Histogram({
  name: 'comiccreator_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 1, 2, 5, 10, 30, 60],
  registers: [register],
});

const aiRequestsTotal = new promClient.Counter({
  name: 'comiccreator_ai_requests_total',
  help: 'Total number of AI provider requests',
  labelNames: ['provider', 'status'],
  registers: [register],
});

const aiRequestDuration = new promClient.Histogram({
  name: 'comiccreator_ai_request_duration_seconds',
  help: 'AI provider response duration in seconds',
  labelNames: ['provider'],
  buckets: [1, 2, 5, 10, 20, 30, 60, 120],
  registers: [register],
});

const aiTokensTotal = new promClient.Counter({
  name: 'comiccreator_ai_tokens_total',
  help: 'Total tokens used by AI providers',
  labelNames: ['provider', 'type'],
  registers: [register],
});

app.use((req, res, next) => {
  if (req.path === '/metrics') {
    return next();
  }

  const startTime = process.hrtime();

  res.on('finish', () => {
    const duration = process.hrtime(startTime);
    const durationInSeconds = duration[0] + duration[1] / 1e9;

    const route = req.route?.path
      ? String(req.route.path)
      : req.path;

    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };

    httpRequestsTotal.inc(labels);
    httpRequestDuration.observe(labels, durationInSeconds);
  });

  next();
});

app.use(express.json({ limit: '5mb' }));

// Allow requests from the deployed Vercel frontend
app.use((req: Request, res: Response, next) => {
  const allowedOrigins = [
    'https://comiccreator-psi.vercel.app',
    'http://localhost:5173'
  ];

  const origin = req.headers.origin;

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Permissions-Policy', 'microphone=(self)');

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }

  next();
});

app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (error) {
    res.status(500).end('Error generating metrics');
  }
});

// Health endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, model: TEXT_MODEL });
});

// Authentication routes
app.post('/api/auth/register', authRateLimit, (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
    return;
  }
  if (!validateEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  try {
    const user = createUser(name, email, password);
    const token = issueToken(user.id);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE_EMAIL') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Could not create account. Please try again.' });
  }
});

app.post('/api/auth/login', authRateLimit, (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!validateEmail(email) || !password) {
    res.status(400).json({ error: 'Please enter both your email and password.' });
    return;
  }

  const stored = findUserByEmail(email);
  if (!stored || !verifyPassword(password, stored.passwordSalt, stored.passwordHash)) {
    res.status(401).json({ error: 'Incorrect email or password.' });
    return;
  }

  const user = toPublicUser(stored);
  const token = issueToken(user.id);
  res.json({ user, token });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.authToken) revokeToken(req.authToken);
  res.json({ ok: true });
});

// Protect all comic AI endpoints behind authentication
app.use('/api/comic', requireAuth);

// Generate a complete illustrated comic book from a story prompt
app.post('/api/comic/generate', async (req: Request, res: Response) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim();
    const genre = String(req.body?.genre ?? 'Sci-Fi').trim();
    const artStyle = String(req.body?.artStyle ?? 'graphic-novel').trim();
    const chapterCount = clamp(Number(req.body?.chapterCount ?? 2), 1, 3);
    const pagesPerChapter = clamp(Number(req.body?.pagesPerChapter ?? 1), 1, 2);
    const authorName = String(req.body?.authorName ?? 'Studio Author').trim().slice(0, 60);

    if (!prompt) {
      res.status(400).json({ error: 'Please enter a story idea before generating.' });
      return;
    }

    const totalPages = chapterCount * pagesPerChapter;
    const styleGuidance =
      artStyle === 'anime'
        ? 'Vibrant luminous skies, high-contrast cel shading, dramatic speed lines, expressive eyes.'
        : artStyle === 'cartoon'
          ? 'Bright playful saturated palettes, clear silhouettes, energetic comic timing, bold expressions.'
          : 'Rich graphic novel chiaroscuro palette, moody deep shadows, warm key lights, crisp noir framing.';

    const systemInstruction = `You are an acclaimed comic book writer, art director, and editor.
Create a complete, tightly paced, visually compelling comic book project tailored to the user's story idea and genre.
Rules:
1. Craft 3 distinct, memorable characters with rich personalities and sharply contrasting visual silhouettes & color palettes (for instant visual consistency across panels). Use real, distinct hex colors.
2. Divide the story cleanly into exactly ${chapterCount} chapter(s), with exactly ${pagesPerChapter} page(s) per chapter (${totalPages} interior pages total).
3. Each page should contain 3 to 4 crisp panels matching its chosen layout (classic-2x2 -> 4 panels, hero-top -> 4 panels, wide-strips -> 3 panels, manga-split -> 4 panels).
4. Vary camera angles (establishing-wide, medium-shot, close-up, low-angle, dutch-tilt), lighting moods, character poses, and expressions across consecutive panels for true cinematic pacing.
5. Keep dialogue punchy and natural for comic speech bubbles (under 18 words per bubble). Use concise evocative narration captions where they heighten mood.
6. Set bubble x/y positions (between 22 and 78) so bubbles don't collide or hide faces (place near top corners y: 20-34 when possible).
7. Match art direction for ${artStyle}: ${styleGuidance}
8. Use ONLY the exact character names from your characters array inside sceneSpec.characters[].characterName and bubbles[].speakerName.`;

    const rawText = await generateAIText({
  input: `Story idea: "${prompt}"\nGenre: ${genre}\nArt Style: ${artStyle}\nChapters: ${chapterCount}\nPages per chapter: ${pagesPerChapter}\n\nGenerate the complete comic book project JSON.`,
  system_instruction: systemInstruction,
  response_format: {
    type: 'text',
    mime_type: 'application/json',
    schema: COMIC_GENERATION_SCHEMA,
  },
});

if (!rawText) {
      throw new Error('The AI returned an empty comic draft. Please try again.');
    }

    const data = JSON.parse(rawText);
    const now = new Date().toISOString();

    const characters = (Array.isArray(data.characters) ? data.characters : []).map((c: any) => ({
      id: safeId('char'),
      name: String(c.name || 'Unnamed').slice(0, 40),
      role: String(c.role || 'Supporting').slice(0, 40),
      description: String(c.description || '').slice(0, 400),
      personality: String(c.personality || '').slice(0, 200),
      visualLocked: true,
      visualDNA: {
        skinTone: c.visualDNA?.skinTone || '#E8BE9E',
        hairStyle: HAIR_STYLES.includes(c.visualDNA?.hairStyle) ? c.visualDNA.hairStyle : 'short-neat',
        hairColor: c.visualDNA?.hairColor || '#1F2937',
        eyeColor: c.visualDNA?.eyeColor || '#334155',
        outfitStyle: OUTFIT_STYLES.includes(c.visualDNA?.outfitStyle) ? c.visualDNA.outfitStyle : 'windbreaker',
        outfitPrimary: c.visualDNA?.outfitPrimary || '#D93829',
        outfitSecondary: c.visualDNA?.outfitSecondary || '#27272A',
        accessory: ACCESSORIES.includes(c.visualDNA?.accessory) ? c.visualDNA.accessory : 'none',
        accessoryColor: c.visualDNA?.accessoryColor || '#D97706',
        build: ['slender', 'athletic', 'broad', 'elder'].includes(c.visualDNA?.build) ? c.visualDNA.build : 'athletic',
      },
    }));

    const nameToId = new Map<string, string>();
    characters.forEach((c: any) => nameToId.set(c.name.trim().toLowerCase(), c.id));

    const chapters: any[] = [];
    const pages: any[] = [];
    let pageCounter = 1;

    for (const rawChapter of Array.isArray(data.chapters) ? data.chapters : []) {
      const chapterId = safeId('chap');
      chapters.push({
        id: chapterId,
        number: Number(rawChapter.number) || chapters.length + 1,
        title: String(rawChapter.title || `Chapter ${chapters.length + 1}`).slice(0, 80),
        summary: String(rawChapter.summary || '').slice(0, 300),
      });

      for (const rawPage of Array.isArray(rawChapter.pages) ? rawChapter.pages : []) {
        const panels = (Array.isArray(rawPage.panels) ? rawPage.panels : []).map((rawPanel: any) => {
          const bubbles = (Array.isArray(rawPanel.bubbles) ? rawPanel.bubbles : []).slice(0, 3).map((b: any, bIdx: number) => {
            const speaker = String(b.speakerName || characters[0]?.name || 'Narrator');
            const matchedCharId = nameToId.get(speaker.trim().toLowerCase());
            return {
              id: safeId('bub'),
              characterId: matchedCharId,
              speakerName: speaker,
              text: String(b.text || '').slice(0, 180),
              style: BUBBLE_STYLES.includes(b.style) ? b.style : 'speech',
              x: clamp(Number(b.x ?? (bIdx === 0 ? 30 : 70)), 18, 82),
              y: clamp(Number(b.y ?? (bIdx === 0 ? 22 : 34)), 14, 78),
              tailDirection: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'none'].includes(b.tailDirection)
                ? b.tailDirection
                : bIdx === 0
                  ? 'bottom-left'
                  : 'bottom-right',
              widthPct: 42,
            };
          });

          return {
            id: safeId('pnl'),
            title: String(rawPanel.title || 'Scene Beat').slice(0, 60),
            description: String(rawPanel.description || '').slice(0, 320),
            artPrompt: String(rawPanel.artPrompt || rawPanel.description || '').slice(0, 420),
            narration: String(rawPanel.narration || '').slice(0, 220),
            narrationPosition: rawPanel.narrationPosition === 'bottom' ? 'bottom' : 'top',
            sfx: String(rawPanel.sfx || '').toUpperCase().slice(0, 18),
            sfxColor: typeof rawPanel.sfxColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawPanel.sfxColor) ? rawPanel.sfxColor : '#D93829',
            sfxX: 76,
            sfxY: 72,
            bubbles,
            sceneSpec: mapSceneSpec(rawPanel.sceneSpec, nameToId),
            imageSource: 'procedural' as const,
            imageFit: 'cover' as const,
          };
        });

        let layout = LAYOUTS.includes(rawPage.layout) ? rawPage.layout : 'classic-2x2';
        if (panels.length === 3 && layout === 'classic-2x2') layout = 'wide-strips';
        if (panels.length === 1) layout = 'splash-full';

        pages.push({
          id: safeId('pg'),
          chapterId,
          pageNumber: pageCounter++,
          sceneTitle: String(rawPage.sceneTitle || `Scene ${pageCounter - 1}`).slice(0, 70),
          layout,
          gutter: 12,
          borderWidth: 2,
          paperTone: genre === 'Horror' || genre === 'Cyberpunk' ? 'noir' : artStyle === 'graphic-novel' ? 'cream' : 'white',
          showPageNumber: true,
          panels,
        });
      }
    }

    const project = {
      id: safeId('comic'),
      title: String(data.title || 'Untitled Comic').slice(0, 80),
      logline: String(data.logline || prompt).slice(0, 300),
      prompt,
      genre,
      artStyle,
      createdAt: now,
      updatedAt: now,
      cover: {
        title: String(data.title || 'Untitled Comic').slice(0, 60),
        subtitle: String(data.subtitle || genre).slice(0, 50),
        tagline: String(data.tagline || data.logline || '').slice(0, 120),
        issueNumber: '#01',
        author: authorName || 'Studio Author',
        titleStyle: artStyle === 'anime' ? 'manga-band' : artStyle === 'cartoon' ? 'classic-banner' : 'bold-stacked',
        accentColor: typeof data.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.accentColor) ? data.accentColor : '#D93829',
        imageSource: 'procedural' as const,
        artPrompt: String(data.coverArtPrompt || prompt).slice(0, 420),
        sceneSpec: mapSceneSpec(data.coverSceneSpec, nameToId),
      },
      characters,
      chapters,
      pages,
    };

    res.json({ project });
  } catch (err) {
    handleApiError(err, res, 'Failed to generate comic book.');
  }
});

// Regenerate a panel's visual composition & art direction using Gemini
app.post('/api/comic/regenerate-panel-art', async (req: Request, res: Response) => {
  try {
    const { panel, characters, artStyle, genre, userPrompt } = req.body ?? {};
    if (!panel || !Array.isArray(characters)) {
      res.status(400).json({ error: 'Panel and characters are required.' });
      return;
    }

    const charList = characters.map((c: any) => `${c.name} (${c.role})`).join(', ');
    const rawText = await generateAIText({
  input: `Redesign the visual composition for this comic panel.
Genre: ${genre || 'Adventure'}
Art Style: ${artStyle || 'graphic-novel'}
Available characters (use exact names): ${charList}
Current panel title: ${panel.title}
Panel action: ${panel.description}
Director note / art prompt: ${userPrompt || panel.artPrompt}

Choose a fresh, dramatic camera angle, lighting mood, color palette, environment, weather, prop, and character poses/expressions.`,
  system_instruction:
    'You are a master comic storyboard artist and colorist. Return a rich, dramatic JSON sceneSpec plus a refined concise artPrompt and optional punchy SFX word.',
  response_format: {
    type: 'text',
    mime_type: 'application/json',
    schema: {
      type: 'object',
      properties: {
        artPrompt: { type: 'string' },
        sfx: { type: 'string' },
        sfxColor: { type: 'string' },
        sceneSpec: SCENE_SPEC_SCHEMA,
      },
      required: ['artPrompt', 'sfx', 'sfxColor', 'sceneSpec'],
    },
  },
});

    const data = JSON.parse(rawText || '{}');
    const nameToId = new Map<string, string>();
    characters.forEach((c: any) => nameToId.set(String(c.name).trim().toLowerCase(), c.id));

    res.json({
      artPrompt: String(data.artPrompt || userPrompt || panel.artPrompt).slice(0, 420),
      sfx: String(data.sfx ?? panel.sfx ?? '').toUpperCase().slice(0, 18),
      sfxColor: typeof data.sfxColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.sfxColor) ? data.sfxColor : '#D93829',
      sceneSpec: mapSceneSpec(data.sceneSpec, nameToId),
    });
  } catch (err) {
    handleApiError(err, res, 'Failed to regenerate panel artwork direction.');
  }
});

// Regenerate comic cover art direction & title variations
app.post('/api/comic/regenerate-cover', async (req: Request, res: Response) => {
  try {
    const { projectTitle, logline, genre, artStyle, characters, customPrompt } = req.body ?? {};
    const charList = Array.isArray(characters) ? characters.map((c: any) => `${c.name} (${c.role})`).join(', ') : '';

    const rawText = await generateAIText({
      input: `Redesign the comic book cover for "${projectTitle || 'Untitled Comic'}".
Genre: ${genre || 'Adventure'}
Art Style: ${artStyle || 'graphic-novel'}
Logline: ${logline || ''}
Characters (use exact names): ${charList}
Art direction note: ${customPrompt || 'Iconic heroic composition with striking color contrast.'}`,
      system_instruction:
        'You are a graphic novel cover designer. Return an evocative cover tagline, accent hex color, refined artPrompt, and dramatic sceneSpec.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            tagline: { type: 'string' },
            accentColor: { type: 'string' },
            artPrompt: { type: 'string' },
            sceneSpec: SCENE_SPEC_SCHEMA,
          },
          required: ['tagline', 'accentColor', 'artPrompt', 'sceneSpec'],
        },
      },
    });

    const data = JSON.parse(rawText || '{}');
    const nameToId = new Map<string, string>();
    if (Array.isArray(characters)) {
      characters.forEach((c: any) => nameToId.set(String(c.name).trim().toLowerCase(), c.id));
    }

    res.json({
      tagline: String(data.tagline || '').slice(0, 120),
      accentColor: typeof data.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.accentColor) ? data.accentColor : '#D93829',
      artPrompt: String(data.artPrompt || customPrompt || '').slice(0, 420),
      sceneSpec: mapSceneSpec(data.sceneSpec, nameToId),
    });
  } catch (err) {
    handleApiError(err, res, 'Failed to regenerate cover design.');
  }
});

// Generate a new consistent character with full Visual DNA
app.post('/api/comic/generate-character', async (req: Request, res: Response) => {
  try {
    const { projectTitle, genre, artStyle, existingCharacters, concept } = req.body ?? {};
    const existingNames = Array.isArray(existingCharacters)
      ? existingCharacters.map((c: any) => c.name).join(', ')
      : 'None';

    const rawText = await generateAIText({
      input: `Create ONE new memorable comic book character for "${projectTitle || 'Comic Project'}" (${genre || 'Adventure'}, ${artStyle || 'graphic-novel'} style).
Existing cast: ${existingNames}
Character idea: ${concept || 'A surprising ally or rival with a distinct visual silhouette.'}`,
      system_instruction:
        'You are a character designer for comics. Return a complete character profile with distinct visual colors that stand out from the existing cast.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            role: { type: 'string' },
            description: { type: 'string' },
            personality: { type: 'string' },
            visualDNA: VISUAL_DNA_SCHEMA,
          },
          required: ['name', 'role', 'description', 'personality', 'visualDNA'],
        },
      },
    });

    const c = JSON.parse(rawText || '{}');
    const character = {
      id: safeId('char'),
      name: String(c.name || 'New Character').slice(0, 40),
      role: String(c.role || 'Ally').slice(0, 40),
      description: String(c.description || '').slice(0, 400),
      personality: String(c.personality || '').slice(0, 200),
      visualLocked: true,
      visualDNA: {
        skinTone: c.visualDNA?.skinTone || '#E8BE9E',
        hairStyle: HAIR_STYLES.includes(c.visualDNA?.hairStyle) ? c.visualDNA.hairStyle : 'swept',
        hairColor: c.visualDNA?.hairColor || '#1F2937',
        eyeColor: c.visualDNA?.eyeColor || '#2563EB',
        outfitStyle: OUTFIT_STYLES.includes(c.visualDNA?.outfitStyle) ? c.visualDNA.outfitStyle : 'trenchcoat',
        outfitPrimary: c.visualDNA?.outfitPrimary || '#0F766E',
        outfitSecondary: c.visualDNA?.outfitSecondary || '#1E293B',
        accessory: ACCESSORIES.includes(c.visualDNA?.accessory) ? c.visualDNA.accessory : 'scarf',
        accessoryColor: c.visualDNA?.accessoryColor || '#F59E0B',
        build: ['slender', 'athletic', 'broad', 'elder'].includes(c.visualDNA?.build) ? c.visualDNA.build : 'athletic',
      },
    };

    res.json({ character });
  } catch (err) {
    handleApiError(err, res, 'Failed to generate character.');
  }
});

// Rewrite narration and speech bubble dialogue for a panel
app.post('/api/comic/rewrite-dialogue', async (req: Request, res: Response) => {
  try {
    const { panel, characters, genre, instruction } = req.body ?? {};
    const charList = Array.isArray(characters)
      ? characters.map((c: any) => `${c.name} (${c.personality})`).join('; ')
      : '';

    const rawText = await generateAIText({
      input: `Rewrite the narration caption and dialogue bubbles for this ${genre || 'Adventure'} comic panel.
Characters: ${charList}
Panel action: ${panel?.description || ''}
Current narration: ${panel?.narration || ''}
Direction: ${instruction || 'Make the dialogue sharper, punchier, and more expressive.'}`,
      system_instruction: 'Return crisp, vivid comic-book dialogue (max 16 words per bubble) and evocative narration.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            narration: { type: 'string' },
            sfx: { type: 'string' },
            bubbles: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  speakerName: { type: 'string' },
                  text: { type: 'string' },
                  style: { type: 'string', enum: [...BUBBLE_STYLES] },
                  x: { type: 'number' },
                  y: { type: 'number' },
                  tailDirection: {
                    type: 'string',
                    enum: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'none'],
                  },
                },
                required: ['speakerName', 'text', 'style', 'x', 'y', 'tailDirection'],
              },
            },
          },
          required: ['narration', 'sfx', 'bubbles'],
        },
      },
    });

    const data = JSON.parse(rawText || '{}');
    const nameToId = new Map<string, string>();
    if (Array.isArray(characters)) {
      characters.forEach((c: any) => nameToId.set(String(c.name).trim().toLowerCase(), c.id));
    }

    const bubbles = (Array.isArray(data.bubbles) ? data.bubbles : []).slice(0, 3).map((b: any, idx: number) => ({
      id: safeId('bub'),
      characterId: nameToId.get(String(b.speakerName || '').trim().toLowerCase()),
      speakerName: String(b.speakerName || characters?.[0]?.name || 'Speaker'),
      text: String(b.text || '').slice(0, 180),
      style: BUBBLE_STYLES.includes(b.style) ? b.style : 'speech',
      x: clamp(Number(b.x ?? (idx === 0 ? 30 : 68)), 18, 82),
      y: clamp(Number(b.y ?? (idx === 0 ? 24 : 38)), 14, 78),
      tailDirection: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'none'].includes(b.tailDirection)
        ? b.tailDirection
        : 'bottom-left',
      widthPct: 42,
    }));

    res.json({
      narration: String(data.narration || '').slice(0, 220),
      sfx: String(data.sfx || '').toUpperCase().slice(0, 18),
      bubbles,
    });
  } catch (err) {
    handleApiError(err, res, 'Failed to rewrite dialogue.');
  }
});

// Convert spoken voice input into a structured storyline, scenes, dialogues, and narration script
app.post('/api/comic/voice-story', async (req: Request, res: Response) => {
  try {
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const genre = typeof req.body?.genre === 'string' ? req.body.genre.trim() : 'Adventure';

    if (transcript.length < 5) {
      res.status(400).json({ error: 'Please speak or type a longer story idea first.' });
      return;
    }

    const rawText = await generateAIText({
      input: `Spoken story idea: "${transcript.slice(0, 2000)}"
Preferred genre: ${genre}

Turn this spoken idea into a concise comic-book storyline plan with:
1. A punchy comic title and 1-sentence logline.
2. A polished comic prompt ready for full generation.
3. 3 sequential scenes with narration, brief character dialogue lines, and an optional sound effect.
4. A smooth voice narration script (3-5 short sentences) designed to be read aloud.`,
      system_instruction:
        'You are a creative comic story coach helping a creator develop spoken story ideas into vivid comic scenes and expressive read-aloud narration.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            genre: { type: 'string' },
            logline: { type: 'string' },
            refinedPrompt: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sceneTitle: { type: 'string' },
                  narration: { type: 'string' },
                  sfx: { type: 'string' },
                  dialogue: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        speaker: { type: 'string' },
                        line: { type: 'string' },
                      },
                      required: ['speaker', 'line'],
                    },
                  },
                },
                required: ['sceneTitle', 'narration', 'sfx', 'dialogue'],
              },
            },
            narrationScript: { type: 'string' },
          },
          required: ['title', 'genre', 'logline', 'refinedPrompt', 'scenes', 'narrationScript'],
        },
      },
    });

    const data = JSON.parse(rawText || '{}');
    res.json({
      draft: {
        title: String(data.title || 'Untitled Story').slice(0, 80),
        genre: String(data.genre || genre).slice(0, 40),
        logline: String(data.logline || '').slice(0, 300),
        refinedPrompt: String(data.refinedPrompt || transcript).slice(0, 1200),
        scenes: Array.isArray(data.scenes)
          ? data.scenes.slice(0, 4).map((s: any) => ({
              sceneTitle: String(s?.sceneTitle || 'Scene').slice(0, 80),
              narration: String(s?.narration || '').slice(0, 280),
              sfx: String(s?.sfx || '').toUpperCase().slice(0, 18),
              dialogue: Array.isArray(s?.dialogue)
                ? s.dialogue.slice(0, 3).map((d: any) => ({
                    speaker: String(d?.speaker || 'Character').slice(0, 40),
                    line: String(d?.line || '').slice(0, 180),
                  }))
                : [],
            }))
          : [],
        narrationScript: String(data.narrationScript || '').slice(0, 1200),
      },
    });
  } catch (err) {
    handleApiError(err, res, 'Failed to transform voice idea into story scenes.');
  }
});

// Multi-turn voice/text script development chat inside the Studio Dialogue tab
app.post('/api/comic/script-chat', async (req: Request, res: Response) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1500) : '';
    const projectTitle = typeof req.body?.projectTitle === 'string' ? req.body.projectTitle.slice(0, 80) : 'Comic Project';
    const pageTitle = typeof req.body?.pageTitle === 'string' ? req.body.pageTitle.slice(0, 80) : 'Current Scene';
    const genre = typeof req.body?.genre === 'string' ? req.body.genre.slice(0, 40) : 'Adventure';
    const panel = req.body?.panel ?? {};
    const characters = Array.isArray(req.body?.characters) ? req.body.characters : [];
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

    if (!message) {
      res.status(400).json({ error: 'Please speak or type a script instruction first.' });
      return;
    }

    const castText =
      characters
        .map((c: any) => `${String(c?.name ?? 'Character')} (${String(c?.role ?? 'Role')}: ${String(c?.personality ?? '')})`)
        .join('; ') || 'No named characters yet';

    const historyText = history
      .map((m: any) => `${m?.role === 'assistant' ? 'Assistant' : 'Creator'}: ${String(m?.text ?? '').slice(0, 400)}`)
      .join('\n');

    const rawText = await generateAIText({
      input: `Comic: "${projectTitle}" (${genre})
Scene / Page: ${pageTitle}
Selected Panel: ${String(panel?.title ?? 'Panel')} — ${String(panel?.description ?? '')}
Current Narration: ${String(panel?.narration ?? '(none)')}
Current SFX: ${String(panel?.sfx ?? '(none)')}
Cast: ${castText}

${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}Creator instruction (spoken or typed): "${message}"

Develop, improve, or rewrite the scene script and panel dialogue according to the creator's instruction.`,
      system_instruction:
        'You are a collaborative comic book script editor and dialogue writer. Respond concisely in "reply" explaining your creative choices, provide a clean formatted scene-wise script in "scriptText", and return ready-to-apply "narration", optional short uppercase "sfx", and up to 3 punchy comic speech "bubbles" (under 18 words each) using the cast names.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            scriptText: { type: 'string' },
            narration: { type: 'string' },
            sfx: { type: 'string' },
            bubbles: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  speakerName: { type: 'string' },
                  text: { type: 'string' },
                  style: { type: 'string', enum: [...BUBBLE_STYLES] },
                  x: { type: 'number' },
                  y: { type: 'number' },
                  tailDirection: {
                    type: 'string',
                    enum: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'none'],
                  },
                },
                required: ['speakerName', 'text', 'style', 'x', 'y', 'tailDirection'],
              },
            },
          },
          required: ['reply', 'scriptText', 'narration', 'sfx', 'bubbles'],
        },
      },
    });

    const data = JSON.parse(rawText || '{}');
    const nameToId = new Map<string, string>();
    characters.forEach((c: any) => {
      if (c?.name && c?.id) nameToId.set(String(c.name).trim().toLowerCase(), String(c.id));
    });

    const bubbles = (Array.isArray(data.bubbles) ? data.bubbles : []).slice(0, 3).map((b: any, idx: number) => ({
      id: safeId('bub'),
      characterId: nameToId.get(String(b.speakerName || '').trim().toLowerCase()),
      speakerName: String(b.speakerName || characters[0]?.name || 'Speaker').slice(0, 40),
      text: String(b.text || '').slice(0, 200),
      style: BUBBLE_STYLES.includes(b.style) ? b.style : 'speech',
      x: clamp(Number(b.x ?? (idx === 0 ? 30 : 70)), 18, 82),
      y: clamp(Number(b.y ?? (idx === 0 ? 24 : 38)), 14, 78),
      tailDirection: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'none'].includes(b.tailDirection)
        ? b.tailDirection
        : idx === 0
          ? 'bottom-left'
          : 'bottom-right',
      widthPct: 44,
    }));

    res.json({
      reply: String(data.reply || 'Here is an updated script draft for this panel.').slice(0, 600),
      scriptText: String(data.scriptText || '').slice(0, 2000),
      narration: String(data.narration || '').slice(0, 240),
      sfx: String(data.sfx || '').toUpperCase().slice(0, 18),
      bubbles,
    });
  } catch (err) {
    handleApiError(err, res, 'Failed to develop script.');
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Inkframe server listening on http://localhost:${PORT}`);
  });
}

startServer();
