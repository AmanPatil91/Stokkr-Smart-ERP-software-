'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { Search, Filter, Eye, AlertCircle, X, Download } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useRouter } from 'next/navigation';

export default function AuditLogsPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const limit = 20;

  // Filters
  const [q, setQ] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Detail Modal
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  // Protect route
  useEffect(() => {
    if (user && user.role === 'sales') {
      router.push('/dashboard');
    }
  }, [user, router]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        ...(q && { q }),
        ...(moduleFilter && { module: moduleFilter }),
        ...(actionFilter && { action: actionFilter }),
        ...(startDate && { start: startDate }),
        ...(endDate && { end: endDate }),
      });

      const res = await fetch(`/api/audit-logs?${query.toString()}`);
      
      if (res.status === 403 || res.status === 401) {
        throw new Error('You do not have permission to view audit logs.');
      }
      
      if (!res.ok) {
        throw new Error('Failed to fetch audit logs.');
      }
      
      const json = await res.json();
      setLogs(json.data || []);
      setTotalPages(json.pagination?.totalPages || 1);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, q, moduleFilter, actionFilter, startDate, endDate]);

  useEffect(() => {
    if (user && user.role !== 'sales') {
      fetchLogs();
    }
  }, [fetchLogs, user]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1); // Reset to page 1 on new search
    fetchLogs();
  };

  const getActionColor = (action: string) => {
    switch(action.toUpperCase()) {
      case 'CREATE': return 'bg-green-100 text-green-800';
      case 'UPDATE': return 'bg-blue-100 text-blue-800';
      case 'DELETE': return 'bg-red-100 text-red-800';
      case 'LOGIN': return 'bg-purple-100 text-purple-800';
      case 'VIEW': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const exportCsv = () => {
    if (logs.length === 0) return;
    const csvContent = "data:text/csv;charset=utf-8," + 
      ["ID,Date,User,Role,Action,Module,Description"].join(",") + "\n" +
      logs.map(l => `${l.id},${l.created_at},${l.user_email || 'Unknown'},${l.role || 'Unknown'},${l.action},${l.module},"${l.description.replace(/"/g, '""')}"`).join("\n");
      
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `audit_logs_${new Date().getTime()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!user || user.role === 'sales') return null;

  return (
    <div className="container mx-auto p-4 max-w-7xl font-sans">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Audit Logs</h1>
          <p className="text-gray-500 text-sm mt-1">Track system activity, data changes, and access records.</p>
        </div>
        <button 
          onClick={exportCsv}
          className="flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-lg font-medium hover:bg-indigo-100 transition-colors border border-indigo-200"
        >
          <Download size={18} />
          Export CSV (Current Page)
        </button>
      </div>

      {error ? (
        <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 mb-6 rounded shadow-sm flex items-center gap-3">
          <AlertCircle size={20} />
          {error}
        </div>
      ) : null}

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-6">
        <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Search</label>
            <div className="relative">
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search description or user..."
                className="w-full pl-9 p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm transition-all"
              />
              <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
            </div>
          </div>
          
          <div className="w-32">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Module</label>
            <select
              value={moduleFilter}
              onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm cursor-pointer"
            >
              <option value="">All</option>
              <option value="Inventory">Inventory</option>
              <option value="Invoice">Invoice</option>
              <option value="Sales">Sales</option>
              <option value="Purchase">Purchase</option>
              <option value="Authentication">Auth</option>
              <option value="Delivery">Delivery</option>
              <option value="Chatbot">Chatbot</option>
            </select>
          </div>

          <div className="w-32">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Action</label>
            <select
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm cursor-pointer"
            >
              <option value="">All</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
              <option value="LOGIN">LOGIN</option>
              <option value="VIEW">VIEW</option>
            </select>
          </div>

          <div className="w-40">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
            />
          </div>

          <div className="w-40">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">To</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
            />
          </div>

          <button type="submit" className="bg-indigo-600 text-white px-5 py-2.5 rounded-lg hover:bg-indigo-700 transition font-medium flex items-center gap-2">
            <Filter size={18} /> Apply
          </button>
        </form>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-gray-500 text-xs uppercase tracking-wider">
                <th className="p-4 font-semibold">Time</th>
                <th className="p-4 font-semibold">User</th>
                <th className="p-4 font-semibold">Action</th>
                <th className="p-4 font-semibold">Module</th>
                <th className="p-4 font-semibold">Description</th>
                <th className="p-4 font-semibold text-center">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400">Loading audit logs...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-400 flex flex-col items-center justify-center">
                    <Search className="mb-2 text-gray-300" size={32} />
                    No audit logs available matching criteria.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50 transition-colors group">
                    <td className="p-4 whitespace-nowrap text-gray-500">
                      {format(new Date(log.created_at), 'dd MMM yyyy, HH:mm')}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-gray-800">{log.user_email || 'System'}</div>
                      <div className="text-xs text-gray-400">{log.role || 'Auto'}</div>
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${getActionColor(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="p-4 text-gray-600 font-medium">
                      {log.module}
                    </td>
                    <td className="p-4 text-gray-600 max-w-sm truncate" title={log.description}>
                      {log.description}
                    </td>
                    <td className="p-4 text-center">
                      <button 
                        onClick={() => setSelectedLog(log)}
                        className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors inline-block"
                        title="View Details"
                      >
                        <Eye size={18} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination control */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-gray-100 flex items-center justify-between bg-gray-50">
            <span className="text-xs text-gray-500 font-medium tracking-wide">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 transition-colors font-medium"
              >
                Previous
              </button>
              <button
                disabled={page === totalPages}
                onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 transition-colors font-medium"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm shadow-2xl">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-gray-200">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-bold flex items-center gap-3 text-gray-800">
                Log Details
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${getActionColor(selectedLog.action)}`}>
                  {selectedLog.action}
                </span>
              </h2>
              <button onClick={() => setSelectedLog(null)} className="text-gray-400 hover:text-gray-700 bg-gray-200/50 hover:bg-gray-200 rounded-full p-1.5 transition">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto flex-1 text-sm space-y-6">
              
              <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div>
                  <span className="block text-xs text-gray-400 uppercase tracking-widest font-semibold mb-1">Time</span>
                  <p className="font-medium text-gray-800">{format(new Date(selectedLog.created_at), 'PPP pp')}</p>
                </div>
                <div>
                  <span className="block text-xs text-gray-400 uppercase tracking-widest font-semibold mb-1">Module</span>
                  <p className="font-medium text-gray-800">{selectedLog.module}</p>
                </div>
                <div>
                  <span className="block text-xs text-gray-400 uppercase tracking-widest font-semibold mb-1">User</span>
                  <p className="font-medium text-gray-800">{selectedLog.user_email || 'System'}</p>
                </div>
                <div>
                  <span className="block text-xs text-gray-400 uppercase tracking-widest font-semibold mb-1">Entity ID</span>
                  <p className="font-mono text-xs text-gray-600 truncate">{selectedLog.entity_id || 'N/A'}</p>
                </div>
              </div>

              <div>
                <span className="block text-xs text-gray-400 uppercase tracking-widest font-semibold mb-2">Description</span>
                <p className="text-gray-700 bg-white border-l-4 border-indigo-500 pl-3 py-1 text-base">{selectedLog.description}</p>
              </div>

              {(selectedLog.old_data || selectedLog.new_data) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-gray-100">
                  {selectedLog.old_data && (
                    <div className="flex flex-col h-full">
                      <span className="block text-xs text-red-500 uppercase tracking-widest font-bold mb-2">Previous State</span>
                      <pre className="bg-red-50/50 p-3 rounded-lg border border-red-100 overflow-auto flex-1 text-xs font-mono text-red-900 shadow-inner">
                        {JSON.stringify(selectedLog.old_data, null, 2)}
                      </pre>
                    </div>
                  )}
                  {selectedLog.new_data && (
                    <div className="flex flex-col h-full">
                      <span className="block text-xs text-green-500 uppercase tracking-widest font-bold mb-2">Updated State</span>
                      <pre className="bg-green-50/50 p-3 rounded-lg border border-green-100 overflow-auto flex-1 text-xs font-mono text-green-900 shadow-inner">
                        {JSON.stringify(selectedLog.new_data, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
              <button 
                onClick={() => setSelectedLog(null)} 
                className="px-6 py-2 bg-gray-200 text-gray-700 font-semibold rounded-lg hover:bg-gray-300 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
