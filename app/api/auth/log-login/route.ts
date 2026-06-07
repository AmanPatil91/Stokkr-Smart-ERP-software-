import { NextResponse } from 'next/server';
import { logAudit } from '@/lib/auditLog';
import { requireApiAuth } from '@/utils/supabase/api-auth';

export async function POST(request: Request) {
  const { authorized, response, user, role } = await requireApiAuth();
  
  // If not authorized immediately after login, something is wrong
  if (!authorized) return response;

  try {
    await logAudit({
      user: { id: user?.id, email: user?.email, role },
      action: 'LOGIN',
      module: 'Authentication',
      description: `User ${user?.email || 'Unknown'} logged into the system.`,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to log login event' }, { status: 500 });
  }
}
