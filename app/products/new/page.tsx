'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { hsnCategories, getHsnCodesByCategory, HSNCategory, HSNCode, getHsnData } from '@/lib/hsn-data';

export default function AddProductPage() {
  const router = useRouter();

  // Basic Info
  const [productName, setProductName] = useState('');
  const [productId, setProductId] = useState('');

  // Fetch Next Product ID
  useEffect(() => {
    const fetchNextId = async () => {
      try {
        const response = await fetch('/api/products/next-id');
        if (response.ok) {
          const data = await response.json();
          setProductId(data.nextId);
        }
      } catch (err) {
        console.error('Failed to fetch next product ID', err);
      }
    };
    fetchNextId();
  }, []);

  // HSN & Tax Logic
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedHsn, setSelectedHsn] = useState<string>('');
  const [description, setDescription] = useState('');

  const [gstRate, setGstRate] = useState<number | ''>('');
  const [cgstRate, setCgstRate] = useState<number | ''>('');
  const [sgstRate, setSgstRate] = useState<number | ''>('');
  const [igstRate, setIgstRate] = useState<number | ''>('');
  const [price, setPrice] = useState<number | ''>('');
  const [cost, setCost] = useState<number | ''>('');

  const [manualOverride, setManualOverride] = useState(false);

  // Alerts
  const [expiryAlertDays, setExpiryAlertDays] = useState('7');
  const [lowStockAlertQty, setLowStockAlertQty] = useState('10');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Derived Available HSNs
  const availableHsns = getHsnCodesByCategory(selectedCategory);

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    // Reset HSN and tax selection when category changes unless in manual override
    if (!manualOverride) {
      setSelectedHsn('');
      setDescription('');
      setGstRate('');
      setCgstRate('');
      setSgstRate('');
      setIgstRate('');
    }
  };

  const handleHsnChange = (hsnCode: string) => {
    setSelectedHsn(hsnCode);

    if (!manualOverride) {
      const data = getHsnData(hsnCode);
      if (data) {
        setDescription(data.description);
        setGstRate(data.gstRate);
        setCgstRate(data.cgstRate);
        setSgstRate(data.sgstRate);
        setIgstRate(data.igstRate);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: productName,
          sku: productId,
          description: description,
          hsnCode: selectedHsn || undefined,
          category: selectedCategory || undefined,
          gstRate: gstRate === '' ? undefined : gstRate,
          cgstRate: cgstRate === '' ? undefined : cgstRate,
          sgstRate: sgstRate === '' ? undefined : sgstRate,
          igstRate: igstRate === '' ? undefined : igstRate,
          price: price === '' ? 0 : price,
          cost: cost === '' ? 0 : cost,
          expiryAlertDays: parseInt(expiryAlertDays),
          lowStockAlertQty: parseInt(lowStockAlertQty),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create product');
      }

      router.push('/inventory');
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Add New Product</h1>
          <p className="text-gray-600 mt-2">Create a new product in your inventory</p>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 p-4 mb-6 rounded-lg">{error}</div>}

        {/* Form Card */}
        <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200">
          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Basic Info */}
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-800 border-b pb-2">1. Basic Details</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Product Name</label>
                  <input
                    type="text"
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    required
                    placeholder="e.g., Laptop Pro"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Product ID (SKU)</label>
                  <input
                    type="text"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm shadow-sm text-slate-500 cursor-not-allowed"
                    value={productId || "Generating..."}
                    readOnly
                  />
                  <p className="text-xs text-gray-500 mt-1">Generated automatically (e.g., PROD001)</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Selling Price</label>
                  <input
                    type="number"
                    step="0.01"
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={price}
                    onChange={(e) => setPrice(e.target.value ? Number(e.target.value) : '')}
                    required
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Cost Price</label>
                  <input
                    type="number"
                    step="0.01"
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={cost}
                    onChange={(e) => setCost(e.target.value ? Number(e.target.value) : '')}
                    required
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>

            {/* HSN & Tax Section */}
            <div className="space-y-4">
              <div className="flex justify-between items-end border-b pb-2">
                <h2 className="text-xl font-semibold text-gray-800">2. Tax & Classification (HSN)</h2>
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="manualOverride"
                    checked={manualOverride}
                    onChange={(e) => setManualOverride(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded"
                  />
                  <label htmlFor="manualOverride" className="text-sm text-gray-600 font-medium cursor-pointer">
                    Manual Override
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200">
                {/* Step 1: Category */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Step 1: Category</label>
                  <select
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={selectedCategory}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                  >
                    <option value="">-- Optional Category --</option>
                    {hsnCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                {/* Step 2: HSN Code (Filtered) */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Step 2: HSN Code</label>
                  <select
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={selectedHsn}
                    onChange={(e) => handleHsnChange(e.target.value)}
                    disabled={!selectedCategory && !manualOverride}
                  >
                    <option value="">-- Select HSN Code --</option>
                    {availableHsns.map((hsn) => (
                      <option key={hsn.hsnCode} value={hsn.hsnCode}>
                        {hsn.hsnCode} — {hsn.description} ({hsn.gstRate}%)
                      </option>
                    ))}
                  </select>
                  {!selectedCategory && !manualOverride && (
                    <p className="text-xs text-gray-500 mt-1">Select a category first to filter HSN codes.</p>
                  )}
                </div>
              </div>

              {/* Auto-filled Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
                  <input
                    type="text"
                    className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${!manualOverride ? 'bg-gray-100 text-gray-700' : ''}`}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    readOnly={!manualOverride}
                    placeholder="e.g., Mobile Phones"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">GST Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${!manualOverride ? 'bg-gray-100 text-gray-700' : ''}`}
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value ? Number(e.target.value) : '')}
                    readOnly={!manualOverride}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-gray-700 font-semibold mb-2 text-center">CGST (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      className={`w-full px-2 py-2 border border-gray-300 rounded-lg text-center text-sm ${!manualOverride ? 'bg-gray-100' : ''}`}
                      value={cgstRate}
                      onChange={(e) => setCgstRate(e.target.value ? Number(e.target.value) : '')}
                      readOnly={!manualOverride}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-700 font-semibold mb-2 text-center">SGST (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      className={`w-full px-2 py-2 border border-gray-300 rounded-lg text-center text-sm ${!manualOverride ? 'bg-gray-100' : ''}`}
                      value={sgstRate}
                      onChange={(e) => setSgstRate(e.target.value ? Number(e.target.value) : '')}
                      readOnly={!manualOverride}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-700 font-semibold mb-2 text-center">IGST (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      className={`w-full px-2 py-2 border border-gray-300 rounded-lg text-center text-sm ${!manualOverride ? 'bg-gray-100' : ''}`}
                      value={igstRate}
                      onChange={(e) => setIgstRate(e.target.value ? Number(e.target.value) : '')}
                      readOnly={!manualOverride}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Alert Configuration Section */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
              <h3 className="text-sm font-semibold text-blue-900 mb-4">⚠️ Alert Configuration</h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Expiry Alert Days</label>
                  <p className="text-sm text-gray-600 mb-2">Days before batch expiry to trigger alert</p>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={expiryAlertDays}
                    onChange={(e) => setExpiryAlertDays(e.target.value)}
                    min="1"
                    max="365"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Low Stock Alert Quantity</label>
                  <p className="text-sm text-gray-600 mb-2">Minimum total stock across all batches</p>
                  <input
                    type="number"
                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                    value={lowStockAlertQty}
                    onChange={(e) => setLowStockAlertQty(e.target.value)}
                    min="0"
                    required
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-indigo-600 text-white py-2.5 rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300 font-medium shadow-sm transition-all focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              disabled={loading}
            >
              {loading ? 'Creating...' : 'Create Product'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
