import { useEffect, useRef, useState } from "react";
import { Map, setWorkerUrl, NavigationControl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { IconLayer } from "@deck.gl/layers";
import "maplibre-gl/dist/maplibre-gl.css";
import { createAirplaneAtlas } from "../../utils";
import { DRONE_ACTIVE, ICON_MAPPING } from "../../constants/drone";
import { wsHost } from "../../constants";
import type { TrackTuple } from "../../types";

const AIRPLANE_ATLAS = createAirplaneAtlas();

// Tell MapLibre where Vite bundled its background tile-parsing worker
setWorkerUrl(workerUrl);

interface TelemetryPoint {
  id: string;
  lon: number;
  lat: number;
  alt: number;
  lastSeen: number;
  heading: number;
}

const INITIAL_TRACK: TelemetryPoint = {
  id: "UAV-01",
  lon: -79.3832, // Toronto
  lat: 43.6532,
  alt: 300,
  lastSeen: 0,
  heading: 0,
};

const Drone = () => {
  const [expanded, setExpanded] = useState(true);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const liveTrackRef = useRef<TelemetryPoint>({ ...INITIAL_TRACK });

  const [hudData, setHudData] = useState<TelemetryPoint & { towards?: string }>(
    INITIAL_TRACK,
  );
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

    // Real WebSocket stream
    const ws = new WebSocket(wsHost);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const messages = JSON.parse(event.data) as {
        type: string;
        tracks?: TrackTuple[];
      }[];
      const msg = messages.find(
        ({ type }) => type === "SINGLE_DRONE_TELEMETRY",
      );
      if (!msg) return;

      const track = msg.tracks?.[0];
      if (track) {
        const [id, lon, lat, alt, lastSeen, heading] = track;
        if (id === liveTrackRef.current.id) {
          liveTrackRef.current = {
            ...liveTrackRef.current,
            lon,
            lat,
            alt,
            lastSeen,
            heading,
          };
        }
      }

      deckOverlay.setProps({
        layers: [
          new IconLayer<TelemetryPoint>({
            id: "uav-fleet-layer",
            data: [liveTrackRef.current],
            iconAtlas: AIRPLANE_ATLAS,
            iconMapping: ICON_MAPPING,
            getIcon: () => "airplane",
            getPosition: (d) => [d.lon, d.lat, d.alt],
            getColor: () => DRONE_ACTIVE,
            getAngle: (d) => -d.heading,
            getSize: 104,
            sizeUnits: "pixels",
            billboard: false,
          }),
        ],
      });
    };

    // Throttled React HUD loop (2Hz)
    const hudInterval = setInterval(() => {
      const latest = liveTrackRef.current;
      setHudData((prev) => ({
        ...prev,
        ...latest,
        towards:
          prev.lat < latest.lat
            ? "Drone is currently flying from Toronto towards Greenland"
            : "Drone is currently flying back to Toronto from Greenland",
      }));
      // setHudData({ ...latest, towards }); // This line is redundant and can be removed
      setIsStale(Date.now() - latest.lastSeen > 2000);
    }, 500);

    return () => {
      clearInterval(hudInterval);
      ws.close();
      map.remove();
    };
  }, []);

  return (
    <div className="map-page">
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />

      <div
        style={{
          position: "absolute",
          fontSize: 12,
          maxWidth: 200,
          top: 6,
          left: 6,
          padding: 6,
          background: "rgba(15, 23, 42, 0.9)",
          color: "#f8fafc",
          borderRadius: 8,
          fontFamily: "monospace",
          textAlign: "left",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "5px",
            cursor: "pointer",
            justifyContent: "space-between",
          }}
          onClick={() => setExpanded(!expanded)}
        >
          <h4 style={{ margin: "0px" }}>TRACK: {hudData.id}</h4>
          {expanded ? "▼" : "▶"}
        </div>
        {expanded && (
          <>
            <div>LON: {hudData.lon.toFixed(5)}</div>
            <div>LAT: {hudData.lat.toFixed(5)}</div>
            <div style={{ fontStyle: "italic", color: "#4ade80" }}>
              {hudData.towards} - dragging the map will show it
            </div>
            <div>ALT: {hudData.alt}m</div>
            <div>HEADING: {hudData.heading ?? 0}°</div>
            <div
              style={{ marginTop: 8, color: isStale ? "#f87171" : "#4ade80" }}
            >
              STATUS: {isStale ? "SIGNAL STALE" : "LIVE TELEMETRY"}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
export default Drone;
