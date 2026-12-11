import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeJudgeRequest, type JudgeLanguage, type JudgeRequestPayload } from './server/judgeService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase public web apiKey to verify user ID tokens server-side
let firebaseApiKey = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw);
  firebaseApiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey : '';
} catch {
  firebaseApiKey = '';
}

// Short-lived cache of verified Firebase ID tokens (5 min TTL)
const tokenCache = new Map<string, { uid: string; expiresAt: number }>();

// Per-user sliding-window rate limiter (25 judge runs per 60s)
const rateLimits = new Map<string, number[]>();

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const cached = tokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.uid;
  }

  if (!firebaseApiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { users?: { localId?: string }[] };
    const uid = data.users?.[0]?.localId;
    if (!uid) return null;

    if (tokenCache.size >= 500) {
      const now = Date.now();
      for (const [k, v] of tokenCache.entries()) {
        if (v.expiresAt <= now) tokenCache.delete(k);
      }
      if (tokenCache.size >= 500) tokenCache.clear();
    }
    tokenCache.set(idToken, { uid, expiresAt: Date.now() + 5 * 60 * 1000 });
    return uid;
  } catch {
    return null;
  }
}

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 25;
  if (rateLimits.size >= 1000) {
    for (const [k, list] of rateLimits.entries()) {
      if (list.every((t) => now - t >= windowMs)) rateLimits.delete(k);
    }
  }
  const stamps = (rateLimits.get(uid) || []).filter((t) => now - t < windowMs);
  if (stamps.length >= maxRequests) {
    rateLimits.set(uid, stamps);
    return false;
  }
  stamps.push(now);
  rateLimits.set(uid, stamps);
  return true;
}

const VALID_LANGUAGES: ReadonlySet<string> = new Set(['python', 'cpp', 'java', 'c']);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, compilers: ['python3', 'g++', 'gcc'] });
  });

  app.post('/api/judge', async (req, res) => {
    const uid = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!uid) {
      res.status(401).json({ error: 'Authentication required. Please sign in to compile and run code.' });
      return;
    }

    if (!checkRateLimit(uid)) {
      res.status(429).json({ error: 'Rate limit exceeded — wait a few seconds before submitting again.' });
      return;
    }

    const body = req.body as Partial<JudgeRequestPayload>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    if (typeof body.language !== 'string' || !VALID_LANGUAGES.has(body.language)) {
      res.status(400).json({ error: 'Unsupported language. Choose python, cpp, java, or c.' });
      return;
    }

    if (typeof body.code !== 'string' || body.code.length === 0 || body.code.length > 20000) {
      res.status(400).json({ error: 'Source code must be between 1 and 20,000 characters.' });
      return;
    }

    if (typeof body.problemId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(body.problemId)) {
      res.status(400).json({ error: 'Invalid problem ID.' });
      return;
    }

    if (typeof body.methodName !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]{0,60}$/.test(body.methodName)) {
      res.status(400).json({ error: 'Invalid method name.' });
      return;
    }

    const safeTestCases = Array.isArray(body.testCases)
      ? body.testCases.slice(0, 12).map((tc, idx) => ({
          id: typeof tc?.id === 'string' ? tc.id.slice(0, 64) : `tc-${idx + 1}`,
          label: typeof tc?.label === 'string' ? tc.label.slice(0, 48) : `Case ${idx + 1}`,
          input: typeof tc?.input === 'string' ? tc.input.slice(0, 500) : '',
          expectedOutput: typeof tc?.expectedOutput === 'string' ? tc.expectedOutput.slice(0, 500) : '',
          isHidden: Boolean(tc?.isHidden),
        }))
      : [];

    try {
      const result = executeJudgeRequest({
        language: body.language as JudgeLanguage,
        code: body.code,
        problemId: body.problemId,
        methodName: body.methodName,
        targetComplexity:
          typeof body.targetComplexity === 'string' ? body.targetComplexity.slice(0, 32) : 'O(n)',
        timeLimitMs:
          typeof body.timeLimitMs === 'number'
            ? Math.min(3000, Math.max(500, Math.round(body.timeLimitMs)))
            : 1000,
        testCases: safeTestCases,
        isFullSubmit: Boolean(body.isFullSubmit),
      });

      res.json(result);
    } catch (err) {
      console.error('Judge execution error:', err);
      res.status(500).json({ error: 'Judge sandbox encountered an internal error.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Attack on Code server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
