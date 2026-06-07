import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/utils/supabase/api-auth';
import { logAudit } from '@/lib/auditLog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate & ensure secure execution
    const { authorized, user, role } = await requireApiAuth();
    const { message } = await request.json();

    if (!message || typeof message !== 'string' || !message.trim()) {
      return NextResponse.json(
        { reply: 'Please provide a message.', suggestions: [] },
        { status: 400 }
      );
    }

    // 2. Fetch from Python GenAI backend
    let pythonResponse;
    try {
      pythonResponse = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: message.trim(),
          sessionId: user?.id || 'default'
        })
      });

      if (!pythonResponse.ok) {
        throw new Error(`Python API responded with status: ${pythonResponse.status}`);
      }
    } catch (fetchErr: any) {
      console.error('Python Backend Error:', fetchErr.message || fetchErr);
      return NextResponse.json(
        {
          response: 'AI service is currently unavailable. Please try again.',
          reply: 'AI service is currently unavailable. Please try again.',
          suggestions: ['Total sales', 'Top products', 'Help'],
        },
        { status: 500 } // Or 200 if we want UI to gracefully show the error text without blowing up
      );
    }

    const data = await pythonResponse.json();

    if (authorized) {
      await logAudit({
        user: { id: user?.id, email: user?.email, role },
        action: 'VIEW',
        module: 'Chatbot',
        description: `Generated AI insight requested for: "${message.substring(0, 50)}"`,
      });
    }

    // 3. Return output mapping reply -> response to guarantee frontend compatibility
    return NextResponse.json({
      response: data.reply,
      reply: data.reply,
      suggestions: data.suggestions || [],
      disclaimer: 'Powered by Stokkr Local GenAI Chatbot.',
    });
  } catch (err: any) {
    console.error('Chatbot API Error:', err.message || err);

    return NextResponse.json(
      {
        response: 'AI service is currently unavailable. Please try again.',
        reply: 'AI service is currently unavailable. Please try again.',
        suggestions: ['Total sales', 'Top products', 'Help'],
      },
      { status: 500 }
    );
  }
}
