'use client';

import { useState, useEffect, useMemo } from 'react';
import { formatINR } from '@/lib/currency';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';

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

type SortConfig = {
    key: keyof Transaction | '';
    direction: 'asc' | 'desc';
};

export default function PurchaseTransactionsPage() {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'date', direction: 'desc' });
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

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
            setCurrentPage(1); // Reset page on new fetch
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

    const handleSort = (key: keyof Transaction) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const sortedTransactions = useMemo(() => {
        let sortable = [...transactions];
        if (sortConfig.key) {
            sortable.sort((a, b) => {
                const aValue = a[sortConfig.key as keyof Transaction];
                const bValue = b[sortConfig.key as keyof Transaction];

                if (aValue === null) return 1;
                if (bValue === null) return -1;

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return sortable;
    }, [transactions, sortConfig]);

    const totalPages = Math.ceil(sortedTransactions.length / itemsPerPage);
    const paginatedTransactions = sortedTransactions.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    const Th = ({ label, sortKey, align = 'left' }: { label: string, sortKey: keyof Transaction, align?: 'left' | 'right' }) => (
        <th 
            className={`px-6 py-4 font-bold border-b border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors ${align === 'right' ? 'text-right' : 'text-left'}`}
            onClick={() => handleSort(sortKey)}
        >
            <div className={`flex items-center gap-1 ${align === 'right' ? 'justify-end' : 'justify-start'}`}>
                {label}
                <ArrowUpDown size={14} className="text-gray-400" />
            </div>
        </th>
    );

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
                            <button onClick={clearFilters} className="text-sm text-gray-500 hover:text-gray-800 underline font-medium">
                                Clear Filters
                            </button>
                        </div>
                    )}
                </div>

                {error && <div className="bg-red-50 text-red-700 p-4 rounded-lg mb-6">{error}</div>}

                {/* Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    {loading && transactions.length === 0 ? (
                        <div className="p-12 text-center text-gray-500">Loading records...</div>
                    ) : transactions.length === 0 ? (
                        <div className="p-12 text-center">
                            <p className="text-gray-500 text-lg">No matching records found.</p>
                        </div>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-gray-50/80 text-gray-700 text-sm uppercase tracking-wider">
                                        <tr>
                                            <Th label="Date" sortKey="date" />
                                            <Th label="Invoice No" sortKey="invoiceNumber" />
                                            <Th label="Supplier" sortKey="supplierName" />
                                            <Th label="Product" sortKey="productName" />
                                            <Th label="Qty" sortKey="quantity" align="right" />
                                            <Th label="Rate" sortKey="rate" align="right" />
                                            <Th label="Amount" sortKey="amount" align="right" />
                                        </tr>
                                    </thead>
                                    <tbody className="text-sm">
                                        {paginatedTransactions.map((tx) => (
                                            <tr key={tx.id} className="hover:bg-blue-50/50 even:bg-slate-50 border-b border-gray-100 last:border-0 transition-colors">
                                                <td className="px-6 py-4 text-gray-600 whitespace-nowrap">
                                                    {tx.date ? new Date(tx.date).toLocaleDateString() : '-'}
                                                </td>
                                                <td className="px-6 py-4 text-gray-700 font-medium">
                                                    {tx.invoiceNumber || '-'}
                                                </td>
                                                <td className="px-6 py-4 font-semibold text-gray-900">
                                                    {tx.supplierName}
                                                </td>
                                                <td className="px-6 py-4 text-gray-800">
                                                    {tx.productName}
                                                </td>
                                                <td className="px-6 py-4 text-right text-gray-600 font-medium">
                                                    {Number(tx.quantity).toLocaleString('en-IN')}
                                                </td>
                                                <td className="px-6 py-4 text-right text-gray-600 font-medium">
                                                    {formatINR(tx.rate)}
                                                </td>
                                                <td className="px-6 py-4 text-right font-bold text-red-600 bg-red-50/30">
                                                    -{formatINR(tx.amount)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Pagination */}
                            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
                                <span className="text-sm text-gray-600">
                                    Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, sortedTransactions.length)} of {sortedTransactions.length} entries
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                        disabled={currentPage === 1}
                                        className="p-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <span className="text-sm font-medium text-gray-700 px-2 min-w-[3rem] text-center">
                                        {currentPage} / {totalPages}
                                    </span>
                                    <button
                                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                        disabled={currentPage === totalPages}
                                        className="p-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
