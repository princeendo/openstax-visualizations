import { OrbitViews } from './OrbitViews';
import { useOrbitCamera } from './useOrbitCamera';
import { fitOrbit } from './fitOrbit';
import { build3DPolylinePath, project3D, sampleHeightSurface, sortByDepth } from './projection3d';
import { curve, active, paper } from './LinkedPlot';

export function SurfacePatch({
  fn,
  x,
  y,
  lines,
  radius = 1,
}: {
  fn: (x: number, y: number) => number;
  x: number;
  y: number;
  lines: { angle: number; color: string; dashed?: boolean }[];
  radius?: number;
}) {
  const orbit = useOrbitCamera({ yaw: -0.65, pitch: 0.53 });
  const samples = (angle: number) =>
    Array.from({ length: 81 }, (_, i) => {
      const s = (i / 40 - 1) * radius,
        u = x + s * Math.cos(angle),
        v = y + s * Math.sin(angle);
      return { x: u, y: v, z: fn(u, v) };
    });
  const grid = sampleHeightSurface(fn, [x - radius, x + radius], [y - radius, y + radius], 22, 22, {
    ...orbit,
    cx: 0,
    cy: 0,
    scale: 1,
    distance: Infinity,
  });
  const camera = fitOrbit(
    grid.flatMap((q) => q.points),
    orbit.yaw,
    orbit.pitch,
    320,
    205,
  );
  const p = project3D({ x, y, z: fn(x, y) }, camera);
  return (
    <div className="svg-stage-wrap">
      <svg
        viewBox="0 0 320 205"
        className="viz-svg"
        style={{
          aspectRatio: '320 / 205',
          maxWidth: 495,
          margin: 'auto',
          touchAction: 'none',
          cursor: 'grab',
        }}
        role="img"
        aria-label="Rotate the local surface and its highlighted cross sections"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            orbit.setYaw(orbit.yaw + (e.key === 'ArrowLeft' ? -0.1 : 0.1));
          }
          if (e.key === 'Home') orbit.resetView();
        }}
        {...orbit.orbitHandlers}
      >
        {sortByDepth(grid).map((q, i) => (
          <polygon
            key={i}
            points={q.points
              .map((v) => {
                const s = project3D(v, camera);
                return s.x + ',' + s.y;
              })
              .join(' ')}
            fill={curve}
            fillOpacity={0.15 + 0.45 * q.shade}
            stroke={curve}
            strokeWidth={0.45}
          />
        ))}
        {lines.map(({ angle, color, dashed }, i) => (
          <path
            key={i}
            d={build3DPolylinePath(samples(angle), camera)}
            fill="none"
            stroke={color}
            strokeWidth={3}
            strokeDasharray={dashed ? '5 3' : undefined}
          />
        ))}
        <circle cx={p.x} cy={p.y} r={4} fill={active} stroke={paper} />
      </svg>
      <OrbitViews camera={orbit} />
    </div>
  );
}
