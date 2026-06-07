'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { formatINR } from '@/lib/currency';
import { exportToCSV, formatCurrencyForCSV } from '@/lib/csvExport';
import DeliveryTrackerSection from '@/components/DeliveryTrackerSection';
import { DashboardCharts } from '@/components/DashboardCharts';
import DashboardSkeleton from '@/components/ui/DashboardSkeleton';
import { TrendingUp, ShoppingCart, DollarSign, AlertTriangle } from 'lucide-react';
type SalesSummary = {
  totalSales: number;
};

type StockItem = {
  id: string;
  name: string;
  sku: string;
  currentStock: number;
};

type ExpiringBatch = {
  id: string;
  batchNumber: string;
  productName: string;
  expiryDate: string;
  remainingDays: number;
  status: 'EXPIRING_SOON' | 'EXPIRED';
};

type LowStockProduct = {
  id: string;
  name: string;
  totalStock: number;
  alertThreshold: number;
};

type MonthlyPL = {
  month: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfitLoss: number;
};

type FinancialHealth = {
  month: string;
  totalSales: string;
  totalExpenses: string;
  netProfitLoss: string;
  outstandingAmount: string;
  totalReceivable: string;
  totalPayable: string;
};

type TurnoverItem = {
  id: string;
  name: string;
  sku: string;
  soldQty: number;
  currentStock: number;
  turnoverRatio: number;
  status: string;
};

type TurnoverData = {
  periodDays: number;
  metrics: {
    overallTurnoverRatio: number;
  };
  rankings: {
    fastMoving: TurnoverItem[];
    slowMoving: TurnoverItem[];
  };
};

type ReorderRecommendation = {
  id: string;
  name: string;
  sku: string;
  currentStock: number;
  averageDailySales: number;
  leadTimeDemand: number;
  suggestedReorderQuantity: number;
  priorityStatus: 'Critical' | 'Moderate' | 'Safe';
};

type ReorderData = {
  summary: {
    totalNeedsReorder: number;
    periodDays: number;
    leadTimeDays: number;
  };
  recommendations: ReorderRecommendation[];
};

export default function DashboardPage() {
  const [salesData, setSalesData] = useState<SalesSummary | null>(null);
  const [stockData, setStockData] = useState<StockItem[] | null>(null);
  const [expiringBatches, setExpiringBatches] = useState<ExpiringBatch[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([]);
  const [monthlyPL, setMonthlyPL] = useState<MonthlyPL | null>(null);
  const [financialHealth, setFinancialHealth] = useState<FinancialHealth | null>(null);
  const [turnoverData, setTurnoverData] = useState<TurnoverData | null>(null);
  const [reorderData, setReorderData] = useState<ReorderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Month selector state - default to current month
  const today = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());

  // Fetch financial health data based on selected month
  const fetchFinancialHealth = async (month: number, year: number) => {
    try {
      const response = await fetch(`/api/reports/financial-health?month=${month}&year=${year}`);
      if (!response.ok) throw new Error('Failed to fetch financial health data');
      const data = await response.json();
      setFinancialHealth(data);
    } catch (err: any) {
      console.error('Error fetching financial health:', err);
      setError(err.message);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [salesResponse, stockResponse, alertsResponse, plResponse, turnoverResponse, reorderResponse] = await Promise.all([
          fetch('/api/reports/sales-summary'),
          fetch('/api/reports/stock-summary'),
          fetch('/api/alerts'),
          fetch('/api/reports/monthly-pl'),
          fetch('/api/inventory-turnover'),
          fetch('/api/inventory-reorder'),
        ]);

        if (!salesResponse.ok || !stockResponse.ok || !alertsResponse.ok || !plResponse.ok || !turnoverResponse.ok || !reorderResponse.ok) {
          throw new Error('Failed to fetch dashboard data.');
        }

        const sales = await salesResponse.json();
        const stock = await stockResponse.json();
        const alerts = await alertsResponse.json();
        const pl = await plResponse.json();
        const turnover = await turnoverResponse.json();
        const reorders = await reorderResponse.json();

        const formatCurrency = formatINR;
        const formattedSales = {
          totalSales: sales.totalSales ? parseFloat(sales.totalSales) : 0,
        };

        setSalesData(formattedSales);
        setStockData(stock);
        setExpiringBatches(alerts.expiringBatches || []);
        setLowStockProducts(alerts.lowStockProducts || []);
        setMonthlyPL(pl);
        setTurnoverData(turnover);
        setReorderData(reorders);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();

    // Fetch financial health for current month on load
    fetchFinancialHealth(selectedMonth, selectedYear);
  }, []);

  // Handle month change
  const handleMonthChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newMonth = parseInt(e.target.value, 10);
    setSelectedMonth(newMonth);
    fetchFinancialHealth(newMonth, selectedYear);
  };

  // Handle year change
  const handleYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newYear = parseInt(e.target.value, 10);
    setSelectedYear(newYear);
    fetchFinancialHealth(selectedMonth, newYear);
  };

  // Export P&L to CSV
  const handleExportPL = () => {
    if (!financialHealth) {
      alert('No financial data to export');
      return;
    }

    const headers = ['Month', 'Total Sales', 'Total Expenses', 'Net Profit / Loss'];
    const rows = [
      [
        financialHealth.month,
        formatCurrencyForCSV(financialHealth.totalSales),
        formatCurrencyForCSV(financialHealth.totalExpenses),
        formatCurrencyForCSV(financialHealth.netProfitLoss),
      ],
    ];

    const filename = `ProfitLoss_${new Date().toISOString().split('T')[0]}`;
    exportToCSV({ filename, headers, rows });
  };

  if (loading) return <DashboardSkeleton />;
  
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="bg-red-50 border border-red-200 rounded-xl p-8 flex flex-col items-center justify-center min-h-[400px] text-center">
            <AlertTriangle className="text-red-500 w-16 h-16 mb-4" />
            <h2 className="text-2xl font-bold text-red-900 mb-2">Failed to Load Dashboard</h2>
            <p className="text-red-600 max-w-md mx-auto mb-6">
              We encountered an error while retrieving your data: {error}. Please check your connection and try again.
            </p>
            <button 
              onClick={() => window.location.reload()} 
              className="px-6 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition font-medium shadow-sm"
            >
              Reload Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600 mt-2">Overview of your business metrics</p>
        </div>

        {/* Quick Links */}
        <div className="mb-8">
          <div className="flex gap-3 flex-wrap">
            <a
              href="/reports/profit-loss"
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition text-sm font-medium"
            >
              📊 View P&L Statement
            </a>
            <a
              href="/reports/cash-flow"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium"
            >
              🌊 View Cash Flow
            </a>
            <a
              href="/reports/general-ledger"
              className="px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700 transition text-sm font-medium"
            >
              📖 View General Ledger
            </a>
            <a
              href="/reports/credit-risk"
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition text-sm font-medium"
            >
              🛡️ Credit & Risk
            </a>
            <a
              href="/reports/balance-sheet"
              className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition text-sm font-medium"
            >
              ⚖️ Balance Sheet
            </a>
            <a
              href="/reports/reconciliation"
              className="px-4 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition text-sm font-medium"
            >
              🔄 Cash vs Profit
            </a>
            <a
              href="/reports/exception-reports"
              className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition text-sm font-medium"
            >
              🚨 Exception Reports
            </a>
            <a
              href="/reports/party-performance"
              className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition text-sm font-medium"
            >
              📈 Party Performance
            </a>
            <a
              href="/reports/trial-balance"
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition text-sm font-medium"
            >
              ⚖️ Trial Balance
            </a>
          </div>
        </div>

        {/* Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Total Sales */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
              <DollarSign className="text-blue-600" size={24} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Total Sales</p>
              <p className="text-2xl font-bold text-gray-900 leading-tight">
                ₹{salesData?.totalSales ? salesData.totalSales.toFixed(2) : '0.00'}
              </p>
            </div>
          </div>

          {/* Total Purchases (Approximated via Expenses) */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
              <ShoppingCart className="text-indigo-600" size={24} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Total Expenses</p>
              <p className="text-2xl font-bold text-gray-900 leading-tight">
                ₹{monthlyPL?.totalExpenses?.toFixed(2) || '0.00'}
              </p>
            </div>
          </div>

          {/* Profit */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center shrink-0">
              <TrendingUp className="text-green-600" size={24} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Net Profit</p>
              <p className={`text-2xl font-bold leading-tight ${monthlyPL?.netProfitLoss && monthlyPL.netProfitLoss < 0 ? 'text-red-600' : 'text-green-600'}`}>
                ₹{monthlyPL?.netProfitLoss?.toFixed(2) || '0.00'}
              </p>
            </div>
          </div>

          {/* Low Stock Alerts */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-full bg-orange-50 flex items-center justify-center shrink-0">
              <AlertTriangle className="text-orange-600" size={24} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Low Stock Alerts</p>
              <p className="text-2xl font-bold text-gray-900 leading-tight">
                {lowStockProducts.length || 0}
              </p>
            </div>
          </div>
        </div>

        {/* Analytics Charts */}
        <DashboardCharts topProducts={turnoverData?.rankings?.fastMoving || []} />

        {/* Delivery Tracking Widget */}
        <DeliveryTrackerSection />

        {/* Financial Health Section with Month Selector */}
        {financialHealth && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg shadow-sm border border-blue-200 p-6 mb-8">
            {/* Month Selector */}
            <div className="mb-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">📈 Financial Health</h2>
              <div className="flex gap-3 items-end">
                <button
                  onClick={handleExportPL}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm"
                >
                  📥 Export P&L CSV
                </button>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Month</label>
                  <select
                    value={selectedMonth}
                    onChange={handleMonthChange}
                    className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:outline-none focus:border-blue-500"
                  >
                    {Array.from({ length: 12 }, (_, i) => ({
                      value: i,
                      label: new Date(2024, i).toLocaleString('default', { month: 'long' }),
                    })).map((month) => (
                      <option key={month.value} value={month.value}>
                        {month.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Year</label>
                  <select
                    value={selectedYear}
                    onChange={handleYearChange}
                    className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:outline-none focus:border-blue-500"
                  >
                    {Array.from({ length: 5 }, (_, i) => ({
                      value: new Date().getFullYear() - 2 + i,
                    })).map((year) => (
                      <option key={year.value} value={year.value}>
                        {year.value}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Total Sales */}
              <div className="bg-white rounded-lg p-4 border border-green-200">
                <p className="text-gray-600 text-sm font-medium">Total Sales</p>
                <p className="text-xl font-bold text-green-600 mt-2">
                  ₹{parseFloat(financialHealth.totalSales).toFixed(2)}
                </p>
              </div>

              {/* Total Expenses */}
              <div className="bg-white rounded-lg p-4 border border-red-200">
                <p className="text-gray-600 text-sm font-medium">Total Expenses</p>
                <p className="text-xl font-bold text-red-600 mt-2">
                  ₹{parseFloat(financialHealth.totalExpenses).toFixed(2)}
                </p>
              </div>

              {/* Net Profit/Loss */}
              <div className={`bg-white rounded-lg p-4 border-2 ${parseFloat(financialHealth.netProfitLoss) >= 0 ? 'border-green-400' : 'border-red-400'}`}>
                <p className="text-gray-600 text-sm font-medium">Net Profit/Loss</p>
                <p className={`text-xl font-bold mt-2 ${parseFloat(financialHealth.netProfitLoss) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {parseFloat(financialHealth.netProfitLoss) >= 0 ? '+' : ''}₹{parseFloat(financialHealth.netProfitLoss).toFixed(2)}
                </p>
              </div>

              {/* Outstanding Amount */}
              <div className={`bg-white rounded-lg p-4 border-2 ${parseFloat(financialHealth.outstandingAmount) >= 0 ? 'border-blue-400' : 'border-orange-400'}`}>
                <p className="text-gray-600 text-sm font-medium">Outstanding Amount</p>
                <p className={`text-xl font-bold mt-2 ${parseFloat(financialHealth.outstandingAmount) >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>
                  {parseFloat(financialHealth.outstandingAmount) >= 0 ? '+' : ''}₹{parseFloat(financialHealth.outstandingAmount).toFixed(2)}
                </p>
                <p className="text-xs text-gray-500 mt-1">Receivable - Payable</p>
              </div>
            </div>

            {/* Additional Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
              <div className="bg-white rounded-lg p-3 border border-gray-200">
                <p className="text-gray-600">Total Receivable (Customer Debt)</p>
                <p className="font-semibold text-gray-900">₹{parseFloat(financialHealth.totalReceivable).toFixed(2)}</p>
              </div>
              <div className="bg-white rounded-lg p-3 border border-gray-200">
                <p className="text-gray-600">Total Payable (Supplier Debt)</p>
                <p className="font-semibold text-gray-900">₹{parseFloat(financialHealth.totalPayable).toFixed(2)}</p>
              </div>
            </div>
          </div>
        )}

        {/* Inventory Turnover Analytics */}
        {turnoverData && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <span className="text-2xl">⚡</span> Inventory Efficiency
                </h2>
                <p className="text-sm text-gray-500 mt-1">Based on the last {turnoverData.periodDays} days</p>
              </div>
              <div className="mt-4 sm:mt-0 flex items-center bg-gray-50 rounded-lg p-3 border border-gray-100">
                <div className="mr-4">
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Overall Ratio</p>
                  <p className="text-2xl font-bold text-indigo-600">{turnoverData.metrics.overallTurnoverRatio.toFixed(2)}</p>
                </div>
                <div className={`px-3 py-1.5 rounded-md text-xs font-bold ${turnoverData.metrics.overallTurnoverRatio > 3 ? 'bg-green-100 text-green-700' :
                  turnoverData.metrics.overallTurnoverRatio < 1 ? 'bg-orange-100 text-orange-700' :
                    'bg-blue-100 text-blue-700'
                  }`}>
                  {turnoverData.metrics.overallTurnoverRatio > 3 ? 'High (Fast Selling)' :
                    turnoverData.metrics.overallTurnoverRatio < 1 ? 'Low (Slow Moving)' :
                      'Healthy'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Fast Moving */}
              <div className="border border-green-100 rounded-lg overflow-hidden">
                <div className="bg-green-50 px-4 py-3 border-b border-green-100">
                  <h3 className="font-semibold text-green-800 flex items-center gap-2">
                    <span className="text-lg">🏃</span> Top Fast-Moving Items
                  </h3>
                </div>
                <div className="p-0">
                  {turnoverData.rankings.fastMoving.length > 0 ? (
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                        <tr>
                          <th className="px-4 py-2">Item</th>
                          <th className="px-3 py-2 text-right">Sold</th>
                          <th className="px-3 py-2 text-right">Stock</th>
                          <th className="px-4 py-2 text-right">Ratio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {turnoverData.rankings.fastMoving.map(item => (
                          <tr key={item.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3">
                              <p className="font-medium text-gray-900 truncate max-w-[150px]">{item.name}</p>
                              <p className="text-xs text-gray-500">{item.sku}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-medium">{item.soldQty}</td>
                            <td className="px-3 py-3 text-right">{item.currentStock}</td>
                            <td className="px-4 py-3 text-right">
                              <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-bold">
                                {item.turnoverRatio === 999 ? 'MAX' : item.turnoverRatio.toFixed(1)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-sm text-gray-500 p-4 text-center">No fast-moving items currently.</p>
                  )}
                </div>
              </div>

              {/* Slow Moving */}
              <div className="border border-orange-100 rounded-lg overflow-hidden">
                <div className="bg-orange-50 px-4 py-3 border-b border-orange-100">
                  <h3 className="font-semibold text-orange-800 flex items-center gap-2">
                    <span className="text-lg">🐌</span> Top Slow-Moving Items (Dead Stock)
                  </h3>
                </div>
                <div className="p-0">
                  {turnoverData.rankings.slowMoving.length > 0 ? (
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                        <tr>
                          <th className="px-4 py-2">Item</th>
                          <th className="px-3 py-2 text-right">Sold</th>
                          <th className="px-3 py-2 text-right">Stock</th>
                          <th className="px-4 py-2 text-right">Ratio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {turnoverData.rankings.slowMoving.map(item => (
                          <tr key={item.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3">
                              <p className="font-medium text-gray-900 truncate max-w-[150px]">{item.name}</p>
                              <p className="text-xs text-gray-500">{item.sku}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-medium">{item.soldQty}</td>
                            <td className="px-3 py-3 text-right">{item.currentStock}</td>
                            <td className="px-4 py-3 text-right">
                              <span className="bg-orange-100 text-orange-700 px-2 py-1 rounded text-xs font-bold">
                                {item.turnoverRatio.toFixed(2)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-sm text-gray-500 p-4 text-center">No slow-moving items detected.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Reorder Recommendations */}
        {reorderData && reorderData.recommendations.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-blue-200 p-6 mb-8 mt-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-bl-full -z-10 opacity-50"></div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <span className="text-2xl">🛒</span> Intelligent Reorder Recommendations
                </h2>
                <p className="text-sm text-gray-500 mt-1">Based on 15-day supplier lead time and {reorderData.summary.periodDays}-day sales history</p>
              </div>
              <div className="mt-4 sm:mt-0 flex items-center bg-blue-50 rounded-lg p-3 border border-blue-100">
                <div className="mr-4">
                  <p className="text-xs text-blue-600 font-medium uppercase tracking-wider">Items to Order</p>
                  <p className="text-2xl font-bold text-blue-700">{reorderData.summary.totalNeedsReorder}</p>
                </div>
                <div className="px-3 py-1.5 rounded-md text-xs font-bold bg-blue-100 text-blue-800">
                  Total Need
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border border-gray-100 rounded-lg">
                <thead className="bg-gray-50 text-gray-700 text-xs uppercase border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3">Product / SKU</th>
                    <th className="px-3 py-3 text-right">Avg Daily Sales</th>
                    <th className="px-3 py-3 text-right">15-Day Demand</th>
                    <th className="px-3 py-3 text-right">Current Stock</th>
                    <th className="px-3 py-3 text-right">Suggested Order</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {reorderData.recommendations.map(item => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4">
                        <p className="font-medium text-gray-900 truncate max-w-[200px]">{item.name}</p>
                        <p className="text-xs text-gray-500">{item.sku}</p>
                      </td>
                      <td className="px-3 py-4 text-right">{item.averageDailySales} / day</td>
                      <td className="px-3 py-4 text-right text-gray-600">{item.leadTimeDemand} req.</td>
                      <td className="px-3 py-4 text-right font-semibold text-gray-800">{item.currentStock}</td>
                      <td className="px-3 py-4 text-right relative">
                        <span className="inline-block bg-blue-100 text-blue-800 font-bold px-3 py-1 rounded-md border border-blue-200">
                          +{item.suggestedReorderQuantity}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${item.priorityStatus === 'Critical'
                          ? 'bg-red-100 text-red-700 border border-red-200'
                          : 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                          }`}>
                          {item.priorityStatus.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-gray-500 mt-4 text-right italic">* Recommended quantity includes a 10% safety buffer to prevent stockouts.</p>
          </div>
        )}

        {/* Inventory Alerts */}
        {(expiringBatches.length > 0 || lowStockProducts.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Expiring Soon Batches */}
            {expiringBatches.length > 0 && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-orange-900 mb-4">⏰ Expiring Soon Batches</h3>
                <div className="space-y-3">
                  {expiringBatches.map((batch) => (
                    <div key={batch.id} className="bg-white p-4 rounded border border-orange-100">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold text-gray-900">{batch.productName}</p>
                          <p className="text-xs text-gray-600">Batch: {batch.batchNumber}</p>
                          <p className="text-xs text-gray-600">Expires: {new Date(batch.expiryDate).toLocaleDateString()}</p>
                        </div>
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${batch.status === 'EXPIRED'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-orange-100 text-orange-800'
                          }`}>
                          {batch.remainingDays < 0 ? 'EXPIRED' : `${batch.remainingDays}d`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Low Stock Products */}
            {lowStockProducts.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-red-900 mb-4">📉 Low Stock Products</h3>
                <div className="space-y-3">
                  {lowStockProducts.map((product) => (
                    <div key={product.id} className="bg-white p-4 rounded border border-red-100">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold text-gray-900">{product.name}</p>
                          <p className="text-xs text-gray-600">Current: {product.totalStock} | Alert: {product.alertThreshold}</p>
                        </div>
                        <span className="px-2 py-1 rounded text-xs font-semibold bg-red-100 text-red-800">
                          {product.totalStock}/{product.alertThreshold}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Stock Summary */}
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900 mb-6">Stock Summary</h2>
          {stockData?.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No stock data available.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Product Name</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">SKU</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Current Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {stockData?.map((item, idx) => (
                    <tr key={item.id} className={idx !== (stockData.length - 1) ? 'border-b border-gray-100' : ''}>
                      <td className="px-4 py-4 text-sm font-medium text-gray-900">{item.name}</td>
                      <td className="px-4 py-4 text-sm text-gray-600">{item.sku}</td>
                      <td className="px-4 py-4 text-sm text-gray-600">{item.currentStock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}