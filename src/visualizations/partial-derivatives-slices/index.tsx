import { useMemo, useRef, useState, useEffect } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { build3DPolylinePath, project3D, sampleHeightSurface } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  PARTIAL_PRESETS,
  computeTangentSegment3D,
  evaluatePartialDerivatives,
  evaluatePartialSurface,
  getPartialPreset,
  rotatedSection,
  sampleXSliceCurve,
  sampleYSliceCurve,
} from './math';

const axis = 'var(--math-axis-label)',
  surface = 'var(--math-curve)',
  active = 'var(--math-parameter)',
  slice = 'var(--math-secant)',
  slope = 'var(--math-tangent)';
const labels = ['Paraboloid', 'Twisted ridge', 'Saddle'];
const X = (u: number) => 295 + 33 * u;
const Y = (z: number) => 117 - 33 * z;
const fmt = (n: number) => Number(n.toFixed(3));

export function PartialDerivativesSlicesViz() {
  const [meta, setMeta] = useState(getPartialPreset('saddle'));
  const [x, setX] = useState(1);
  const [y, setY] = useState(1);
  const [direction, setDirection] = useState<'x' | 'y'>('x');
  const [turn, setTurn] = useState(0);
  const [compare, setCompare] = useState(false);
  const drag = useRef(false);
  const { yaw, pitch, orbitHandlers, resetView } = useOrbitCamera({ yaw: 0.72, pitch: 0.44 });
  const camera = { yaw, pitch, cx: 100, cy: 119, scale: 27, distance: Infinity };
  const { id } = meta;
  const alongX = direction === 'x';
  const target = alongX ? 0 : 1;
  const turning = target !== turn;
  useEffect(() => {
    if (turn === target) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTurn(target);
      return;
    }
    const start = performance.now();
    let frame = 0;
    function tick(now: number) {
      const f = clamp((now - start) / 420, 0, 1);
      setTurn(f === 1 ? target : turn + (target - turn) * f * f * (3 - 2 * f));
      if (f < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  const mesh = useMemo(
    () =>
      sampleHeightSurface(
        (a, b) => evaluatePartialSurface(id, a, b),
        [-2.2, 2.2],
        [-2.2, 2.2],
        20,
        20,
        camera,
      ),
    [id, yaw, pitch],
  );
  const { z, fx, fy } = evaluatePartialDerivatives(id, x, y);
  const held = alongX ? `y = ${y}` : `x = ${x}`;
  const marker = project3D({ x, y, z }, camera);
  const xCut = sampleXSliceCurve(id, y, -2.2, 2.2);
  const yCut = sampleYSliceCurve(id, x, -2.2, 2.2);
  const section = turning ? rotatedSection(id, x, y, turn) : alongX ? xCut : yCut;
  const p = section[0],
    q = section[section.length - 1];
  const anchor = project3D({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: 2.3 }, camera);
  const tangents = computeTangentSegment3D(id, x, y, direction, 0.6).map((pt) => {
    const u = alongX ? x : y;
    const dv = clamp(pt[direction], -2.25, 2.25) - u;
    const gradient = alongX ? fx : fy;
    return { ...pt, [direction]: u + dv, z: z + gradient * dv };
  });
  function move(e: React.PointerEvent<SVGRectElement>) {
    if (!drag.current || turning) return;
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const u = (((e.clientX - rect.left) * 390) / rect.width - 295) / 33;
    (alongX ? setX : setY)(clamp(Math.round(u * 20) / 20, -2, 2));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {PARTIAL_PRESETS.map((m, i) => (
            <button
              key={m.id}
              className={`btn btn-sm ${m === meta ? 'is-selected' : ''}`}
              aria-pressed={m === meta}
              onClick={() => setMeta(m)}
            >
              {labels[i]}
            </button>
          ))}
        </div>
        <div>
          Will the slope keep its sign when the plane turns? Drag the side graph along the cut.
        </div>
        <div className="preset-pills">
          {(['x', 'y'] as const).map((axis) => (
            <button
              key={axis}
              className={`btn btn-sm ${direction === axis ? 'is-selected' : ''}`}
              aria-pressed={direction === axis}
              onClick={() => setDirection(axis)}
            >
              Vary {axis}
            </button>
          ))}
          <button
            className="btn btn-sm"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            {compare ? 'One cut' : 'Both cuts'}
          </button>
          <button className="btn btn-sm" onClick={resetView}>
            Reset view
          </button>
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 390 227"
            className="viz-svg"
            style={{ aspectRatio: '390 / 227' }}
            fill={axis}
            fontSize={14}
          >
            <svg
              width={200}
              height={227}
              role="img"
              aria-label="Orbit the surface and vertical cutting plane"
              style={{ cursor: 'grab' }}
              {...orbitHandlers}
            >
              <rect width={200} height={227} fill="transparent" />
              {mesh.map((m, i) => (
                <polygon
                  key={i}
                  points={m.svgPoints}
                  fill={surface}
                  fillOpacity={0.2 + 0.3 * m.shade}
                  stroke={surface}
                  strokeOpacity=".25"
                  strokeWidth=".5"
                />
              ))}
              <path
                d={
                  build3DPolylinePath(
                    [
                      { ...p, z: -2.3 },
                      { ...q, z: -2.3 },
                      { ...q, z: 2.3 },
                      { ...p, z: 2.3 },
                    ],
                    camera,
                  ) + ' Z'
                }
                fill={slice}
                fillOpacity=".17"
                stroke={slice}
              />
              {compare && !turning && (
                <path
                  d={build3DPolylinePath(alongX ? yCut : xCut, camera)}
                  stroke={axis}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  fill="none"
                />
              )}
              <path
                d={build3DPolylinePath(section, camera)}
                stroke={slice}
                strokeWidth={3}
                fill="none"
              />
              {!turning && (
                <path d={build3DPolylinePath(tangents, camera)} stroke={slope} strokeWidth={2.4} />
              )}
              <circle cx={marker.x} cy={marker.y} r={4.5} fill={active} />
              {!turning && (
                <>
                  <line
                    x1={100}
                    y1={23}
                    x2={anchor.x}
                    y2={anchor.y}
                    stroke={slice}
                    strokeDasharray="3 2"
                  />
                  <text x={100} y={17} textAnchor="middle" fill={slice}>
                    Hold {held}
                  </text>
                </>
              )}
            </svg>
            <path d="M202 0V227" stroke="var(--math-grid-major)" />
            {turning ? (
              <text x={295} y={118} textAnchor="middle">
                Turning plane…
              </text>
            ) : (
              <>
                <text x={295} y={17} textAnchor="middle" fill={slice}>
                  Hold {held}
                </text>
                <path d="M214 117H376 M295 35V200" stroke={axis} />
                <text x={375} y={109}>
                  {direction}
                </text>
                <text x={302} y={40}>
                  z
                </text>
                <polyline
                  points={section.map((pt) => `${X(pt[direction])},${Y(pt.z)}`).join(' ')}
                  stroke={slice}
                  strokeWidth={2.5}
                  fill="none"
                />
                <polyline
                  points={tangents.map((pt) => `${X(pt[direction])},${Y(pt.z)}`).join(' ')}
                  stroke={slope}
                  strokeWidth={2.5}
                  fill="none"
                />
                <line
                  x1={marker.x}
                  y1={marker.y}
                  x2={X(alongX ? x : y)}
                  y2={Y(z)}
                  stroke={active}
                  strokeDasharray="2 4"
                />
                <circle cx={X(alongX ? x : y)} cy={Y(z)} r={4.5} fill={active} />
                <text x={295} y={220} textAnchor="middle" fill={slope}>
                  Slope ≈ {fmt(alongX ? fx : fy)}
                </text>
                <rect
                  x={207}
                  y={28}
                  width={180}
                  height={176}
                  fill="transparent"
                  style={{ cursor: 'ew-resize' }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = true;
                    move(e);
                  }}
                  onPointerMove={move}
                  onLostPointerCapture={() => (drag.current = false)}
                />
              </>
            )}
          </svg>
        </div>
        <div className="viz-controls-row">
          <label>
            x = {x}
            <input
              className="range-slider"
              type="range"
              min={-2}
              max={2}
              step=".05"
              value={x}
              onChange={(e) => setX(+e.target.value)}
            />
          </label>
          <label>
            y = {y}
            <input
              className="range-slider"
              type="range"
              min={-2}
              max={2}
              step=".05"
              value={y}
              onChange={(e) => setY(+e.target.value)}
            />
          </label>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Same point, two slopes</h2>
        <MathTex tex={meta.formulaTex} />
        <div>
          Drag the surface to orbit. The dots mark one point. The side view looks straight at the
          solid cut and its tangent.
        </div>
        <div className="math-readout-box">
          <div>
            P ≈ ({x}, {y}, {fmt(z)})
          </div>
          {(compare || alongX) && (
            <div>
              <MathTex tex={meta.fxTex} /> ≈ {fmt(fx)}
            </div>
          )}
          {(compare || !alongX) && (
            <div>
              <MathTex tex={meta.fyTex} /> ≈ {fmt(fy)}
            </div>
          )}
        </div>
        <div className="insight-callout">
          {id === 'saddle'
            ? 'At (1, 1) try both directions. Which way climbs?'
            : id === 'twisted-ridge'
              ? 'At (0, −0.5), can both slopes vanish?'
              : 'Vary x. Move the held y value. Does the slope change when the graph shifts up or down?'}
        </div>
        <button
          className="prompt-card"
          onClick={() => {
            setX(id === 'twisted-ridge' ? 0 : 1);
            setY(id === 'twisted-ridge' ? -0.5 : 1);
            setCompare(true);
          }}
        >
          Compare at {id === 'twisted-ridge' ? '(0, −0.5)' : '(1, 1)'}
        </button>
      </aside>
    </div>
  );
}
export default PartialDerivativesSlicesViz;
