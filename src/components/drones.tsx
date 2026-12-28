import { useEffect, useRef, useState } from 'react';
import { Map, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import { PolygonLayer, ScatterplotLayer } from '@deck.gl/layers';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(workerUrl);

type RgbaColor = [number, number, number, number];
type TrackTuple = [string, number, number, number, number]; // [id, lon, lat, alt, isStale]

interface TelemetryPoint {
  id: string;
  lon: number;
  lat: number;
  alt: number;
  isStale: boolean;
}

interface HudSummary {
  connectionState: 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED';
  total: number;
  active: number;
  stale: number;
  leadTrack: TelemetryPoint | null;
  lastFrameAgeMs: number;
}

const GEOFENCE_FILL: RgbaColor = [
  59, 130, 246, 30,
];

const GEOFENCE_LINE: RgbaColor = [
  59, 130, 246, 200,
];

const DRONE_ACTIVE: RgbaColor = [
  239, 68, 68, 255,
];

const DRONE_STALE: RgbaColor = [
  148, 163, 184, 200,
];

const BOUNDS = {
  minLon: -79.65,
  maxLon: -79.15,
  minLat: 43.55,
  maxLat: 43.85,
};

const GEOFENCE_POLYGON = [
  [
    [BOUNDS.minLon, BOUNDS.minLat],
    [BOUNDS.maxLon, BOUNDS.minLat],
    [BOUNDS.maxLon, BOUNDS.maxLat],
    [BOUNDS.minLon, BOUNDS.maxLat],
  ],
];

// Point this to your Nginx WSS endpoint (e.g., 'wss://auth.laoye-frontend.ca/ws')
const WS_URL = 'wss://auth.laoye-frontend.ca/ws';
// const WS_URL = 'ws://localhost:88/ws';

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Fast storage updated directly by ws.onmessage (zero React re-renders)
  const fleetRef = useRef<TelemetryPoint[]>([]);
  const lastFrameAtRef = useRef<number>(0);
  const connStateRef = useRef<HudSummary['connectionState']>('CONNECTING');
  const statusVersionRef = useRef<number>(0);

  // Slow UI state synced at 2Hz for the React HUD
  const [hudSummary, setHudSummary] = useState<HudSummary>({
    connectionState: 'CONNECTING',
    total: 0,
    active: 0,
    stale: 0,
    leadTrack: null,
    lastFrameAgeMs: 0,
  });
  const [simulateDegraded, setSimulateDegraded] = useState(false);

  // Send two-way command over WebSocket to toggle packet loss on the server
  const handleToggleDegraded = () => {
    const nextDegraded = !simulateDegraded;
    setSimulateDegraded(nextDegraded);

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'SET_DEGRADED', value: nextDegraded })
      );
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = new Map({
      container: mapContainerRef.current,
      style: 'https://maplibre.org',
      center: [-79.4, 43.7],
      zoom: 9.5,
      pitch: 55,
      bearing: -15,
    });

    const geofenceLayer = new PolygonLayer({
      id: 'toronto-geofence',
      data: GEOFENCE_POLYGON,
      getPolygon: (d) => d,
      getFillColor: GEOFENCE_FILL,
      getLineColor: GEOFENCE_LINE,
      getLineWidth: 150,
      stroked: true,
      filled: true,
    });

    const deckOverlay = new MapLibreOverlay({ layers: [geofenceLayer] });
    map.addControl(deckOverlay);

    // Real WebSocket stream replacing setInterval
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      connStateRef.current = 'CONNECTED';
    };

    ws.onclose = () => {
      connStateRef.current = 'DISCONNECTED';
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type !== 'TELEMETRY_FRAME') return;

      lastFrameAtRef.current = Date.now();

      let staleChanged = false;
      const incoming: TelemetryPoint[] = (msg.tracks as TrackTuple[]).map(
        ([id, lon, lat, alt, staleFlag], idx) => {
          const isStale = staleFlag === 1;
          if (fleetRef.current[idx]?.isStale !== isStale) {
            staleChanged = true;
          }
          return { id, lon, lat, alt, isStale };
        }
      );

      if (staleChanged) {
        statusVersionRef.current += 1;
      }

      fleetRef.current = incoming;

      // Push directly to deck.gl GPU overlay without React re-render
      deckOverlay.setProps({
        layers: [
          geofenceLayer,
          new ScatterplotLayer<TelemetryPoint>({
            id: 'uav-fleet-layer',
            data: incoming,
            getPosition: (d) => [d.lon, d.lat, d.alt],
            getFillColor: (d) => (d.isStale ? DRONE_STALE : DRONE_ACTIVE),
            getRadius: 450,
            updateTriggers: {
              getFillColor: [statusVersionRef.current],
            },
          }),
        ],
      });
    };

    // 2Hz React HUD loop
    const hudInterval = setInterval(() => {
      const fleet = fleetRef.current;
      let staleCount = 0;
      for (let i = 0; i < fleet.length; i++) {
        if (fleet[i].isStale) staleCount++;
      }

      setHudSummary({
        connectionState: connStateRef.current,
        total: fleet.length,
        active: fleet.length - staleCount,
        stale: staleCount,
        leadTrack: fleet[0] ? { ...fleet[0] } : null,
        lastFrameAgeMs:
          lastFrameAtRef.current > 0 ? Date.now() - lastFrameAtRef.current : 0,
      });
    }, 500);

    return () => {
      clearInterval(hudInterval);
      ws.close();
      map.remove();
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          padding: 16,
          background: 'rgba(15, 23, 42, 0.92)',
          color: '#f8fafc',
          borderRadius: 8,
          fontFamily: 'monospace',
          minWidth: 260,
          border: '1px solid rgba(148, 163, 184, 0.25)',
        }}
      >
        <h3 style={{ margin: '0 0 10px 0' }}>TORONTO SECTOR // WSS</h3>
        <div>
          LINK:{' '}
          <span
            style={{
              color:
                hudSummary.connectionState === 'CONNECTED'
                  ? '#4ade80'
                  : '#f87171',
            }}
          >
            {hudSummary.connectionState}
          </span>
        </div>
        <div>TOTAL TRACKS: {hudSummary.total}</div>
        <div style={{ color: '#4ade80' }}>ACTIVE: {hudSummary.active}</div>
        <div style={{ color: hudSummary.stale > 0 ? '#f87171' : '#94a3b8' }}>
          STALE COMMS: {hudSummary.stale}
        </div>
        <div>FRAME AGE: {hudSummary.lastFrameAgeMs}ms</div>

        {hudSummary.leadTrack && (
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: '1px solid rgba(148, 163, 184, 0.2)',
              fontSize: 12,
            }}
          >
            <div>LEAD: {hudSummary.leadTrack.id}</div>
            <div>
              POS: {hudSummary.leadTrack.lat.toFixed(4)},{' '}
              {hudSummary.leadTrack.lon.toFixed(4)}
            </div>
            <div>ALT: {hudSummary.leadTrack.alt}m</div>
          </div>
        )}

        <button
          onClick={handleToggleDegraded}
          style={{
            marginTop: 14,
            width: '100%',
            padding: '10px 12px',
            background: simulateDegraded ? '#dc2626' : '#2563eb',
            color: '#fff',
            border: 'none',
            borderRadius: 6,
            fontFamily: 'monospace',
            fontWeight: 'bold',
            cursor: 'pointer',
          }}
        >
          {simulateDegraded ? 'RESTORE ALL COMMS' : 'SIMULATE 15% PACKET LOSS'}
        </button>
      </div>
    </div>
  );
}
