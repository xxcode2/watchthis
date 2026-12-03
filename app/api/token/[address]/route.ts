import { NextRequest, NextResponse } from 'next/server';
import { getTokenDetail, getPoolDetail } from '@/lib/coingecko';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await params;

    let data;
    try {
      data = await getTokenDetail(address);
    } catch {
      data = await getPoolDetail(address);
    }

    return NextResponse.json({ data });
  } catch (error) {
    console.error('[API] /token/[address] error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: 'Failed to fetch token detail', message },
      { status: 500 }
    );
  }
}
