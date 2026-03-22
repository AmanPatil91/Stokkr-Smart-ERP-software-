import { prisma } from './lib/prisma';

async function test() {
    const tests: [string, () => Promise<any>][] = [
        ['Invoice', () => prisma.invoice.findMany({ take: 1 })],
        ['Invoice+Items+Product', () => prisma.invoice.findMany({ take: 1, include: { items: { include: { product: true } } } })],
        ['Expense', () => prisma.expense.findMany({ take: 1 })],
        ['AccountsReceivable', () => prisma.accountsReceivable.findMany({ take: 1 })],
        ['AccountsPayable', () => prisma.accountsPayable.findMany({ take: 1 })],
        ['Product+StockTx', () => prisma.product.findMany({ take: 1, include: { stockTransactions: true } })],
    ];

    for (const [name, fn] of tests) {
        try {
            const r = await fn();
            console.log(`${name}: OK (${(r as any[]).length} rows)`);
        } catch (e: any) {
            console.log(`${name}: FAIL - ${e.message.substring(0, 500)}`);
        }
    }
    await prisma.$disconnect();
}
test();
