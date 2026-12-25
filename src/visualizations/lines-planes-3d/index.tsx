import { useRef, useState } from 'react';
import { clamp } from '../shared/plot';
import { ScreenArrow } from '../shared/ScreenArrow';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { fitOrbit } from '../shared/fitOrbit';
import {
  add3,
  sub3,
  scale3,
  dot3,
  norm3,
  normalize3,
  cross3,
  project3D,
  type Vec3,
} from '../shared/projection3d';
import { computePlaneBasis, evaluateLinePlaneIntersection, evaluatePointToPlane } from './math';

const blue = 'var(--math-curve)',
  plane = 'var(--math-area)',
  normal = 'var(--math-secant)',
  gap = 'var(--math-tangent)',
  probe = 'var(--math-parameter)',
  axis = 'var(--math-axis-label)';
const start = { x: -1.5, y: -1, z: 2 };
const fmt = (v: number) => (Math.abs(v) < 1e-9 ? 0 : +v.toPrecision(4));
const X = (t: number) => 165 + t * 66;
export function LinesPlanes3DViz() {
  const [a, setA] = useState(0.4),
    [b, setB] = useState(0.3),
    [d, setD] = useState(0.1);
  const [z, setZ] = useState(-1.64),
    [t, setT] = useState(0);
  const [distance, setDistance] = useState(false),
    [s, setS] = useState(1);
  const orbit = useOrbitCamera({ yaw: -1.1, pitch: 0.35 });
  const dragging = useRef(false);
  const n = { x: a, y: b, z: 1 },
    v = { x: 1, y: 0.8, z };
  const line = evaluateLinePlaneIntersection(n, d, start, v, t);
  const { nHat, e1 } = computePlaneBasis(n, d);
  const Q = line.pointAtT;
  const point = evaluatePointToPlane(n, d, Q);
  const along = sub3(v, scale3(nHat, dot3(v, nHat)));
  const direction = norm3(along) < 1e-8 ? e1 : normalize3(along);
  const side = cross3(nHat, direction);
  const trial = add3(point.foot, scale3(direction, s));
  const at = (k: number) => add3(start, scale3(v, k));
  const foot = (k: number) => evaluatePointToPlane(n, d, at(k)).foot;
  const center = foot(0);
  const grid = (x: number, y: number) => add3(center, add3(scale3(direction, x), scale3(side, y)));
  const extent = Math.ceil(2 * norm3(along)) + 2;
  const corners = [grid(-extent, -2), grid(extent, -2), grid(extent, 2), grid(-extent, 2)];
  const anchor = grid(0, 1.6);
  const tip = add3(anchor, scale3(nHat, 1.6));
  const camera = fitOrbit([...corners, at(-2), at(2), tip], orbit.yaw, orbit.pitch, 320, 210);
  const P = (p: Vec3) => project3D(p, camera);
  const path = (...ps: Vec3[]) => ps.map((p) => [P(p).x, P(p).y].join(',')).join(' ');
  const visible = line.tInt !== null && Math.abs(line.tInt) <= 2 + 1e-9;
  const Y = (k: number) =>
    277 -
    (43 * (dot3(n, at(k)) - d)) / Math.max(1, ...[-2, 2].map((j) => Math.abs(dot3(n, at(j)) - d)));
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragging.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    setT(
      clamp(Math.round(((((e.clientX - r.left) * 320) / r.width - 165) / 66) * 100) / 100, -2, 2),
    );
  }
  function preset(rise: number, offset: number) {
    setA(0.4);
    setB(0.3);
    setZ(rise);
    setD(offset);
    setT(0);
    setDistance(false);
    setS(1);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => preset(-1.64, 0.1)}>
            Crossing
          </button>
          <button className="btn btn-sm" onClick={() => preset(-0.64, 0.1)}>
            Parallel · d = 0.1
          </button>
          <button className="btn btn-sm" onClick={() => preset(-0.64, 1.1)}>
            Parallel · d = 1.1
          </button>
        </div>
        <div>Does a line parallel to a plane always miss it? Orbit above or drag t below.</div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 210', maxWidth: 560, margin: 'auto' }}
            role="img"
            aria-label="Line through Q and its perpendicular drop to a plane with a normal arrow"
            viewBox="0 0 320 210"
            {...orbit.orbitHandlers}
          >
            <polygon points={path(...corners)} stroke={plane} fill={plane} fillOpacity=".14" />
            {Array.from({ length: 2 * extent + 1 }, (_, i) => i - extent).map((i) => (
              <polyline
                key={i}
                points={path(grid(i, -2), grid(i, 2))}
                stroke={plane}
                opacity=".3"
              />
            ))}
            {[-1, 0, 1].map((i) => (
              <polyline
                key={i}
                points={path(grid(-extent, i), grid(extent, i))}
                stroke={plane}
                opacity=".55"
              />
            ))}
            <ScreenArrow from={P(anchor)} to={P(tip)} color={normal} />
            <ScreenArrow from={P(at(-2))} to={P(at(2))} color={blue} />
            {visible && line.intersection && (
              <circle
                cx={P(line.intersection).x}
                cy={P(line.intersection).y}
                r="7"
                stroke={blue}
                strokeWidth="2"
                fill="none"
              />
            )}
            {distance && (
              <>
                <polyline
                  points={path(Q, trial, point.foot)}
                  stroke={normal}
                  fill="none"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
                <rect x={P(trial).x - 3} y={P(trial).y - 3} width="6" height="6" fill={normal} />
              </>
            )}
            <polyline points={path(Q, point.foot)} stroke={gap} strokeWidth="3" />
            <circle
              cx={P(point.foot).x}
              cy={P(point.foot).y}
              r="4"
              stroke={gap}
              fill="var(--math-canvas-bg)"
            />
            <circle cx={P(Q).x} cy={P(Q).y} r="4" fill={probe} />
          </svg>
          <svg
            viewBox="0 210 320 140"
            className="viz-svg"
            style={{ aspectRatio: '320 / 140', maxWidth: 560, margin: 'auto', cursor: 'ew-resize' }}
            role="img"
            aria-label="Signed distance to the plane as t varies. A zero means Q is on the plane."
            fill={axis}
            fontSize="11.5"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragging.current = true;
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => {
              dragging.current = false;
            }}
          >
            <text x="12" y="224">
              Signed distance ≈ {fmt(point.signedDistance)}
            </text>
            <path d="M25 277 H305" stroke={plane} strokeWidth="4" />
            <text x="10" y="281">
              0
            </text>
            <path d={`M33 ${Y(-2)} L297 ${Y(2)}`} stroke={blue} strokeWidth="2" />
            <path d={`M${X(t)} 277 V${Y(t)}`} stroke={gap} strokeWidth="3" />
            <path d={`M${X(t)} ${Y(t)} V327`} stroke={probe} strokeDasharray="2 3" />
            {visible && <circle cx={X(line.tInt!)} cy={277} r="6" stroke={blue} fill="none" />}
            <circle cx={X(t)} cy={Y(t)} r="4" fill={probe} />
            {[-2, -1, 0, 1, 2].map((k) => (
              <text key={k} x={X(k)} y="341" textAnchor="middle">
                {k}
              </text>
            ))}
            <text x="311" y="341">
              t
            </text>
          </svg>
        </div>
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            onClick={() => {
              orbit.setYaw(Math.atan2(side.y, side.x));
              orbit.setPitch(Math.asin(clamp(side.z, -1, 1)));
            }}
          >
            Side view
          </button>
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
          <button className="btn btn-sm" onClick={() => setDistance(!distance)}>
            {distance ? 'Hide trial path' : 'Try a shorter path'}
          </button>
        </div>
        {distance && (
          <div className="insight-callout">
            Perpendicular ≈ {fmt(point.distance)} · Trial ≈ {fmt(norm3(sub3(Q, trial)))}
            <label style={{ display: 'block' }}>
              Move the square along the plane · {s}
              <input
                type="range"
                className="range-slider"
                min="-2"
                max="2"
                step=".05"
                value={s}
                onChange={(e) => setS(+e.target.value)}
              />
            </label>
          </div>
        )}
        {[
          { name: 'Line parameter t', value: t, set: setT, min: -2, max: 2, step: 0.01 },
          { name: 'Plane offset d', value: d, set: setD, min: -2, max: 2, step: 0.1 },
          { name: 'Direction z', value: z, set: setZ, min: -2, max: 2, step: 0.02 },
          { name: 'Normal x', value: a, set: setA, min: -1, max: 1, step: 0.1 },
          { name: 'Normal y', value: b, set: setB, min: -1, max: 1, step: 0.1 },
        ].map(({ name, value, set, min, max, step }) => (
          <label key={name}>
            {name} = {value}
            <input
              className="range-slider"
              type="range"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        ))}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">When is the gap zero?</h2>
        <div>
          The dot Q moves along the arrow. The short normal arrow marks the positive side of the
          plane. Below, the same perpendicular gap is positive on that side and negative on the
          other.
        </div>
        <div className="math-readout-box">
          <div>Q = (−1.5, −1, 2) + tv</div>
          <div>v = (1, 0.8, {z})</div>
          <div>
            n = ({a}, {b}, 1)
          </div>
          <div>Plane · n · Q = {d}</div>
        </div>
        <div>
          Each unit of t changes n · Q by n · v = {fmt(line.nDotV)}. Divide n · Q − d by |n| to get
          the signed distance.
        </div>
        <div className="insight-callout">
          {line.isParallel
            ? line.liesInPlane
              ? 'Every point is on the plane. Change only d.'
              : 'The gap stays constant and nonzero. Try the other parallel offset.'
            : `One crossing at t ≈ ${fmt(line.tInt!)}. ${visible ? 'Look for the ring on the zero line.' : 'It lies outside the displayed range.'}`}
        </div>
        <div>
          Try a shorter path in Side view. Moving the square adds a right triangle’s second leg. Can
          its hypotenuse ever beat the perpendicular?
        </div>
      </aside>
    </div>
  );
}
export default LinesPlanes3DViz;
