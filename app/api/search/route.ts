import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireApiAuth } from '@/utils/supabase/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const { authorized, response, user, role } = await requireApiAuth();
    if (!authorized || !user) return response;

    try {
        const { searchParams } = new URL(req.url);
        const q = searchParams.get('q');

        if (!q || q.trim().length < 2) {
            return NextResponse.json({
                products: [], parties: [], invoices: [], salesTransactions: [], purchaseTransactions: []
            }, { status: 200 });
        }

        const query = q.trim();
        const TAKE_LIMIT = 50;

        // RBAC Context Builder
        // Sales users can ONLY see their own invoices and transactions.
        const isSales = role === 'sales';
        const ownerFilter = isSales ? { userId: user.id } : {};

        // Parallel searches across 5 domains using ILIKE / contains wrappers
        const [
            products,
            parties,
            invoices,
            salesTransactions,
            purchaseTransactions
        ] = await Promise.all([
            // 1. Products
            prisma.product.findMany({
                where: {
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } },
                        { sku: { contains: query, mode: 'insensitive' } },
                        { category: { contains: query, mode: 'insensitive' } },
                    ]
                },
                take: TAKE_LIMIT
            }),

            // 2. Parties (Customers/Suppliers)
            prisma.party.findMany({
                where: {
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } },
                        { contactNumber: { contains: query, mode: 'insensitive' } },
                    ]
                },
                take: TAKE_LIMIT
            }),

            // 3. Invoices (with RBAC)
            prisma.invoice.findMany({
                where: {
                    ...ownerFilter,
                    OR: [
                        { invoiceNumber: { contains: query, mode: 'insensitive' } },
                        { party: { name: { contains: query, mode: 'insensitive' } } }
                    ]
                },
                include: { party: { select: { name: true } } },
                take: TAKE_LIMIT
            }),

            // 4. Sales Transactions (with RBAC)
            prisma.salesTransaction.findMany({
                where: {
                    ...ownerFilter,
                    OR: [
                        { productName: { contains: query, mode: 'insensitive' } },
                        { partyName: { contains: query, mode: 'insensitive' } },
                        { invoiceNumber: { contains: query, mode: 'insensitive' } }
                    ]
                },
                take: TAKE_LIMIT
            }),

            // 5. Purchase Transactions (with RBAC)
            prisma.purchaseTransaction.findMany({
                where: {
                    ...ownerFilter,
                    OR: [
                        { productName: { contains: query, mode: 'insensitive' } },
                        { supplierName: { contains: query, mode: 'insensitive' } },
                        { invoiceNumber: { contains: query, mode: 'insensitive' } }
                    ]
                },
                take: TAKE_LIMIT
            }),
        ]);

        return NextResponse.json({
            products,
            parties,
            invoices,
            salesTransactions,
            purchaseTransactions
        }, { status: 200 });

    } catch (error) {
        console.error('Global Search Error:', error);
        return NextResponse.json({ error: 'Search failed. Please try again.' }, { status: 500 });
    }
}
