import crypto from 'node:crypto';
import { NextResponse } from 'next/server.js';

export function createRequestId() {
  return crypto.randomBytes(6).toString('hex');
}

export function logServerEvent(level, event, details = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...details,
  };
  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export function apiOk(payload, status = 200, extraHeaders = {}) {
  return NextResponse.json(
    {
      ok: true,
      ...payload,
    },
    { status, headers: extraHeaders }
  );
}

export function apiError(message, status = 500, code = 'INTERNAL_ERROR', details = undefined) {
  const body = {
    ok: false,
    error: message,
    code,
  };
  if (details !== undefined) {
    body.details = details;
  }
  return NextResponse.json(body, { status });
}

export function mapSafeDbError(err, fallbackMessage = 'Request could not be completed.') {
  const pgCode = err?.code || err?.cause?.code;
  if (pgCode === '23505') {
    return { status: 409, code: 'CONFLICT', message: 'A record with that unique value already exists.' };
  }
  if (pgCode === '23503') {
    return { status: 400, code: 'INVALID_REFERENCE', message: 'Referenced resource does not exist.' };
  }
  if (pgCode === '57014') {
    return { status: 504, code: 'QUERY_TIMEOUT', message: 'Database operation timed out. Please retry.' };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: fallbackMessage };
}

export function parsePagination(searchParams, { defaultLimit = 25, maxLimit = 100 } = {}) {
  const rawPage = Number(searchParams.get('page'));
  const rawLimit = Number(searchParams.get('limit'));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export async function withApiTimeout(promise, timeoutMs = 10000, label = 'operation') {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${timeoutMs}ms`);
          err.code = 'API_TIMEOUT';
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
