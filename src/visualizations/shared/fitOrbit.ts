import { project3D, type Vec3 } from './projection3d';

/** Orthographic framing with room for markers on every side. */
export function fitOrbit(
  points: Vec3[],
  yaw: number,
  pitch: number,
  width: number,
  height: number,
) {
  const camera = { yaw, pitch, cx: 0, cy: 0, scale: 1, distance: Infinity };
  const projected = points.map((p) => project3D(p, camera));
  const xs = projected.map((p) => p.x),
    ys = projected.map((p) => p.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const scale = Math.min(
    (width - 48) / Math.max(0.5, right - left),
    (height - 48) / Math.max(0.5, bottom - top),
  );
  return {
    ...camera,
    scale,
    cx: (width - scale * (left + right)) / 2,
    cy: (height - scale * (top + bottom)) / 2,
  };
}
