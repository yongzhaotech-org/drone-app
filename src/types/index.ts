export type RouteProps = {
  path: string;
  component: React.ComponentType<{ isAuthenticated?: boolean }>;
  isProtected?: boolean;
  label?: string;
};

export type IDPMetadata = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
};

export type RgbaColor = [number, number, number, number];
export type TrackTuple = [string, number, number, number, number, number]; // [id, lon, lat, alt, isStale, heading]

export interface TelemetryPoint {
  id: string;
  lon: number;
  lat: number;
  alt: number;
  isStale: boolean;
  heading: number;
}

export interface HudSummary {
  connectionState: "CONNECTING" | "CONNECTED" | "DISCONNECTED";
  total: number;
  active: number;
  stale: number;
  leadTrack: TelemetryPoint | null;
  selectedTrack?: TelemetryPoint | null;
  lastFrameAgeMs: number;
}

export type Position3D = [number, number, number]; // [lon, lat, alt]

export interface DroneTrail {
  id: string;
  path: Position3D[];
  isStale: boolean;
}

export type HistoryMap = Map<string, Position3D[]>;
