import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireApiAuth } from '@/utils/supabase/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  // Only admin and manager can view audit logs. Sales is strictly denied.
  const { authorized, response, role } = await requireApiAuth(['admin', 'manager']);
  if (!authorized) return response;

  try {
    const { searchParams } = req.nextUrl;
    
    // Pagination
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '20', 10);
    const skip = (page - 1) * limit;

    // Filters
    const q = searchParams.get('q') || '';
    const userEmail = searchParams.get('user_email');
    const moduleName = searchParams.get('module');
    const actionType = searchParams.get('action');
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    const whereClause: any = {};

    // Standard string filters
    if (userEmail) whereClause.user_email = { contains: userEmail, mode: 'insensitive' };
    if (moduleName) whereClause.module = moduleName;
    if (actionType) whereClause.action = actionType;

    // Date bounds
    const dateFilter: any = {};
    if (start && end) {
      dateFilter.gte = new Date(start);
      const endDate = new Date(end);
      endDate.setHours(23, 59, 59, 999);
      dateFilter.lte = endDate;
    } else if (start) {
      dateFilter.gte = new Date(start);
    } else if (end) {
      const endDate = new Date(end);
      endDate.setHours(23, 59, 59, 999);
      dateFilter.lte = endDate;
    }

    if (Object.keys(dateFilter).length > 0) {
      whereClause.created_at = dateFilter;
    }

    // Free text search on description or user email
    if (q) {
      whereClause.OR = [
        { description: { contains: q, mode: 'insensitive' } },
        { user_email: { contains: q, mode: 'insensitive' } },
      ];
    }

    // Role-based filtering if needed: manager might be restricted from certain logs
    // E.g., if we had 'System' module logs, we could exclude them for managers:
    // if (role === 'manager') { whereClause.module = { not: 'System' } }

    const [logs, totalCount] = await Promise.all([
      prisma.auditLog.findMany({
        where: whereClause,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({
        where: whereClause,
      }),
    ]);

    return NextResponse.json({
      data: logs,
      pagination: {
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
    }, { status: 200 });
  } catch (error) {
    console.error('Audit Logs API Error:', error);
    return NextResponse.json({ error: 'Failed to fetch audit logs' }, { status: 500 });
  }
}
