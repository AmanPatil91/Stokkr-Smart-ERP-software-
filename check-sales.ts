import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
    try {
        const salesCount = await prisma.salesTransaction.count();
        console.log('Sales Transactions:', salesCount);
        
        const productsCount = await prisma.product.count();
        console.log('Products:', productsCount);
        
        const purchasesCount = await prisma.purchaseTransaction.count();
        console.log('Purchases:', purchasesCount);
    } catch (e: any) {
        console.error('Error:', e.message);
    } finally {
        await prisma.$disconnect();
    }
}
main();
