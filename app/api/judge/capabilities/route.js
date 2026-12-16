import { NextResponse } from 'next/server';
import { detectJudgeCapabilities } from '@/lib/server/judge/languages.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const caps = detectJudgeCapabilities();
  return NextResponse.json(caps);
}
