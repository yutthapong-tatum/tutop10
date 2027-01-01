import { NextRequest, NextResponse } from 'next/server';
import { getPortalCatalog } from '@/lib/drive';

export async function GET(request: NextRequest) {
  const forceRefresh = request.nextUrl.searchParams.get('refresh') === '1';
  const catalog = await getPortalCatalog(forceRefresh);
  return NextResponse.json(catalog);
}
