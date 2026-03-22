import OpenAI from 'openai';
import {
  getTotalSales,
  getTotalPurchases,
  getSalesByMonth,
  getPurchasesByMonth,
  getTopSellingProducts,
  getTopParties,
  getTopSuppliers,
  getTopCompanies,
  getProductSales,
  getPartySales,
  getProductPurchases,
  getMonthlySalesBreakdown,
  getDataSummary,
} from './excelDataLoader';

// ─── Currency formatting ────────────────────────────────────────────────────

function formatCurrency(n: number): string {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

// ─── Month Detection ────────────────────────────────────────────────────────

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4,
  may: 5, june: 6, july: 7, august: 8,
  september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7,
  aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function detectMonth(query: string): number | null {
  const q = query.toLowerCase();
  for (const [name, num] of Object.entries(MONTHS)) {
    if (q.includes(name)) return num;
  }
  return null;
}

function extractTopN(query: string): number {
  const match = query.toLowerCase().match(/top\s+(\d+)/);
  return match ? parseInt(match[1], 10) : 5;
}

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

// ─── Intent Detection ───────────────────────────────────────────────────────

function detectIntent(message: string): string {
  const q = message.toLowerCase();

  // Specific product/party queries (check first)
  if ((q.includes('sales of') || q.includes('sale of') || q.includes('sold')) && !q.includes('total'))
    return 'product_sales';
  if (q.includes('purchase of') || q.includes('purchased') || q.includes('purchase cost'))
    return 'product_purchases';
  if (q.includes('party') && (q.includes('detail') || q.includes('info') || q.includes('sales')))
    return 'party_detail';

  // Prediction
  if (q.includes('predict') || q.includes('forecast') || q.includes('next month'))
    return 'predict';

  // Top N queries
  if ((q.includes('top') || q.includes('best') || q.includes('highest')) && (q.includes('product') || q.includes('item') || q.includes('selling')))
    return 'top_products';
  if ((q.includes('top') || q.includes('best') || q.includes('highest')) && (q.includes('party') || q.includes('parties') || q.includes('customer') || q.includes('client') || q.includes('buyer')))
    return 'top_parties';
  if ((q.includes('top') || q.includes('best')) && (q.includes('supplier') || q.includes('vendor')))
    return 'top_suppliers';
  if ((q.includes('top') || q.includes('best')) && (q.includes('brand') || q.includes('brands') || q.includes('company') || q.includes('companies')))
    return 'top_companies';

  // Totals
  if (q.includes('total sale') || q.includes('total revenue') || q.includes('overall sale'))
    return 'total_sales';
  if (q.includes('total purchase') || q.includes('total cost') || q.includes('overall purchase'))
    return 'total_purchases';

  // Sales queries
  if (q.includes('sale') || q.includes('revenue') || q.includes('sold'))
    return 'sales';
  if (q.includes('purchase'))
    return 'purchases';

  // Monthly
  if (q.includes('month') && q.includes('wise') || q.includes('monthly'))
    return 'monthly_breakdown';

  // Profit
  if (q.includes('profit') || q.includes('margin'))
    return 'profit';

  // Summary
  if (q.includes('summary') || q.includes('overview') || q.includes('hello') || q.includes('hi'))
    return 'summary';

  return 'general';
}

// ─── Extract product/party name from query ──────────────────────────────────

function extractEntityName(query: string, prefixes: string[]): string {
  const q = query.toLowerCase();
  for (const prefix of prefixes) {
    const idx = q.indexOf(prefix);
    if (idx !== -1) {
      let name = query.substring(idx + prefix.length).trim();
      // Remove trailing question mark or punctuation
      name = name.replace(/[?.!]+$/, '').trim();
      if (name) return name;
    }
  }
  return '';
}

// ─── Structured Query Handler ───────────────────────────────────────────────

function handleQuery(intent: string, message: string): string | null {
  const q = message.toLowerCase();
  const month = detectMonth(q);
  const topN = extractTopN(q);

  switch (intent) {
    case 'total_sales':
    case 'sales': {
      if (month) {
        const monthly = getSalesByMonth(month);
        if (monthly.length === 0) return `📊 No sales data found for ${MONTH_NAMES[month]}.`;
        const m = monthly[0];
        return `📊 **Sales in ${MONTH_NAMES[month]}:** ${formatCurrency(m.total)}\n(${m.count} transactions)`;
      }
      const { total, count } = getTotalSales();
      return `📊 **Total Sales:** ${formatCurrency(total)}\n(${count} line items across all months)`;
    }

    case 'total_purchases':
    case 'purchases': {
      if (month) {
        const monthly = getPurchasesByMonth(month);
        if (monthly.length === 0) return `📊 No purchase data found for ${MONTH_NAMES[month]}.`;
        const m = monthly[0];
        return `📊 **Purchases in ${MONTH_NAMES[month]}:** ${formatCurrency(m.total)}\n(${m.count} transactions)`;
      }
      const { total, count } = getTotalPurchases();
      return `📊 **Total Purchases:** ${formatCurrency(total)}\n(${count} line items across all months)`;
    }

    case 'top_products': {
      const items = getTopSellingProducts(topN);
      if (items.length === 0) return '📊 No product sales data available.';
      const lines = items.map((p, i) => `  ${i + 1}. **${p.name}** → ${formatCurrency(p.amount)} (${p.qty} units)`).join('\n');
      return `🥇 **Top ${items.length} Selling Products:**\n${lines}`;
    }

    case 'top_parties': {
      const items = getTopParties(topN);
      if (items.length === 0) return '📊 No party data available.';
      const lines = items.map((p, i) => `  ${i + 1}. **${p.name}** → ${formatCurrency(p.amount)} (${p.transactions} items)`).join('\n');
      return `🥇 **Top ${items.length} Parties by Sales:**\n${lines}`;
    }

    case 'top_suppliers': {
      const items = getTopSuppliers(topN);
      if (items.length === 0) return '📊 No supplier data available.';
      const lines = items.map((p, i) => `  ${i + 1}. **${p.name}** → ${formatCurrency(p.amount)} (${p.transactions} items)`).join('\n');
      return `🥇 **Top ${items.length} Suppliers by Purchase:**\n${lines}`;
    }

    case 'top_companies': {
      const items = getTopCompanies(topN);
      if (items.length === 0) return '📊 No brand/company data available.';
      const lines = items.map((c, i) => `  ${i + 1}. **${c.name}** → ${formatCurrency(c.amount)}`).join('\n');
      return `🏢 **Top ${items.length} Brands/Companies by Sales:**\n${lines}`;
    }

    case 'product_sales': {
      const name = extractEntityName(message, ['sales of ', 'sale of ', 'sold ', 'how much ', 'how many ']);
      if (!name) return null; // fall through to general
      const result = getProductSales(name);
      if (!result) return `❌ No sales found for "${name}". Try using the exact product name.`;
      return `📦 **${result.name}**\n  • Total Sales: ${formatCurrency(result.totalAmount)}\n  • Quantity Sold: ${result.totalQty.toLocaleString('en-IN')} units\n  • Sold to: ${result.parties.slice(0, 5).join(', ')}${result.parties.length > 5 ? ` (+${result.parties.length - 5} more)` : ''}`;
    }

    case 'product_purchases': {
      const name = extractEntityName(message, ['purchase of ', 'purchased ', 'purchase cost of ', 'cost of ']);
      if (!name) return null;
      const result = getProductPurchases(name);
      if (!result) return `❌ No purchases found for "${name}".`;
      return `📦 **${result.name}** (Purchases)\n  • Total Cost: ${formatCurrency(result.totalAmount)}\n  • Quantity Purchased: ${result.totalQty.toLocaleString('en-IN')} units\n  • From: ${result.suppliers.slice(0, 5).join(', ')}`;
    }

    case 'party_detail': {
      const name = extractEntityName(message, ['party ', 'customer ', 'client ', 'buyer ']);
      if (!name) return null;
      const result = getPartySales(name);
      if (!result) return `❌ No data found for party "${name}".`;
      return `👤 **${result.name}**\n  • Total Sales: ${formatCurrency(result.totalAmount)}\n  • Items: ${result.totalQty.toLocaleString('en-IN')} units\n  • Products: ${result.products.join(', ')}`;
    }

    case 'monthly_breakdown': {
      const monthly = getMonthlySalesBreakdown();
      if (monthly.length === 0) return '📊 No monthly sales data available.';
      const lines = monthly.map(m => `  • **${m.monthName}**: ${formatCurrency(m.total)}`).join('\n');
      return `📅 **Month-wise Sales Breakdown:**\n${lines}`;
    }

    case 'profit': {
      const { total: sales } = getTotalSales();
      const { total: purchases } = getTotalPurchases();
      const grossProfit = sales - purchases;
      const margin = sales > 0 ? ((grossProfit / sales) * 100).toFixed(1) : '0';
      return `💰 **Gross Profit Analysis:**\n  • Total Sales: ${formatCurrency(sales)}\n  • Total Purchases: ${formatCurrency(purchases)}\n  • Gross Profit: ${formatCurrency(grossProfit)}\n  • Margin: ${margin}%`;
    }

    case 'predict': {
      const monthly = getSalesByMonth();
      if (monthly.length < 2) return '🔮 Not enough monthly data to predict.';
      const amounts = monthly.map(m => m.total);
      const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
      const trend = amounts[amounts.length - 1] - amounts[amounts.length - 2];
      const predicted = Math.max(0, avg + trend * 0.5);
      const lastMonth = monthly[monthly.length - 1].month;
      const nextMonth = lastMonth < 12 ? lastMonth + 1 : 1;
      return `🔮 **Sales Prediction for ${MONTH_NAMES[nextMonth]}:** ${formatCurrency(predicted)}\n\n_Based on ${amounts.length}-month moving average with trend adjustment._`;
    }

    case 'summary': {
      const { total: sales, count: salesCount } = getTotalSales();
      const { total: purchases, count: purchaseCount } = getTotalPurchases();
      const topProd = getTopSellingProducts(3);
      const topPart = getTopParties(3);
      return `📋 **Business Summary:**\n\n• **Total Sales:** ${formatCurrency(sales)} (${salesCount} items)\n• **Total Purchases:** ${formatCurrency(purchases)} (${purchaseCount} items)\n• **Gross Profit:** ${formatCurrency(sales - purchases)}\n\n**Top Products:** ${topProd.map(p => p.name).join(', ')}\n**Top Parties:** ${topPart.map(p => p.name).join(', ')}\n\n_Ask me about specific products, parties, months, or trends!_`;
    }

    default:
      return null;
  }
}

// ─── OpenAI Fallback ────────────────────────────────────────────────────────

async function askOpenAI(message: string): Promise<string> {
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;

  if (!apiKey && !baseURL) {
    return "Sorry, I couldn't understand your query. Try asking about:\n• Total sales / purchases\n• Top products / parties / suppliers\n• Sales of a specific product (e.g., \"sales of Parle G\")\n• Monthly breakdown\n• Profit analysis";
  }

  const openai = new OpenAI({
    apiKey: apiKey || 'dummy',
    baseURL: baseURL || undefined,
  });

  const summary = getDataSummary();

  const aiResponse = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: 'You are a Business Insights Assistant for Stokkr ERP. You are strictly read-only. Use the provided data summary to answer questions. Use ₹ for currency. Keep it under 150 words. All answers must be based on the actual data provided.',
      },
      {
        role: 'user',
        content: `Business Data:\n${summary}\n\nQuestion: ${message}`,
      },
    ],
  });

  return aiResponse.choices[0]?.message?.content || "Sorry, I couldn't understand your query.";
}

// ─── Main Export ────────────────────────────────────────────────────────────

/**
 * Process a user message and return a chatbot reply.
 * All answers are computed from the actual Excel sales/purchase datasets.
 */
export async function chatbotModel(message: string): Promise<string> {
  const intent = detectIntent(message);

  // Try structured answer first (computed from Excel data, no API call)
  const structured = handleQuery(intent, message);
  if (structured) return structured;

  // Fallback to OpenAI or helpful error
  try {
    return await askOpenAI(message);
  } catch {
    return "Sorry, I couldn't understand your query. Try asking about:\n• Total sales / purchases\n• Top products / parties\n• Sales of a specific product\n• Monthly breakdown";
  }
}
