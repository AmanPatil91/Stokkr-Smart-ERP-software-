import React from 'react';

// Reusable Skeleton Components
const SkeletonCard = () => (
  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 animate-pulse">
    <div className="w-12 h-12 rounded-full bg-gray-200 shrink-0"></div>
    <div className="space-y-2 flex-1">
      <div className="h-4 bg-gray-200 rounded w-1/2"></div>
      <div className="h-6 bg-gray-300 rounded w-3/4"></div>
    </div>
  </div>
);

const SkeletonChart = ({ height = "h-64" }: { height?: string }) => (
  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 animate-pulse w-full">
    <div className="h-6 bg-gray-200 rounded w-1/4 mb-4"></div>
    <div className={`w-full ${height} bg-gray-100 rounded-lg flex items-end justify-around p-4 gap-2`}>
      {/* Fake bars for chart skeleton */}
      {[...Array(7)].map((_, i) => (
        <div key={i} className="w-full bg-gray-200 rounded-t-sm" style={{ height: `${Math.random() * 60 + 20}%` }}></div>
      ))}
    </div>
  </div>
);

const SkeletonTable = ({ rows = 5, cols = 4 }: { rows?: number, cols?: number }) => (
  <div className="w-full animate-pulse">
    <div className="h-10 bg-gray-100 border-b border-gray-200 rounded-t-lg flex items-center px-4 gap-4">
      {[...Array(cols)].map((_, i) => (
        <div key={i} className="h-4 bg-gray-200 rounded flex-1"></div>
      ))}
    </div>
    <div className="divide-y divide-gray-100 bg-white rounded-b-lg">
      {[...Array(rows)].map((_, r) => (
        <div key={r} className="h-14 flex items-center px-4 gap-4">
          {[...Array(cols)].map((_, c) => (
            <div key={c} className="h-4 bg-gray-100 rounded flex-1"></div>
          ))}
        </div>
      ))}
    </div>
  </div>
);

const SkeletonList = ({ items = 3 }: { items?: number }) => (
  <div className="space-y-3 animate-pulse w-full">
    {[...Array(items)].map((_, i) => (
      <div key={i} className="bg-white p-4 rounded border border-gray-100 flex justify-between items-start">
        <div className="space-y-2 w-2/3">
          <div className="h-5 bg-gray-200 rounded w-3/4"></div>
          <div className="h-3 bg-gray-100 rounded w-1/2"></div>
        </div>
        <div className="h-6 bg-gray-200 rounded w-16"></div>
      </div>
    ))}
  </div>
);

export default function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50 p-8 animate-in fade-in duration-500">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header Skeleton */}
        <div className="mb-8 animate-pulse">
          <div className="h-8 bg-gray-300 rounded w-48 mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-64"></div>
        </div>

        {/* Quick Links Skeleton */}
        <div className="flex gap-3 flex-wrap mb-8 animate-pulse">
          {[...Array(9)].map((_, i) => (
            <div key={i} className="h-9 w-32 bg-gray-200 rounded-lg"></div>
          ))}
        </div>

        {/* Metrics Cards Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {[...Array(4)].map((_, i) => (
            <SkeletonCard key={`card-${i}`} />
          ))}
        </div>

        {/* Analytics Charts Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <SkeletonChart height="h-72" />
          <SkeletonChart height="h-72" />
        </div>

        {/* Delivery Tracker Widget Skeleton */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-8 animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="h-[400px] bg-gray-100 rounded-lg w-full"></div>
        </div>

        {/* Financial Health Section Skeleton */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6 mb-8 animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
             {[...Array(4)].map((_, i) => (
                <div key={`fin-kpi-${i}`} className="h-24 bg-gray-100 rounded-lg border border-gray-50"></div>
             ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             {[...Array(2)].map((_, i) => (
                <div key={`fin-extra-${i}`} className="h-16 bg-gray-100 rounded-lg border border-gray-50"></div>
             ))}
          </div>
        </div>

        {/* Two Tables Side-by-side Skeleton (Inventory Turnover) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="border border-gray-100 rounded-lg overflow-hidden bg-white">
            <div className="px-4 py-3 border-b border-gray-100 animate-pulse">
              <div className="h-6 bg-gray-200 rounded w-48"></div>
            </div>
            <SkeletonTable rows={5} cols={4} />
          </div>
          <div className="border border-gray-100 rounded-lg overflow-hidden bg-white">
            <div className="px-4 py-3 border-b border-gray-100 animate-pulse">
              <div className="h-6 bg-gray-200 rounded w-48"></div>
            </div>
            <SkeletonTable rows={5} cols={4} />
          </div>
        </div>

        {/* Full width Table Skeleton (Reorder/Stock Summary) */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6 mb-8">
           <div className="h-6 bg-gray-200 rounded w-64 mb-6 animate-pulse"></div>
           <SkeletonTable rows={6} cols={6} />
        </div>

      </div>
    </div>
  );
}
