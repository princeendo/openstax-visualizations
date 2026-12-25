import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { project3D, build3DPolylinePath } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  TANGENT_PLANE_PRESETS,
  buildLocalSurfaceAndPlaneQuads,
  directionPair,
  getTangentPlanePreset,
} from './math';

const axis = 'var(--math-axis-label)',
  surface = 'var(--math-curve)',
  plane = 'var(--math-secant)',
  active = 'var(--math-parameter)',
  gap = 'var(--math-tangent)';
const fmt = (v: number) => (Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(4)));
const zero = { x: 0, y: 0, z: 0 };
const names = ['A', 'B'];

export function TangentPlaneApproxViz() {
  const [meta, setMeta] = useState(getTangentPlanePreset('saddle-sheet'));
  const [x, setX] = useState(meta.defaultX0);
  const [y, setY] = useState(meta.defaultY0);
  const [r, setR] = useState(0.8);
  const [angle, setAngle] = useState(45);
  const [half, setHalf] = useState(false);
  const [zoom, setZoom] = useState(false);
  const drag = useRef(false);
  const { yaw, pitch, orbitHandlers, resetView } = useOrbitCamera({ yaw: -0.95, pitch: 0.55 });
  const id = meta.id;
  const steps = directionPair(id, x, y, r, angle);
  const current = steps.map((pair) => (half ? pair.half : pair.full));
  const amount = half ? r / 2 : r;
  const magnify = zoom ? Math.min(4, 1 / Math.max(0.01, amount)) : 1;
  const cam = { yaw, pitch, cx: 105, cy: 111, scale: 35, distance: Infinity };
  const mesh = useMemo(
    () => buildLocalSurfaceAndPlaneQuads(id, x, y, magnify, cam, 1.55, 1.35),
    [id, x, y, magnify, yaw, pitch],
  );
  const max = Math.max(0.000001, ...steps.flatMap((p) => [p.full.error, p.half.error]));
  function move(e: React.PointerEvent<SVGRectElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const u = ((e.clientX - rect.left) * 390) / rect.width - 294;
    const v = 107 - ((e.clientY - rect.top) * 328) / rect.height;
    if (Math.hypot(u, v) > 3)
      setAngle((360 + Math.round((Math.atan2(v, u) * 180) / Math.PI)) % 360);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {TANGENT_PLANE_PRESETS.map((m) => (
            <button
              key={m.id}
              aria-pressed={meta === m}
              className={`btn btn-sm ${meta === m ? 'is-selected' : ''}`}
              onClick={() => {
                setMeta(m);
                setX(m.id === 'sine-wave' ? 0 : m.defaultX0);
                setY(m.id === 'sine-wave' ? 0 : m.defaultY0);
                setHalf(false);
                setAngle(45);
                setR(0.8);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div>
          Will halving both steps divide both errors by four? Rotate B on the dial. Drag the surface
          to orbit.
        </div>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setHalf(!half)}>
            {half ? 'Restore steps' : 'Halve both'}
          </button>
          <button className="btn btn-sm" onClick={() => setAngle(45)}>
            B at 45°
          </button>
          <button className="btn btn-sm" onClick={() => setZoom(!zoom)}>
            {zoom ? 'Zoom out' : 'Zoom in'}
          </button>
          <button className="btn btn-sm" onClick={resetView}>
            Reset view
          </button>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 328"
            style={{ aspectRatio: '390 / 328' }}
            fill={axis}
            fontSize={13}
          >
            <svg
              width={210}
              height={205}
              role="img"
              aria-label="Surface and tangent plane with both equal-length steps"
              style={{ cursor: 'grab' }}
              {...orbitHandlers}
            >
              <rect width={210} height={205} fill="transparent" />
              {mesh.map((q, i) => (
                <polygon
                  key={i}
                  points={q.svgPoints}
                  fill={q.kind === 'plane' ? plane : surface}
                  fillOpacity={q.kind === 'plane' ? 0.2 : 0.24 + 0.36 * q.shade}
                  stroke={q.kind === 'plane' ? plane : surface}
                  strokeWidth=".55"
                  strokeOpacity=".3"
                />
              ))}
              {current.map((s, i) => {
                const end = { x: s.dx * magnify, y: s.dy * magnify, z: s.dz * magnify };
                const actual = { ...end, z: s.deltaZ * magnify };
                const p = project3D(actual, cam);
                return (
                  <g key={i}>
                    <path
                      d={build3DPolylinePath([zero, end], cam)}
                      stroke={active}
                      strokeDasharray={i ? '4 2' : undefined}
                      strokeWidth={2}
                    />
                    <path
                      d={build3DPolylinePath([end, actual], cam)}
                      stroke={gap}
                      strokeWidth={3}
                    />
                    {i ? (
                      <circle cx={p.x} cy={p.y} r={3.4} fill={active} />
                    ) : (
                      <rect x={p.x - 3} y={p.y - 3} width={6} height={6} fill={active} />
                    )}
                  </g>
                );
              })}
              <circle cx={cam.cx} cy={cam.cy} r={3} fill={axis} />
            </svg>
            <text x={105} y={17} textAnchor="middle">
              Local zoom ×{fmt(magnify)}
            </text>
            <text x={294} y={17} textAnchor="middle">
              Step length {fmt(amount)}
            </text>
            <path d="M220 107H370 M294 32V182" stroke="var(--math-grid-major)" />
            <text x={373} y={111}>
              x
            </text>
            <text x={301} y={34}>
              y
            </text>
            <circle cx={294} cy={107} r={amount * 76} fill="none" stroke={axis} opacity=".5" />
            {current.map((s, i) => {
              const u = 294 + s.dx * 76,
                v = 107 - s.dy * 76;
              return (
                <g key={i}>
                  <line
                    x1={294}
                    y1={107}
                    x2={u}
                    y2={v}
                    stroke={active}
                    strokeWidth={2}
                    strokeDasharray={i ? '4 2' : undefined}
                  />
                  {i ? (
                    <circle cx={u} cy={v} r={5} fill={active} />
                  ) : (
                    <rect x={u - 4} y={v - 4} width={8} height={8} fill={active} />
                  )}
                </g>
              );
            })}
            <rect
              x={210}
              y={25}
              width={180}
              height={160}
              fill="transparent"
              style={{ cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = true;
                move(e);
              }}
              onPointerMove={move}
              onLostPointerCapture={() => (drag.current = false)}
            />
            <text x={293} y={201} textAnchor="middle" fill={active}>
              ■ A 0°　● B {angle}°
            </text>
            <text x={15} y={226}>
              Absolute error |Δz − dz|
            </text>
            <text x={372} y={226} textAnchor="end">
              Outline = full step
            </text>
            {steps.map(({ full }, i) => (
              <g key={i} transform={`translate(0 ${254 + i * 42})`}>
                <text x={15} y={4}>
                  {names[i]}
                </text>
                <rect
                  x={35}
                  y={-9}
                  width={(210 * full.error) / max}
                  height={18}
                  stroke={gap}
                  fill="none"
                />
                <rect
                  x={35}
                  y={-7}
                  width={(210 * current[i].error) / max}
                  height={14}
                  fill={gap}
                  opacity=".8"
                />
                <text x={262} y={4}>
                  {fmt(current[i].error)}
                </text>
              </g>
            ))}
          </svg>
        </div>
        <div className="viz-controls-row">
          <label>
            Full length = {r}
            <input
              className="range-slider"
              type="range"
              min={0}
              max={0.9}
              step=".05"
              value={r}
              onChange={(e) => setR(+e.target.value)}
            />
          </label>
          <label>
            Direction B = {angle}°
            <input
              className="range-slider"
              type="range"
              min={0}
              max={359}
              value={angle}
              onChange={(e) => setAngle(+e.target.value)}
            />
          </label>
        </div>
        <div className="viz-controls-row">
          <label>
            Base x = {x}
            <input
              className="range-slider"
              type="range"
              min={-1.4}
              max={1.4}
              step=".05"
              value={x}
              onChange={(e) => setX(+e.target.value)}
            />
          </label>
          <label>
            Base y = {y}
            <input
              className="range-slider"
              type="range"
              min={-1.4}
              max={1.4}
              step=".05"
              value={y}
              onChange={(e) => setY(+e.target.value)}
            />
          </label>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Same distance, same error?</h2>
        <MathTex tex={meta.tex} />
        <div>
          Start at the point where the plane touches the surface. The plane predicts{' '}
          <MathTex tex="dz=f_x\,dx+f_y\,dy" />. Compare its prediction with the actual rise Δz.
        </div>
        <div className="math-readout-box">
          {current.map((s, i) => (
            <div key={i}>
              {names[i]} · dz ≈ {fmt(s.dz)}, Δz ≈ {fmt(s.deltaZ)}
            </div>
          ))}
        </div>
        <div className="insight-callout">
          {r === 0
            ? 'With no step, both changes vanish.'
            : !half
              ? 'Halve the length. The outlines will keep the original errors for comparison.'
              : id === 'saddle-sheet'
                ? 'The signed error is 0.45(dx² − dy²). Along x it quarters. At 45° the squares cancel exactly, so both errors in that direction are zero.'
                : id === 'elliptic-hill'
                  ? 'Every nonzero direction has quadratic error on this hill. Halving a step divides that error by four.'
                  : x === 0 && y === 0
                    ? 'At the origin the quadratic term vanishes. Along x the leading error is cubic. Try a short step and look for a factor near eight.'
                    : 'Fourfold reduction is local and depends on direction. It is expected for small steps with a nonzero quadratic error term.'}
        </div>
        <div>
          Try the sine wave at the origin. Can a direction lose its quadratic error without being
          exact?
        </div>
      </aside>
    </div>
  );
}
export default TangentPlaneApproxViz;
