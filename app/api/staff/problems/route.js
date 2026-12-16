import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { customProblems } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import {
  ALL_DSA_TOPICS,
  buildProblemEntry,
  stripProblemForClient,
} from '@/data/catalog/catalogFactory.js';
import { validateProblemReferenceSolution } from '@/lib/server/judgeService.js';
import {
  getAllServerProblems,
  invalidateServerCatalogCache,
} from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_DIFFICULTIES = new Set(['Easy', 'Medium', 'Hard']);

export function validateAndBuildCustomProblemPayload(body, existingId = null) {
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
  const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 24) : '';
  const code = rawCode || `CUST-${Date.now().toString().slice(-4)}`;
  const subject =
    typeof body.subject === 'string' && body.subject.trim()
      ? body.subject.trim().slice(0, 64)
      : 'Arrays and Strings';
  const topics =
    Array.isArray(body.topics) && body.topics.length > 0
      ? body.topics.filter((t) => typeof t === 'string').map((t) => t.trim()).slice(0, 4)
      : [subject];
  const difficulty = VALID_DIFFICULTIES.has(body.difficulty) ? body.difficulty : 'Medium';
  const statement = typeof body.statement === 'string' ? body.statement.trim().slice(0, 6000) : '';
  const inputFormat =
    typeof body.inputFormat === 'string' && body.inputFormat.trim()
      ? body.inputFormat.trim().slice(0, 500)
      : 'Function arguments as defined in signature';
  const outputFormat =
    typeof body.outputFormat === 'string' && body.outputFormat.trim()
      ? body.outputFormat.trim().slice(0, 500)
      : 'Return value matching problem specification';
  const constraints = Array.isArray(body.constraints)
    ? body.constraints.filter((c) => typeof c === 'string' && c.trim()).slice(0, 12)
    : ['Standard 1s time limit · 256MB memory'];
  const examples = Array.isArray(body.examples)
    ? body.examples
        .filter((ex) => ex && typeof ex.input === 'string' && typeof ex.output === 'string')
        .slice(0, 6)
    : [];
  const hint =
    typeof body.hint === 'string' && body.hint.trim()
      ? body.hint.trim().slice(0, 1000)
      : `Apply ${subject} patterns to achieve optimal complexity.`;
  const methodName =
    typeof body.methodName === 'string' && /^[a-zA-Z_][a-zA-Z0-9_]{0,50}$/.test(body.methodName.trim())
      ? body.methodName.trim()
      : '';
  const params = Array.isArray(body.params)
    ? body.params
        .filter((p) => p && typeof p.name === 'string' && typeof p.type === 'string')
        .map((p) => ({ name: p.name.trim(), type: p.type.trim() }))
        .slice(0, 8)
    : [];
  const returnType = typeof body.returnType === 'string' && body.returnType.trim() ? body.returnType.trim() : 'int';
  const compareMode = typeof body.compareMode === 'string' && body.compareMode.trim() ? body.compareMode.trim() : 'exact';
  const timeComplexity =
    typeof body.timeComplexity === 'string' && body.timeComplexity.trim()
      ? body.timeComplexity.trim().slice(0, 40)
      : 'O(n)';
  const spaceComplexity =
    typeof body.spaceComplexity === 'string' && body.spaceComplexity.trim()
      ? body.spaceComplexity.trim().slice(0, 40)
      : 'O(n)';
  const timeLimitMs = Math.min(3000, Math.max(500, Math.round(Number(body.timeLimitMs) || 1000)));
  const referenceSolution = typeof body.referenceSolution === 'string' ? body.referenceSolution.trim() : '';

  const publicTestCases = Array.isArray(body.publicTestCases)
    ? body.publicTestCases
        .filter((tc) => tc && Array.isArray(tc.args) && tc.expected !== undefined)
        .slice(0, 10)
    : [];
  const hiddenTestCases = Array.isArray(body.hiddenTestCases)
    ? body.hiddenTestCases
        .filter((tc) => tc && Array.isArray(tc.args) && tc.expected !== undefined)
        .slice(0, 10)
    : [];

  if (!title || title.length < 3) return { error: 'Problem title must be at least 3 characters.' };
  if (!statement || statement.length < 20) return { error: 'Problem statement must be at least 20 characters.' };
  if (!methodName) return { error: 'Valid function methodName is required (e.g. solveProblem).' };
  if (params.length === 0) return { error: 'At least 1 typed parameter is required.' };
  if (examples.length < 2) return { error: 'At least 2 examples with input/output are required.' };
  if (publicTestCases.length < 3) return { error: 'At least 3 public test cases are required.' };
  if (hiddenTestCases.length < 3) return { error: 'At least 3 hidden test cases are required.' };
  if (!referenceSolution) return { error: 'Verified Python referenceSolution is required.' };

  const id = existingId || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const built = buildProblemEntry({
    id,
    code,
    index: 900,
    title,
    subject,
    topics,
    difficulty,
    statement,
    inputFormat,
    outputFormat,
    constraints,
    examples,
    hint,
    methodName,
    params,
    returnType,
    compareMode,
    targetComplexity: timeComplexity,
    spaceComplexity,
    timeLimitMs,
    memoryLimitMb: 256,
    starterCode: body.starterCode && typeof body.starterCode === 'object' ? body.starterCode : undefined,
    publicCases: publicTestCases,
    hiddenCases: hiddenTestCases,
    referenceSolution,
  });

  return { id, built, raw: { code, title, subject, topics, difficulty, statement, inputFormat, outputFormat, constraints, examples, hint, methodName, params, returnType, compareMode, timeComplexity, spaceComplexity, timeLimitMs, publicTestCases, hiddenTestCases, referenceSolution } };
}

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  try {
    const [customRows, allProblems] = await Promise.all([
      db.select().from(customProblems).orderBy(desc(customProblems.createdAt)).limit(200),
      getAllServerProblems(),
    ]);

    const countsByDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
    for (const p of allProblems) {
      if (countsByDifficulty[p.difficulty] !== undefined) countsByDifficulty[p.difficulty] += 1;
    }

    return NextResponse.json({
      customProblems: customRows.map((row) => ({
        id: row.id,
        code: row.code,
        title: row.title,
        subject: row.subject,
        topics: row.topics,
        difficulty: row.difficulty,
        statement: row.statement,
        inputFormat: row.inputFormat,
        outputFormat: row.outputFormat,
        constraints: row.constraints,
        examples: row.examples,
        hint: row.hint,
        methodName: row.methodName,
        params: row.params,
        returnType: row.returnType,
        compareMode: row.compareMode,
        timeComplexity: row.timeComplexity,
        spaceComplexity: row.spaceComplexity,
        timeLimitMs: row.timeLimitMs,
        publicTestCases: row.publicTestCases,
        hiddenTestCases: row.hiddenTestCases,
        referenceSolution: row.referenceSolution,
        version: row.version,
        isPublished: row.isPublished,
        createdAt: row.createdAt,
      })),
      totalCatalogProblems: allProblems.length,
      countsByDifficulty,
      availableTopics: ALL_DSA_TOPICS,
    });
  } catch (err) {
    console.error('GET /api/staff/problems failed:', err);
    return NextResponse.json({ error: 'Failed to load staff problem manager.' }, { status: 500 });
  }
}

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const body = await parseJsonBody(request);
  const parsed = validateAndBuildCustomProblemPayload(body);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  // Server-side reference solution validation before saving
  const validation = validateProblemReferenceSolution(parsed.built);
  if (!validation.ok) {
    return NextResponse.json(
      { error: `Reference solution failed verification: ${validation.error}` },
      { status: 400 }
    );
  }

  try {
    const r = parsed.raw;
    await db.insert(customProblems).values({
      id: parsed.id,
      code: r.code,
      title: r.title,
      subject: r.subject,
      topics: r.topics,
      difficulty: r.difficulty,
      statement: r.statement,
      inputFormat: r.inputFormat,
      outputFormat: r.outputFormat,
      constraints: r.constraints,
      examples: r.examples,
      hint: r.hint,
      methodName: r.methodName,
      params: r.params,
      returnType: r.returnType,
      compareMode: r.compareMode,
      timeComplexity: r.timeComplexity,
      spaceComplexity: r.spaceComplexity,
      timeLimitMs: r.timeLimitMs,
      memoryLimitMb: 256,
      starterCode: parsed.built.starterCode,
      publicTestCases: r.publicTestCases,
      hiddenTestCases: r.hiddenTestCases,
      referenceSolution: r.referenceSolution,
      version: 1,
      isPublished: true,
      createdByUserId: auth.user.id,
    });

    invalidateServerCatalogCache();

    return NextResponse.json(
      {
        problem: stripProblemForClient(parsed.built),
        validation,
      },
      { status: 201 }
    );
  } catch (err) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      return NextResponse.json({ error: 'A problem with that code already exists.' }, { status: 409 });
    }
    console.error('POST /api/staff/problems failed:', err);
    return NextResponse.json({ error: 'Failed to create custom problem.' }, { status: 500 });
  }
}
