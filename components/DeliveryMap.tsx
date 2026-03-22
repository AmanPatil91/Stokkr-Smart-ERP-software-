'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type L from 'leaflet';

interface DeliveryMapProps {
  orderId: string;
  isTracking: boolean;
  onLocationUpdate?: (lat: number, lng: number, timestamp: string) => void;
}

export default function DeliveryMap({ orderId, isTracking, onLocationUpdate }: DeliveryMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const leafletRef = useRef<typeof L | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Initialize the Leaflet map via dynamic import (avoids SSR / build errors)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let cancelled = false;

    import('leaflet').then((leafletModule) => {
      if (cancelled || !mapContainerRef.current) return;

      const LLib = leafletModule.default;
      leafletRef.current = LLib;

      // Fix Leaflet default icon path issue in Next.js / webpack
      delete (LLib.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
      LLib.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const map = LLib.map(mapContainerRef.current!, {
        center: [20.5937, 78.9629], // Default: center of India
        zoom: 5,
        zoomControl: true,
        attributionControl: true,
      });

      LLib.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      mapRef.current = map;
      setMapReady(true);
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markerRef.current = null;
      leafletRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Update or create marker at given position
  const updateMarker = useCallback((lat: number, lng: number) => {
    const LLib = leafletRef.current;
    if (!mapRef.current || !LLib) return;
    const latlng = LLib.latLng(lat, lng);

    if (markerRef.current) {
      markerRef.current.setLatLng(latlng);
    } else {
      markerRef.current = LLib.marker(latlng).addTo(mapRef.current);
      markerRef.current.bindPopup(`<b>Order:</b> ${orderId}`).openPopup();
    }

    mapRef.current.setView(latlng, Math.max(mapRef.current.getZoom(), 15), { animate: true });
  }, [orderId]);

  // Poll for latest location every 5 seconds
  useEffect(() => {
    if (!mapReady || !orderId) return;

    const fetchLocation = async () => {
      try {
        const res = await fetch(`/api/location/latest?orderId=${encodeURIComponent(orderId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.success && data.location) {
          const { latitude, longitude, timestamp } = data.location;
          updateMarker(latitude, longitude);
          onLocationUpdate?.(latitude, longitude, timestamp);
        }
      } catch (err) {
        console.error('Failed to fetch location:', err);
      }
    };

    fetchLocation();
    const intervalId = setInterval(fetchLocation, 5000);
    return () => clearInterval(intervalId);
  }, [mapReady, orderId, updateMarker, onLocationUpdate]);

  // Mobile geolocation: watch position and POST to server
  useEffect(() => {
    if (!isTracking || !orderId) return;

    if (!navigator.geolocation) {
      console.error('Geolocation is not supported by this browser.');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          await fetch('/api/location/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId, latitude, longitude }),
          });
        } catch (err) {
          console.error('Failed to send location:', err);
        }
      },
      (error) => {
        console.error('Geolocation error:', error.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isTracking, orderId]);

  return (
    <div
      ref={mapContainerRef}
      id="delivery-map"
      style={{ width: '100%', height: '100%', minHeight: '400px', borderRadius: '12px' }}
    />
  );
}
