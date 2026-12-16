import { CLIENT_SAFE_PROBLEMS, CLIENT_SAFE_TOPICS } from './clientProblemsSafe.js';

export const ALL_DSA_SUBJECTS = CLIENT_SAFE_TOPICS;
export const ALL_150_SUBJECTS = Array.from(
  new Set(CLIENT_SAFE_PROBLEMS.map((item) => item.subject))
);

export const TOP_150_RAW = CLIENT_SAFE_PROBLEMS.map((item) => ({
  id: item.id,
  index: item.index,
  lcNumber: item.lcNumber || item.index,
  code: item.code,
  title: item.title,
  subject: item.subject,
  topics: item.topics || [item.subject],
  difficulty: item.difficulty,
  targetComplexity: item.targetComplexity,
}));

export function buildTop150Problems() {
  return CLIENT_SAFE_PROBLEMS;
}

export function buildAllCatalogProblems() {
  return CLIENT_SAFE_PROBLEMS;
}
