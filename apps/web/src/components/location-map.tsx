'use client';

import { useEffect, useRef } from 'react';
import type { Map as LeafletMap, LayerGroup } from 'leaflet';
import type { LocationUpdate } from '@guardian/shared';

interface LocationMapProps {
  current: LocationUpdate | null;
  history: LocationUpdate[];
  deviceName: string;
  recenterToken?: number;
}

function escapeHtml(raw: string): string {
  return raw.replace(/[<>&"']/g, (ch) => {
    switch (ch) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

export default function LocationMap({
  current,
  history,
  deviceName,
  recenterToken = 0,
}: LocationMapProps) {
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
      const zoom = current ? 16 : 4;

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
          opacity: 0.65,
          dashArray: '6 6',
        }).addTo(layerGroup);
      }

      if (current) {
        // Accuracy radius circle showing GPS precision around the exact pin
        if (current.accuracy_meters && current.accuracy_meters > 0) {
          L.circle([current.latitude, current.longitude], {
            radius: Math.min(current.accuracy_meters, 2000),
            color: '#007AFF',
            fillColor: '#007AFF',
            fillOpacity: 0.12,
            weight: 1.5,
          }).addTo(layerGroup);
        }

        // Exact-point pin with pulsing outer ring + permanent label chip
        const safeName = escapeHtml(deviceName);
        const accLabel =
          current.accuracy_meters != null ? ` · ±${Math.round(current.accuracy_meters)}m` : '';

        const pinIcon = L.divIcon({
          className: 'pm-pin-wrapper',
          html: '<div class="pm-pin-pulse"><span class="pm-pin-dot"></span></div>',
          iconSize: [38, 38],
          iconAnchor: [19, 19],
          popupAnchor: [0, -18],
        });

        const marker = L.marker([current.latitude, current.longitude], {
          icon: pinIcon,
          zIndexOffset: 1000,
        }).addTo(layerGroup);

        marker.bindTooltip(`${safeName}${accLabel}`, {
          permanent: true,
          direction: 'top',
          offset: [0, -16],
          className: 'pm-pin-label',
        });

        marker.bindPopup(
          `<div style="font-family:inherit;line-height:1.4">
            <strong>${safeName}</strong><br/>
            <span style="font-family:ui-monospace,monospace;font-size:12px">
              ${current.latitude.toFixed(6)}, ${current.longitude.toFixed(6)}
            </span><br/>
            <span style="font-size:11.5px;color:#6E6E73">
              Accuracy: ±${current.accuracy_meters != null ? Math.round(current.accuracy_meters) : '—'} m ·
              ${escapeHtml(new Date(current.recorded_at).toLocaleTimeString())}
            </span>
          </div>`
        );

        mapRef.current.setView([current.latitude, current.longitude], 16, {
          animate: true,
        });
      }
    }
    void syncLayers();
    return () => {
      cancelled = true;
    };
  }, [current, history, deviceName, recenterToken]);

  return (
    <div
      ref={containerRef}
      className="h-[380px] w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] sm:h-[460px]"
      aria-label={`Interactive map showing exact authorized location for ${deviceName}`}
    />
  );
}
