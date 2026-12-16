import crypto from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const EXPECTED_ISSUER_PREFIX = 'https://securetoken.google.com/';
const CLOCK_SKEW_SEC = 300;
const DEFAULT_CERT_TTL_MS = 60 * 60 * 1000;

function getCertCache() {
  if (!globalThis._aocFirebaseCertCache) {
    globalThis._aocFirebaseCertCache = {
      certs: null,
      expiresAt: 0,
      inflight: null,
    };
  }
  return globalThis._aocFirebaseCertCache;
}

function parseMaxAgeMs(cacheControlHeader) {
  if (!cacheControlHeader) return DEFAULT_CERT_TTL_MS;
  const match = String(cacheControlHeader).match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CERT_TTL_MS;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_CERT_TTL_MS;
}

async function fetchFirebasePublicCerts(forceRefresh = false) {
  const cache = getCertCache();
  const now = Date.now();

  if (!forceRefresh && cache.certs && now < cache.expiresAt) {
    return cache.certs;
  }

  if (cache.inflight) {
    return cache.inflight;
  }

  cache.inflight = (async () => {
    const resp = await fetch(FIREBASE_CERT_URL, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!resp.ok) {
      throw new Error(`Failed to fetch Firebase public certificates (HTTP ${resp.status}).`);
    }
    const certs = await resp.json();
    if (!certs || typeof certs !== 'object') {
      throw new Error('Firebase public certificate response was invalid.');
    }
    cache.certs = certs;
    cache.expiresAt = Date.now() + parseMaxAgeMs(resp.headers.get('cache-control'));
    return certs;
  })();

  try {
    return await cache.inflight;
  } finally {
    cache.inflight = null;
  }
}

function decodeJwtSegment(segment, label) {
  try {
    const json = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`${label} is not a JSON object.`);
    }
    return parsed;
  } catch {
    throw new Error(`Invalid Firebase ID token ${label}.`);
  }
}

async function verifyIdToken(idToken) {
  if (typeof idToken !== 'string' || idToken.trim().length === 0) {
    throw new Error('Firebase ID token must be a non-empty string.');
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || firebaseConfig?.projectId || '').trim();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtSegment(headerB64, 'header');
  const payload = decodeJwtSegment(payloadB64, 'payload');

  if (header.alg !== 'RS256') {
    throw new Error('Firebase ID token has an unsupported signing algorithm.');
  }
  if (typeof header.kid !== 'string' || header.kid.length === 0) {
    throw new Error('Firebase ID token is missing key identifier (kid).');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== `${EXPECTED_ISSUER_PREFIX}${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject (sub) is invalid.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + CLOCK_SKEW_SEC) {
    throw new Error('Firebase ID token issued-at (iat) claim is invalid.');
  }
  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + CLOCK_SKEW_SEC)
  ) {
    throw new Error('Firebase ID token auth_time claim is invalid.');
  }

  let certs = await fetchFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (typeof certPem !== 'string' || !certPem.includes('BEGIN CERTIFICATE')) {
    throw new Error('No matching Firebase public certificate found for token kid.');
  }

  const publicKey = crypto.createPublicKey(certPem);
  const signedData = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(signatureB64, 'base64url');
  const verified = crypto.verify('RSA-SHA256', signedData, publicKey, signature);

  if (!verified) {
    throw new Error('Firebase ID token signature verification failed.');
  }

  return {
    ...payload,
    uid: payload.sub,
  };
}

export const adminAuth = {
  verifyIdToken,
};
