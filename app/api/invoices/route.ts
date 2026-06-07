import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calculateFifoCogs, reduceBatchQuantities } from '@/lib/cogsCalculator';
import { requireApiAuth } from '@/utils/supabase/api-auth';
import { logAudit } from '@/lib/auditLog';

import { withValidation } from '@/lib/apiMiddleware';
import { CreateInvoiceSchema } from '@/lib/validations';

export async function POST(request: Request) {
  const { authorized, response, user, role } = await requireApiAuth(['sales', 'admin']);
  if (!authorized) return response;

  return withValidation(request, CreateInvoiceSchema, async (req, validatedData) => {
    try {
      const { partyId, items, isInterState, paymentMode } = validatedData;

    // Use a transaction for ALL operations, including reads, to maintain atomicity and isolated consistency.
    const result = await prisma.$transaction(async (tx) => {
      // --- STRICT INVENTORY VALIDATION ---
      const verificationProductIds = items.map((i: any) => i.productId);

      // Fetch products to calculate proper tax rates and get names for errors
      const products = await tx.product.findMany({
        where: { id: { in: verificationProductIds } }
      });
      const productMap = new Map(products.map((p: any) => [p.id, p]));

      // Calculate the current available stock for each requested product using StockTransactions
      const stockTransactions = await tx.stockTransaction.findMany({
        where: { productId: { in: verificationProductIds } },
        select: { productId: true, quantity: true, transactionType: true }
      });

      const stockMap = new Map<string, number>();
      stockTransactions.forEach(stx => {
        const current = stockMap.get(stx.productId) || 0;
        stockMap.set(stx.productId, stx.transactionType === 'IN' ? current + stx.quantity : current - stx.quantity);
      });

      // Verify all requested quantities against available stock inside the transaction
      for (const item of items) {
        const availableStock = stockMap.get(item.productId) || 0;
        if (item.quantity > availableStock) {
          const productName = productMap.get(item.productId)?.name || 'Unknown Item';
          // Throwing an error here automatically triggers a rollback of the whole transaction
          throw new Error(`Insufficient stock for ${productName}. Available: ${availableStock} units, Requested: ${item.quantity} units.|||400`);
        }
      }
      // --- END STRICT INVENTORY VALIDATION ---

      let calculatedSubTotal = 0;
      let calculatedTaxAmount = 0;

      // Calculate COGS using tx instance
      const itemsWithCogs = await Promise.all(
        items.map(async (item: any) => {
          const cogsResult = await calculateFifoCogs(item.productId, item.quantity, tx);

          const subtotal = item.quantity * item.pricePerItem;
          const product = productMap.get(item.productId);
          const gstRate = product?.gstRate ? Number(product.gstRate) : 0;
          const itemTaxAmount = (subtotal * gstRate) / 100;

          let cgstAmount = 0;
          let sgstAmount = 0;
          let igstAmount = 0;

          if (gstRate > 0) {
            if (isInterState) {
              igstAmount = itemTaxAmount;
            } else {
              cgstAmount = itemTaxAmount / 2;
              sgstAmount = itemTaxAmount / 2;
            }
          }

          calculatedSubTotal += subtotal;
          calculatedTaxAmount += itemTaxAmount;

          return {
            ...item,
            subtotal,
            gstRate,
            cgstAmount,
            sgstAmount,
            igstAmount,
            taxAmount: itemTaxAmount,
            cogsPerItem: cogsResult.cogsPerItem,
            cogsTotal: cogsResult.cogsTotal,
            batchUsage: cogsResult.batchUsage,
          };
        })
      );

      const newInvoice = await tx.invoice.create({
        data: {
          invoiceNumber: `INV-${Date.now()}`,
          invoiceType: 'SALES',
          partyId: partyId,
          userId: user?.id,
          subTotalAmount: calculatedSubTotal,
          taxAmount: calculatedTaxAmount,
          totalAmount: calculatedSubTotal + calculatedTaxAmount,
          isInterState: isInterState || false,
          paymentMode: paymentMode || 'CASH',
        },
      });

      // Create invoice items with COGS data
      await tx.invoiceItem.createMany({
        data: itemsWithCogs.map((item: any) => ({
          invoiceId: newInvoice.id,
          productId: item.productId,
          quantity: item.quantity,
          pricePerItem: item.pricePerItem,
          subtotal: item.subtotal,
          gstRate: item.gstRate,
          cgstAmount: item.cgstAmount,
          sgstAmount: item.sgstAmount,
          igstAmount: item.igstAmount,
          taxAmount: item.taxAmount,
          cogsPerItem: item.cogsPerItem,
          cogsTotal: item.cogsTotal,
        })),
      });

      // Reduce batch quantities based on FIFO consumption inside the atomic tx
      for (const item of itemsWithCogs) {
        await reduceBatchQuantities(item.batchUsage, tx);
      }

      await tx.stockTransaction.createMany({
        data: itemsWithCogs.map((item: any) => ({
          productId: item.productId,
          transactionType: 'OUT',
          quantity: item.quantity,
          notes: `Sales Invoice #${newInvoice.invoiceNumber}`,
        })),
      });

      await tx.ledgerTransaction.create({
        data: {
          partyId: partyId,
          transactionType: 'DEBIT',
          amount: calculatedSubTotal + calculatedTaxAmount,
          description: `Sales Invoice #${newInvoice.invoiceNumber}`,
        },
      });

      // ACCOUNTS RECEIVABLE: Create AR record ONLY if payment is not fully Cash upfront.
      if (paymentMode && paymentMode !== 'CASH') {
        await tx.accountsReceivable.create({
          data: {
            invoiceId: newInvoice.id,
            totalAmount: calculatedSubTotal + calculatedTaxAmount,
            receivableAmount: calculatedSubTotal + calculatedTaxAmount, // Outstanding
            paymentStatus: 'PENDING',
          },
        });
      }

      return { id: newInvoice.id, invoiceNumber: newInvoice.invoiceNumber, totalAmount: newInvoice.totalAmount };
    });

    await logAudit({
      user: { id: user?.id, email: user?.email, role },
      action: 'CREATE',
      module: 'Invoice',
      entity_id: result.id,
      description: `Created invoice ${result.invoiceNumber} for total amount ${result.totalAmount}`,
      new_data: { partyId, isInterState, paymentMode, itemsCount: items.length }
    });

    return NextResponse.json({ message: 'Invoice created successfully' }, { status: 201 });
  } catch (error: any) {
    console.error('API Error (Transaction Rolled Back):', error);

    // Check if it's our custom validation error
    if (error.message && error.message.includes('|||400')) {
      const displayMessage = error.message.split('|||400')[0];
      return NextResponse.json({ error: displayMessage }, { status: 400 });
    }

    return NextResponse.json({ error: 'Transaction failed. No changes were saved.' }, { status: 500 });
  }
  });
}

export async function GET(req: Request) {
  const { authorized, response, user, role } = await requireApiAuth(['admin', 'manager', 'sales', 'accountant']);
  if (!authorized) return response;

  try {
    const url = new URL(req.url);
    const searchParams = url.searchParams;
    const q = searchParams.get('q') || '';
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    // RBAC Context Builder
    const isSales = role === 'sales';
    const ownerFilter = isSales && user ? { userId: user.id } : {};

    // Date Bounds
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
        { invoiceNumber: { contains: q, mode: 'insensitive' } },
        { party: { name: { contains: q, mode: 'insensitive' } } }
      ];
    }

    const invoices = await prisma.invoice.findMany({
      where: whereClause,
      select: {
        id: true,
        invoiceNumber: true,
        date: true,
        totalAmount: true,
        paymentMode: true,
        party: { select: { name: true } },
        accountsReceivable: { select: { paymentStatus: true } }
      },
      orderBy: { date: 'desc' },
      take: 200
    });

    // Remap data trivially for UI presentation
    const mapped = invoices.map((inv: any) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      date: inv.date,
      customerName: inv.party?.name || 'Unknown',
      totalAmount: inv.totalAmount,
      paymentMode: inv.paymentMode,
      paymentStatus: inv.accountsReceivable ? inv.accountsReceivable.paymentStatus : 'PAID' // CASH defaults to PAID
    }));

    return NextResponse.json(mapped, { status: 200 });
  } catch (error) {
    console.error('Invoice GET API:', error);
    return NextResponse.json({ error: 'Failed to fetch invoices' }, { status: 500 });
  }
}