/* eslint-disable @typescript-eslint/no-require-imports */
const XLSX = require('xlsx');
import path from 'path';
import fs from 'fs';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface SalesRecord {
  partyName: string;
  billNo: string;
  date: Date | null;
  itemName: string;
  qty: number;
  freeQty: number;
  rate: number;
  amount: number;
  gstPercent: number;
  taxAmount: number;
  mrp: number;
  mrpAmt: number;
  companyName: string;
  routeName: string;
  month: number;
  year: number;
}

export interface PurchaseRecord {
  supplierName: string;
  billNo: string;
  date: Date | null;
  itemName: string;
  qty: number;
  freeQty: number;
  rate: number;
  amount: number;
  gstPercent: number;
  taxAmount: number;
  mrp: number;
  mrpAmt: number;
  companyName: string;
  routeName: string;
  month: number;
  year: number;
}

// ─── Date parsing ───────────────────────────────────────────────────────────

function parseDate(raw: any): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw;

  const str = String(raw).trim();

  // "26/Oct/2025" or "05/Apr/2025"
  const match = str.match(/^(\d{1,2})\/([A-Za-z]+)\/(\d{4})$/);
  if (match) {
    const d = new Date(`${match[2]} ${match[1]}, ${match[3]}`);
    return isNaN(d.getTime()) ? null : d;
  }

  // "2025-05-16" ISO-like
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function toNum(v: any): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

// ─── Header row detection (same approach as existing import logic) ──────────

const EXPECTED_HEADERS = ['party name', 'item name', 'amount', 'qty'];

function findHeaderRow(data: any[][]): number {
  for (let i = 0; i < Math.min(20, data.length); i++) {
    const row = data[i];
    if (!row || row.length < 5) continue;
    const lower = row.map((c: any) => String(c || '').toLowerCase().trim());
    const matches = EXPECTED_HEADERS.filter(h => lower.some(c => c.includes(h)));
    if (matches.length >= 3) return i;
  }
  return 5; // fallback
}

// ─── Parsing ────────────────────────────────────────────────────────────────

function parseExcelFile(filePath: string): any[][] {
  if (!fs.existsSync(filePath)) {
    console.warn(`Excel file not found: ${filePath}`);
    return [];
  }
  const buffer = fs.readFileSync(filePath);
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
}

function buildColumnMap(headerRow: any[]): Map<string, number> {
  const map = new Map<string, number>();
  headerRow.forEach((h: any, i: number) => {
    const key = String(h || '').toLowerCase().trim();
    map.set(key, i);
  });
  return map;
}

function parseSalesData(data: any[][]): SalesRecord[] {
  if (data.length === 0) return [];
  const headerIdx = findHeaderRow(data);
  const colMap = buildColumnMap(data[headerIdx]);

  const col = (name: string) => colMap.get(name) ?? -1;
  const records: SalesRecord[] = [];

  for (let i = headerIdx + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length < 5) continue;

    const partyName = String(row[col('party name')] || '').trim();
    const itemName = String(row[col('item name')] || '').trim();
    const amount = toNum(row[col('amount')]);

    // Skip empty/summary rows
    if (!partyName || !itemName || amount === 0) continue;

    const dt = parseDate(row[col('date')]);

    records.push({
      partyName,
      billNo: String(row[col('bill no#')] || '').trim(),
      date: dt,
      itemName,
      qty: toNum(row[col('qty')]),
      freeQty: toNum(row[col('free qty')]),
      rate: toNum(row[col('rate')]),
      amount,
      gstPercent: toNum(row[col('gst %')]),
      taxAmount: toNum(row[col('tax amount')]),
      mrp: toNum(row[col('mrp')]),
      mrpAmt: toNum(row[col('mrp amt')]),
      companyName: String(row[col('company name')] || '').trim(),
      routeName: String(row[col('route name')] || '').trim(),
      month: dt ? dt.getMonth() + 1 : 0,
      year: dt ? dt.getFullYear() : 0,
    });
  }

  return records;
}

function parsePurchaseData(data: any[][]): PurchaseRecord[] {
  if (data.length === 0) return [];
  const headerIdx = findHeaderRow(data);
  const colMap = buildColumnMap(data[headerIdx]);

  const col = (name: string) => colMap.get(name) ?? -1;
  const records: PurchaseRecord[] = [];

  for (let i = headerIdx + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length < 5) continue;

    const supplierName = String(row[col('party name')] || '').trim();
    const itemName = String(row[col('item name')] || '').trim();
    const amount = toNum(row[col('amount')]);

    if (!supplierName || !itemName || amount === 0) continue;

    const dt = parseDate(row[col('date')]);

    records.push({
      supplierName,
      billNo: String(row[col('bill no#')] || '').trim(),
      date: dt,
      itemName,
      qty: toNum(row[col('qty')]),
      freeQty: toNum(row[col('free qty')]),
      rate: toNum(row[col('rate')]),
      amount,
      gstPercent: toNum(row[col('gst %')]),
      taxAmount: toNum(row[col('tax amount')]),
      mrp: toNum(row[col('mrp')]),
      mrpAmt: toNum(row[col('mrp amt')]),
      companyName: String(row[col('company name')] || '').trim(),
      routeName: String(row[col('route name')] || '').trim(),
      month: dt ? dt.getMonth() + 1 : 0,
      year: dt ? dt.getFullYear() : 0,
    });
  }

  return records;
}

// ─── Singleton Cache ────────────────────────────────────────────────────────

let cachedSales: SalesRecord[] | null = null;
let cachedPurchases: PurchaseRecord[] | null = null;

function getDataDir(): string {
  return path.join(process.cwd(), 'data');
}

export function loadSalesData(): SalesRecord[] {
  if (cachedSales) return cachedSales;
  const filePath = path.join(getDataDir(), 'sales_data.xls');
  const raw = parseExcelFile(filePath);
  cachedSales = parseSalesData(raw);
  console.log(`[ExcelDataLoader] Loaded ${cachedSales.length} sales records`);
  return cachedSales;
}

export function loadPurchaseData(): PurchaseRecord[] {
  if (cachedPurchases) return cachedPurchases;
  const filePath = path.join(getDataDir(), 'purchase_data.xls');
  const raw = parseExcelFile(filePath);
  cachedPurchases = parsePurchaseData(raw);
  console.log(`[ExcelDataLoader] Loaded ${cachedPurchases.length} purchase records`);
  return cachedPurchases;
}

// ─── Helper Functions ───────────────────────────────────────────────────────

function formatCurrency(n: number): string {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function getTotalSales(): { total: number; count: number } {
  const data = loadSalesData();
  const total = data.reduce((sum, r) => sum + r.amount, 0);
  return { total, count: data.length };
}

export function getTotalPurchases(): { total: number; count: number } {
  const data = loadPurchaseData();
  const total = data.reduce((sum, r) => sum + r.amount, 0);
  return { total, count: data.length };
}

export function getSalesByMonth(month?: number): { month: number; total: number; count: number }[] {
  const data = loadSalesData();
  const grouped = new Map<number, { total: number; count: number }>();

  for (const r of data) {
    if (r.month === 0) continue;
    if (month && r.month !== month) continue;
    const cur = grouped.get(r.month) || { total: 0, count: 0 };
    cur.total += r.amount;
    cur.count++;
    grouped.set(r.month, cur);
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => a - b)
    .map(([m, v]) => ({ month: m, ...v }));
}

export function getPurchasesByMonth(month?: number): { month: number; total: number; count: number }[] {
  const data = loadPurchaseData();
  const grouped = new Map<number, { total: number; count: number }>();

  for (const r of data) {
    if (r.month === 0) continue;
    if (month && r.month !== month) continue;
    const cur = grouped.get(r.month) || { total: 0, count: 0 };
    cur.total += r.amount;
    cur.count++;
    grouped.set(r.month, cur);
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => a - b)
    .map(([m, v]) => ({ month: m, ...v }));
}

export function getTopSellingProducts(n: number = 5): { name: string; amount: number; qty: number }[] {
  const data = loadSalesData();
  const grouped = new Map<string, { amount: number; qty: number }>();

  for (const r of data) {
    const cur = grouped.get(r.itemName) || { amount: 0, qty: 0 };
    cur.amount += r.amount;
    cur.qty += r.qty;
    grouped.set(r.itemName, cur);
  }

  return Array.from(grouped.entries())
    .sort(([, a], [, b]) => b.amount - a.amount)
    .slice(0, n)
    .map(([name, v]) => ({ name, ...v }));
}

export function getTopParties(n: number = 5): { name: string; amount: number; transactions: number }[] {
  const data = loadSalesData();
  const grouped = new Map<string, { amount: number; transactions: number }>();

  for (const r of data) {
    const cur = grouped.get(r.partyName) || { amount: 0, transactions: 0 };
    cur.amount += r.amount;
    cur.transactions++;
    grouped.set(r.partyName, cur);
  }

  return Array.from(grouped.entries())
    .sort(([, a], [, b]) => b.amount - a.amount)
    .slice(0, n)
    .map(([name, v]) => ({ name, ...v }));
}

export function getTopSuppliers(n: number = 5): { name: string; amount: number; transactions: number }[] {
  const data = loadPurchaseData();
  const grouped = new Map<string, { amount: number; transactions: number }>();

  for (const r of data) {
    const cur = grouped.get(r.supplierName) || { amount: 0, transactions: 0 };
    cur.amount += r.amount;
    cur.transactions++;
    grouped.set(r.supplierName, cur);
  }

  return Array.from(grouped.entries())
    .sort(([, a], [, b]) => b.amount - a.amount)
    .slice(0, n)
    .map(([name, v]) => ({ name, ...v }));
}

export function getProductSales(productName: string): { name: string; totalAmount: number; totalQty: number; parties: string[] } | null {
  const data = loadSalesData();
  const search = productName.toLowerCase();
  const matches = data.filter(r => r.itemName.toLowerCase().includes(search));

  if (matches.length === 0) return null;

  const totalAmount = matches.reduce((s, r) => s + r.amount, 0);
  const totalQty = matches.reduce((s, r) => s + r.qty, 0);
  const parties = [...new Set(matches.map(r => r.partyName))];
  const bestMatch = matches[0].itemName;

  return { name: bestMatch, totalAmount, totalQty, parties };
}

export function getPartySales(partyName: string): { name: string; totalAmount: number; totalQty: number; products: string[] } | null {
  const data = loadSalesData();
  const search = partyName.toLowerCase();
  const matches = data.filter(r => r.partyName.toLowerCase().includes(search));

  if (matches.length === 0) return null;

  const totalAmount = matches.reduce((s, r) => s + r.amount, 0);
  const totalQty = matches.reduce((s, r) => s + r.qty, 0);
  const products = [...new Set(matches.map(r => r.itemName))].slice(0, 10);
  const bestMatch = matches[0].partyName;

  return { name: bestMatch, totalAmount, totalQty, products };
}

export function getTopCompanies(n: number = 5): { name: string; amount: number }[] {
  const data = loadSalesData();
  const grouped = new Map<string, number>();

  for (const r of data) {
    if (!r.companyName) continue;
    grouped.set(r.companyName, (grouped.get(r.companyName) || 0) + r.amount);
  }

  return Array.from(grouped.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, n)
    .map(([name, amount]) => ({ name, amount }));
}

export function getMonthlySalesBreakdown(): { month: number; monthName: string; total: number }[] {
  const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  return getSalesByMonth().map(m => ({
    month: m.month,
    monthName: MONTH_NAMES[m.month] || `Month ${m.month}`,
    total: m.total,
  }));
}

export function getProductPurchases(productName: string): { name: string; totalAmount: number; totalQty: number; suppliers: string[] } | null {
  const data = loadPurchaseData();
  const search = productName.toLowerCase();
  const matches = data.filter(r => r.itemName.toLowerCase().includes(search));

  if (matches.length === 0) return null;

  const totalAmount = matches.reduce((s, r) => s + r.amount, 0);
  const totalQty = matches.reduce((s, r) => s + r.qty, 0);
  const suppliers = [...new Set(matches.map(r => r.supplierName))];
  const bestMatch = matches[0].itemName;

  return { name: bestMatch, totalAmount, totalQty, suppliers };
}

export function getDataSummary(): string {
  const sales = loadSalesData();
  const purchases = loadPurchaseData();
  const totalSales = sales.reduce((s, r) => s + r.amount, 0);
  const totalPurchases = purchases.reduce((s, r) => s + r.amount, 0);
  const topProducts = getTopSellingProducts(5);
  const topParties = getTopParties(5);
  const topCompanies = getTopCompanies(5);
  const monthly = getMonthlySalesBreakdown();

  return `
Business Data Summary (from Excel datasets):
- Total Sales: ${formatCurrency(totalSales)} (${sales.length} line items)
- Total Purchases: ${formatCurrency(totalPurchases)} (${purchases.length} line items)
- Top 5 Selling Products: ${topProducts.map(p => `${p.name}: ${formatCurrency(p.amount)}`).join(', ')}
- Top 5 Parties: ${topParties.map(p => `${p.name}: ${formatCurrency(p.amount)}`).join(', ')}
- Top 5 Brands: ${topCompanies.map(c => `${c.name}: ${formatCurrency(c.amount)}`).join(', ')}
- Monthly Sales: ${monthly.map(m => `${m.monthName}: ${formatCurrency(m.total)}`).join(', ')}
- Gross Profit Indicator: ${formatCurrency(totalSales - totalPurchases)}
  `.trim();
}
