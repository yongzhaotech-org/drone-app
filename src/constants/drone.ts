import type { RgbaColor } from "../types";

export const ICON_MAPPING = {
  airplane: {
    x: 0,
    y: 0,
    width: 64,
    height: 64,
    anchorX: 32,
    anchorY: 32,
    mask: true,
  },
};

export const GEOFENCE_FILL: RgbaColor = [59, 130, 246, 30];

export const GEOFENCE_LINE: RgbaColor = [59, 130, 246, 200];

export const DRONE_ACTIVE: RgbaColor = [239, 68, 68, 255];

export const DRONE_STALE: RgbaColor = [148, 163, 184, 200];

export const BOUNDS = {
  minLon: -79.65,
  maxLon: -79.15,
  minLat: 43.55,
  maxLat: 43.85,
};

export const GEOFENCE_POLYGON = [
  [
    [BOUNDS.minLon, BOUNDS.minLat],
    [BOUNDS.maxLon, BOUNDS.minLat],
    [BOUNDS.maxLon, BOUNDS.maxLat],
    [BOUNDS.minLon, BOUNDS.maxLat],
  ],
];