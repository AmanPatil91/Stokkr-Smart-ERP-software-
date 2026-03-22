'use client';

import { useState, useEffect } from 'react';
import { formatINR } from '@/lib/currency';

type Transaction = {
    id: string;
    date: string;
    supplierName: string;
    productName: string;
    invoiceNumber: string | null;
    quantity: number;
    rate: number;
    amount: number;
};

export default function PurchaseTransactionsPage() {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const fetchTransactions = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (searchTerm) params.append('q', searchTerm);
            if (startDate) params.append('start', startDate);
            if (endDate) params.append('end', endDate);

            const res = await fetch(`/api/transactions/purchases?${params.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch purchase transactions');
            const data = await res.json();
            setTransactions(data);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchTransactions();
        }, 400);
        return () => clearTimeout(timer);
    }, [searchTerm, startDate, endDate]);

    const clearFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
    };

    return (
        <div className="min-h-screen bg-gray-50 p-6 md:p-8">
            <div className="max-w-7xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-gray-900">Purchase Transactions</h1>
                    <p className="text-gray-600 mt-1">View and filter discrete purchase items</p>
                </div>

                {/* Filters */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-8">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-semibold text-gray-700 mb-2">Search</label>
                            <input
                                type="text"
                                placeholder="Product, Supplier Name, or Invoice No..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">From Date</label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">To Date</label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                            />
                        </div>
                    </div>
                    {(searchTerm || startDate || endDate) && (
                        <div className="mt-4 flex justify-end">
                            <button onClick={clearFilters} className="text-sm text-gray-500 hover:text-gray-800 underline">
                                Clear Filters
                            </button>
                        </div>
                    )}
                </div>

                {error && <div className="bg-red-50 text-red-700 p-4 rounded-lg mb-6">{error}</div>}

                {/* Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    {loading && transactions.length === 0 ? (
                        <div className="p-12 text-center text-gray-500">Loading records...</div>
                    ) : transactions.length === 0 ? (
                        <div className="p-12 text-center">
                            <p className="text-gray-500 text-lg">No matching records found.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-gray-50 text-gray-600 text-sm">
                                    <tr>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Date</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Invoice No</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Supplier</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Product</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200 text-right">Qty</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200 text-right">Rate</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="text-sm">
                                    {transactions.map((tx) => (
                                        <tr key={tx.id} className="hover:bg-blue-50/50 transition-colors border-b border-gray-100 last:border-0">
                                            <td className="px-6 py-4 text-gray-600">{tx.date ? new Date(tx.date).toLocaleDateString() : '-'}</td>
                                            <td className="px-6 py-4 text-gray-700">{tx.invoiceNumber || '-'}</td>
                                            <td className="px-6 py-4 font-medium text-gray-900">{tx.supplierName}</td>
                                            <td className="px-6 py-4 text-gray-800">{tx.productName}</td>
                                            <td className="px-6 py-4 text-right text-gray-600">{Number(tx.quantity).toLocaleString('en-IN')}</td>
                                            <td className="px-6 py-4 text-right text-gray-600">{formatINR(tx.rate)}</td>
                                            <td className="px-6 py-4 text-right font-bold text-red-700">-{formatINR(tx.amount)}</td>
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
