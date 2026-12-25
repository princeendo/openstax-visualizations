import { useState } from 'react';
import { ScreenArrow } from '../shared/ScreenArrow';
import { fitOrbit } from '../shared/fitOrbit';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { add3, sub3, scale3, norm3, project3D, type Vec3 } from '../shared/projection3d';
import {
  CROSS_PRESETS,
  evaluateCrossProduct,
  altitudeFoot,
  isVectorFacingCamera,
  type CrossOrder,
} from './math';

const blue = 'var(--math-curve)',
  orange = 'var(--math-secant)',
  normal = 'var(--math-tangent)',
  area = 'var(--math-area)';
const origin = { x: 0, y: 0, z: 0 };
const fmt = (v: number) => +v.toPrecision(4);
const coords = (v: Vec3) =>
  [v.x, v.y, v.z].map((a) => (Math.abs(a) < 1e-10 ? 0 : fmt(a))).join(', ');
export function CrossProductAreaViz() {
  const [u, setU] = useState(CROSS_PRESETS[0].u),
    [base, setBase] = useState(CROSS_PRESETS[0].v);
  const [shift, setShift] = useState(0);
  const [order, setOrder] = useState<CrossOrder>('uv');
  const [swaps, setSwaps] = useState(0);
  const orbit = useOrbitCamera({ yaw: -0.95, pitch: 0.65 });
  const v = add3(base, scale3(u, shift));
  const ev = evaluateCrossProduct(u, v, order, Infinity);
  const { w, magU, magW, isCollinear, parallelogramCorners: corners } = ev;
  const foot = altitudeFoot(u, v);
  const height = norm3(sub3(v, foot));
  const reverse = scale3(w, -1);
  // Both possible directions are in the frame before the order changes.
  const camera = fitOrbit([...corners, foot, w, reverse], orbit.yaw, orbit.pitch, 320, 255);
  const P = (p: Vec3) => project3D(p, camera);
  const O = P(origin),
    W = P(w);
  const facing = isVectorFacingCamera(w, camera);
  const endOn = Math.hypot(W.x - O.x, W.y - O.y) < 0.02 * magW * camera.scale;
  function lookAlong() {
    const n = order === 'uv' ? w : reverse;
    orbit.setYaw(Math.atan2(n.y, n.x));
    orbit.setPitch(Math.atan2(n.z, Math.hypot(n.x, n.y)));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {CROSS_PRESETS.map((p) => (
            <button
              key={p.id}
              className="btn btn-sm"
              onClick={() => {
                setU(p.u);
                setBase(p.v);
                setOrder('uv');
                setShift(0);
                setSwaps(0);
                orbit.resetView();
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div>What changes when you reverse the order? Drag to orbit.</div>
        <div className="readout-row">
          <strong style={{ color: area }}>Area ≈ {isCollinear ? 0 : fmt(magW)}</strong>
          <strong style={{ color: normal }}>
            {order === 'uv' ? 'u × v' : 'v × u'} = ({coords(w)})
          </strong>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 255', maxWidth: 560, margin: 'auto' }}
            viewBox="0 0 320 255"
            role="img"
            aria-label="Parallelogram with its perpendicular height and product normal"
            {...orbit.orbitHandlers}
          >
            <polygon
              points={corners.map((p) => [P(p).x, P(p).y].join(',')).join(' ')}
              stroke={area}
              fill={area}
              fillOpacity=".19"
            />
            {magU > 0 && (
              <path
                d={`M${O.x} ${O.y} L${P(foot).x} ${P(foot).y} L${P(v).x} ${P(v).y}`}
                stroke={area}
                strokeWidth="2"
                fill="none"
                strokeDasharray="4 3"
              />
            )}
            <ScreenArrow from={O} to={P(u)} color={blue} width={3} />
            <ScreenArrow from={O} to={P(v)} color={orange} dashed width={3} />
            {!isCollinear && (
              <g key={swaps}>
                {swaps > 0 && !endOn && (
                  <g opacity="0">
                    <animate attributeName="opacity" values=".7;.7;0" dur=".75s" />
                    <ScreenArrow from={O} to={P(reverse)} color={normal} dashed />
                  </g>
                )}
                {endOn ? (
                  <g stroke={normal} strokeWidth="2.4">
                    <circle cx={O.x} cy={O.y} r="10" fill="var(--math-canvas-bg)" />
                    {facing ? (
                      <circle cx={O.x} cy={O.y} r="3" fill={normal} />
                    ) : (
                      <path d={`M${O.x - 5} ${O.y - 5} l10 10 m-10 0 l10 -10`} />
                    )}
                  </g>
                ) : (
                  <ScreenArrow from={O} to={W} color={normal} width={3.5} />
                )}
              </g>
            )}
          </svg>
        </div>
        <div>
          {isCollinear
            ? 'Zero area. There is no product direction.'
            : endOn
              ? facing
                ? '⊙ Product points toward you.'
                : '⊗ Product points away from you.'
              : 'The solid product arrow is perpendicular to both edges.'}
        </div>
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            onClick={() => {
              setOrder(order === 'uv' ? 'vu' : 'uv');
              setSwaps(swaps + 1);
            }}
          >
            Swap order
          </button>
          <button className="btn btn-sm" disabled={isCollinear} onClick={lookAlong}>
            Along normal
          </button>
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
        </div>
        <label>
          Slide v along u · {shift} copies
          <input
            type="range"
            className="range-slider"
            min="-1"
            max="1"
            step=".05"
            value={shift}
            onChange={(e) => setShift(+e.target.value)}
          />
        </label>
        <div style={{ color: blue }}>Solid u = ({coords(u)})</div>
        <div style={{ color: orange }}>Dashed v = ({coords(v)})</div>
        <details>
          <summary>Edit starting vectors</summary>
          {[u, base].map((a, i) => (
            <div key={i}>
              {(['x', 'y', 'z'] as const).map((k) => (
                <label key={k}>
                  {i ? 'Starting v' : 'u'} {k} = {a[k]}
                  <input
                    type="range"
                    className="range-slider"
                    min="-3"
                    max="3"
                    step=".1"
                    value={a[k]}
                    onChange={(e) => (i ? setBase : setU)({ ...a, [k]: +e.target.value })}
                  />
                </label>
              ))}
            </div>
          ))}
        </details>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Which side does the arrow leave?</h2>
        <div>
          Look along the normal. Curl the fingers of your right hand from the first vector toward
          the second through the smaller angle. Your thumb gives the product direction.
        </div>
        <div className="insight-callout">
          Slide v along u. Can a longer edge still enclose the same area? The dashed altitude is the
          part of v left over after removing its projection onto u.
        </div>
        <div>
          {magU > 0
            ? `Base × height ≈ ${fmt(magU)} × ${fmt(height)} ≈ ${isCollinear ? 0 : fmt(magW)}.`
            : 'The base has zero length.'}{' '}
          The length of the cross product equals that area.
        </div>
        <div>
          Try parallel vectors. Then change one component of the starting vector. When does a normal
          reappear?
        </div>
      </aside>
    </div>
  );
}
export default CrossProductAreaViz;
