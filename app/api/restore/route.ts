import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireApiAuth } from '@/utils/supabase/api-auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const authResult = await requireApiAuth(['admin']);
        if (!authResult.authorized) {
            return authResult.response;
        }

        const backupData = await req.json();

        // 1. Validation
        const requiredKeys = [
            'products',
            'parties',
            'batches',
            'invoices',
            'invoiceItems',
            'salesTransactions',
            'purchaseTransactions',
            'stockTransactions',
            'expenses',
            'accountsReceivable',
            'accountsPayable',
            'ledgerTransactions',
        ];

        for (const key of requiredKeys) {
            if (!backupData[key] || !Array.isArray(backupData[key])) {
                return NextResponse.json(
                    { error: `Invalid backup file format. Missing or invalid key: ${key}` },
                    { status: 400 }
                );
            }
        }

        // 2. Atomic Restoration
        await prisma.$transaction(async (tx) => {
            // Step A: Delete existing records in REVERSE dependency order to prevent FK constraints.
            // E.g., accounts receivables depend on invoices, invoices depend on party, etc.
            await tx.accountsReceivable.deleteMany();
            await tx.accountsPayable.deleteMany();
            await tx.ledgerTransaction.deleteMany();
            await tx.expense.deleteMany();
            await tx.stockTransaction.deleteMany();
            await tx.purchaseTransaction.deleteMany();
            await tx.salesTransaction.deleteMany();
            await tx.invoiceItem.deleteMany();
            await tx.invoice.deleteMany();
            await tx.batch.deleteMany();
            await tx.party.deleteMany();
            await tx.product.deleteMany();

            // Step B: Insert records in standard forward dependency order.

            if (backupData.products.length > 0) {
                await tx.product.createMany({ data: backupData.products });
            }

            if (backupData.parties.length > 0) {
                await tx.party.createMany({ data: backupData.parties });
            }

            if (backupData.batches.length > 0) {
                await tx.batch.createMany({ data: backupData.batches });
            }

            if (backupData.invoices.length > 0) {
                await tx.invoice.createMany({ data: backupData.invoices });
            }

            if (backupData.invoiceItems.length > 0) {
                await tx.invoiceItem.createMany({ data: backupData.invoiceItems });
            }

            if (backupData.accountsReceivable.length > 0) {
                await tx.accountsReceivable.createMany({ data: backupData.accountsReceivable });
            }

            if (backupData.accountsPayable.length > 0) {
                await tx.accountsPayable.createMany({ data: backupData.accountsPayable });
            }

            if (backupData.stockTransactions.length > 0) {
                await tx.stockTransaction.createMany({ data: backupData.stockTransactions });
            }

            if (backupData.salesTransactions.length > 0) {
                await tx.salesTransaction.createMany({ data: backupData.salesTransactions });
            }

            if (backupData.purchaseTransactions.length > 0) {
                await tx.purchaseTransaction.createMany({ data: backupData.purchaseTransactions });
            }

            if (backupData.ledgerTransactions.length > 0) {
                await tx.ledgerTransaction.createMany({ data: backupData.ledgerTransactions });
            }

            if (backupData.expenses.length > 0) {
                await tx.expense.createMany({ data: backupData.expenses });
            }
        });

        return NextResponse.json({ message: 'Restore completed successfully.' }, { status: 200 });

    } catch (error: any) {
        console.error('Restore Error:', error);

        // Check for JSON parse errors directly from Next.js req.json()
        if (error instanceof SyntaxError && error.message.includes('JSON')) {
            return NextResponse.json({ error: 'Invalid backup file format.' }, { status: 400 });
        }

        return NextResponse.json({ error: 'Restore failed. The transaction rolled back cleanly.' }, { status: 500 });
    }
}
