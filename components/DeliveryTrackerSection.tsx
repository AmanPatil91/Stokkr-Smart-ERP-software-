'use client';

import { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Search, Map as MapIcon, Crosshair, Clock, Box, ShieldCheck, Activity } from 'lucide-react';

// Dynamically import DeliveryMap with SSR disabled (Leaflet requires window/document)
const DeliveryMap = dynamic(() => import('@/components/DeliveryMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-slate-50 text-slate-400">
      Loading mapping module...
    </div>
  ),
});

export default function DeliveryTrackerSection() {
  const [orderId, setOrderId] = useState('');
  const [activeOrderId, setActiveOrderId] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [lastLocation, setLastLocation] = useState<{
    lat: number;
    lng: number;
    timestamp: string;
  } | null>(null);

  const handleLocationUpdate = useCallback((lat: number, lng: number, timestamp: string) => {
    setLastLocation({ lat, lng, timestamp });
  }, []);

  const handleStartTracking = () => {
    if (!orderId.trim()) return;
    setActiveOrderId(orderId.trim());
    setIsTracking(false);
    setLastLocation(null);
  };

  const handleToggleBroadcast = () => {
    if (!activeOrderId) return;
    setIsTracking((prev) => !prev);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <MapIcon className="text-indigo-600" size={24} /> 
            Live Delivery Tracking
          </h2>
          <p className="text-sm text-gray-500 mt-1">Track driver location in real-time or broadcast GPS position globally.</p>
        </div>
      </div>

      <div className="relative w-full h-[600px] rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
        
        {/* Map Layer */}
        <div className="absolute inset-0 z-0">
          {activeOrderId ? (
            <DeliveryMap
              orderId={activeOrderId}
              isTracking={isTracking}
              onLocationUpdate={handleLocationUpdate}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-6">
              <MapIcon size={48} className="opacity-20 mb-4" />
              <p className="text-sm">Enter an Order ID to start tracking.</p>
            </div>
          )}
        </div>

        {/* Floating Controls (Top Left) */}
        <div className="absolute top-4 left-4 z-[1000] w-[320px] max-w-[calc(100vw-2rem)]">
          <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-lg border border-slate-200">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Order ID</label>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleStartTracking(); }}
                placeholder="Ex. ORD-9812..."
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors shadow-sm"
              />
              <button
                onClick={handleStartTracking}
                className="bg-indigo-600 text-white p-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm flex items-center justify-center"
              >
                <Search size={18} />
              </button>
            </div>

            {activeOrderId && (
              <button
                onClick={handleToggleBroadcast}
                className={`w-full py-2 px-4 rounded-lg text-sm font-semibold transition-all shadow-sm flex items-center justify-center gap-2 ${
                  isTracking 
                    ? 'bg-red-500 hover:bg-red-600 text-white' 
                    : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                }`}
              >
                {isTracking ? (
                  <>Stop Broadcast</>
                ) : (
                  <>Start Broadcast</>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Floating Info Panel (Top Right - visible only when active) */}
        {activeOrderId && (
          <div className="absolute top-4 right-4 z-[1000] hidden md:flex flex-col gap-3 w-[260px]">
            {/* Status Card */}
            <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-lg border border-slate-200">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  isTracking ? 'bg-emerald-100 text-emerald-600' : lastLocation ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-600'
                }`}>
                  <Activity size={20} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Status</p>
                  <p className="text-sm font-bold text-slate-900">
                    {isTracking ? 'Broadcasting Live' : lastLocation ? 'Receiving Details' : 'Idle / Wait'}
                  </p>
                </div>
              </div>
            </div>

            {/* Coordinates Card */}
            <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-lg border border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Crosshair size={20} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Position</p>
                  <p className="text-xs font-bold text-slate-900 font-mono">
                    {lastLocation
                      ? `${lastLocation.lat.toFixed(5)}, ${lastLocation.lng.toFixed(5)}`
                      : 'N/A'
                    }
                  </p>
                </div>
              </div>
            </div>

            {/* Last Updated Card */}
            <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-lg border border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Clock size={20} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Updated</p>
                  <p className="text-sm font-bold text-slate-900">
                    {lastLocation
                      ? new Date(lastLocation.timestamp).toLocaleTimeString()
                      : '--:--:--'
                    }
                  </p>
                </div>
              </div>
            </div>
            
            {/* Order Card */}
            <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-lg border border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <Box size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Order Reference</p>
                  <p className="text-sm font-bold text-slate-900 truncate" title={activeOrderId}>
                    {activeOrderId}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
