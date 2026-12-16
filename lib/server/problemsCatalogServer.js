import { eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { customProblems } from '../../db/schema.js';
import {
  ALL_DSA_TOPICS,
  buildProblemEntry,
  stripProblemForClient,
} from '../../data/catalog/catalogFactory.js';
import { EXISTING_150_PART_1 } from '../../data/catalog/existing150Part1.js';
import { EXISTING_150_PART_2 } from '../../data/catalog/existing150Part2.js';
import { NEW_EASY_65 } from '../../data/catalog/newEasy65.js';
import { NEW_MEDIUM_43 } from '../../data/catalog/newMedium43.js';
import { NEW_HARD_72 } from '../../data/catalog/newHard72.js';

const BUILTIN_PROBLEMS = [
  ...EXISTING_150_PART_1,
  ...EXISTING_150_PART_2,
  ...NEW_EASY_65,
  ...NEW_MEDIUM_43,
  ...NEW_HARD_72,
];

const BUILTIN_BY_ID = new Map(BUILTIN_PROBLEMS.map((p) => [p.id, p]));

const globalCache = globalThis;
if (!globalCache._aocCatalogCache) {
  globalCache._aocCatalogCache = {
    customRows: null,
    fetchedAt: 0,
    version: 1,
  };
}

export function invalidateServerCatalogCache() {
  globalCache._aocCatalogCache.customRows = null;
  globalCache._aocCatalogCache.fetchedAt = 0;
  globalCache._aocCatalogCache.version += 1;
}

export function getCatalogVersion() {
  return globalCache._aocCatalogCache.version;
}

function mapCustomDbRowToProblem(row, indexOffset) {
  const pub = Array.isArray(row.publicTestCases) ? row.publicTestCases : [];
  const hid = Array.isArray(row.hiddenTestCases) ? row.hiddenTestCases : [];

  const normalizeRawCases = (arr) =>
    arr.map((tc) => ({
      args: Array.isArray(tc.args) ? tc.args : [],
      expected: tc.expected,
      label: tc.label,
      displayInput: tc.input,
      displayExpected: tc.expectedOutput,
    }));

  return buildProblemEntry({
    id: row.id,
    code: row.code,
    index: indexOffset,
    title: row.title,
    subject: row.subject,
    topics: Array.isArray(row.topics) && row.topics.length > 0 ? row.topics : [row.subject],
    difficulty: row.difficulty,
    statement: row.statement,
    inputFormat: row.inputFormat,
    outputFormat: row.outputFormat,
    constraints: Array.isArray(row.constraints) ? row.constraints : [],
    examples: Array.isArray(row.examples) ? row.examples : [],
    hint: row.hint,
    methodName: row.methodName,
    params: Array.isArray(row.params) ? row.params : [],
    returnType: row.returnType || 'int',
    compareMode: row.compareMode || 'exact',
    targetComplexity: row.timeComplexity || 'O(n)',
    spaceComplexity: row.spaceComplexity || 'O(n)',
    timeLimitMs: row.timeLimitMs || 1000,
    memoryLimitMb: row.memoryLimitMb || 256,
    starterCode: row.starterCode,
    publicCases: normalizeRawCases(pub),
    hiddenCases: normalizeRawCases(hid),
    referenceSolution: row.referenceSolution,
  });
}

async function loadPublishedCustomProblems() {
  const cache = globalCache._aocCatalogCache;
  if (cache.customRows && Date.now() - cache.fetchedAt < 30_000) {
    return cache.customRows;
  }
  try {
    const rows = await db
      .select()
      .from(customProblems)
      .where(eq(customProblems.isPublished, true));
    const mapped = (rows || []).map((row, idx) =>
      mapCustomDbRowToProblem(row, BUILTIN_PROBLEMS.length + idx + 1)
    );
    cache.customRows = mapped;
    cache.fetchedAt = Date.now();
    return mapped;
  } catch {
    return cache.customRows || [];
  }
}

export async function getAllServerProblems() {
  const customList = await loadPublishedCustomProblems();
  const byId = new Map(BUILTIN_BY_ID);
  for (const cp of customList) {
    byId.set(cp.id, cp);
  }
  return Array.from(byId.values()).sort((a, b) => (a.index || 0) - (b.index || 0));
}

export async function getServerProblemById(problemId) {
  if (!problemId) return null;
  const customList = await loadPublishedCustomProblems();
  const customHit = customList.find((p) => p.id === problemId);
  if (customHit) return customHit;
  return BUILTIN_BY_ID.get(problemId) || null;
}

export async function getAnyServerProblemById(problemId) {
  const pubHit = await getServerProblemById(problemId);
  if (pubHit) return pubHit;
  try {
    const rows = await db
      .select()
      .from(customProblems)
      .where(eq(customProblems.id, problemId));
    if (rows && rows[0]) {
      return mapCustomDbRowToProblem(rows[0], BUILTIN_PROBLEMS.length + 1);
    }
  } catch {
    // ignore
  }
  return null;
}

export function getBuiltinProblemsOnly() {
  return BUILTIN_PROBLEMS;
}

export async function getPublicCatalog({
  page = 1,
  limit = 25,
  difficulty = 'All',
  topic = 'All',
  status = 'All',
  bookmarked = false,
  search = '',
  solvedIds = [],
  bookmarkedIds = [],
} = {}) {
  const all = await getAllServerProblems();
  const solvedSet = new Set(Array.isArray(solvedIds) ? solvedIds : []);
  const bookmarkSet = new Set(Array.isArray(bookmarkedIds) ? bookmarkedIds : []);
  const q = String(search || '').trim().toLowerCase();

  const filtered = all.filter((p) => {
    if (difficulty && difficulty !== 'All' && p.difficulty !== difficulty) return false;
    if (topic && topic !== 'All') {
      const hasTopic = p.subject === topic || (Array.isArray(p.topics) && p.topics.includes(topic));
      if (!hasTopic) return false;
    }
    if (status === 'Solved' && !solvedSet.has(p.id)) return false;
    if (status === 'Unsolved' && solvedSet.has(p.id)) return false;
    if (bookmarked && !bookmarkSet.has(p.id)) return false;
    if (q) {
      const hay = `${p.title} ${p.code} ${p.subject} ${(p.topics || []).join(' ')} ${p.difficulty}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const safeLimit = Math.min(400, Math.max(1, Number(limit) || 25));
  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeLimit));
  const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
  const start = (safePage - 1) * safeLimit;
  const items = filtered.slice(start, start + safeLimit).map(stripProblemForClient);

  const countsByDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
  const countsByTopic = {};
  for (const t of ALL_DSA_TOPICS) countsByTopic[t] = 0;

  for (const p of all) {
    if (countsByDifficulty[p.difficulty] !== undefined) countsByDifficulty[p.difficulty] += 1;
    const seenT = new Set(Array.isArray(p.topics) && p.topics.length ? p.topics : [p.subject]);
    for (const t of seenT) {
      countsByTopic[t] = (countsByTopic[t] || 0) + 1;
    }
  }

  return {
    items,
    page: safePage,
    limit: safeLimit,
    totalCount,
    totalCatalogCount: all.length,
    totalPages,
    catalogVersion: getCatalogVersion(),
    topics: ALL_DSA_TOPICS,
    countsByDifficulty,
    countsByTopic,
  };
}
