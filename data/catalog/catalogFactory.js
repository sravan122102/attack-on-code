export const ALL_DSA_TOPICS = [
  'Arrays and Strings',
  'Hashing',
  'Two Pointers',
  'Sliding Window',
  'Binary Search',
  'Sorting',
  'Recursion',
  'Backtracking',
  'Linked Lists',
  'Stacks and Queues',
  'Trees',
  'Binary Search Trees',
  'Heaps',
  'Graphs',
  'Dynamic Programming',
  'Greedy Algorithms',
  'Tries',
  'Bit Manipulation',
  'Disjoint Set Union',
  'Segment Trees',
  'Fenwick Trees',
  'Number Theory',
  'Mathematical Algorithms',
  'Advanced Graph Algorithms',
];

const SUBJECT_TO_TOPIC = {
  'Array / String': 'Arrays and Strings',
  'Two Pointers': 'Two Pointers',
  'Sliding Window': 'Sliding Window',
  Matrix: 'Arrays and Strings',
  Hashmap: 'Hashing',
  Intervals: 'Sorting',
  Stack: 'Stacks and Queues',
  'Linked List': 'Linked Lists',
  'Binary Tree General': 'Trees',
  'Binary Tree BFS': 'Trees',
  'Binary Search Tree': 'Binary Search Trees',
  'Graph General': 'Graphs',
  'Graph BFS': 'Graphs',
  Trie: 'Tries',
  Backtracking: 'Backtracking',
  'Divide & Conquer': 'Recursion',
  "Kadane's Algorithm": 'Dynamic Programming',
  'Binary Search': 'Binary Search',
  Heap: 'Heaps',
  'Bit Manipulation': 'Bit Manipulation',
  Math: 'Mathematical Algorithms',
  '1D DP': 'Dynamic Programming',
  'Multidimensional DP': 'Dynamic Programming',
};

export function normalizeCanonicalTopic(subject) {
  if (ALL_DSA_TOPICS.includes(subject)) return subject;
  return SUBJECT_TO_TOPIC[subject] || 'Arrays and Strings';
}

function pyType(t) {
  switch (t) {
    case 'int':
    case 'long':
      return 'int';
    case 'double':
      return 'float';
    case 'bool':
      return 'bool';
    case 'string':
      return 'str';
    case 'int[]':
    case 'long[]':
      return 'list[int]';
    case 'string[]':
      return 'list[str]';
    case 'int[][]':
      return 'list[list[int]]';
    case 'char[][]':
    case 'string[][]':
      return 'list[list[str]]';
    case 'tree':
      return 'Optional[TreeNode]';
    case 'listnode':
      return 'Optional[ListNode]';
    case 'void':
      return 'None';
    default:
      return 'int';
  }
}

function cppType(t, isParam = true) {
  switch (t) {
    case 'int':
      return 'int';
    case 'long':
      return 'long long';
    case 'double':
      return 'double';
    case 'bool':
      return 'bool';
    case 'string':
      return 'string';
    case 'int[]':
      return isParam ? 'vector<int>&' : 'vector<int>';
    case 'long[]':
      return isParam ? 'vector<long long>&' : 'vector<long long>';
    case 'string[]':
      return isParam ? 'vector<string>&' : 'vector<string>';
    case 'int[][]':
      return isParam ? 'vector<vector<int>>&' : 'vector<vector<int>>';
    case 'char[][]':
      return isParam ? 'vector<vector<char>>&' : 'vector<vector<char>>';
    case 'string[][]':
      return isParam ? 'vector<vector<string>>&' : 'vector<vector<string>>';
    case 'tree':
      return 'TreeNode*';
    case 'listnode':
      return 'ListNode*';
    case 'void':
      return 'void';
    default:
      return 'int';
  }
}

function javaType(t) {
  switch (t) {
    case 'int':
      return 'int';
    case 'long':
      return 'long';
    case 'double':
      return 'double';
    case 'bool':
      return 'boolean';
    case 'string':
      return 'String';
    case 'int[]':
      return 'int[]';
    case 'long[]':
      return 'long[]';
    case 'string[]':
      return 'String[]';
    case 'int[][]':
      return 'int[][]';
    case 'char[][]':
      return 'char[][]';
    case 'string[][]':
      return 'String[][]';
    case 'tree':
      return 'TreeNode';
    case 'listnode':
      return 'ListNode';
    case 'void':
      return 'void';
    default:
      return 'int';
  }
}

function cParamDecl(p) {
  switch (p.type) {
    case 'int':
      return `int ${p.name}`;
    case 'long':
      return `long long ${p.name}`;
    case 'double':
      return `double ${p.name}`;
    case 'bool':
      return `bool ${p.name}`;
    case 'string':
      return `char* ${p.name}`;
    case 'int[]':
      return `int* ${p.name}, int ${p.name}Size`;
    case 'long[]':
      return `long long* ${p.name}, int ${p.name}Size`;
    case 'string[]':
      return `char** ${p.name}, int ${p.name}Size`;
    case 'int[][]':
      return `int** ${p.name}, int ${p.name}Size, int* ${p.name}ColSize`;
    case 'char[][]':
      return `char** ${p.name}, int ${p.name}Size, int* ${p.name}ColSize`;
    case 'tree':
      return `struct TreeNode* ${p.name}`;
    case 'listnode':
      return `struct ListNode* ${p.name}`;
    default:
      return `int ${p.name}`;
  }
}

function cRetType(t) {
  switch (t) {
    case 'int':
      return 'int';
    case 'long':
      return 'long long';
    case 'double':
      return 'double';
    case 'bool':
      return 'bool';
    case 'string':
      return 'char*';
    case 'int[]':
      return 'int*';
    case 'long[]':
      return 'long long*';
    case 'string[]':
      return 'char**';
    case 'int[][]':
      return 'int**';
    case 'tree':
      return 'struct TreeNode*';
    case 'listnode':
      return 'struct ListNode*';
    case 'void':
      return 'void';
    default:
      return 'int';
  }
}

export function buildStarterCode(methodName, params, returnType, targetComplexity = 'O(n)') {
  const pyParams = params.map((p) => `${p.name}: ${pyType(p.type)}`).join(', ');
  const cppParams = params.map((p) => `${cppType(p.type, true)} ${p.name}`).join(', ');
  const javaParams = params.map((p) => `${javaType(p.type)} ${p.name}`).join(', ');
  const jsParams = params.map((p) => p.name).join(', ');
  const cParamsParts = params.map(cParamDecl);
  if (returnType === 'int[]' || returnType === 'long[]' || returnType === 'string[]') {
    cParamsParts.push('int* returnSize');
  } else if (returnType === 'int[][]') {
    cParamsParts.push('int* returnSize, int** returnColumnSizes');
  }
  const cParams = cParamsParts.length > 0 ? cParamsParts.join(', ') : 'void';

  return {
    python: `class Solution:\n    def ${methodName}(self${pyParams ? ', ' + pyParams : ''}) -> ${pyType(returnType)}:\n        # Write your ${targetComplexity} solution here\n        pass`,
    cpp: `class Solution {\npublic:\n    ${cppType(returnType, false)} ${methodName}(${cppParams}) {\n        // Write your ${targetComplexity} solution here\n        \n    }\n};`,
    java: `class Solution {\n    public ${javaType(returnType)} ${methodName}(${javaParams}) {\n        // Write your ${targetComplexity} solution here\n        \n    }\n}`,
    c: `${cRetType(returnType)} ${methodName}(${cParams}) {\n    // Write your ${targetComplexity} solution here\n    \n}`,
    javascript: `/**\n * @return {${returnType}}\n */\nfunction ${methodName}(${jsParams}) {\n    // Write your ${targetComplexity} solution here\n    \n}`,
  };
}

export function formatDisplayValue(val) {
  if (val === undefined || val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  return JSON.stringify(val);
}

export function formatDisplayInput(params, args) {
  return params
    .map((p, idx) => `${p.name} = ${formatDisplayValue(args[idx])}`)
    .join(', ');
}

export function buildProblemEntry(spec) {
  const difficulty = spec.difficulty || 'Medium';
  const maxPoints = difficulty === 'Easy' ? 400 : difficulty === 'Medium' ? 700 : 1000;
  const xpReward = difficulty === 'Easy' ? 120 : difficulty === 'Medium' ? 240 : 420;
  const timeLimitMs = spec.timeLimitMs || (difficulty === 'Hard' ? 1500 : 1000);
  const memoryLimitMb = spec.memoryLimitMb || 256;
  const baseWeight = difficulty === 'Easy' ? 9 : difficulty === 'Medium' ? 15 : 21;

  let hash = 0;
  for (let i = 0; i < spec.id.length; i++) {
    hash = (hash * 31 + spec.id.charCodeAt(i)) >>> 0;
  }
  const acceptanceRate =
    spec.acceptanceRate ||
    (difficulty === 'Easy'
      ? 54 + (hash % 24)
      : difficulty === 'Medium'
      ? 36 + (hash % 22)
      : 21 + (hash % 18));

  const canonicalTopic = normalizeCanonicalTopic(spec.subject);
  const topics = Array.isArray(spec.topics) && spec.topics.length > 0 ? spec.topics : [canonicalTopic];
  const params = spec.params || [];
  const returnType = spec.returnType || 'int';

  const mapCase = (tc, idx, isHidden) => {
    const displayInput = tc.displayInput || formatDisplayInput(params, tc.args || []);
    const displayExpected =
      tc.displayExpected !== undefined ? String(tc.displayExpected) : formatDisplayValue(tc.expected);
    return {
      id: `${spec.id}-tc${idx + 1}`,
      label: tc.label || (isHidden ? `Case ${idx + 1} (${idx === 3 ? 'Edge' : idx === 4 ? 'Stress' : 'Boss'})` : `Case ${idx + 1}`),
      args: tc.args || [],
      expected: tc.expected,
      input: displayInput,
      expectedOutput: displayExpected,
      isHidden,
      weightMs: baseWeight + [0, 3, 7, 14, 42, 68][idx % 6],
    };
  };

  const publicTestCases = (spec.publicCases || []).map((tc, i) => mapCase(tc, i, false));
  const hiddenTestCases = (spec.hiddenCases || []).map((tc, i) =>
    mapCase(tc, publicTestCases.length + i, true)
  );

  return {
    id: spec.id,
    code: spec.code,
    lcNumber: spec.lcNumber || null,
    index: spec.index,
    title: spec.title,
    subject: canonicalTopic,
    legacySubject: spec.subject,
    topics,
    difficulty,
    maxPoints,
    xpReward,
    acceptanceRate,
    timeLimitMs,
    memoryLimitMb,
    targetComplexity: spec.targetComplexity || 'O(n)',
    spaceComplexity: spec.spaceComplexity || 'O(n)',
    methodName: spec.methodName,
    params,
    returnType,
    compareMode: spec.compareMode || 'exact',
    inPlaceArg: spec.inPlaceArg ?? null,
    tags: topics,
    statement: spec.statement,
    inputFormat:
      spec.inputFormat ||
      params.map((p) => `${p.name} (${p.type})`).join(', '),
    outputFormat: spec.outputFormat || `Return ${returnType}`,
    hint: spec.hint,
    constraints: spec.constraints || [
      `Target Time Complexity: ${spec.targetComplexity || 'O(n)'}`,
      `Target Space Complexity: ${spec.spaceComplexity || 'O(n)'}`,
      `Time Limit: ${timeLimitMs}ms · Memory Limit: ${memoryLimitMb} MB`,
    ],
    examples: spec.examples || publicTestCases.slice(0, 2).map((tc) => ({
      input: tc.input,
      output: tc.expectedOutput,
      explanation: `Evaluates ${spec.methodName}(...) on sample input.`,
    })),
    publicTestCases,
    hiddenTestCases,
    referenceSolution: spec.referenceSolution,
    starterCode:
      spec.starterCode ||
      buildStarterCode(spec.methodName, params, returnType, spec.targetComplexity || 'O(n)'),
  };
}

export function stripProblemForClient(fullProblem) {
  const publicCases = (fullProblem.publicTestCases || []).map((tc) => ({
    id: tc.id,
    label: tc.label,
    input: tc.input,
    expectedOutput: tc.expectedOutput,
    isHidden: false,
    weightMs: tc.weightMs,
  }));

  const hiddenPlaceholders = (fullProblem.hiddenTestCases || []).map((tc, idx) => ({
    id: tc.id,
    label: tc.label || `Case ${publicCases.length + idx + 1} (Hidden)`,
    input: '[Hidden Boss Case]',
    expectedOutput: '[Hidden]',
    isHidden: true,
    weightMs: tc.weightMs,
  }));

  return {
    id: fullProblem.id,
    code: fullProblem.code,
    lcNumber: fullProblem.lcNumber,
    index: fullProblem.index,
    title: fullProblem.title,
    subject: fullProblem.subject,
    topics: fullProblem.topics,
    difficulty: fullProblem.difficulty,
    maxPoints: fullProblem.maxPoints,
    xpReward: fullProblem.xpReward,
    acceptanceRate: fullProblem.acceptanceRate,
    timeLimitMs: fullProblem.timeLimitMs,
    memoryLimitMb: fullProblem.memoryLimitMb,
    targetComplexity: fullProblem.targetComplexity,
    spaceComplexity: fullProblem.spaceComplexity,
    methodName: fullProblem.methodName,
    params: fullProblem.params,
    returnType: fullProblem.returnType,
    compareMode: fullProblem.compareMode,
    inPlaceArg: fullProblem.inPlaceArg,
    tags: fullProblem.tags,
    statement: fullProblem.statement,
    inputFormat: fullProblem.inputFormat,
    outputFormat: fullProblem.outputFormat,
    hint: fullProblem.hint,
    constraints: fullProblem.constraints,
    examples: fullProblem.examples,
    publicTestCases: publicCases,
    hiddenCaseCount: hiddenPlaceholders.length,
    totalCaseCount: publicCases.length + hiddenPlaceholders.length,
    testCases: [...publicCases, ...hiddenPlaceholders],
    starterCode: fullProblem.starterCode,
  };
}
