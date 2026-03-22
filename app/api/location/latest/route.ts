import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('orderId');

    if (!orderId) {
      return NextResponse.json(
        { error: 'Missing required query parameter: orderId' },
        { status: 400 }
      );
    }

    const location = await prisma.deliveryLocation.findFirst({
      where: { orderId },
      orderBy: { timestamp: 'desc' },
    });

    if (!location) {
      return NextResponse.json(
        { error: 'No location found for this order' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, location });
  } catch (error) {
    console.error('Error fetching location:', error);
    return NextResponse.json(
      { error: 'Failed to fetch location' },
      { status: 500 }
    );
  }
}
