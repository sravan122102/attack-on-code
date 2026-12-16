import { NextResponse } from 'next/server';
import { checkDatabaseHealth } from '@/db/index.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const dbHealth = await checkDatabaseHealth(3000);
  return NextResponse.json(
    {
      ok: dbHealth.ok,
      service: 'database',
      mode: dbHealth.mode,
      latencyMs: dbHealth.latencyMs,
      pool: dbHealth.pool,
      timestamp: new Date().toISOString(),
    },
    { status: dbHealth.ok ? 200 : 503 }
  );
}
