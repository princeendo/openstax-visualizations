import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Slider, ink, curve, active, first, second, tangent } from '../shared/LinkedPlot';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  build3DPolylinePath,
  sortByDepth,
  project3D,
  dot3,
  type Vec3,
} from '../shared/projection3d';
import {
  buildCylindricalVoxelQuads,
  buildSphericalVoxelQuads,
  getSphericalIntervals,
  getCylindricalMetrics,
  getSphericalMetrics,
  sphericalToCartesian,
  cylindricalToCartesian,
  sampleArcPoints,
  sampleMeridianArc,
  sampleCircleXY,
} from './math';
const fmt = (x: number) => Number(x.toPrecision(4));
const half = Math.PI / 2;
export function TripleIntegralCylSphViz() {
  const [sphere, S] = useState(true),
    [r, R] = useState(2.2),
    [theta, T] = useState(0.15),
    [z, Z] = useState(0.5),
    [angle, A] = useState(half),
    [delta, D] = useState(0.55);
  const orbit = useOrbitCamera({ yaw: 1.2, pitch: 0.32 });
  const params = { rho: r, r, theta, phi: angle, z, delta };
  const iv = getSphericalIntervals(params);
  const phi = iv.phiMid;
  const m = sphere ? getSphericalMetrics(params) : getCylindricalMetrics(params);
  const camera = {
    cx: 160,
    cy: 110,
    scale: 98 / Math.max(2, r + delta, sphere ? 0 : Math.hypot(r + delta, z + delta)),
    yaw: orbit.yaw,
    pitch: orbit.pitch,
    distance: Infinity,
  };
  const mesh = sortByDepth(
    sphere ? buildSphericalVoxelQuads(params, camera) : buildCylindricalVoxelQuads(params, camera),
  );
  const convert = sphere ? sphericalToCartesian : cylindricalToCartesian;
  const mid = sphere ? phi : z;
  const radial = sampleArcPoints((t) => convert(r + t * delta, theta, mid));
  const az = sampleArcPoints((t) => convert(r, theta + t * m.dtheta, mid));
  const third = sampleArcPoints((t) =>
    convert(r, theta, sphere ? iv.phi0 + t * m.dThird : z + t * delta),
  );
  const edges = [
    { pts: radial, color: first, label: sphere ? 'Δρ' : 'Δr', value: delta },
    { pts: third, color: second, label: sphere ? 'ρ Δφ' : 'Δz', value: m.arcPhiOrZ },
    { pts: az, color: tangent, label: sphere ? 'ρ sin φ Δθ' : 'r Δθ', value: m.arcTheta },
  ];
  const center = convert(r + delta / 2, theta + m.dtheta / 2, sphere ? phi : z + delta / 2);
  const marker = project3D(center, camera);
  // Align the magnified cell with the local spherical/cylindrical basis.
  const a = theta + m.dtheta / 2;
  const basis = [
    sphericalToCartesian(1, a, sphere ? phi : half),
    { x: -Math.sin(a), y: Math.cos(a), z: 0 },
    sphere ? sphericalToCartesian(1, a, phi - half) : { x: 0, y: 0, z: 1 },
  ];
  function local(p: Vec3) {
    const v = { x: p.x - center.x, y: p.y - center.y, z: p.z - center.z };
    return { x: dot3(v, basis[0]), y: dot3(v, basis[1]), z: dot3(v, basis[2]) };
  }
  const zoom = { cx: 84, cy: 331, yaw: 0.55, pitch: 0.42, scale: 64, distance: Infinity };
  const height = sphere ? r * Math.cos(phi) : z;
  const radius = sphere ? r * Math.sin(phi) : r;
  const grid = sphere
    ? Array.from({ length: 6 }, (_, i) => sampleMeridianArc(r, theta + (i * Math.PI) / 3))
    : [sampleCircleXY(r, 0), sampleCircleXY(r, z + delta)];
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {['Spherical', 'Cylindrical'].map((name, i) => (
            <button
              key={name}
              aria-pressed={sphere === (i === 0)}
              className={'btn btn-sm ' + (sphere === (i === 0) ? 'is-selected' : '')}
              onClick={() => S(i === 0)}
            >
              {name}
            </button>
          ))}
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
        </div>
        <p>
          {sphere
            ? 'Which edge shrinks as the cell reaches a pole?'
            : 'Double the radius. Which length doubles?'}
        </p>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 320 448"
            style={{
              aspectRatio: '320 / 448',
              maxWidth: 490,
              margin: 'auto',
              cursor: 'grab',
              touchAction: 'none',
            }}
            {...orbit.orbitHandlers}
            role="img"
            aria-label="Rotate the cell. Its enlarged view below shows three lengths beside matching rulers."
            fill={ink}
            fontSize={12}
          >
            {grid.map((pts, i) => (
              <path
                key={i}
                d={build3DPolylinePath(pts, camera)}
                fill="none"
                stroke={ink}
                opacity=".44"
              />
            ))}
            <path
              d={build3DPolylinePath(
                [
                  { x: 0, y: 0, z: -r },
                  { x: 0, y: 0, z: r },
                ],
                camera,
              )}
              stroke={ink}
              strokeDasharray="3 3"
            />
            <path
              d={build3DPolylinePath(sampleCircleXY(radius, height), camera)}
              stroke={tangent}
              fill="none"
              strokeWidth={1.6}
            />
            <path
              d={build3DPolylinePath([{ x: 0, y: 0, z: height }, az[0]], camera)}
              stroke={active}
              strokeWidth={2}
            />
            {mesh.map((q, i) => (
              <polygon
                key={i}
                points={q.svgPoints}
                stroke={curve}
                strokeWidth={0.6}
                fill={curve}
                fillOpacity={q.shade * 0.7}
              />
            ))}
            {edges.map((e) => (
              <path
                key={e.label}
                d={build3DPolylinePath(e.pts, camera)}
                stroke={e.color}
                strokeWidth={2.5}
                fill="none"
              />
            ))}
            <path d={`M${marker.x} ${marker.y}L84 226`} stroke={ink} strokeDasharray="3 4" />
            <circle cx={marker.x} cy={marker.y} r={3} fill={active} />
            <path d="M6 221H314" stroke={ink} opacity=".35" />
            <text x={10} y={240}>
              Enlarged cell
            </text>
            <text x={167} y={240}>
              Edge estimates
            </text>
            {mesh.map((q, i) => (
              <polygon
                key={i}
                points={q.points
                  .map((p) => {
                    const s = project3D(local(p), zoom);
                    return s.x + ',' + s.y;
                  })
                  .join(' ')}
                stroke={curve}
                strokeWidth={0.6}
                fill={curve}
                fillOpacity=".19"
              />
            ))}
            {edges.map((e, i) => (
              <g key={e.label}>
                <path
                  d={build3DPolylinePath(e.pts.map(local), zoom)}
                  stroke={e.color}
                  strokeWidth={3}
                  fill="none"
                  strokeDasharray={['', '5 2', ''][i] || undefined}
                />
                <text x={167} y={264 + i * 40} fill={e.color}>
                  {e.label} ≈ {fmt(e.value)}
                </text>
                <path
                  d={`M167 ${274 + 40 * i}h${64 * e.value}`}
                  stroke={e.color}
                  strokeWidth={4}
                  strokeDasharray={i === 1 ? '5 2' : undefined}
                />
              </g>
            ))}
            <text x={10} y={421}>
              Edge product ≈ {fmt(m.approxVolume)}
            </text>
            <text x={10} y={440}>
              Integrated volume ≈ {fmt(m.exactVolume)}
            </text>
          </svg>
        </div>
        <div className="preset-pills">
          {sphere ? (
            <>
              <button className="btn btn-sm" onClick={() => A(half)}>
                Equator
              </button>
              <button className="btn btn-sm" onClick={() => A(0)}>
                North cap
              </button>
              <button className="btn btn-sm" onClick={() => A(Math.PI)}>
                South cap
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-sm" onClick={() => R(1)}>
                r = 1
              </button>
              <button className="btn btn-sm" onClick={() => R(2)}>
                r = 2
              </button>
            </>
          )}
        </div>
        {sphere ? (
          <Slider
            label="Midpoint φ (rad)"
            min={iv.dphi / 2}
            max={Math.PI - iv.dphi / 2}
            value={phi}
            change={A}
          />
        ) : (
          <Slider label="Base z" min={0} max={2} value={z} change={Z} />
        )}
        <Slider
          label={sphere ? 'Inner radius ρ' : 'Inner radius r'}
          min={0.3}
          max={3.2}
          value={r}
          change={R}
        />
        <Slider label="Azimuth θ (rad)" min={0} max={2 * Math.PI} value={theta} change={T} />
        <Slider label="Radial thickness" min={0.15} max={0.75} value={delta} change={D} />
      </div>
      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">How far does one turn carry you?</h2>
        <p>
          Drag to orbit. The inset keeps the same scale and turns with the cell. Multiply the three
          lengths as if the cell were a small box.
        </p>
        <div>
          Δθ ≈ {fmt(m.dtheta)} rad {sphere ? '· Δφ ≈ ' + fmt(m.dThird) + ' rad' : ''}
        </div>
        <div>Distance to the axis ≈ {fmt(radius)}</div>
        <p>
          {sphere
            ? 'The horizontal circle has radius ρ sin φ. At the pole itself it collapses. A cap still has width because its middle lies away from the pole.'
            : 'Each horizontal circle has radius r. Moving up changes none of the three lengths.'}
        </p>
        <MathTex
          tex={
            sphere
              ? 'dV=\\rho^2\\sin\\phi\\,d\\rho\\,d\\phi\\,d\\theta'
              : 'dV=r\\,dr\\,d\\theta\\,dz'
          }
        />
        <p>
          Jacobian factor ≈ {fmt(m.jacobian)}. We use the inner radius{' '}
          {sphere ? 'and the middle angle φ ' : ''}for the estimate. Reduce thickness to shrink all
          three increments. How close does the product get?
        </p>
      </aside>
    </div>
  );
}
export default TripleIntegralCylSphViz;
