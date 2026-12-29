import { useEffect, useRef, useState } from "react";
import { Map as MapLibreMap, setWorkerUrl, NavigationControl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { IconLayer, PathLayer } from "@deck.gl/layers";
import "maplibre-gl/dist/maplibre-gl.css";
import { createAirplaneAtlas } from "../../utils";
import { DRONE_ACTIVE, ICON_MAPPING } from "../../constants/drone";
import { wsHost } from "../../constants";
import type { TrackTuple, RgbaColor } from "../../types";

const AIRPLANE_ATLAS = createAirplaneAtlas();

// Tell MapLibre where Vite bundled its background tile-parsing worker
setWorkerUrl(workerUrl);

type Position3D = [number, number, number];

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

const MAX_TRAIL_POINTS = 150;
const TRAIL_COLOR = Array.of(245, 158, 11, 220) as RgbaColor;
const WAYPOINT_COLOR = Array.of(34, 211, 238, 180) as RgbaColor;

// Reference corridor between Toronto and Nuuk, Greenland
const MISSION_CORRIDOR: Position3D[][] = [
  [
    [-79.3832, 43.6532, 300], // Toronto
    [-51.7216, 64.1814, 300], // Nuuk, Greenland
  ],
];

const Drone = () => {
  const [expanded, setExpanded] = useState(true);
  const [followTarget, setFollowTarget] = useState(true);
  const followTargetRef = useRef(true);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const liveTrackRef = useRef<TelemetryPoint>({ ...INITIAL_TRACK });
  const trailRef = useRef<Position3D[]>([[-79.3832, 43.6532, 300]]);

  const [hudData, setHudData] = useState<
    TelemetryPoint & { towards?: string; connState: string }
  >({
    ...INITIAL_TRACK,
    connState: "CONNECTING",
  });
  const [isStale, setIsStale] = useState(false);

  const handleToggleFollow = () => {
    const next = !followTarget;
    setFollowTarget(next);
    followTargetRef.current = next;
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;

    liveTrackRef.current.lastSeen = Date.now();

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: "https://demotiles.maplibre.org/style.json",
      center: [-79.3832, 43.6532],
      zoom: 4.5,
      pitch: 55,
      bearing: -15,
    });

    // Reference corridor layer showing planned Toronto -> Greenland route
    const corridorLayer = new PathLayer<Position3D[]>({
      id: "mission-corridor-layer",
      data: MISSION_CORRIDOR,
      getPath: (d) => d,
      getColor: () => WAYPOINT_COLOR,
      getWidth: 2,
      widthUnits: "pixels",
      widthMinPixels: 1.5,
    });

    const deckOverlay = new MapLibreOverlay({ layers: [corridorLayer] });
    map.addControl(deckOverlay);
    map.addControl(new NavigationControl());

    // Stop auto-follow if the operator manually drags the map
    map.on("dragstart", () => {
      if (followTargetRef.current) {
        followTargetRef.current = false;
        setFollowTarget(false);
      }
    });

    const ws = new WebSocket(wsHost);
    wsRef.current = ws;

    ws.onopen = () => {
      setHudData((prev) => ({ ...prev, connState: "CONNECTED" }));
    };

    ws.onclose = () => {
      setHudData((prev) => ({ ...prev, connState: "DISCONNECTED" }));
    };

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
            lastSeen: lastSeen || Date.now(),
            heading,
          };

          const trail = trailRef.current;
          const prevPt = trail[trail.length - 1];
          if (!prevPt || prevPt[0] !== lon || prevPt[1] !== lat) {
            trail.push([lon, lat, alt]);
            if (trail.length > MAX_TRAIL_POINTS) {
              trail.shift();
            }
          }

          if (followTargetRef.current) {
            map.jumpTo({ center: [lon, lat] });
          }
        }
      }

      deckOverlay.setProps({
        layers: [
          corridorLayer,
          new PathLayer<Position3D[]>({
            id: "single-drone-trail",
            data: [[...trailRef.current]],
            getPath: (d) => d,
            getColor: () => TRAIL_COLOR,
            getWidth: 3,
            widthUnits: "pixels",
            widthMinPixels: 2,
            capRounded: true,
            jointRounded: true,
          }),
          new IconLayer<TelemetryPoint>({
            id: "single-drone-icon",
            data: [liveTrackRef.current],
            iconAtlas: AIRPLANE_ATLAS,
            iconMapping: ICON_MAPPING,
            getIcon: () => "airplane",
            getPosition: (d) => [d.lon, d.lat, d.alt],
            getColor: () => DRONE_ACTIVE,
            getAngle: (d) => -d.heading,
            getSize: 72,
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
            ? "Outbound: Toronto -> Greenland"
            : "Inbound: Greenland -> Toronto",
      }));
      setIsStale(Date.now() - latest.lastSeen > 2000);
    }, 500);

    return () => {
      clearInterval(hudInterval);
      ws.close();
      map.remove();
    };
  }, []);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "80vh",
        minHeight: 600,
      }}
    >
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />

      <div
        style={{
          position: "absolute",
          fontSize: 12,
          minWidth: 220,
          maxWidth: 260,
          top: 6,
          left: 6,
          padding: 8,
          background: "rgba(15, 23, 42, 0.92)",
          color: "#f8fafc",
          borderRadius: 8,
          fontFamily: "monospace",
          textAlign: "left",
          border: "1px solid rgba(148, 163, 184, 0.25)",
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
            <div>
              LINK:{" "}
              <span
                style={{
                  color:
                    hudData.connState === "CONNECTED" ? "#4ade80" : "#f87171",
                }}
              >
                {hudData.connState}
              </span>
            </div>
            <div>LON: {hudData.lon.toFixed(5)}</div>
            <div>LAT: {hudData.lat.toFixed(5)}</div>
            <div style={{ fontStyle: "italic", color: "#38bdf8", marginTop: 4 }}>
              {hudData.towards}
            </div>
            <div>ALT: {hudData.alt}m</div>
            <div>HEADING: {String(hudData.heading ?? 0).padStart(3, "0")}°</div>
            <div
              style={{ marginTop: 6, color: isStale ? "#f87171" : "#4ade80" }}
            >
              STATUS: {isStale ? "SIGNAL STALE" : "LIVE TELEMETRY"}
            </div>

            <button
              onClick={handleToggleFollow}
              style={{
                marginTop: 8,
                padding: "5px",
                background: followTarget ? "#0284c7" : "#334155",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                fontFamily: "monospace",
                fontWeight: "bold",
                cursor: "pointer",
              }}
            >
              {followTarget ? "CAMERA: LOCKED ON TARGET" : "CAMERA: FREE PAN (RE-LOCK)"}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default Drone;
