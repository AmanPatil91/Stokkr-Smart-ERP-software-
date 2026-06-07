import { prisma } from './prisma';

export async function getErpMetrics() {
  try {
    // 1. Total Sales (From Invoices type 'SALES')
    const salesInvoices = await prisma.invoice.findMany({
      where: { invoiceType: 'SALES' },
      select: { totalAmount: true }
    });
    const totalSales = salesInvoices.reduce((acc, inv) => acc + Number(inv.totalAmount || 0), 0);

    // 2. Total Purchases (From PurchaseTransaction)
    const purchaseTransactions = await prisma.purchaseTransaction.findMany({
      select: { amount: true }
    });
    const totalPurchases = purchaseTransactions.reduce((acc, pt) => acc + Number(pt.amount || 0), 0);

    // 3. Profit
    const profit = totalSales - totalPurchases;

    // 4. Top Products (From InvoiceItem joined with Product)
    const invoiceItems = await prisma.invoiceItem.findMany({
      include: { product: true }
    });
    
    const productSales: Record<string, { name: string, quantity: number, revenue: number }> = {};
    for (const item of invoiceItems) {
      if (!productSales[item.productId]) {
         productSales[item.productId] = { name: item.product.name, quantity: 0, revenue: 0 };
      }
      productSales[item.productId].quantity += item.quantity;
      productSales[item.productId].revenue += Number(item.subtotal || 0);
    }
    
    let sortedProducts = Object.values(productSales)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
      .map(p => `${p.name} (${p.quantity} units, ₹${p.revenue.toFixed(2)})`);

    // 5. Low Stock Products
    const productsWithBatches = await prisma.product.findMany({
       include: { batches: true }
    });
    
    const lowStock: string[] = [];
    for (const p of productsWithBatches) {
      const totalQty = p.batches.reduce((acc, b) => acc + b.quantity, 0);
      if (totalQty <= p.lowStockAlertQty) {
        lowStock.push(`${p.name} (${totalQty} left)`);
      }
    }
    const lowStockDisplay = lowStock.length > 0 ? lowStock.slice(0,5).join(", ") : "All products are sufficiently stocked.";

    return {
      sales: totalSales.toFixed(2),
      purchases: totalPurchases.toFixed(2),
      profit: profit.toFixed(2),
      topProducts: sortedProducts.length > 0 ? sortedProducts.join(", ") : "No product data available",
      lowStock: lowStockDisplay
    };
  } catch (err) {
    console.error("[ERP Metrics] Error fetching data:", err);
    return {
      sales: "0.00",
      purchases: "0.00",
      profit: "0.00",
      topProducts: "Data unavailable",
      lowStock: "Data unavailable"
    };
  }
}
