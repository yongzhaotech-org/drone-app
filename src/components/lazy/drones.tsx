import { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { PolygonLayer, IconLayer, PathLayer } from "@deck.gl/layers";
import "maplibre-gl/dist/maplibre-gl.css";
import { wsHost } from "../../constants";
import {
  ICON_MAPPING,
  GEOFENCE_FILL,
  GEOFENCE_LINE,
  DRONE_ACTIVE,
  DRONE_STALE,
  GEOFENCE_POLYGON,
  MAX_TRAIL_POINTS,
  TRAIL_ACTIVE,
  TRAIL_STALE,
  TRAIL_SELECTED,
  DRONE_SELECTED,
} from "../../constants/drone";
import type {
  TrackTuple,
  TelemetryPoint,
  HudSummary,
  HistoryMap,
  DroneTrail,
} from "../../types";
import { createAirplaneAtlas } from "../../utils";

setWorkerUrl(workerUrl);

const AIRPLANE_ATLAS = createAirplaneAtlas();

const Drones = () => {
  const [expanded, setExpanded] = useState(true);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Fast storage updated directly by ws.onmessage (zero React re-renders)
  const fleetRef = useRef<TelemetryPoint[]>([]);
  const trailHistoryRef = useRef<HistoryMap>(new Map());
  const lastFrameAtRef = useRef<number>(0);
  const connStateRef = useRef<HudSummary["connectionState"]>("CONNECTING");
  const statusVersionRef = useRef<number>(0);
  const selectedIdRef = useRef<string | null>(null);

  // Slow UI state synced at 2Hz for the React HUD
  const [hudSummary, setHudSummary] = useState<HudSummary>({
    connectionState: "CONNECTING",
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
        JSON.stringify({ type: "SET_DEGRADED", value: nextDegraded }),
      );
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: "https://demotiles.maplibre.org/style.json",
      center: [-79.4, 43.7],
      zoom: 8.5,
      pitch: 55,
      bearing: -15,
    });

    const geofenceLayer = new PolygonLayer({
      id: "toronto-geofence",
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
    map.addControl(new NavigationControl());

    // Real WebSocket stream
    const ws = new WebSocket(wsHost);
    wsRef.current = ws;

    ws.onopen = () => {
      connStateRef.current = "CONNECTED";
    };

    ws.onclose = () => {
      connStateRef.current = "DISCONNECTED";
    };

    ws.onmessage = (event) => {
      const messages = JSON.parse(event.data) as {
        type: string;
        tracks?: TrackTuple[];
      }[];
      const msg = messages.find(
        ({ type }) => type === "MULTIPLE_DRONES_TELEMETRY",
      );
      if (!msg || !msg.tracks) return;

      lastFrameAtRef.current = Date.now();

      let staleChanged = false;
      const trails: DroneTrail[] = [];
      const historyMap = trailHistoryRef.current;

      const incoming: TelemetryPoint[] = msg.tracks.map(
        ([id, lon, lat, alt, staleFlag, heading], idx) => {
          const isStale = staleFlag === 1;
          if (fleetRef.current[idx]?.isStale !== isStale) {
            staleChanged = true;
          }

          // Append 3D position to this drone's ring buffer
          let path = historyMap.get(id);
          if (!path) {
            path = [];
            historyMap.set(id, path);
          }

          // Only push when the drone actually moved (prevents duplicate points when stale)
          const lastPt = path[path.length - 1];
          if (!lastPt || lastPt[0] !== lon || lastPt[1] !== lat) {
            path.push([lon, lat, alt]);
            if (path.length > MAX_TRAIL_POINTS) {
              path.shift();
            }
          }

          trails.push({ id, path: [...path], isStale });

          return { id, lon, lat, alt, isStale, heading };
        },
      );

      if (staleChanged) {
        statusVersionRef.current += 1;
      }

      fleetRef.current = incoming;

      const currentSelectedId = selectedIdRef.current;

      // Push directly to deck.gl GPU overlay without React re-render
      deckOverlay.setProps({
        getCursor: ({ isHovering }) => (isHovering ? "pointer" : "grab"),
        onClick: (info) => {
          // Clicking empty map space clears the selection
          if (!info.object) {
            selectedIdRef.current = null;
          }
        },
        layers: [
          geofenceLayer,
          new PathLayer<DroneTrail>({
            id: "uav-flight-trails",
            data: trails,
            getPath: (d) => d.path,
            getColor: (d) => {
              if (d.id === currentSelectedId) return TRAIL_SELECTED;
              return d.isStale ? TRAIL_STALE : TRAIL_ACTIVE;
            },
            getWidth: (d) => (d.id === currentSelectedId ? 4 : 2),
            widthUnits: "pixels",
            widthMinPixels: 2,
            capRounded: true,
            jointRounded: true,
            updateTriggers: {
              getColor: [statusVersionRef.current, currentSelectedId],
              getWidth: [currentSelectedId],
            },
          }),
          new IconLayer<TelemetryPoint>({
            id: "uav-fleet-layer",
            data: incoming,
            pickable: true,
            autoHighlight: true,
            highlightColor: DRONE_SELECTED,
            onClick: (info) => {
              if (info.object) {
                selectedIdRef.current = info.object.id;
                return true; // Stop event propagation so map onClick doesn't immediately clear it
              }
              return false;
            },
            iconAtlas: AIRPLANE_ATLAS,
            iconMapping: ICON_MAPPING,
            getIcon: () => "airplane",
            getPosition: (d) => [d.lon, d.lat, d.alt],
            getColor: (d) => {
              if (d.id === currentSelectedId) return DRONE_SELECTED;
              return d.isStale ? DRONE_STALE : DRONE_ACTIVE;
            },
            getAngle: (d) => -d.heading,
            getSize: (d) => (d.id === currentSelectedId ? 52 : 26),
            sizeUnits: "pixels",
            billboard: false,
            updateTriggers: {
              getColor: [statusVersionRef.current, currentSelectedId],
              getSize: [currentSelectedId],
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
      const selected = selectedIdRef.current
        ? (fleet.find(({ id }) => id === selectedIdRef.current) ?? null)
        : null;

      setHudSummary({
        connectionState: connStateRef.current,
        total: fleet.length,
        active: fleet.length - staleCount,
        stale: staleCount,
        leadTrack: fleet[0] ? { ...fleet[0] } : null,
        selectedTrack: selected ? { ...selected } : null,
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
    // use inline styles to prevent being affected by micro-frontend host styles
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "85vh",
        minHeight: 600,
      }}
    >
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />

      <div
        style={{
          position: "absolute",
          fontSize: 12,
          minWidth: 200,
          top: 6,
          left: 6,
          padding: 6,
          background: "rgba(15, 23, 42, 0.92)",
          color: "#f8fafc",
          borderRadius: 8,
          fontFamily: "monospace",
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
          <h4 style={{ margin: "0px" }}>GTA FLEET // WSS</h4>
          {expanded ? "▼" : "▶"}
        </div>
        {expanded && (
          <>
            <div>
              LINK:{" "}
              <span
                style={{
                  color:
                    hudSummary.connectionState === "CONNECTED"
                      ? "#4ade80"
                      : "#f87171",
                }}
              >
                {hudSummary.connectionState}
              </span>
            </div>
            <div>TOTAL TRACKS: {hudSummary.total}</div>
            <div style={{ color: "#4ade80" }}>ACTIVE: {hudSummary.active}</div>
            <div
              style={{ color: hudSummary.stale > 0 ? "#f87171" : "#94a3b8" }}
            >
              STALE COMMS: {hudSummary.stale}
            </div>
            <div>FRAME AGE: {hudSummary.lastFrameAgeMs}ms</div>

            {hudSummary.leadTrack && (
              <div
                style={{
                  marginTop: 5,
                  paddingTop: 5,
                  borderTop: "1px solid rgba(148, 163, 184, 0.2)",
                  fontSize: 12,
                }}
              >
                <div>LEAD: {hudSummary.leadTrack.id}</div>
                <div>
                  POS: {hudSummary.leadTrack.lat.toFixed(4)},{" "}
                  {hudSummary.leadTrack.lon.toFixed(4)}
                </div>
                <div>ALT: {hudSummary.leadTrack.alt}m</div>
              </div>
            )}
            {hudSummary.selectedTrack ? (
              <div
                style={{
                  marginTop: 6,
                  padding: 6,
                  background: "rgba(34, 211, 238, 0.12)",
                  border: "1px solid rgba(34, 211, 238, 0.45)",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    color: "#22d3ee",
                    fontWeight: "bold",
                  }}
                >
                  <span>TARGET: {hudSummary.selectedTrack.id}</span>
                  <span
                    style={{ cursor: "pointer", padding: "0 4px" }}
                    onClick={() => {
                      selectedIdRef.current = null;
                    }}
                  >
                    ✕
                  </span>
                </div>
                <div>
                  STATUS:{" "}
                  <span
                    style={{
                      color: hudSummary.selectedTrack.isStale
                        ? "#f87171"
                        : "#4ade80",
                    }}
                  >
                    {hudSummary.selectedTrack.isStale
                      ? "STALE COMMS"
                      : "ACTIVE"}
                  </span>
                </div>
                <div>
                  POS: {hudSummary.selectedTrack.lat.toFixed(4)},{" "}
                  {hudSummary.selectedTrack.lon.toFixed(4)}
                </div>
                <div>ALT: {hudSummary.selectedTrack.alt}m</div>
                <div>
                  HDG:{" "}
                  {String(hudSummary.selectedTrack.heading).padStart(3, "0")}°
                </div>
              </div>
            ) : (
              <div
                style={{
                  marginTop: 6,
                  fontSize: 11,
                  fontStyle: "italic",
                }}
              >
                Click any drone to inspect its geographical information
              </div>
            )}

            <button
              onClick={handleToggleDegraded}
              style={{
                marginTop: 6,
                width: "100%",
                padding: "5px",
                background: simulateDegraded ? "#dc2626" : "#2563eb",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                fontFamily: "monospace",
                fontWeight: "bold",
                cursor: "pointer",
              }}
            >
              {simulateDegraded
                ? "RESTORE ALL COMMS"
                : "SIMULATE 15% PACKET LOSS"}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default Drones;
