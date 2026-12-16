export const CASE_SEP = '___AOC_CASE___';

function serializeCppLiteral(val, type) {
  if (type === 'int') return String(Math.trunc(Number(val) || 0));
  if (type === 'long') return `${Math.trunc(Number(val) || 0)}LL`;
  if (type === 'double') return String(Number(val) || 0);
  if (type === 'bool') return val ? 'true' : 'false';
  if (type === 'string') return JSON.stringify(String(val ?? ''));
  if (type === 'int[]') {
    const arr = Array.isArray(val) ? val : [];
    return `{${arr.map((x) => Math.trunc(Number(x) || 0)).join(', ')}}`;
  }
  if (type === 'long[]') {
    const arr = Array.isArray(val) ? val : [];
    return `{${arr.map((x) => `${Math.trunc(Number(x) || 0)}LL`).join(', ')}}`;
  }
  if (type === 'string[]') {
    const arr = Array.isArray(val) ? val : [];
    return `{${arr.map((x) => JSON.stringify(String(x ?? ''))).join(', ')}}`;
  }
  if (type === 'int[][]') {
    const rows = Array.isArray(val) ? val : [];
    return `{${rows.map((r) => `{${(Array.isArray(r) ? r : []).map((x) => Math.trunc(Number(x) || 0)).join(', ')}}`).join(', ')}}`;
  }
  if (type === 'char[][]') {
    const rows = Array.isArray(val) ? val : [];
    return `{${rows.map((r) => `{${(Array.isArray(r) ? r : []).map((c) => `'${String(c || '0')[0]}'`).join(', ')}}`).join(', ')}}`;
  }
  if (type === 'string[][]') {
    const rows = Array.isArray(val) ? val : [];
    return `{${rows.map((r) => `{${(Array.isArray(r) ? r : []).map((s) => JSON.stringify(String(s ?? ''))).join(', ')}}`).join(', ')}}`;
  }
  return '0';
}

function cppParamDeclAndVar(p, idx, val) {
  const varName = `arg_${idx}`;
  switch (p.type) {
    case 'int':
      return { decl: `int ${varName} = ${serializeCppLiteral(val, 'int')};`, call: varName };
    case 'long':
      return { decl: `long long ${varName} = ${serializeCppLiteral(val, 'long')};`, call: varName };
    case 'double':
      return { decl: `double ${varName} = ${serializeCppLiteral(val, 'double')};`, call: varName };
    case 'bool':
      return { decl: `bool ${varName} = ${serializeCppLiteral(val, 'bool')};`, call: varName };
    case 'string':
      return { decl: `string ${varName} = ${serializeCppLiteral(val, 'string')};`, call: varName };
    case 'int[]':
      return { decl: `vector<int> ${varName} = ${serializeCppLiteral(val, 'int[]')};`, call: varName };
    case 'long[]':
      return { decl: `vector<long long> ${varName} = ${serializeCppLiteral(val, 'long[]')};`, call: varName };
    case 'string[]':
      return { decl: `vector<string> ${varName} = ${serializeCppLiteral(val, 'string[]')};`, call: varName };
    case 'int[][]':
      return { decl: `vector<vector<int>> ${varName} = ${serializeCppLiteral(val, 'int[][]')};`, call: varName };
    case 'char[][]':
      return { decl: `vector<vector<char>> ${varName} = ${serializeCppLiteral(val, 'char[][]')};`, call: varName };
    case 'string[][]':
      return { decl: `vector<vector<string>> ${varName} = ${serializeCppLiteral(val, 'string[][]')};`, call: varName };
    case 'tree': {
      const arr = Array.isArray(val) ? val : [];
      const lit = `{${arr.map((x) => (x === null ? 'INT_MIN' : Math.trunc(Number(x) || 0))).join(', ')}}`;
      return { decl: `vector<int> _raw_${idx} = ${lit};\n        TreeNode* ${varName} = _aocBuildTree(_raw_${idx});`, call: varName };
    }
    case 'listnode': {
      const arr = Array.isArray(val) ? val : [];
      const lit = `{${arr.map((x) => Math.trunc(Number(x) || 0)).join(', ')}}`;
      return { decl: `vector<int> _raw_${idx} = ${lit};\n        ListNode* ${varName} = _aocBuildList(_raw_${idx});`, call: varName };
    }
    default:
      return { decl: `int ${varName} = 0;`, call: varName };
  }
}

function cArgInit(p, idx, val) {
  const varName = `arg_${idx}`;
  switch (p.type) {
    case 'int':
      return { decl: `int ${varName} = ${Math.trunc(Number(val) || 0)};`, callArgs: [varName] };
    case 'long':
      return { decl: `long long ${varName} = ${Math.trunc(Number(val) || 0)}LL;`, callArgs: [varName] };
    case 'double':
      return { decl: `double ${varName} = ${Number(val) || 0};`, callArgs: [varName] };
    case 'bool':
      return { decl: `bool ${varName} = ${val ? 'true' : 'false'};`, callArgs: [varName] };
    case 'string': {
      const s = JSON.stringify(String(val ?? ''));
      return {
        decl: `char _buf_${idx}[] = ${s};\n      char* ${varName} = _buf_${idx};`,
        callArgs: [varName],
      };
    }
    case 'int[]': {
      const arr = Array.isArray(val) ? val : [];
      if (arr.length === 0) {
        return {
          decl: `int* ${varName} = NULL;\n      int ${varName}Size = 0;`,
          callArgs: [varName, `${varName}Size`],
        };
      }
      return {
        decl: `int ${varName}[] = {${arr.map((x) => Math.trunc(Number(x) || 0)).join(', ')}};\n      int ${varName}Size = ${arr.length};`,
        callArgs: [varName, `${varName}Size`],
      };
    }
    case 'listnode': {
      const arr = Array.isArray(val) ? val : [];
      const lit = arr.length ? `{${arr.map((x) => Math.trunc(Number(x) || 0)).join(', ')}}` : '{0}';
      return {
        decl: `int _raw_${idx}[] = ${lit};\n      struct ListNode* ${varName} = _aocBuildList(_raw_${idx}, ${arr.length});`,
        callArgs: [varName],
      };
    }
    case 'tree': {
      const arr = Array.isArray(val) ? val : [];
      const lit = arr.length
        ? `{${arr.map((x) => (x === null ? 'INT_MIN' : Math.trunc(Number(x) || 0))).join(', ')}}`
        : '{0}';
      return {
        decl: `int _raw_${idx}[] = ${lit};\n      struct TreeNode* ${varName} = _aocBuildTree(_raw_${idx}, ${arr.length});`,
        callArgs: [varName],
      };
    }
    default:
      return { decl: `int ${varName} = 0;`, callArgs: [varName] };
  }
}

export function buildPythonFiles({ problem, code, casesToRun }) {
  const headerLines = [
    'from typing import List, Optional, Dict, Tuple, Set',
    'import collections, heapq, bisect, math, itertools, functools',
    'class TreeNode:',
    '    def __init__(self, val=0, left=None, right=None):',
    '        self.val = val; self.left = left; self.right = right',
    'class ListNode:',
    '    def __init__(self, val=0, next=None):',
    '        self.val = val; self.next = next',
  ];
  const headerOffset = headerLines.length;
  const wrappedSource = headerLines.join('\n') + '\n' + code + '\n';

  const casesJson = JSON.stringify({
    executionMode: problem.executionMode || 'function',
    methodName: problem.methodName,
    params: problem.params || [],
    returnType: problem.returnType || 'int',
    inPlaceArg: problem.inPlaceArg ?? null,
    cases: casesToRun.map((c) => ({
      args: c.args || [],
      stdin: typeof c.stdin === 'string' ? c.stdin : undefined,
    })),
  });

  const driverSource = `import io, json, time, contextlib, sys, os, collections

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import Solution as _SolMod
from Solution import Solution

TreeNode = _SolMod.TreeNode
ListNode = _SolMod.ListNode

def build_tree(arr):
    if not arr:
        return None
    root = TreeNode(arr[0])
    q = collections.deque([root])
    i = 1
    while q and i < len(arr):
        node = q.popleft()
        if i < len(arr) and arr[i] is not None:
            node.left = TreeNode(arr[i])
            q.append(node.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            node.right = TreeNode(arr[i])
            q.append(node.right)
        i += 1
    return root

def ser_tree(root):
    if not root:
        return []
    out = []
    q = collections.deque([root])
    while q:
        node = q.popleft()
        if node is None:
            out.append(None)
        else:
            out.append(node.val)
            q.append(node.left)
            q.append(node.right)
    while out and out[-1] is None:
        out.pop()
    return out

def build_list(arr):
    dummy = ListNode(0)
    cur = dummy
    for v in arr:
        cur.next = ListNode(v)
        cur = cur.next
    return dummy.next

def ser_list(head):
    out = []
    seen = set()
    while head is not None and id(head) not in seen and len(out) < 10000:
        seen.add(id(head))
        out.append(head.val)
        head = head.next
    return out

with open("cases.json", "r", encoding="utf-8") as f:
    cfg = json.load(f)

sol = Solution()
method_name = cfg["methodName"]
if not hasattr(sol, method_name):
    raise AttributeError(f"Method '{method_name}' not found on class Solution")
fn = getattr(sol, method_name)
params = cfg["params"]
ret_type = cfg["returnType"]
in_place_arg = cfg["inPlaceArg"]

target_idx = None
if len(sys.argv) > 1 and sys.argv[1] != "--all":
    target_idx = int(sys.argv[1])

for idx, case_obj in enumerate(cfg["cases"]):
    if target_idx is not None and idx != target_idx:
        continue
    raw_args = case_obj.get("args", [])
    args = []
    for p_idx, p in enumerate(params):
        val = raw_args[p_idx] if p_idx < len(raw_args) else None
        pt = p["type"]
        if pt == "tree":
            args.append(build_tree(val or []))
        elif pt == "listnode":
            args.append(build_list(val or []))
        elif isinstance(val, list):
            args.append([row[:] if isinstance(row, list) else row for row in val])
        else:
            args.append(val)
    buf = io.StringIO()
    t0 = time.perf_counter()
    with contextlib.redirect_stdout(buf):
        res = fn(*args)
    ms = max(1, int((time.perf_counter() - t0) * 1000))
    if ret_type == "void" and in_place_arg is not None and in_place_arg < len(args):
        res = args[in_place_arg]
    elif ret_type == "tree":
        res = ser_tree(res)
    elif ret_type == "listnode":
        res = ser_list(res)
    print("${CASE_SEP}" + json.dumps({"idx": idx, "val": res, "ms": ms, "stdout": buf.getvalue()[:400]}))
`;

  return { wrappedSource, headerOffset, casesJson, driverSource };
}

export function buildJsFiles({ problem, code, casesToRun }) {
  const headerLines = [
    'export class TreeNode { constructor(val = 0, left = null, right = null) { this.val = val; this.left = left; this.right = right; } }',
    'export class ListNode { constructor(val = 0, next = null) { this.val = val; this.next = next; } }',
  ];
  const headerOffset = headerLines.length;
  const methodName = problem.methodName;
  const wrappedSource = `${headerLines.join('\n')}\n${code}\n
export function __aocInvoke(args) {
  if (typeof Solution === 'function') {
    const sol = new Solution();
    if (typeof sol[${JSON.stringify(methodName)}] === 'function') {
      return sol[${JSON.stringify(methodName)}](...args);
    }
  }
  if (typeof ${methodName} === 'function') {
    return ${methodName}(...args);
  }
  throw new Error('Function or Solution.${methodName} is not defined.');
}
`;

  const casesJson = JSON.stringify({
    methodName,
    params: problem.params || [],
    returnType: problem.returnType || 'int',
    inPlaceArg: problem.inPlaceArg ?? null,
    cases: casesToRun.map((c) => ({ args: c.args || [] })),
  });

  const driverSource = `import fs from 'node:fs';
import { TreeNode, ListNode, __aocInvoke } from './Solution.mjs';

function buildTree(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const root = new TreeNode(arr[0]);
  const q = [root];
  let i = 1;
  while (q.length && i < arr.length) {
    const node = q.shift();
    if (i < arr.length && arr[i] !== null && arr[i] !== undefined) {
      node.left = new TreeNode(arr[i]);
      q.push(node.left);
    }
    i++;
    if (i < arr.length && arr[i] !== null && arr[i] !== undefined) {
      node.right = new TreeNode(arr[i]);
      q.push(node.right);
    }
    i++;
  }
  return root;
}

function serTree(root) {
  if (!root) return [];
  const out = [];
  const q = [root];
  while (q.length && out.length < 10000) {
    const n = q.shift();
    if (!n) out.push(null);
    else {
      out.push(n.val);
      q.push(n.left);
      q.push(n.right);
    }
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out;
}

function buildList(arr) {
  const dummy = new ListNode(0);
  let cur = dummy;
  for (const v of arr || []) {
    cur.next = new ListNode(v);
    cur = cur.next;
  }
  return dummy.next;
}

function serList(head) {
  const out = [];
  const seen = new Set();
  while (head && !seen.has(head) && out.length < 10000) {
    seen.add(head);
    out.push(head.val);
    head = head.next;
  }
  return out;
}

const cfg = JSON.parse(fs.readFileSync('cases.json', 'utf8'));
const targetIdx = process.argv[2] && process.argv[2] !== '--all' ? Number(process.argv[2]) : null;

for (let idx = 0; idx < cfg.cases.length; idx++) {
  if (targetIdx !== null && idx !== targetIdx) continue;
  const rawArgs = cfg.cases[idx].args || [];
  const args = cfg.params.map((p, pi) => {
    const v = rawArgs[pi];
    if (p.type === 'tree') return buildTree(v || []);
    if (p.type === 'listnode') return buildList(v || []);
    if (Array.isArray(v)) return structuredClone(v);
    return v;
  });
  const t0 = performance.now();
  let res = __aocInvoke(args);
  const ms = Math.max(1, Math.round(performance.now() - t0));
  if (cfg.returnType === 'void' && cfg.inPlaceArg !== null && cfg.inPlaceArg < args.length) {
    res = args[cfg.inPlaceArg];
  } else if (cfg.returnType === 'tree') {
    res = serTree(res);
  } else if (cfg.returnType === 'listnode') {
    res = serList(res);
  }
  process.stdout.write('${CASE_SEP}' + JSON.stringify({ idx, val: res, ms }) + '\\n');
}
`;

  return { wrappedSource, headerOffset, casesJson, driverSource };
}

export function buildCppOrCSource({ problem, code, casesToRun, isCpp }) {
  const params = problem.params || [];
  const retType = problem.returnType || 'int';
  const inPlaceArg = problem.inPlaceArg ?? null;
  const srcName = isCpp ? 'Solution.cpp' : 'Solution.c';

  if (isCpp) {
    const canRunCpp =
      !params.some((p) => p.type === 'double[]') &&
      retType !== 'double[]';

    const caseBlocks = canRunCpp
      ? casesToRun
          .map((tc, idx) => {
            const args = tc.args || [];
            const inits = params.map((p, pi) => cppParamDeclAndVar(p, pi, args[pi]));
            const decls = inits.map((x) => x.decl).join('\n        ');
            const callArgs = inits.map((x) => x.call).join(', ');
            const callExpr = `sol.${problem.methodName}(${callArgs})`;

            let execAndPrint = '';
            if (retType === 'void' && inPlaceArg !== null) {
              const targetType = params[inPlaceArg]?.type;
              const targetVar = `arg_${inPlaceArg}`;
              const printer =
                targetType === 'int[][]'
                  ? `_aocPrintVec2DInt(${targetVar})`
                  : targetType === 'char[][]'
                  ? `_aocPrintVec2DChar(${targetVar})`
                  : targetType === 'string[]'
                  ? `_aocPrintVecStr(${targetVar})`
                  : `_aocPrintVecInt(${targetVar})`;
              execAndPrint = `${callExpr}; ${printer};`;
            } else if (retType === 'int') execAndPrint = `auto _r = ${callExpr}; cout << _r;`;
            else if (retType === 'long') execAndPrint = `auto _r = ${callExpr}; cout << _r;`;
            else if (retType === 'double') execAndPrint = `auto _r = ${callExpr}; cout << setprecision(12) << _r;`;
            else if (retType === 'bool') execAndPrint = `bool _r = ${callExpr}; cout << (_r ? "true" : "false");`;
            else if (retType === 'string') execAndPrint = `string _r = ${callExpr}; _aocPrintJsonStr(_r);`;
            else if (retType === 'int[]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVecInt(_r);`;
            else if (retType === 'long[]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVecLong(_r);`;
            else if (retType === 'bool[]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVecBool(_r);`;
            else if (retType === 'string[]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVecStr(_r);`;
            else if (retType === 'int[][]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVec2DInt(_r);`;
            else if (retType === 'char[][]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVec2DChar(_r);`;
            else if (retType === 'string[][]') execAndPrint = `auto _r = ${callExpr}; _aocPrintVec2DStr(_r);`;
            else if (retType === 'tree') execAndPrint = `TreeNode* _r = ${callExpr}; _aocPrintTree(_r);`;
            else if (retType === 'listnode') execAndPrint = `ListNode* _r = ${callExpr}; _aocPrintList(_r);`;
            else execAndPrint = `${callExpr}; cout << "null";`;

            return `
    if (_targetIdx == -1 || _targetIdx == ${idx}) {
        ${decls}
        auto _t0 = chrono::high_resolution_clock::now();
        cout << "\\n${CASE_SEP}{\\"idx\\":${idx},\\"val\\":";
        ${execAndPrint}
        auto _t1 = chrono::high_resolution_clock::now();
        long long _ms = max<long long>(1LL, static_cast<long long>(chrono::duration_cast<chrono::milliseconds>(_t1 - _t0).count()));
        cout << ",\\"ms\\":" << _ms << "}\\n";
    }`;
          })
          .join('\n')
      : `cout << "\\n${CASE_SEP}{\\"unsupported\\":true}\\n";`;

    const fullSource = `#include <bits/stdc++.h>
using namespace std;

struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *l, TreeNode *r) : val(x), left(l), right(r) {}
};

struct ListNode {
    int val;
    ListNode *next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode *n) : val(x), next(n) {}
};

static TreeNode* _aocBuildTree(const vector<int>& arr) {
    if (arr.empty() || arr[0] == INT_MIN) return nullptr;
    TreeNode* root = new TreeNode(arr[0]);
    queue<TreeNode*> q;
    q.push(root);
    size_t i = 1;
    while (!q.empty() && i < arr.size()) {
        TreeNode* cur = q.front();
        q.pop();
        if (i < arr.size() && arr[i] != INT_MIN) {
            cur->left = new TreeNode(arr[i]);
            q.push(cur->left);
        }
        i++;
        if (i < arr.size() && arr[i] != INT_MIN) {
            cur->right = new TreeNode(arr[i]);
            q.push(cur->right);
        }
        i++;
    }
    return root;
}

static ListNode* _aocBuildList(const vector<int>& arr) {
    ListNode dummy(0);
    ListNode* cur = &dummy;
    for (int v : arr) {
        cur->next = new ListNode(v);
        cur = cur->next;
    }
    return dummy.next;
}

static void _aocPrintJsonStr(const string& s) {
    cout << '"';
    for (unsigned char c : s) {
        if (c == '"' || c == '\\\\') cout << '\\\\' << c;
        else if (c == '\\n') cout << "\\\\n";
        else if (c == '\\r') cout << "\\\\r";
        else if (c == '\\t') cout << "\\\\t";
        else cout << c;
    }
    cout << '"';
}
static void _aocPrintVecInt(const vector<int>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; cout << v[i]; }
    cout << "]";
}
static void _aocPrintVecLong(const vector<long long>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; cout << v[i]; }
    cout << "]";
}
static void _aocPrintVecBool(const vector<bool>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; cout << (v[i] ? "true" : "false"); }
    cout << "]";
}
static void _aocPrintVecStr(const vector<string>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; _aocPrintJsonStr(v[i]); }
    cout << "]";
}
static void _aocPrintVec2DInt(const vector<vector<int>>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; _aocPrintVecInt(v[i]); }
    cout << "]";
}
static void _aocPrintVec2DChar(const vector<vector<char>>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) {
        if (i) cout << ",";
        cout << "[";
        for (size_t j = 0; j < v[i].size(); ++j) {
            if (j) cout << ",";
            _aocPrintJsonStr(string(1, v[i][j]));
        }
        cout << "]";
    }
    cout << "]";
}
static void _aocPrintVec2DStr(const vector<vector<string>>& v) {
    cout << "[";
    for (size_t i = 0; i < v.size(); ++i) { if (i) cout << ","; _aocPrintVecStr(v[i]); }
    cout << "]";
}
static void _aocPrintTree(TreeNode* root) {
    if (!root) { cout << "[]"; return; }
    vector<string> out;
    queue<TreeNode*> q;
    q.push(root);
    while (!q.empty()) {
        TreeNode* n = q.front(); q.pop();
        if (!n) out.push_back("null");
        else { out.push_back(to_string(n->val)); q.push(n->left); q.push(n->right); }
    }
    while (!out.empty() && out.back() == "null") out.pop_back();
    cout << "[";
    for (size_t i = 0; i < out.size(); ++i) { if (i) cout << ","; cout << out[i]; }
    cout << "]";
}
static void _aocPrintList(ListNode* head) {
    cout << "[";
    int guard = 0;
    while (head && guard < 10000) {
        if (guard++) cout << ",";
        cout << head->val;
        head = head->next;
    }
    cout << "]";
}

#line 1 "${srcName}"
${code}
#line 10000 "driver.cpp"
int main(int argc, char** argv) {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    int _targetIdx = -1;
    if (argc > 1 && strcmp(argv[1], "--all") != 0) _targetIdx = atoi(argv[1]);
    Solution sol;
    ${caseBlocks}
    return 0;
}
`;
    return { fullSource, srcName };
  }

  // C17
  const canRunC =
    !params.some((p) => p.type === 'string[][]') &&
    retType !== 'string[][]' &&
    retType !== 'int[][]' &&
    retType !== 'string[]' &&
    retType !== 'bool[]' &&
    retType !== 'long[]';

  const caseBlocks = canRunC
    ? casesToRun
        .map((tc, idx) => {
          const args = tc.args || [];
          const inits = params.map((p, pi) => cArgInit(p, pi, args[pi]));
          const decls = inits.map((x) => x.decl).join('\n      ');
          const cArgs = inits.flatMap((x) => x.callArgs);
          if (retType === 'int[]') cArgs.push('&_retSize');
          const callStr = `${problem.methodName}(${cArgs.join(', ')})`;

          let body = '';
          if (retType === 'void' && inPlaceArg !== null && params[inPlaceArg]?.type === 'int[]') {
            body = `${callStr}; _aocPrintIntArr(arg_${inPlaceArg}, arg_${inPlaceArg}Size);`;
          } else if (retType === 'int') body = `int _r = ${callStr}; printf("%d", _r);`;
          else if (retType === 'long') body = `long long _r = ${callStr}; printf("%lld", _r);`;
          else if (retType === 'double') body = `double _r = ${callStr}; printf("%.12g", _r);`;
          else if (retType === 'bool') body = `bool _r = ${callStr}; printf("%s", _r ? "true" : "false");`;
          else if (retType === 'string') body = `char* _r = ${callStr}; _aocPrintJsonStr(_r ? _r : "");`;
          else if (retType === 'int[]') body = `int _retSize = 0; int* _r = ${callStr}; _aocPrintIntArr(_r, _retSize);`;
          else if (retType === 'listnode') body = `struct ListNode* _r = ${callStr}; _aocPrintList(_r);`;
          else if (retType === 'tree') body = `struct TreeNode* _r = ${callStr}; _aocPrintTree(_r);`;
          else body = `${callStr}; printf("null");`;

          return `
    if (_targetIdx == -1 || _targetIdx == ${idx}) {
      ${decls}
      printf("\\n${CASE_SEP}{\\"idx\\":${idx},\\"val\\":");
      ${body}
      printf(",\\"ms\\":1}\\n");
    }`;
        })
        .join('\n')
    : `printf("\\n${CASE_SEP}{\\"unsupported\\":true}\\n");`;

  const fullSource = `#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>
#include <string.h>
#include <limits.h>
#include <math.h>

struct TreeNode { int val; struct TreeNode *left; struct TreeNode *right; };
struct ListNode { int val; struct ListNode *next; };

static struct TreeNode* _aocBuildTree(const int* arr, int n) {
    if (!arr || n <= 0 || arr[0] == INT_MIN) return NULL;
    struct TreeNode** q = (struct TreeNode**)malloc(sizeof(struct TreeNode*) * (n + 2));
    struct TreeNode* root = (struct TreeNode*)malloc(sizeof(struct TreeNode));
    root->val = arr[0]; root->left = NULL; root->right = NULL;
    int head = 0, tail = 0, i = 1;
    q[tail++] = root;
    while (head < tail && i < n) {
        struct TreeNode* cur = q[head++];
        if (i < n && arr[i] != INT_MIN) {
            cur->left = (struct TreeNode*)malloc(sizeof(struct TreeNode));
            cur->left->val = arr[i]; cur->left->left = NULL; cur->left->right = NULL;
            q[tail++] = cur->left;
        }
        i++;
        if (i < n && arr[i] != INT_MIN) {
            cur->right = (struct TreeNode*)malloc(sizeof(struct TreeNode));
            cur->right->val = arr[i]; cur->right->left = NULL; cur->right->right = NULL;
            q[tail++] = cur->right;
        }
        i++;
    }
    free(q);
    return root;
}

static struct ListNode* _aocBuildList(const int* arr, int n) {
    struct ListNode dummy; dummy.val = 0; dummy.next = NULL;
    struct ListNode* cur = &dummy;
    for (int i = 0; i < n; i++) {
        struct ListNode* node = (struct ListNode*)malloc(sizeof(struct ListNode));
        node->val = arr[i]; node->next = NULL;
        cur->next = node; cur = node;
    }
    return dummy.next;
}

static void _aocPrintJsonStr(const char* s) {
    putchar('"');
    for (const unsigned char* p = (const unsigned char*)s; p && *p; p++) {
        if (*p == '"' || *p == '\\\\') printf("\\\\%c", *p);
        else if (*p == '\\n') printf("\\\\n");
        else if (*p == '\\r') printf("\\\\r");
        else if (*p == '\\t') printf("\\\\t");
        else putchar(*p);
    }
    putchar('"');
}

static void _aocPrintIntArr(const int* arr, int n) {
    printf("[");
    for (int i = 0; arr && i < n; i++) { if (i) printf(","); printf("%d", arr[i]); }
    printf("]");
}

static void _aocPrintList(struct ListNode* head) {
    printf("[");
    int guard = 0;
    while (head && guard < 10000) { if (guard++) printf(","); printf("%d", head->val); head = head->next; }
    printf("]");
}

static void _aocPrintTree(struct TreeNode* root) {
    if (!root) { printf("[]"); return; }
    struct TreeNode* q[10005];
    int vals[10005], isNull[10005];
    int head = 0, tail = 0, len = 0;
    q[tail++] = root;
    while (head < tail && len < 10000) {
        struct TreeNode* n = q[head++];
        if (!n) { isNull[len] = 1; vals[len] = 0; len++; }
        else { isNull[len] = 0; vals[len] = n->val; len++; if (tail < 10000) q[tail++] = n->left; if (tail < 10000) q[tail++] = n->right; }
    }
    while (len > 0 && isNull[len - 1]) len--;
    printf("[");
    for (int i = 0; i < len; i++) {
        if (i) printf(",");
        if (isNull[i]) printf("null"); else printf("%d", vals[i]);
    }
    printf("]");
}

#line 1 "${srcName}"
${code}
#line 10000 "driver.c"
int main(int argc, char** argv) {
    int _targetIdx = -1;
    if (argc > 1 && strcmp(argv[1], "--all") != 0) _targetIdx = atoi(argv[1]);
    ${caseBlocks}
    return 0;
}
`;
  return { fullSource, srcName };
}
