'use client';

import { useState, useEffect } from 'react';
import { formatINR } from '@/lib/currency';
import Link from 'next/link';

type InvoiceDisplay = {
    id: string;
    invoiceNumber: string;
    date: string;
    customerName: string;
    totalAmount: number;
    paymentMode: string;
    paymentStatus: string;
};

export default function InvoiceListPage() {
    const [invoices, setInvoices] = useState<InvoiceDisplay[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const fetchInvoices = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (searchTerm) params.append('q', searchTerm);
            if (startDate) params.append('start', startDate);
            if (endDate) params.append('end', endDate);

            const res = await fetch(`/api/invoices?${params.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch invoices');
            const data = await res.json();
            setInvoices(data);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Debounce the auto-fetch for search terms
        const timer = setTimeout(() => {
            fetchInvoices();
        }, 400);
        return () => clearTimeout(timer);
    }, [searchTerm, startDate, endDate]);

    const clearFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
    };

    const getStatusBadge = (status: string) => {
        if (status === 'PAID') return <span className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-semibold">PAID</span>;
        if (status === 'PENDING') return <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs font-semibold">PENDING</span>;
        return <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs font-semibold">{status}</span>;
    };

    return (
        <div className="min-h-screen bg-gray-50 p-6 md:p-8">
            <div className="max-w-7xl mx-auto">
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900">Invoices</h1>
                        <p className="text-gray-600 mt-1">View and filter all generated invoices</p>
                    </div>
                    <Link href="/sales/new" className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg shadow hover:bg-blue-700 transition">
                        + New Invoice
                    </Link>
                </div>

                {/* Filters */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-8 z-10 relative">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-semibold text-gray-700 mb-2">Search</label>
                            <input
                                type="text"
                                placeholder="Invoice number or Customer Name..."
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
                    {loading && invoices.length === 0 ? (
                        <div className="p-12 text-center text-gray-500">Loading invoices...</div>
                    ) : invoices.length === 0 ? (
                        <div className="p-12 text-center">
                            <p className="text-gray-500 text-lg">No invoices found matching criteria.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-gray-50 text-gray-600 text-sm">
                                    <tr>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Date</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Invoice Number</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Customer</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Payment Mode</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200">Status</th>
                                        <th className="px-6 py-4 font-semibold border-b border-gray-200 text-right">Total Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="text-sm">
                                    {invoices.map((inv) => (
                                        <tr key={inv.id} className="hover:bg-blue-50/50 transition-colors border-b border-gray-100 last:border-0">
                                            <td className="px-6 py-4 text-gray-600">{new Date(inv.date).toLocaleDateString()}</td>
                                            <td className="px-6 py-4 font-medium text-gray-900">{inv.invoiceNumber}</td>
                                            <td className="px-6 py-4 text-gray-700">{inv.customerName}</td>
                                            <td className="px-6 py-4 text-gray-500">{inv.paymentMode}</td>
                                            <td className="px-6 py-4">{getStatusBadge(inv.paymentStatus)}</td>
                                            <td className="px-6 py-4 text-right font-bold text-gray-900">{formatINR(inv.totalAmount)}</td>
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
