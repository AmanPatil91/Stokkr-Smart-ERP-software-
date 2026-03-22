'use client';

import { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';

// Dynamically import DeliveryMap with SSR disabled (Leaflet requires window/document)
const DeliveryMap = dynamic(() => import('@/components/DeliveryMap'), {
  ssr: false,
  loading: () => (
    <div style={{
      width: '100%',
      height: '400px',
      borderRadius: '12px',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#8892b0',
      fontSize: '14px',
    }}>
      Loading map...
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
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6 mb-8 overflow-hidden relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <span className="text-2xl">📍</span> Live Delivery Tracking
          </h2>
          <p className="text-sm text-gray-500 mt-1">Track driver location in real-time or broadcast GPS position.</p>
        </div>
      </div>

      <div style={{
        background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)',
        borderRadius: '16px',
        padding: '24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
      }}>
        {/* Controls Panel */}
        <div style={{
          background: 'rgba(255,255,255,0.04)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px',
          padding: '20px 24px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'flex-end',
        }}>
          <div style={{ flex: '1 1 260px' }}>
            <label style={{
              display: 'block',
              color: '#8892b0',
              fontSize: '12px',
              fontWeight: 600,
              marginBottom: '6px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              Order ID
            </label>
            <input
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleStartTracking(); }}
              placeholder="Enter order ID to track..."
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.06)',
                color: '#ccd6f6',
                fontSize: '14px',
                outline: 'none',
                transition: 'border-color 0.2s ease',
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = '#7c3aed'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; }}
            />
          </div>

          <button
            onClick={handleStartTracking}
            style={{
              padding: '10px 24px',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
              color: '#fff',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 4px 15px rgba(124, 58, 237, 0.3)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(124, 58, 237, 0.45)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 4px 15px rgba(124, 58, 237, 0.3)';
            }}
          >
            🔍 Track Order
          </button>

          {activeOrderId && (
            <button
              onClick={handleToggleBroadcast}
              style={{
                padding: '10px 24px',
                borderRadius: '10px',
                border: 'none',
                background: isTracking
                  ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
                  : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#fff',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: isTracking
                  ? '0 4px 15px rgba(239, 68, 68, 0.3)'
                  : '0 4px 15px rgba(16, 185, 129, 0.3)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              {isTracking ? '⏹ Stop Broadcasting' : '📡 Start Broadcasting GPS'}
            </button>
          )}
        </div>

        {/* Map Container */}
        <div style={{
          background: 'rgba(255,255,255,0.04)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px',
          padding: '4px',
          overflow: 'hidden',
          height: '500px',
          position: 'relative',
        }}>
          {activeOrderId ? (
            <DeliveryMap
              orderId={activeOrderId}
              isTracking={isTracking}
              onLocationUpdate={handleLocationUpdate}
            />
          ) : (
            <div style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#8892b0',
              gap: '12px',
            }}>
              <span style={{ fontSize: '48px', opacity: 0.4 }}>🗺️</span>
              <p style={{ fontSize: '14px', margin: 0 }}>Enter an Order ID above to start tracking</p>
            </div>
          )}
        </div>

        {/* Info Panel */}
        {activeOrderId && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px',
          }}>
            {/* Order ID Card */}
            <div style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '14px',
              padding: '18px 20px',
            }}>
              <p style={{ color: '#8892b0', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 6px 0' }}>
                Order ID
              </p>
              <p style={{ color: '#ccd6f6', fontSize: '18px', fontWeight: 700, margin: 0, fontFamily: 'monospace' }}>
                {activeOrderId}
              </p>
            </div>

            {/* Coordinates Card */}
            <div style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '14px',
              padding: '18px 20px',
            }}>
              <p style={{ color: '#8892b0', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 6px 0' }}>
                Current Position
              </p>
              <p style={{ color: '#ccd6f6', fontSize: '14px', fontWeight: 600, margin: 0, fontFamily: 'monospace' }}>
                {lastLocation
                  ? `${lastLocation.lat.toFixed(6)}, ${lastLocation.lng.toFixed(6)}`
                  : 'Waiting for data...'
                }
              </p>
            </div>

            {/* Last Updated Card */}
            <div style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '14px',
              padding: '18px 20px',
            }}>
              <p style={{ color: '#8892b0', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 6px 0' }}>
                Last Updated
              </p>
              <p style={{ color: '#ccd6f6', fontSize: '14px', fontWeight: 600, margin: 0 }}>
                {lastLocation
                  ? new Date(lastLocation.timestamp).toLocaleTimeString()
                  : '—'
                }
              </p>
            </div>

            {/* Status Card */}
            <div style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '14px',
              padding: '18px 20px',
            }}>
              <p style={{ color: '#8892b0', fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 6px 0' }}>
                Tracking Status
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: isTracking ? '#10b981' : lastLocation ? '#f59e0b' : '#6b7280',
                  boxShadow: isTracking ? '0 0 8px rgba(16,185,129,0.5)' : 'none',
                  display: 'inline-block',
                  animation: isTracking ? 'pulse 2s ease-in-out infinite' : 'none',
                }} />
                <span style={{ color: '#ccd6f6', fontSize: '14px', fontWeight: 600 }}>
                  {isTracking ? 'Broadcasting Live' : lastLocation ? 'Receiving Updates' : 'Idle'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.5); }
        }
      `}</style>
    </div>
  );
}
