import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

const TABLE_NAME_SYMBOL = Symbol.for('drizzle:Name');

function getTableName(table) {
  return table?.[TABLE_NAME_SYMBOL] || 'unknown';
}

function getColumnMap(table) {
  const map = new Map();
  for (const [jsKey, col] of Object.entries(table)) {
    if (col && typeof col === 'object' && typeof col.name === 'string') {
      map.set(col, jsKey);
      map.set(col.name, jsKey);
    }
  }
  return map;
}

function getTableRegistry() {
  const registry = new Map();
  for (const val of Object.values(schema)) {
    if (val && typeof val === 'object' && val[TABLE_NAME_SYMBOL]) {
      registry.set(getTableName(val), {
        table: val,
        colMap: getColumnMap(val),
      });
    }
  }
  return registry;
}

function isColumn(obj) {
  return Boolean(obj && typeof obj === 'object' && typeof obj.name === 'string' && obj.table);
}

function isDrizzleTable(obj) {
  return Boolean(obj && typeof obj === 'object' && obj[TABLE_NAME_SYMBOL]);
}

function isCountExpr(obj) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.queryChunks)) return false;
  return obj.queryChunks.some(
    (c) => c && Array.isArray(c.value) && c.value.some((v) => String(v).includes('count('))
  );
}

function resolveColValue(col, rowOrContext, registry) {
  if (!col || !col.table) return undefined;
  const tName = getTableName(col.table);
  const meta = registry.get(tName);
  const jsKey = meta?.colMap.get(col) || meta?.colMap.get(col.name) || col.name;

  if (rowOrContext && Object.prototype.hasOwnProperty.call(rowOrContext, tName)) {
    return rowOrContext[tName]?.[jsKey];
  }
  return rowOrContext?.[jsKey];
}

function evaluateSqlCondition(expr, rowOrContext, registry) {
  if (!expr) return true;
  const chunks = expr.queryChunks;
  if (!Array.isArray(chunks)) return true;

  // Handle nested wrapper like and(...) -> ['(', [sub...], ')'] or [sub1, ' and ', sub2]
  const flat = [];
  for (const chunk of chunks) {
    if (chunk && Array.isArray(chunk.queryChunks)) {
      // If it's a sub-SQL expression
      flat.push(chunk);
    } else if (chunk && Array.isArray(chunk.value)) {
      const joined = chunk.value.join('');
      if (joined !== '') flat.push({ opText: joined });
    } else if (isColumn(chunk)) {
      flat.push({ col: chunk });
    } else if (chunk && typeof chunk === 'object' && 'value' in chunk && !Array.isArray(chunk.value)) {
      flat.push({ paramVal: chunk.value });
    }
  }

  // Check if this is an `and(...)` or `or(...)` group
  const hasOr = flat.some((item) => item.opText && item.opText.trim() === 'or');
  if (hasOr) {
    return flat
      .filter((item) => Array.isArray(item.queryChunks))
      .some((sub) => evaluateSqlCondition(sub, rowOrContext, registry));
  }

  const hasAnd = flat.some((item) => item.opText && item.opText.trim() === 'and');
  if (hasAnd) {
    return flat
      .filter((item) => Array.isArray(item.queryChunks))
      .every((sub) => evaluateSqlCondition(sub, rowOrContext, registry));
  }

  // Parenthesized single sub-expression: ['(', subExpr, ')']
  if (
    flat.length === 3 &&
    flat[0].opText === '(' &&
    Array.isArray(flat[1].queryChunks) &&
    flat[2].opText === ')'
  ) {
    return evaluateSqlCondition(flat[1], rowOrContext, registry);
  }

  // Single sub-expression
  if (flat.length === 1 && Array.isArray(flat[0].queryChunks)) {
    return evaluateSqlCondition(flat[0], rowOrContext, registry);
  }

  // Binary / unary predicates: col op val | col is null | col in (...)
  const colItem = flat.find((f) => f.col);
  const opItem = flat.find((f) => f.opText);
  const paramItems = flat.filter((f) => 'paramVal' in f);
  const paramItem = paramItems[0];

  if (colItem && opItem) {
    const lhs = resolveColValue(colItem.col, rowOrContext, registry);
    const op = opItem.opText.trim();

    if (op === 'is null') {
      return lhs === null || lhs === undefined;
    }
    if (op === 'is not null') {
      return lhs !== null && lhs !== undefined;
    }
    if (op === 'in' || op.startsWith('in (')) {
      const list = paramItems.map((p) => p.paramVal);
      return list.includes(lhs);
    }

    const rhs = paramItem
      ? paramItem.paramVal
      : flat.filter((f) => f.col)[1]
      ? resolveColValue(flat.filter((f) => f.col)[1].col, rowOrContext, registry)
      : undefined;

    if (op === '=') {
      if (lhs instanceof Date && rhs instanceof Date) return lhs.getTime() === rhs.getTime();
      return lhs === rhs;
    }
    if (op === '<>') {
      if (lhs instanceof Date && rhs instanceof Date) return lhs.getTime() !== rhs.getTime();
      return lhs !== rhs;
    }
    if (op === '>') {
      const l = lhs instanceof Date ? lhs.getTime() : lhs;
      const r = rhs instanceof Date ? rhs.getTime() : rhs;
      return l > r;
    }
    if (op === '<') {
      const l = lhs instanceof Date ? lhs.getTime() : lhs;
      const r = rhs instanceof Date ? rhs.getTime() : rhs;
      return l < r;
    }
    if (op === '>=') {
      const l = lhs instanceof Date ? lhs.getTime() : lhs;
      const r = rhs instanceof Date ? rhs.getTime() : rhs;
      return l >= r;
    }
    if (op === '<=') {
      const l = lhs instanceof Date ? lhs.getTime() : lhs;
      const r = rhs instanceof Date ? rhs.getTime() : rhs;
      return l <= r;
    }
  }

  return true;
}

const LOCAL_DB_FILE = process.env['VERCEL']
  ? path.join(os.tmpdir(), '.aoc-local-db.json')
  : path.join(process.cwd(), '.aoc-local-db.json');

function getTimestampKeysForTable(table) {
  const keys = new Set();
  if (!table) return keys;
  for (const [jsKey, col] of Object.entries(table)) {
    if (isColumn(col) && col.columnType === 'PgTimestamp') {
      keys.add(jsKey);
    }
  }
  return keys;
}

function hydrateRowDates(row, dateKeys) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const key of dateKeys) {
    const val = out[key];
    if (typeof val === 'string' && val.length > 0) {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) {
        out[key] = parsed;
      }
    }
  }
  return out;
}

function createInMemoryDrizzleDb() {
  console.warn('[AI Studio] SQL_HOST not configured — using file-backed local store');

  const registry = getTableRegistry();
  const timestampKeysByTable = new Map();
  for (const [tName, meta] of registry.entries()) {
    timestampKeysByTable.set(tName, getTimestampKeysForTable(meta.table));
  }

  const store = globalThis._aocMockDbStore || {
    tables: new Map(),
    sequences: new Map(),
    lastLoadedMtimeMs: 0,
    lastLoadedSize: -1,
  };
  if (!globalThis._aocMockDbStore) {
    globalThis._aocMockDbStore = store;
  }

  const loadFromDiskIfChanged = () => {
    try {
      if (!fs.existsSync(LOCAL_DB_FILE)) {
        if (store.lastLoadedMtimeMs > 0) {
          store.tables.clear();
          store.sequences.clear();
          store.lastLoadedMtimeMs = 0;
          store.lastLoadedSize = -1;
        }
        return;
      }
      const stat = fs.statSync(LOCAL_DB_FILE);
      if (
        stat.mtimeMs === store.lastLoadedMtimeMs &&
        stat.size === store.lastLoadedSize &&
        store.tables.size > 0
      ) {
        return;
      }

      const raw = fs.readFileSync(LOCAL_DB_FILE, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw);

      store.tables.clear();
      if (parsed.tables && typeof parsed.tables === 'object') {
        for (const [tName, rows] of Object.entries(parsed.tables)) {
          const dateKeys = timestampKeysByTable.get(tName) || new Set();
          store.tables.set(
            tName,
            Array.isArray(rows) ? rows.map((r) => hydrateRowDates(r, dateKeys)) : []
          );
        }
      }

      store.sequences.clear();
      if (parsed.sequences && typeof parsed.sequences === 'object') {
        for (const [tName, seq] of Object.entries(parsed.sequences)) {
          store.sequences.set(tName, Number(seq) || 0);
        }
      }

      store.lastLoadedMtimeMs = stat.mtimeMs;
      store.lastLoadedSize = stat.size;
    } catch (err) {
      console.warn('[AI Studio] Failed to load local DB file:', err?.message || err);
    }
  };

  const persistToDisk = () => {
    try {
      const serialized = {
        tables: Object.fromEntries(store.tables.entries()),
        sequences: Object.fromEntries(store.sequences.entries()),
      };
      const tmpFile = `${LOCAL_DB_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(serialized), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpFile, LOCAL_DB_FILE);
      fs.chmodSync(LOCAL_DB_FILE, 0o600);
      const stat = fs.statSync(LOCAL_DB_FILE);
      store.lastLoadedMtimeMs = stat.mtimeMs;
      store.lastLoadedSize = stat.size;
    } catch (err) {
      console.warn('[AI Studio] Failed to persist local DB file:', err?.message || err);
    }
  };

  loadFromDiskIfChanged();

  const getRows = (tableName) => {
    loadFromDiskIfChanged();
    if (!store.tables.has(tableName)) {
      store.tables.set(tableName, []);
    }
    return store.tables.get(tableName);
  };

  const nextSeq = (tableName) => {
    const val = (store.sequences.get(tableName) || 0) + 1;
    store.sequences.set(tableName, val);
    return val;
  };

  const applyDefaults = (table, values) => {
    const tName = getTableName(table);
    const row = { ...values };
    for (const [jsKey, col] of Object.entries(table)) {
      if (!isColumn(col)) continue;
      if (row[jsKey] !== undefined) continue;

      if (col.columnType === 'PgSerial') {
        row[jsKey] = nextSeq(tName);
      } else if (col.hasDefault) {
        if (col.default !== undefined && col.default !== null && typeof col.default === 'object' && Array.isArray(col.default.queryChunks)) {
          row[jsKey] = new Date();
        } else if (Array.isArray(col.default)) {
          row[jsKey] = [...col.default];
        } else if (col.default !== undefined && col.default !== null && typeof col.default === 'object') {
          row[jsKey] = { ...col.default };
        } else if (col.default !== undefined) {
          row[jsKey] = col.default;
        } else {
          row[jsKey] = null;
        }
      } else {
        row[jsKey] = null;
      }
    }
    return row;
  };

  const checkUniqueConstraints = (table, candidate, existingRows, ignoreRow = null) => {
    for (const [jsKey, col] of Object.entries(table)) {
      if (!isColumn(col)) continue;
      if (!col.isUnique && !col.primary) continue;
      const val = candidate[jsKey];
      if (val === null || val === undefined) continue;
      const conflict = existingRows.some((r) => r !== ignoreRow && r[jsKey] === val);
      if (conflict) {
        const err = new Error(`duplicate key value violates unique constraint "${col.uniqueName || jsKey}"`);
        err.code = '23505';
        throw err;
      }
    }
  };

  const mockDb = {
    select(projection) {
      let fromTable = null;
      const joins = [];
      let whereExpr = null;
      let orderExprs = [];
      let limitCount = null;
      let offsetCount = 0;

      const executeSelect = () => {
        const baseName = getTableName(fromTable);
        let contexts = getRows(baseName).map((r) => ({ [baseName]: r }));

        for (const j of joins) {
          const jName = getTableName(j.table);
          const jRows = getRows(jName);
          const nextContexts = [];
          for (const ctx of contexts) {
            for (const jr of jRows) {
              const merged = { ...ctx, [jName]: jr };
              if (evaluateSqlCondition(j.onExpr, merged, registry)) {
                nextContexts.push(merged);
              }
            }
          }
          contexts = nextContexts;
        }

        if (whereExpr) {
          contexts = contexts.filter((ctx) => evaluateSqlCondition(whereExpr, ctx, registry));
        }

        if (orderExprs.length > 0) {
          contexts.sort((a, b) => {
            for (const ord of orderExprs) {
              const chunks = ord?.queryChunks || [];
              const col = chunks.find((c) => isColumn(c));
              const isDesc = chunks.some(
                (c) => c && Array.isArray(c.value) && c.value.some((v) => String(v).includes('desc'))
              );
              if (!col) continue;
              const va = resolveColValue(col, a, registry);
              const vb = resolveColValue(col, b, registry);
              const na = va instanceof Date ? va.getTime() : va ?? 0;
              const nb = vb instanceof Date ? vb.getTime() : vb ?? 0;
              if (na < nb) return isDesc ? 1 : -1;
              if (na > nb) return isDesc ? -1 : 1;
            }
            return 0;
          });
        }

        // Check aggregate count()
        if (projection && typeof projection === 'object') {
          const projEntries = Object.entries(projection);
          if (projEntries.some(([, v]) => isCountExpr(v))) {
            const out = {};
            for (const [k, v] of projEntries) {
              out[k] = isCountExpr(v) ? contexts.length : null;
            }
            return [out];
          }
        }

        if (offsetCount > 0 || limitCount !== null) {
          const end = limitCount !== null ? offsetCount + limitCount : undefined;
          contexts = contexts.slice(offsetCount, end);
        }

        if (!projection) {
          return contexts.map((ctx) => ({ ...ctx[baseName] }));
        }

        return contexts.map((ctx) => {
          const out = {};
          for (const [alias, target] of Object.entries(projection)) {
            if (isDrizzleTable(target)) {
              const tName = getTableName(target);
              out[alias] = ctx[tName] ? { ...ctx[tName] } : null;
            } else if (isColumn(target)) {
              out[alias] = resolveColValue(target, ctx, registry);
            }
          }
          return out;
        });
      };

      const builder = {
        from(table) {
          fromTable = table;
          return builder;
        },
        innerJoin(table, onExpr) {
          joins.push({ table, onExpr });
          return builder;
        },
        where(expr) {
          whereExpr = expr;
          return builder;
        },
        orderBy(...exprs) {
          orderExprs = exprs;
          return builder;
        },
        limit(n) {
          limitCount = n;
          return builder;
        },
        offset(n) {
          offsetCount = Math.max(0, Number(n) || 0);
          return builder;
        },
        then(resolve, reject) {
          return Promise.resolve().then(executeSelect).then(resolve, reject);
        },
        catch(reject) {
          return Promise.resolve().then(executeSelect).catch(reject);
        },
        finally(cb) {
          return Promise.resolve().then(executeSelect).finally(cb);
        },
      };

      return builder;
    },

    insert(table) {
      let pendingValues = [];

      const executeInsert = () => {
        const tName = getTableName(table);
        const rows = getRows(tName);
        const inserted = [];
        for (const item of pendingValues) {
          const row = applyDefaults(table, item);
          checkUniqueConstraints(table, row, rows);
          rows.push(row);
          inserted.push({ ...row });
        }
        if (inserted.length > 0) persistToDisk();
        return inserted;
      };

      let cachedPromise = null;
      const getResult = () => {
        if (!cachedPromise) {
          cachedPromise = Promise.resolve().then(executeInsert);
        }
        return cachedPromise;
      };

      const builder = {
        values(vals) {
          pendingValues = Array.isArray(vals) ? vals : [vals];
          return builder;
        },
        returning() {
          return getResult();
        },
        then(resolve, reject) {
          return getResult().then(resolve, reject);
        },
        catch(reject) {
          return getResult().catch(reject);
        },
        finally(cb) {
          return getResult().finally(cb);
        },
      };

      return builder;
    },

    update(table) {
      let patch = {};
      let whereExpr = null;

      const executeUpdate = () => {
        const tName = getTableName(table);
        const rows = getRows(tName);
        const updated = [];
        for (const row of rows) {
          if (evaluateSqlCondition(whereExpr, row, registry)) {
            const candidate = { ...row, ...patch };
            checkUniqueConstraints(table, candidate, rows, row);
            Object.assign(row, patch);
            updated.push({ ...row });
          }
        }
        if (updated.length > 0) persistToDisk();
        return updated;
      };

      let cachedPromise = null;
      const getResult = () => {
        if (!cachedPromise) {
          cachedPromise = Promise.resolve().then(executeUpdate);
        }
        return cachedPromise;
      };

      const builder = {
        set(values) {
          patch = {};
          if (values && typeof values === 'object') {
            for (const [k, v] of Object.entries(values)) {
              if (v !== undefined) patch[k] = v;
            }
          }
          return builder;
        },
        where(expr) {
          whereExpr = expr;
          return builder;
        },
        returning() {
          return getResult();
        },
        then(resolve, reject) {
          return getResult().then(resolve, reject);
        },
        catch(reject) {
          return getResult().catch(reject);
        },
        finally(cb) {
          return getResult().finally(cb);
        },
      };

      return builder;
    },

    delete(table) {
      let whereExpr = null;

      const executeDelete = () => {
        const tName = getTableName(table);
        const rows = getRows(tName);
        const kept = [];
        const removed = [];
        for (const row of rows) {
          if (evaluateSqlCondition(whereExpr, row, registry)) {
            removed.push({ ...row });
          } else {
            kept.push(row);
          }
        }
        store.tables.set(tName, kept);
        if (removed.length > 0) persistToDisk();
        return removed;
      };

      let cachedPromise = null;
      const getResult = () => {
        if (!cachedPromise) {
          cachedPromise = Promise.resolve().then(executeDelete);
        }
        return cachedPromise;
      };

      const builder = {
        where(expr) {
          whereExpr = expr;
          return builder;
        },
        returning() {
          return getResult();
        },
        then(resolve, reject) {
          return getResult().then(resolve, reject);
        },
        catch(reject) {
          return getResult().catch(reject);
        },
        finally(cb) {
          return getResult().finally(cb);
        },
      };

      return builder;
    },

    async transaction(fn) {
      const snapshotTables = new Map();
      for (const [k, rows] of store.tables.entries()) {
        snapshotTables.set(k, rows.map((r) => ({ ...r })));
      }
      const snapshotSequences = new Map(store.sequences.entries());
      try {
        return await fn(mockDb);
      } catch (err) {
        store.tables = snapshotTables;
        store.sequences = snapshotSequences;
        persistToDisk();
        throw err;
      }
    },
  };

  return mockDb;
}

export const createPool = () => {
  if (!process.env['SQL_HOST']) return null;
  if (!globalThis._postgresPool) {
    globalThis._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: Number(process.env['PG_POOL_MAX']) || 15,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
      statement_timeout: 25000,
      query_timeout: 25000,
    });

    globalThis._postgresPool.on('error', (err) => {
      const msg = String(err?.message || err || '');
      const code = String(err?.code || '');
      const isTransientIdleDrop =
        msg.includes('Connection terminated unexpectedly') ||
        code === 'ECONNRESET' ||
        code === 'ETIMEDOUT' ||
        code === 'EPIPE' ||
        code === '57P01' ||
        code === '57P02' ||
        code === '57P03' ||
        code === '08006' ||
        code === '08003';
      if (isTransientIdleDrop) {
        // pg.Pool automatically evicts this idle client and reconnects on next query
        return;
      }
      console.error('SQL pool client error:', msg);
    });
  }
  return globalThis._postgresPool;
};

export function getPoolMetrics() {
  const pool = globalThis._postgresPool || null;
  if (!pool) {
    return { mode: 'local-fallback', totalCount: 0, idleCount: 0, waitingCount: 0 };
  }
  return {
    mode: 'postgresql',
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  };
}

export async function checkDatabaseHealth(timeoutMs = 3000) {
  const started = Date.now();
  const pool = createPool();
  if (!pool) {
    return {
      ok: true,
      mode: 'local-fallback',
      latencyMs: Date.now() - started,
      pool: getPoolMetrics(),
    };
  }
  let timer;
  try {
    await Promise.race([
      pool.query('SELECT 1 AS ok'),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB health ping timed out')), timeoutMs);
      }),
    ]);
    return {
      ok: true,
      mode: 'postgresql',
      latencyMs: Date.now() - started,
      pool: getPoolMetrics(),
    };
  } catch {
    return {
      ok: false,
      mode: 'postgresql',
      latencyMs: Date.now() - started,
      pool: getPoolMetrics(),
    };
  } finally {
    clearTimeout(timer);
  }
}

let db;
try {
  const pool = createPool();
  if (pool) {
    db = drizzle(pool, { schema });
  } else {
    db = createInMemoryDrizzleDb();
  }
} catch (err) {
  console.warn('[AI Studio] Database not connected — using in-memory store:', err?.message || err);
  db = createInMemoryDrizzleDb();
}

export { db };
