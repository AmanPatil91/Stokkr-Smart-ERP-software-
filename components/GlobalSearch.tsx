'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';

export default function GlobalSearch() {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [errorMSG, setErrorMSG] = useState('');
    const wrapperRef = useRef<HTMLDivElement>(null);

    // Close dropdown if clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [wrapperRef]);

    // Debounced search trigger
    useEffect(() => {
        if (query.trim().length < 2) {
            setResults(null);
            setIsOpen(false);
            return;
        }

        const timer = setTimeout(async () => {
            setLoading(true);
            setErrorMSG('');
            try {
                const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
                if (!res.ok) throw new Error('Search failed.');
                const data = await res.json();
                setResults(data);
                setIsOpen(true);
            } catch (err: any) {
                setErrorMSG('Search failed. Please try again.');
                setIsOpen(true);
            } finally {
                setLoading(false);
            }
        }, 400); // 400ms debounce

        return () => clearTimeout(timer);
    }, [query]);

    // Calculate if we actually found anything across all groups
    const hasResults = results && (
        results.invoices?.length > 0 ||
        results.products?.length > 0 ||
        results.parties?.length > 0 ||
        results.salesTransactions?.length > 0 ||
        results.purchaseTransactions?.length > 0
    );

    return (
        <div ref={wrapperRef} className="relative w-full max-w-2xl mx-auto z-50">
            <div className="relative">
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Global Search: Invoices, Products, Customers, Transactions..."
                    className="w-full p-4 pl-12 border border-gray-300 rounded-full shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-sm"
                    onFocus={() => { if (query.length >= 2) setIsOpen(true) }}
                />
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                    </svg>
                </div>
                {loading && (
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                        <span className="flex h-3 w-3 relative">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
                        </span>
                    </div>
                )}
            </div>

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden max-h-[60vh] overflow-y-auto">
                    {errorMSG ? (
                        <div className="p-4 text-center text-red-500 text-sm font-medium">{errorMSG}</div>
                    ) : !hasResults ? (
                        <div className="p-6 text-center text-gray-500 text-sm">No matching records found.</div>
                    ) : (
                        <div className="py-2">

                            {/* Invoices Group */}
                            {results.invoices?.length > 0 && (
                                <div className="mb-2">
                                    <div className="px-4 py-2 bg-gray-50 text-xs font-bold text-gray-500 tracking-wider uppercase border-y border-gray-100 mb-1">Invoices ({results.invoices.length})</div>
                                    {results.invoices.map((inv: any) => (
                                        <div key={inv.id} className="px-4 py-2 hover:bg-blue-50 cursor-default transition-colors flex justify-between items-center group">
                                            <div>
                                                <span className="font-semibold text-gray-900 text-sm">{inv.invoiceNumber}</span>
                                                <span className="text-gray-500 text-xs ml-2">| {inv.party?.name || 'Unknown Party'}</span>
                                            </div>
                                            <span className="text-gray-600 font-medium text-sm">₹{Number(inv.totalAmount).toLocaleString('en-IN')}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Products Group */}
                            {results.products?.length > 0 && (
                                <div className="mb-2">
                                    <div className="px-4 py-2 bg-gray-50 text-xs font-bold text-gray-500 tracking-wider uppercase border-y border-gray-100 mb-1">Products ({results.products.length})</div>
                                    {results.products.map((prod: any) => (
                                        <div key={prod.id} className="px-4 py-2 hover:bg-blue-50 cursor-default transition-colors flex justify-between items-center">
                                            <div>
                                                <span className="font-semibold text-gray-900 text-sm">{prod.name}</span>
                                                {prod.sku && <span className="text-gray-400 text-xs ml-2">({prod.sku})</span>}
                                            </div>
                                            <span className="text-xs text-gray-500 px-2 py-1 bg-gray-100 rounded-md">In Stock: {prod.quantity || '-'}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Parties Group */}
                            {results.parties?.length > 0 && (
                                <div className="mb-2">
                                    <div className="px-4 py-2 bg-gray-50 text-xs font-bold text-gray-500 tracking-wider uppercase border-y border-gray-100 mb-1">Parties & Customers ({results.parties.length})</div>
                                    {results.parties.map((party: any) => (
                                        <div key={party.id} className="px-4 py-2 hover:bg-blue-50 cursor-default transition-colors">
                                            <div className="font-semibold text-gray-900 text-sm">{party.name}</div>
                                            {party.contactNumber && <div className="text-gray-500 text-xs mt-0.5">📞 {party.contactNumber}</div>}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Sales Transactions */}
                            {results.salesTransactions?.length > 0 && (
                                <div className="mb-2">
                                    <div className="px-4 py-2 bg-gray-50 text-xs font-bold text-gray-500 tracking-wider uppercase border-y border-gray-100 mb-1">Sales Records ({results.salesTransactions.length})</div>
                                    {results.salesTransactions.map((tx: any) => (
                                        <div key={tx.id} className="px-4 py-2 hover:bg-blue-50 cursor-default transition-colors flex justify-between">
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-gray-900 text-sm">{tx.productName}</span>
                                                <span className="text-gray-500 text-xs">{tx.partyName} - {tx.invoiceNumber}</span>
                                            </div>
                                            <span className="text-green-600 font-medium text-sm">+₹{Number(tx.amount).toLocaleString('en-IN')}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Purchase Transactions */}
                            {results.purchaseTransactions?.length > 0 && (
                                <div className="mb-2">
                                    <div className="px-4 py-2 bg-gray-50 text-xs font-bold text-gray-500 tracking-wider uppercase border-y border-gray-100 mb-1">Purchase Records ({results.purchaseTransactions.length})</div>
                                    {results.purchaseTransactions.map((tx: any) => (
                                        <div key={tx.id} className="px-4 py-2 hover:bg-blue-50 cursor-default transition-colors flex justify-between">
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-gray-900 text-sm">{tx.productName}</span>
                                                <span className="text-gray-500 text-xs">{tx.supplierName} - {tx.invoiceNumber}</span>
                                            </div>
                                            <span className="text-red-600 font-medium text-sm">-₹{Number(tx.amount).toLocaleString('en-IN')}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
