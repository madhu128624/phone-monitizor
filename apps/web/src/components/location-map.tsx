'use client';

import { useEffect, useRef } from 'react';
import type { Map as LeafletMap, LayerGroup } from 'leaflet';
import type { LocationUpdate } from '@guardian/shared';

interface LocationMapProps {
  current: LocationUpdate | null;
  history: LocationUpdate[];
  deviceName: string;
}

export default function LocationMap({ current, history, deviceName }: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);

  useEffect(() => {
    let mounted = true;
    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (!mounted || !containerRef.current) return;

      const lat = current?.latitude ?? 20.5937;
      const lng = current?.longitude ?? 78.9629;
      const zoom = current ? 15 : 4;

      const map = L.map(containerRef.current, {
        zoomControl: true,
        attributionControl: true,
      }).setView([lat, lng], zoom);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    }
    void init();

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    };
    // Initialize map once; subsequent data updates run in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function syncLayers() {
      if (!mapRef.current || !layerRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !mapRef.current || !layerRef.current) return;

      const layerGroup = layerRef.current;
      layerGroup.clearLayers();

      if (history.length > 1) {
        const coords: [number, number][] = [...history]
          .reverse()
          .map((h) => [h.latitude, h.longitude]);
        L.polyline(coords, {
          color: '#007AFF',
          weight: 3,
          opacity: 0.6,
          dashArray: '6 6',
        }).addTo(layerGroup);
      }

      if (current) {
        if (current.accuracy_meters && current.accuracy_meters > 0) {
          L.circle([current.latitude, current.longitude], {
            radius: Math.min(current.accuracy_meters, 2000),
            color: '#007AFF',
            fillColor: '#007AFF',
            fillOpacity: 0.14,
            weight: 1.5,
          }).addTo(layerGroup);
        }

        const marker = L.circleMarker([current.latitude, current.longitude], {
          radius: 9,
          fillColor: '#007AFF',
          color: '#FFFFFF',
          weight: 3,
          fillOpacity: 1,
        }).addTo(layerGroup);

        marker.bindPopup(
          `<strong>${deviceName.replace(/[<>&"']/g, '')}</strong><br/>${current.latitude.toFixed(5)}, ${current.longitude.toFixed(5)}`
        );

        mapRef.current.setView([current.latitude, current.longitude], 15, {
          animate: true,
        });
      }
    }
    void syncLayers();
    return () => {
      cancelled = true;
    };
  }, [current, history, deviceName]);

  return (
    <div
      ref={containerRef}
      className="h-[380px] w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] sm:h-[440px]"
      aria-label={`Interactive map showing authorized location for ${deviceName}`}
    />
  );
}
