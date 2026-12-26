import { OrbitViews } from '../shared/OrbitViews';
import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { build3DPolylinePath, project3D, type Vec3 } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  buildConeGenerators,
  buildCylinderRibs,
  degree,
  dialAngle,
  fromCylindrical,
  fromSpherical,
  sampleAzimuthArc,
  sampleHorizontalCircle,
  sampleMeridianArc,
  sampleZenithArc,
  type CoordViewMode,
} from './math';

// Use the same fixed scale across all three projections and all slider states.
const maxRadius = 4.2;
const legLimit = (other: number) =>
  Math.floor(100 * Math.sqrt(Math.max(0, maxRadius ** 2 - other ** 2)) + 1e-8) / 100;
const axis = 'var(--math-axis-label)';
const radial = 'var(--math-area)';
const height = 'var(--math-tangent)';
const radius = 'var(--math-curve)';
const turn = 'var(--math-parameter)';
const zero = { x: 0, y: 0, z: 0 };
const fmt = (v: number) => Number(v.toFixed(3));
const defaults = fromSpherical(3, 45 * degree, 60 * degree);
const presets = [
  ['North · 0', 0],
  ['Equator · π/2', 90],
  ['South · π', 180],
] as const;
const modes = ['both', 'cylindrical', 'spherical'] as const;

export function CylindricalSphericalCoordsViz() {
  const [mode, setMode] = useState<CoordViewMode>('both');
  const [p, setP] = useState(defaults);
  const orbit = useOrbitCamera({ yaw: -1.05, pitch: 0.4 });
  const { yaw, pitch, orbitHandlers } = orbit;
  const dragging = useRef<'theta' | 'phi' | null>(null);
  const { x, y, z, r, rho, theta, phi } = p;
  const cyl = mode !== 'spherical',
    sph = mode !== 'cylindrical';
  const foot = { x, y, z: 0 };
  const camera = {
    cx: 110,
    cy: 132,
    yaw,
    pitch,
    distance: Infinity,
    scale: 98 / maxRadius,
  };
  const point = project3D(p, camera);
  const path = (pts: Vec3[]) => build3DPolylinePath(pts, camera);
  const thetaDeg = Math.round(theta / degree);
  const phiDeg = fmt(phi / degree);
  const thetaRay = fromCylindrical(3.4, theta, 0);
  const scale = 44 / maxRadius;
  const setTheta = (d: number) =>
    setP({ ...p, theta: d * degree, x: r * Math.cos(d * degree), y: r * Math.sin(d * degree) });
  const setPhi = (d: number) => setP(fromSpherical(rho, theta, d * degree));
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragging.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * 144) / rect.width;
    const py = ((e.clientY - rect.top) * 266) / rect.height;
    if (dragging.current === 'theta') setTheta(dialAngle(px - 72, 74 - py));
    else setPhi(Math.round(Math.atan2(Math.max(0, px - 43), 201 - py) / degree));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            {modes.map((m) => (
              <button
                key={m}
                className={`btn btn-sm ${mode === m ? 'is-selected' : ''}`}
                style={{ textTransform: 'capitalize' }}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            className="btn btn-sm"
            onClick={() => {
              setP(defaults);
              orbit.resetView();
              setMode('both');
            }}
          >
            Reset
          </button>
        </div>
        <div>
          Will turning θ move the point at a pole? Drag the top dial to turn, the lower one to tilt,
          or the scene to orbit.
        </div>
        <OrbitViews camera={orbit} />
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 364 266"
            style={{ aspectRatio: '364 / 266' }}
            fill={axis}
            fontSize={13}
          >
            <svg
              width={220}
              height={266}
              style={{ cursor: 'grab' }}
              role="img"
              aria-label="Orbit the point, its cylinder and its sphere"
              {...orbitHandlers}
            >
              <rect width={220} height={266} fill="transparent" />
              <path d="M110 12V252" stroke={axis} strokeDasharray="3 3" />
              <text x={118} y={16}>
                z
              </text>
              {sph && rho > 0 && (
                <g fill="none" stroke={radius}>
                  <circle cx={110} cy={132} r={rho * camera.scale} opacity=".35" />
                  <path d={path(sampleHorizontalCircle(rho, 0))} opacity=".4" />
                  <path d={path(sampleMeridianArc(rho, theta))} stroke={turn} strokeWidth={1.8} />
                  {buildConeGenerators(rho, phi).map((line, i) => (
                    <path key={i} d={path(line)} opacity=".5" strokeDasharray="3 4" />
                  ))}
                  <path
                    d={path(sampleZenithArc(phi, theta, Math.min(0.85, rho)))}
                    strokeWidth={2}
                  />
                </g>
              )}
              {cyl && (
                <g fill="none" stroke={radial}>
                  {[0, z].map((h, i) => (
                    <path key={i} d={path(sampleHorizontalCircle(r, h))} strokeWidth={1.5} />
                  ))}
                  {buildCylinderRibs(r, z).map((line, i) => (
                    <path key={i} d={path(line)} strokeDasharray="4 3" />
                  ))}
                  <path d={path([zero, foot])} strokeWidth={3} />
                  <path d={path([foot, p])} stroke={height} strokeWidth={3} />
                </g>
              )}
              <path
                d={path([zero, thetaRay])}
                stroke={turn}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <path d={path(sampleAzimuthArc(theta))} fill="none" stroke={turn} />
              {sph && <path d={path([zero, p])} stroke={radius} strokeWidth={2.5} />}
              <circle cx={110} cy={132} r={3} fill={axis} />
              <circle
                cx={point.x}
                cy={point.y}
                r={6}
                fill={radius}
                stroke="var(--math-canvas-bg)"
                strokeWidth={2}
              />
            </svg>
            <svg
              x={220}
              width={144}
              height={266}
              style={{ cursor: 'crosshair' }}
              role="img"
              aria-label="Top view of azimuth, and radius tilted from the positive z axis."
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = e.currentTarget.getBoundingClientRect();
                dragging.current = (e.clientY - rect.top) / rect.height < 0.5 ? 'theta' : 'phi';
                move(e);
              }}
              onPointerMove={move}
              onLostPointerCapture={() => (dragging.current = null)}
            >
              <rect width={144} height={266} fill="transparent" />
              <text x={72} y={16} fill={turn} textAnchor="middle">
                Top · θ = {thetaDeg}°
              </text>
              <path d="M20 74H124 M72 24V124" stroke={axis} />
              <text x={127} y={78}>
                x
              </text>
              <text x={80} y={31}>
                y
              </text>
              <circle cx={72} cy={74} r={46} fill="none" stroke={axis} opacity=".5" />
              <path
                d={`M72 74l${46 * Math.cos(theta)} ${-46 * Math.sin(theta)}`}
                stroke={turn}
                strokeWidth={3}
              />
              <circle
                cx={72}
                cy={74}
                r={r * scale}
                fill="none"
                stroke={radial}
                strokeDasharray="3 3"
              />
              <circle cx={72 + x * scale} cy={74 - y * scale} r={5} fill={radius} />
              <text x={72} y={142} textAnchor="middle">
                Tilt · φ ≈ {phiDeg}°
              </text>
              <path d="M43 152V250 M43 155A46 46 0 0 1 43 247" stroke={axis} fill="none" />
              <text x={29} y={162}>
                z
              </text>
              <path d={`M43 201h${r * scale}`} stroke={radial} strokeWidth={3} />
              <path d={`M${43 + r * scale} 201v${-z * scale}`} stroke={height} strokeWidth={3} />
              <path d={`M43 201l${r * scale} ${-z * scale}`} stroke={radius} strokeWidth={2} />
              <circle cx={43 + r * scale} cy={201 - z * scale} r={5} fill={radius} />
            </svg>
          </svg>
        </div>
        <div className="preset-pills">
          {presets.map(([title, d]) => (
            <button
              key={d}
              className={`btn btn-sm ${phi === d * degree && rho > 0 ? 'is-selected' : ''}`}
              onClick={() => setP(fromSpherical(rho || 3, theta, d * degree))}
            >
              {title}
            </button>
          ))}
        </div>
        <div>
          P ≈ ({fmt(x)}, {fmt(y)}, {fmt(z)})
        </div>
        <label style={{ color: turn }}>
          Azimuth θ = {thetaDeg}°
          <input
            type="range"
            className="range-slider"
            min={0}
            max={359}
            value={thetaDeg}
            onChange={(e) => setTheta(+e.target.value)}
          />
        </label>
        <div className="viz-controls-row">
          {sph && (
            <>
              <label>
                Radius ρ ≈ {fmt(rho)}
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={maxRadius}
                  step=".01"
                  value={rho}
                  onChange={(e) => setP(fromSpherical(+e.target.value, theta, phi))}
                />
              </label>
              <label>
                Tilt φ ≈ {phiDeg}°
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={180}
                  value={Math.round(phiDeg)}
                  onChange={(e) => setPhi(+e.target.value)}
                />
              </label>
            </>
          )}
          {cyl && (
            <>
              <label style={{ color: radial }}>
                Floor r ≈ {fmt(r)} {legLimit(z) === 0 && ' · Move z closer to zero to change r.'}
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={legLimit(z)}
                  disabled={legLimit(z) === 0}
                  step=".01"
                  value={r}
                  onChange={(e) => setP(fromCylindrical(+e.target.value, theta, z))}
                />
              </label>
              <label style={{ color: height }}>
                Height z ≈ {fmt(z)} {legLimit(r) === 0 && ' · Reduce r to change z.'}
                <input
                  type="range"
                  className="range-slider"
                  min={-legLimit(r)}
                  max={legLimit(r)}
                  disabled={legLimit(r) === 0}
                  step=".01"
                  value={z}
                  onChange={(e) => setP(fromCylindrical(r, theta, +e.target.value))}
                />
              </label>
            </>
          )}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">One point, two descriptions</h2>
        <div>
          The top view looks down the z-axis. The lower view turns with θ to show the radius, its
          horizontal reach r and its height z.
        </div>
        <div className="math-readout-box">
          <div>Cylindrical (r, θ, z)</div>
          <div>
            ≈ ({fmt(r)}, {thetaDeg}°, {fmt(z)})
          </div>
          <div>Spherical (ρ, θ, φ)</div>
          <div>
            ≈ ({fmt(rho)}, {thetaDeg}°, {phiDeg}°)
          </div>
        </div>
        <div className="insight-callout">
          {rho === 0
            ? 'At the origin both angles are arbitrary. Changing either angle leaves the point fixed.'
            : r === 0
              ? `At the ${z > 0 ? 'north' : 'south'} pole, r = 0. Every θ gives this same location. Compare θ = 0°, 90° and 180°. The ray turns but the point stays fixed.`
              : z === 0
                ? 'At the equator the whole radius lies in the floor. Turn θ and watch the point travel around the circle.'
                : 'Hold ρ and θ still. As φ approaches a pole, what happens to the circle in the top view?'}
        </div>
        <MathTex tex="r=\rho\sin\phi,\quad z=\rho\cos\phi" />
        <div>
          Start at φ = 60°. Keep r fixed and vary z to trace a cylinder edge. Keep φ fixed and vary
          ρ to follow a ray on a cone.
        </div>
      </aside>
    </div>
  );
}
export default CylindricalSphericalCoordsViz;
