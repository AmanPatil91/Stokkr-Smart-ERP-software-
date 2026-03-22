import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireApiAuth } from '@/utils/supabase/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const { authorized, response, user, role } = await requireApiAuth(['admin', 'manager', 'accountant']);
    if (!authorized) return response;

    try {
        const { searchParams } = req.nextUrl;
        const q = searchParams.get('q') || '';
        const start = searchParams.get('start');
        const end = searchParams.get('end');

        // RBAC: Sales users do not typically see purchases, but if permitted, limit to their ID.
        const isSales = role === 'sales';
        const ownerFilter = isSales && user ? { userId: user.id } : {};

        // Date Range Filter
        const dateFilter: any = {};
        if (start && end) {
            dateFilter.gte = new Date(start);
            const endDate = new Date(end);
            endDate.setHours(23, 59, 59, 999);
            dateFilter.lte = endDate;
        }

        const whereClause: any = {
            ...ownerFilter,
        };

        if (Object.keys(dateFilter).length > 0) {
            whereClause.date = dateFilter;
        }

        if (q) {
            whereClause.OR = [
                { productName: { contains: q, mode: 'insensitive' } },
                { supplierName: { contains: q, mode: 'insensitive' } },
                { invoiceNumber: { contains: q, mode: 'insensitive' } }
            ];
        }

        const transactions = await prisma.purchaseTransaction.findMany({
            where: whereClause,
            select: {
                id: true,
                date: true,
                supplierName: true,
                productName: true,
                brand: true,
                invoiceNumber: true,
                quantity: true,
                rate: true,
                amount: true,
                gstRate: true,
                taxAmount: true,
                mrp: true,
                mrpAmount: true,
                hsnCode: true,
                route: true,
                area: true,
                gstNumber: true,
                createdAt: true,
            },
            orderBy: { date: 'desc' },
            take: 100
        });

        return NextResponse.json(transactions, { status: 200 });

    } catch (error) {
        console.error('Purchase Tx API:', error);
        return NextResponse.json({ error: 'Failed to fetch purchase transactions' }, { status: 500 });
    }
}
