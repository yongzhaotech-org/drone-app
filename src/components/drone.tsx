import { useEffect, useRef, useState } from "react";
import { Map, setWorkerUrl, NavigationControl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { ScatterplotLayer } from "@deck.gl/layers";
import "maplibre-gl/dist/maplibre-gl.css";

// Tell MapLibre where Vite bundled its background tile-parsing worker
setWorkerUrl(workerUrl);

interface TelemetryPoint {
  id: string;
  lon: number;
  lat: number;
  alt: number;
  lastSeen: number;
}

const INITIAL_TRACK: TelemetryPoint = {
  id: "UAV-01",
  lon: -79.3832, // Toronto
  lat: 43.6532,
  alt: 300,
  lastSeen: 0,
};

const Drone = () => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const liveTrackRef = useRef<TelemetryPoint>({ ...INITIAL_TRACK });

  const [hudData, setHudData] = useState<TelemetryPoint>(INITIAL_TRACK);
  const [isStale, setIsStale] = useState(false);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    liveTrackRef.current.lastSeen = Date.now();

    // Initialize 3D-tilted base map using the actual style.json endpoint
    const map = new Map({
      container: mapContainerRef.current,
      style: "https://demotiles.maplibre.org/style.json",
      center: [-79.3832, 43.6532],
      zoom: 5, // World demo tiles have maxzoom ~6, so zoom 5 keeps tiles sharp
      pitch: 60,
      bearing: -20,
    });

    // Attach deck.gl's MapLibreOverlay (implements MapLibre's IControl cleanly)
    const deckOverlay = new MapLibreOverlay({ layers: [] });
    map.addControl(deckOverlay);
    map.addControl(new NavigationControl());

    // Simulated WebSocket stream (20Hz)
    const wsSimulator = setInterval(() => {
      const current = liveTrackRef.current;
      liveTrackRef.current = {
        ...current,
        lon: current.lon + 0.02,
        lat: current.lat + 0.01,
        lastSeen: Date.now(),
      };

      deckOverlay.setProps({
        layers: [
          new ScatterplotLayer<TelemetryPoint>({
            id: "uav-layer",
            data: [liveTrackRef.current],
            getPosition: (d) => [d.lon, d.lat, d.alt],
            getFillColor: [239, 68, 68, 255], // Red RGBA tactical dot
            getRadius: 15000,
          }),
        ],
      });
    }, 50);

    // Throttled React HUD loop (2Hz)
    const hudInterval = setInterval(() => {
      const latest = liveTrackRef.current;
      setHudData({ ...latest });
      setIsStale(Date.now() - latest.lastSeen > 2000);
    }, 500);

    return () => {
      clearInterval(wsSimulator);
      clearInterval(hudInterval);
      map.remove();
    };
  }, []);

  return (
    <div className="map-page">
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />

      <div
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          padding: 16,
          background: "rgba(15, 23, 42, 0.9)",
          color: "#f8fafc",
          borderRadius: 8,
          fontFamily: "monospace",
          minWidth: 240,
        }}
      >
        <h3 style={{ margin: "0 0 8px 0" }}>TRACK: {hudData.id}</h3>
        <div>LON: {hudData.lon.toFixed(5)}</div>
        <div>LAT: {hudData.lat.toFixed(5)}</div>
        <div>ALT: {hudData.alt}m</div>
        <div style={{ marginTop: 8, color: isStale ? "#f87171" : "#4ade80" }}>
          STATUS: {isStale ? "SIGNAL STALE" : "LIVE TELEMETRY"}
        </div>
      </div>
    </div>
  );
};
export default Drone;
