import { NextResponse } from 'next/server';
import { resolveSessionUser } from '@/lib/server/authSecurity.js';
import { getPublicCatalog } from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const resolved = await resolveSessionUser(request).catch(() => null);
    const user = resolved?.user || null;

    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 25);
    const difficulty = url.searchParams.get('difficulty') || 'All';
    const topic = url.searchParams.get('topic') || 'All';
    const status = url.searchParams.get('status') || 'All';
    const bookmarked = url.searchParams.get('bookmarked') === 'true';
    const search = url.searchParams.get('search') || '';

    const data = await getPublicCatalog({
      page,
      limit,
      difficulty,
      topic,
      status,
      bookmarked,
      search,
      solvedIds: user?.solvedIds || [],
      bookmarkedIds: user?.bookmarkedIds || [],
    });

    return NextResponse.json(data);
  } catch (err) {
    console.error('GET /api/problems failed:', err);
    return NextResponse.json({ error: 'Failed to load DSA problem catalog.' }, { status: 500 });
  }
}
