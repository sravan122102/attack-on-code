import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  toSafeUser,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { getUnlockedStagesForXp } from '@/lib/shared/gameDefinitions.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_LANGUAGES = new Set(['python', 'cpp', 'cpp17', 'cpp20', 'cpp23', 'c', 'javascript', 'java']);

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const me = auth.user;
  const body = await parseJsonBody(request);
  const patch = { updatedAt: new Date() };

  if (typeof body.reducedMotion === 'boolean') {
    patch.reducedMotion = body.reducedMotion;
  }

  if (typeof body.preferredLanguage === 'string' && VALID_LANGUAGES.has(body.preferredLanguage)) {
    patch.preferredLanguage = body.preferredLanguage;
  }

  if (body.currentStage !== undefined) {
    const requestedStage = Number(body.currentStage);
    const unlocked = Array.isArray(me.unlockedStages) && me.unlockedStages.length > 0
      ? me.unlockedStages
      : getUnlockedStagesForXp(me.xp || 0);
    if (!Number.isInteger(requestedStage) || !unlocked.includes(requestedStage)) {
      return NextResponse.json(
        { error: 'Requested arena stage is still locked.' },
        { status: 403 }
      );
    }
    patch.currentStage = requestedStage;
  }

  if (typeof body.toggleBookmarkProblemId === 'string') {
    const targetId = body.toggleBookmarkProblemId.trim().slice(0, 64);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(targetId)) {
      return NextResponse.json({ error: 'Invalid problem ID for bookmark.' }, { status: 400 });
    }
    const prev = Array.isArray(me.bookmarkedIds) ? me.bookmarkedIds : [];
    const exists = prev.includes(targetId);
    patch.bookmarkedIds = exists
      ? prev.filter((id) => id !== targetId)
      : [...prev, targetId].slice(0, 400);
  }

  try {
    const updatedRows = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, me.id))
      .returning();

    const safeUser = updatedRows[0] ? toSafeUser(updatedRows[0]) : me;
    return NextResponse.json({ user: safeUser });
  } catch (err) {
    console.error('POST /api/user/preferences failed:', err);
    return NextResponse.json({ error: 'Failed to save user preferences.' }, { status: 500 });
  }
}
