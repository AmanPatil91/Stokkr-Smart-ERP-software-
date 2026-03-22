import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderId, latitude, longitude } = body;

    if (!orderId || latitude == null || longitude == null) {
      return NextResponse.json(
        { error: 'Missing required fields: orderId, latitude, longitude' },
        { status: 400 }
      );
    }

    const location = await prisma.deliveryLocation.create({
      data: {
        orderId,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
      },
    });

    return NextResponse.json({ success: true, location });
  } catch (error) {
    console.error('Error updating location:', error);
    return NextResponse.json(
      { error: 'Failed to update location' },
      { status: 500 }
    );
  }
}
