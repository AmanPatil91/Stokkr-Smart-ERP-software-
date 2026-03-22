import { NextRequest, NextResponse } from 'next/server';
import { chatbotModel } from '@/lib/chatbotModel';

export async function POST(request: NextRequest) {
  try {
    const { message } = await request.json();

    if (!message || typeof message !== 'string' || !message.trim()) {
      return NextResponse.json(
        { reply: 'Please provide a message.' },
        { status: 400 }
      );
    }

    const reply = await chatbotModel(message.trim());

    return NextResponse.json({
      reply,
      disclaimer: 'Responses computed from actual sales & purchase datasets.',
    });
  } catch (err: any) {
    console.error('Chatbot API Error:', err.message || err);

    return NextResponse.json(
      { reply: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
