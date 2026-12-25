import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { build3DPolylinePath, project3D } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  QUADRIC_PRESETS,
  buildQuadricSceneQuads,
  evaluateQuadricTrace,
  getQuadricPreset,
  type QuadricId,
  type SliceAxis,
} from './math';

const axis = 'var(--math-axis-label)';
const mesh = 'var(--math-curve)';
const cut = 'var(--math-tangent)';
const dot = 'var(--math-parameter)';
const label = (id: QuadricId) =>
  ({
    ellipsoid: 'Ellipsoid',
    'elliptic-cone': 'Cone',
    'elliptic-paraboloid': 'Bowl',
    'hyperbolic-paraboloid': 'Saddle',
    'hyperboloid-one': 'One sheet',
    'hyperboloid-two': 'Two sheets',
  })[id];

export function QuadricSurfacesViz() {
  const [id, setId] = useState<QuadricId>('elliptic-cone');
  const [direction, setDirection] = useState<SliceAxis>('z');
  const [level, setLevel] = useState(1);
  const [a, setA] = useState(1.2);
  const [probe, setProbe] = useState(0);
  const drag = useRef(false);
  const meta = getQuadricPreset(id);
  const horizontal = direction === 'z';
  const limit = horizontal ? 2 : Math.floor(Math.min(2, a * 1.5) * 20 + 1e-8) / 20;
  const h = clamp(level, -limit, limit);
  const { yaw, pitch, orbitHandlers, resetView } = useOrbitCamera({ yaw: 0.7, pitch: 0.35 });
  const camera = useMemo(
    () => ({ cx: 103, cy: 112, yaw, pitch, distance: Infinity, scale: 22 }),
    [yaw, pitch],
  );
  const quads = useMemo(
    () => buildQuadricSceneQuads(id, a, direction, h, camera),
    [id, a, direction, h, camera],
  );
  const trace = evaluateQuadricTrace(id, a, direction, h);
  const points = trace.pointMarker2D ? [trace.pointMarker2D] : trace.branches2D.flat();
  const linked = trace.pointMarker3D ? [trace.pointMarker3D] : trace.branches3D.flat();
  const idx = Math.min(probe, points.length - 1);
  const p = points[idx];
  const q = p && project3D(linked[idx], camera);
  const X = (u: number) => 307 + u * 22;
  const Y = (v: number) => 112 - v * 22;
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current || !points.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = 205 + ((e.clientX - rect.left) * 205) / rect.width;
    const y = ((e.clientY - rect.top) * 224) / rect.height;
    const distance = (i: number) => Math.hypot(X(points[i].x) - x, Y(points[i].y) - y);
    setProbe(points.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {QUADRIC_PRESETS.map((m) => (
            <button
              key={m.id}
              className={`btn btn-sm ${id === m.id ? 'is-selected' : ''}`}
              aria-pressed={id === m.id}
              onClick={() => {
                setId(m.id);
                setProbe(0);
              }}
            >
              {label(m.id)}
            </button>
          ))}
        </div>
        <div className="viz-toolbar">
          <div className="preset-pills">
            {(['z', 'x'] as const).map((d) => (
              <button
                key={d}
                className={`btn btn-sm ${direction === d ? 'is-selected' : ''}`}
                aria-pressed={direction === d}
                onClick={() => {
                  setDirection(d);
                  setProbe(0);
                }}
              >
                {d === 'z' ? 'Horizontal' : 'Vertical'}
              </button>
            ))}
          </div>
          <button className="btn btn-sm" onClick={resetView}>
            Reset view
          </button>
        </div>
        <div>
          What will remain at {direction} = 0? Drag the surface to orbit or the flat trace to follow
          one point.
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 410 224"
            className="viz-svg"
            style={{ aspectRatio: '410 / 224' }}
            fontSize={14}
            fill={axis}
          >
            <svg
              width={205}
              height={224}
              overflow="hidden"
              role="img"
              aria-label="Rotating quadric and cutting plane"
              style={{ cursor: 'grab' }}
              {...orbitHandlers}
            >
              {quads.map((q, i) => (
                <polygon
                  key={i}
                  points={q.svgPoints}
                  fill={q.role === 'plane' ? cut : mesh}
                  fillOpacity={q.role === 'plane' ? 0.12 : 0.12 + 0.29 * q.shade}
                  stroke={q.role === 'plane' ? cut : mesh}
                  strokeOpacity=".23"
                  strokeWidth=".55"
                />
              ))}
              {trace.branches3D.map((b, i) => (
                <path
                  key={i}
                  d={build3DPolylinePath(b, camera)}
                  fill="none"
                  stroke={cut}
                  strokeWidth={2.5}
                />
              ))}
            </svg>
            <path d="M205 0V224" stroke="var(--math-grid-major)" />
            <path d="M216 112H398 M307 21V204" stroke={axis} />
            <text x={397} y={99}>
              {horizontal ? 'x' : 'y'}
            </text>
            <text x={314} y={20}>
              {horizontal ? 'y' : 'z'}
            </text>
            {trace.branches2D.map((b, i) => (
              <polyline
                key={i}
                points={b.map((pt) => `${X(pt.x)},${Y(pt.y)}`).join(' ')}
                fill="none"
                stroke={cut}
                strokeWidth={2.5}
              />
            ))}
            {p && q && (
              <>
                <line
                  x1={q.x}
                  y1={q.y}
                  x2={X(p.x)}
                  y2={Y(p.y)}
                  stroke={dot}
                  strokeDasharray="4 4"
                />
                {[q, { x: X(p.x), y: Y(p.y) }].map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={6}
                    fill={dot}
                    stroke="var(--math-canvas-bg)"
                    strokeWidth={2}
                  />
                ))}
              </>
            )}
            <svg
              x={205}
              width={205}
              height={224}
              style={{ cursor: 'crosshair' }}
              role="img"
              aria-label="Flat trace and corresponding probe"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = true;
                move(e);
              }}
              onPointerMove={move}
              onLostPointerCapture={() => (drag.current = false)}
            >
              <rect width={205} height={224} fill="transparent" />
            </svg>
          </svg>
        </div>
        <div className="readout-row">
          <strong>
            {direction} = {h}
          </strong>
          <span>{trace.label}</span>
        </div>
        <div className="preset-pills">
          {[-1, 0, 1].map((value) => (
            <button
              key={value}
              className={`btn btn-sm ${h === value ? 'is-selected' : ''}`}
              aria-pressed={h === value}
              onClick={() => setLevel(value)}
            >
              {direction} = {value}
            </button>
          ))}
        </div>
        <label>
          Slice {direction} = {h}
          <input
            type="range"
            className="range-slider"
            min={-limit}
            max={limit}
            step=".05"
            value={h}
            onChange={(e) => setLevel(+e.target.value)}
          />
        </label>
        <div className="viz-controls-row">
          <label>
            Width a = {a}
            <input
              type="range"
              className="range-slider"
              min=".8"
              max="2"
              step=".05"
              value={a}
              onChange={(e) => {
                setA(+e.target.value);
                setLevel(h);
              }}
            />
          </label>
          {points.length > 1 && (
            <label>
              Trace point
              <input
                type="range"
                className="range-slider"
                min={0}
                max={points.length - 1}
                value={idx}
                onChange={(e) => setProbe(+e.target.value)}
              />
            </label>
          )}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">{meta.label}</h2>
        <div className="math-readout-box">
          <MathTex tex={meta.equationTex} />
          <div>
            a = {a}, b = {meta.b}
            {id === 'ellipsoid' || id.startsWith('hyperboloid') ? `, c = ${meta.c}` : ''}
          </div>
        </div>
        <div>
          Look straight at the cutting plane on the right.{' '}
          {p && 'The two dots mark the same point.'} The mesh shows only part of the surface.
        </div>
        {p && (
          <div>
            Point (x, y, z) ≈ (
            {[linked[idx].x, linked[idx].y, linked[idx].z]
              .map((v) => Number(v.toFixed(2)))
              .join(', ')}
            )
          </div>
        )}
        <div className="insight-callout">
          {trace.kind === 'empty'
            ? 'No point satisfies both equations. Where does the plane first touch the surface?'
            : id === 'elliptic-cone' && horizontal && h === 0
              ? 'At z = 0 the two squares must add to zero. Only the origin remains. Switch to the vertical cut through the same point.'
              : id === 'elliptic-cone' && horizontal
                ? 'Compare opposite heights. The equation uses z², so does the sign affect the trace?'
                : horizontal
                  ? 'Try the saddle, cone and two sheets at height zero. Which gives two lines, one point or nothing?'
                  : 'Hold x fixed. What relation remains between y and z?'}
        </div>
      </aside>
    </div>
  );
}
export default QuadricSurfacesViz;
