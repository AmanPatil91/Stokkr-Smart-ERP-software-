import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireApiAuth } from '@/utils/supabase/api-auth';

// Add the dynamic configuration block
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const authResult = await requireApiAuth(['admin']);
        if (!authResult.authorized) {
            return authResult.response;
        }

        const [
            products,
            parties,
            batches,
            invoices,
            invoiceItems,
            salesTransactions,
            purchaseTransactions,
            stockTransactions,
            expenses,
            accountsReceivable,
            accountsPayable,
            ledgerTransactions,
        ] = await prisma.$transaction([
            prisma.product.findMany(),
            prisma.party.findMany(),
            prisma.batch.findMany(),
            prisma.invoice.findMany({
                select: {
                    id: true, invoiceNumber: true, invoiceType: true, date: true,
                    totalAmount: true, subTotalAmount: true, taxAmount: true,
                    isInterState: true, paymentMode: true, partyId: true,
                },
            }),
            prisma.invoiceItem.findMany(),
            prisma.salesTransaction.findMany({
                select: {
                    id: true, date: true, partyName: true, productName: true,
                    brand: true, invoiceNumber: true, quantity: true, rate: true,
                    amount: true, gstRate: true, taxAmount: true, mrp: true,
                    mrpAmount: true, hsnCode: true, route: true, area: true,
                    saleType: true, gstNumber: true, createdAt: true,
                },
            }),
            prisma.purchaseTransaction.findMany({
                select: {
                    id: true, date: true, supplierName: true, productName: true,
                    brand: true, invoiceNumber: true, quantity: true, rate: true,
                    amount: true, gstRate: true, taxAmount: true, mrp: true,
                    mrpAmount: true, hsnCode: true, route: true, area: true,
                    gstNumber: true, createdAt: true,
                },
            }),
            prisma.stockTransaction.findMany(),
            prisma.expense.findMany(),
            prisma.accountsReceivable.findMany(),
            prisma.accountsPayable.findMany(),
            prisma.ledgerTransaction.findMany(),
        ]);

        const backupData = {
            products,
            parties,
            batches,
            invoices,
            invoiceItems,
            salesTransactions,
            purchaseTransactions,
            stockTransactions,
            expenses,
            accountsReceivable,
            accountsPayable,
            ledgerTransactions,
        };

        const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '_');
        const filename = `backup_${dateStr}.json`;

        return new NextResponse(JSON.stringify(backupData, null, 2), {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                'Content-Disposition': `attachment; filename="${filename}"`,
            },
        });
    } catch (error) {
        console.error('Backup Error:', error);
        return NextResponse.json({ error: 'Backup failed' }, { status: 500 });
    }
}
