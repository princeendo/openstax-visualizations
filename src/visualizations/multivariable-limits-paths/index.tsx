import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { project3D, build3DPolylinePath } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { clamp } from '../shared/plot';
import {
  LIMIT_PRESETS,
  getLimitPreset,
  computePathLimit,
  diskBound,
  evaluateLimitSurface,
  onCircle,
  paramFromDiskCoords,
  sampleLimitPolarMesh,
  type ApproachPathType,
} from './math';

const axis = 'var(--math-axis-label)',
  curve = 'var(--math-curve)',
  active = 'var(--math-parameter)',
  reference = 'var(--math-secant)',
  area = 'var(--math-area)';
const fmt = (n: number) => Number(n.toPrecision(4));
const X = (x: number) => 293 + 75 * x,
  Y = (y: number) => 94 - 75 * y;

export function MultivariableLimitsPathsViz() {
  const [meta, setMeta] = useState(getLimitPreset('x2y-over-x4y2'));
  const [path, setPath] = useState<ApproachPathType>('ray');
  const [k, setK] = useState(1);
  const [r, setR] = useState(0.65);
  const [eps, setEps] = useState(0.9);
  const { yaw, pitch, orbitHandlers, resetView } = useOrbitCamera({ yaw: -1, pitch: 0.56 });
  const camera = { cx: 99, cy: 94, scale: 62, yaw, pitch, distance: Infinity };
  const { id } = meta;
  const proof = id === 'true-zero';
  const drag = useRef(false);
  const mesh = useMemo(() => sampleLimitPolarMesh(id, camera, 0.015, 1), [yaw, pitch, id]);
  function sample(d: number) {
    const point = onCircle(path, k, d);
    return { ...point, z: evaluateLimitSurface(id, point.x, point.y) };
  }
  const pt = sample(r);
  const limit = computePathLimit(id, path, k);
  const { bound, inside } = diskBound(r, eps);
  const lift = (p: typeof pt) => ({ ...p, z: p.z * meta.zVisualScale });
  const branches = [-1, 1].map((s) =>
    Array.from({ length: 121 }, (_, i) => sample(s * (0.001 + (0.999 * i) / 120))),
  );
  const p3 = project3D(lift(pt), camera);
  const D = (d: number) => 22 + 340 * d;
  const H = (height: number) => 251 - height * (proof ? 34 : 86);
  const profile = Array.from(
    { length: 161 },
    (_, i) => `${D(i / 160)},${H(i === 0 ? limit : sample(i / 160).z)}`,
  ).join(' ');
  function move(e: React.PointerEvent<SVGRectElement>, disk: boolean) {
    if (!drag.current) return;
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const u = ((e.clientX - rect.left) * 390) / rect.width;
    const v = ((e.clientY - rect.top) * 320) / rect.height;
    if (disk) setK(clamp(paramFromDiskCoords(path, (u - 293) / 75, (94 - v) / 75), -2.5, 2.5));
    else setR(clamp(Math.round(((u - 22) * 100) / 340) / 100, 0.01, 1));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {LIMIT_PRESETS.map((m) => (
            <button
              key={m.id}
              className={`btn btn-sm ${m === meta ? 'is-selected' : ''}`}
              aria-pressed={m === meta}
              onClick={() => {
                setMeta(m);
                setPath('ray');
                setK(1);
                setR(0.65);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div>
          {proof
            ? 'Can shrinking one disk cover every approach at once?'
            : id === 'x2y-over-x4y2'
              ? 'Every line leads to zero. Will a parabola do the same?'
              : 'Will changing the slope change the limiting height?'}
        </div>
        <div className="viz-toolbar">
          <div className="preset-pills">
            {(['ray', 'parabola'] as const).map((type) => (
              <button
                key={type}
                className={`btn btn-sm ${path === type ? 'is-selected' : ''}`}
                aria-pressed={path === type}
                onClick={() => setPath(type)}
              >
                {type === 'ray' ? 'Line y = kx' : 'Parabola y = kx²'}
              </button>
            ))}
          </div>
          <button className="btn btn-sm" onClick={resetView}>
            Reset view
          </button>
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 390 320"
            className="viz-svg"
            style={{ aspectRatio: '390 / 320' }}
            fill={axis}
            fontSize={13}
          >
            <svg
              width={196}
              height={182}
              role="img"
              aria-label="Lifted path over the punctured disk"
              {...orbitHandlers}
              style={{ cursor: 'grab' }}
            >
              <rect width={196} height={182} fill="transparent" />
              {mesh.map((q, i) => (
                <polygon
                  key={i}
                  points={q.svgPoints}
                  fill={curve}
                  fillOpacity={0.1 + 0.32 * q.shade}
                  stroke={curve}
                  strokeOpacity=".2"
                  strokeWidth=".45"
                />
              ))}
              {branches.map((b, i) => (
                <path
                  key={i}
                  d={build3DPolylinePath(b.map(lift), camera)}
                  stroke={active}
                  strokeWidth={2.3}
                  fill="none"
                />
              ))}
              <circle cx={p3.x} cy={p3.y} r={4} fill={active} stroke="var(--math-canvas-bg)" />
            </svg>
            <circle cx={293} cy={94} r={75} fill="none" stroke={axis} />
            <circle cx={293} cy={94} r={r * 75} fill={area} fillOpacity=".2" stroke={area} />
            <path d="M213 94H374 M293 12V176" stroke={axis} opacity=".65" />
            <text x={374} y={88}>
              x
            </text>
            <text x={301} y={14}>
              y
            </text>
            {branches.map((b, i) => (
              <polyline
                key={i}
                points={b.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')}
                stroke={active}
                fill="none"
                strokeWidth={2.2}
              />
            ))}
            <circle cx={293} cy={94} r={3} fill="var(--math-canvas-bg)" stroke={axis} />
            <circle cx={X(pt.x)} cy={Y(pt.y)} r={4} fill={active} />
            <text x={18} y={194}>
              Height on the marked branch
            </text>
            <text x={368} y={194} textAnchor="end" fill={active}>
              f ≈ {fmt(pt.z)}
            </text>
            <path d="M22 205V299 M22 251H362" stroke={axis} />
            <text x={6} y={255}>
              0
            </text>
            <polyline points={profile} stroke={active} strokeWidth={2} fill="none" />
            <circle
              cx={22}
              cy={H(limit)}
              r={3.5}
              fill="var(--math-canvas-bg)"
              stroke={active}
              strokeWidth={2}
            />
            <path d={`M${D(r)} 203V299`} stroke={area} strokeDasharray="3 2" />
            <circle cx={D(r)} cy={H(pt.z)} r={4} fill={active} />
            <text x={22} y={315}>
              0
            </text>
            <text x={191} y={315} textAnchor="middle">
              Distance r
            </text>
            <text x={362} y={315}>
              1
            </text>
            {[true, false].map((disk) => (
              <rect
                key={String(disk)}
                x={disk ? 204 : 0}
                y={disk ? 0 : 200}
                width={disk ? 185 : 390}
                height={disk ? 180 : 120}
                fill="transparent"
                style={{ cursor: 'crosshair' }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = true;
                  move(e, disk);
                }}
                onPointerMove={(e) => move(e, disk)}
                onLostPointerCapture={() => (drag.current = false)}
              />
            ))}
          </svg>
        </div>
        <div>Drag the disk to steer. Drag the graph left to approach zero.</div>
        {proof && (
          <div>
            <div className="readout-row">
              <span style={{ color: area }}>Disk bound 3r = {fmt(bound)}</span>
              <span style={{ color: reference }}>ε = {eps}</span>
            </div>
            <svg
              viewBox="0 0 320 18"
              style={{ display: 'block', width: '100%' }}
              aria-label="Disk bound bar and tolerance mark"
            >
              <rect x={6} y={5} height={9} width={100 * bound} fill={area} />
              <line
                x1={6 + 100 * eps}
                x2={6 + 100 * eps}
                y1={0}
                y2={18}
                stroke={reference}
                strokeWidth={3}
              />
            </svg>
          </div>
        )}
        <div className="viz-controls-row">
          <label>
            Radius r = {r}
            <input
              type="range"
              className="range-slider"
              min=".01"
              max="1"
              step=".01"
              value={r}
              onChange={(e) => setR(+e.target.value)}
            />
          </label>
          <label>
            Path k = {k}
            <input
              type="range"
              className="range-slider"
              min="-2.5"
              max="2.5"
              step=".05"
              value={k}
              onChange={(e) => setK(+e.target.value)}
            />
          </label>
          {proof && (
            <label>
              Tolerance ε = {eps}
              <input
                type="range"
                className="range-slider"
                min=".06"
                max="2"
                step=".01"
                value={eps}
                onChange={(e) => setEps(+e.target.value)}
              />
            </label>
          )}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">
          {proof ? 'From paths to a disk' : 'One counterexample is enough'}
        </h2>
        <MathTex tex={meta.formulaTex} />
        <div>
          The open circle marks the limiting height along this path, not a value at the origin.
        </div>
        <div className="math-readout-box">
          <div>Along y = 0 → 0</div>
          <div>
            Along {path === 'ray' ? 'y = kx' : 'y = kx²'} → {fmt(limit)}
          </div>
        </div>
        {proof ? (
          <>
            <div>
              At every nonzero point within distance r, the fraction x²/(x² + y²) is at most one.
            </div>
            <MathTex tex="\left|\frac{3x^2 y}{x^2+y^2}\right|\le 3|y|\le3r" />
            <div className="insight-callout">
              {inside
                ? 'The whole punctured disk fits the tolerance. For any ε > 0 we can take r = ε/4, so the limit is zero.'
                : 'Shrink the disk until its entire bar falls short of ε. A point alone cannot certify all directions.'}
            </div>
          </>
        ) : (
          <div className="insight-callout">
            {limit !== 0
              ? 'The two heights disagree. A single limit is impossible.'
              : id === 'x2y-over-x4y2'
                ? 'Try y = x². The denominator and numerator then both have a factor x⁴.'
                : 'Try a line with k = 1. Matching heights on a few paths cannot settle the question.'}
          </div>
        )}
      </aside>
    </div>
  );
}
export default MultivariableLimitsPathsViz;
