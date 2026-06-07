import { NextResponse } from 'next/server';
import { ZodSchema } from 'zod';

// Simple in-memory rate limiter for demonstration 
// Since Next.js Edge runtime and serverless functions might not share memory across instances globally,
// consider Redis for production if deploying to Vercel/similar.
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const MAX_REQUESTS = 100;

export async function withValidation<T>(
  request: Request,
  schema: ZodSchema<T>,
  handler: (req: Request, validatedData: T) => Promise<NextResponse>
) {
  // 1. Rate Limiting (Based on IP)
  // In Next.js App Router, request.headers.get('x-forwarded-for') is available.
  const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';
  const now = Date.now();
  const userRate = rateLimitMap.get(ip) || { count: 0, lastReset: now };

  if (now - userRate.lastReset > RATE_LIMIT_WINDOW) {
    userRate.count = 0;
    userRate.lastReset = now;
  }
  
  if (userRate.count >= MAX_REQUESTS) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  userRate.count += 1;
  rateLimitMap.set(ip, userRate);

  // 2. Input Validation & Sanitization
  try {
    const body = await request.json();
    const validatedData = schema.parse(body); // Strips unknown fields, sanitizes via Zod transform
    
    // Proceed to actual handler
    return await handler(request, validatedData);
    
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation Failed', details: error.errors }, { status: 400 });
    }
    console.error("Validation Middleware Error:", error);
    return NextResponse.json({ error: 'Invalid Request Body' }, { status: 400 });
  }
}
