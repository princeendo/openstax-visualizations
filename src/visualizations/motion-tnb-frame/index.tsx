import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { add3, build3DPolylinePath, project3D, type Vec3 } from '../shared/projection3d';
import { fitOrbit } from '../shared/fitOrbit';
import { ScreenArrow } from '../shared/ScreenArrow';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  MOTION_PRESETS,
  buildOsculatingPlaneCorners,
  evaluateMotionTnb,
  sampleMotionCurve,
} from './math';

const axis = 'var(--math-axis-label)';
const curve = 'var(--math-curve)';
const active = 'var(--math-parameter)';
const velocity = 'var(--math-tangent)';
const accel = 'var(--math-secant)';
const binormal = 'var(--math-area)';
const fmt = (v: number) => Number(v.toFixed(3));
const base = { x: 269, y: 130 };
const unit = 32;
const formulas = {
  helix: ['x=2.1\\cos t', 'y=2.1\\sin t', 'z=0.35t-1.2'],
  spiral: ['x=(1+0.14t)\\cos t', 'y=(1+0.14t)\\sin t', 'z=0.25t-1'],
  orbit: ['x=2.6\\cos t', 'y=1.4\\sin t', 'z=0.5\\sin(2t)'],
};
export function MotionTnbFrameViz() {
  const [meta, setMeta] = useState(MOTION_PRESETS[0]);
  const [t, setT] = useState(meta.defaultT);
  const [level, setLevel] = useState(0);
  const [play, setPlay] = useState(false);
  const drag = useRef(false);
  const { yaw, pitch, resetView, orbitHandlers } = useOrbitCamera({ yaw: -0.68, pitch: 0.54 });
  const { id, tMax } = meta;
  const ev = evaluateMotionTnb(id, t);
  const points = useMemo(() => sampleMotionCurve(id, 0, tMax, meta.sampleSteps), [meta]);
  const samples = useMemo(
    () => points.map((_, i) => evaluateMotionTnb(id, (tMax * i) / meta.sampleSteps)),
    [points],
  );
  const camera = useMemo(
    () =>
      fitOrbit(
        samples.flatMap((e) => [
          e.position,
          add3(e.position, e.velocity),
          add3(e.position, e.acceleration),
          add3(e.position, e.B),
          ...buildOsculatingPlaneCorners(e.position, e.T, e.N),
        ]),
        yaw,
        pitch,
        224,
        202,
      ),
    [samples, yaw, pitch],
  );
  const origin = project3D(ev.position, camera);
  const tip = (v: Vec3) => project3D(add3(ev.position, v), camera);
  const X = (time: number) => 20 + (342 * time) / tMax;
  const Y = (speed: number) => 301 - 31 * speed;
  const A = { x: base.x + unit * ev.aT, y: base.y - unit * ev.aN };
  const V = { x: base.x + unit * ev.speed, y: base.y };
  const frame = [
    { label: 'T', dir: ev.T, color: velocity },
    { label: 'N', dir: ev.N, color: accel },
    { label: 'B', dir: ev.B, color: binormal },
  ];
  useEffect(() => {
    if (!play) return;
    let frameId = 0,
      last = performance.now();
    function tick(now: number) {
      const dt = Math.min(100, now - last) / 1000;
      last = now;
      setT((time) => (time + (dt * tMax) / 14) % tMax);
      frameId = requestAnimationFrame(tick);
    }
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [play, tMax]);
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setT(clamp((((e.clientX - rect.left) * 384) / rect.width - 20) / 342, 0, 1) * tMax);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            {MOTION_PRESETS.map((p) => (
              <button
                key={p.id}
                className={`btn btn-sm ${meta === p ? 'is-selected' : ''}`}
                aria-pressed={meta === p}
                onClick={() => {
                  setMeta(p);
                  setT(p.defaultT);
                  setPlay(false);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button className="btn btn-sm" onClick={resetView}>
            Reset view
          </button>
        </div>
        <div>
          {id === 'helix'
            ? 'Can the velocity arrow turn without changing length?'
            : id === 'spiral'
              ? 'Can speed increase when acceleration points mostly across the path?'
              : 'Where does the acceleration arrow lean backward?'}{' '}
          Drag the speed graph to move.
        </div>
        <div className="readout-row">
          <strong style={{ color: velocity }}>v · velocity</strong>
          <strong style={{ color: accel }}>a · acceleration</strong>
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 384 296"
            className="viz-svg"
            style={{ aspectRatio: '384 / 296' }}
            fill={axis}
            fontSize={13}
          >
            <svg
              width={224}
              height={202}
              role="img"
              aria-label="Drag to orbit the trajectory and its moving arrows"
              style={{ cursor: 'grab' }}
              {...orbitHandlers}
            >
              <rect width={224} height={202} fill="transparent" />
              {level >= 2 && (
                <path
                  d={
                    build3DPolylinePath(
                      buildOsculatingPlaneCorners(ev.position, ev.T, ev.N),
                      camera,
                    ) + ' Z'
                  }
                  stroke={axis}
                  fill={curve}
                  fillOpacity=".1"
                  strokeDasharray="3 3"
                />
              )}
              <path
                d={build3DPolylinePath(points, camera)}
                fill="none"
                stroke={curve}
                strokeWidth={1.7}
              />
              <ScreenArrow from={origin} to={tip(ev.velocity)} color={velocity} width={3} />
              <ScreenArrow from={origin} to={tip(ev.acceleration)} color={accel} width={3} />
              {frame.slice(0, level).map(({ label, dir, color }) => (
                <g key={label}>
                  <ScreenArrow from={origin} to={tip(dir)} color={color} dashed />
                  <circle
                    cx={tip(dir).x}
                    cy={tip(dir).y}
                    r={3}
                    stroke={color}
                    fill="var(--math-canvas-bg)"
                  />
                </g>
              ))}
              <circle cx={origin.x} cy={origin.y} r={4} fill={active} />
            </svg>
            <path d="M224 0V202" stroke="var(--math-grid-major)" />
            <text x={304} y={17} textAnchor="middle">
              Moving view
            </text>
            {level > 0 && <path d="M230 130H373" stroke={velocity} strokeDasharray="3 3" />}
            {level > 1 && (
              <path
                d={`M269 24V130 M269 ${A.y}H${A.x}V130`}
                stroke={accel}
                strokeDasharray="3 3"
                fill="none"
              />
            )}
            <ScreenArrow from={base} to={V} color={velocity} width={3} />
            <ScreenArrow from={base} to={A} color={accel} width={3} />
            <text x={V.x + 4} y={V.y - 4} fill={velocity}>
              v
            </text>
            <text
              x={A.x}
              y={A.y - 6}
              textAnchor="middle"
              fill={accel}
              stroke="var(--math-canvas-bg)"
              strokeWidth={3}
              paintOrder="stroke"
            >
              a
            </text>
            <circle cx={base.x} cy={base.y} r={4} fill={active} />
            {level > 0 && (
              <>
                <circle
                  cx={base.x + unit}
                  cy={base.y}
                  r={3.3}
                  stroke={velocity}
                  fill="var(--math-canvas-bg)"
                />
                <text x={base.x + unit - 4} y={119} fill={velocity}>
                  T
                </text>
              </>
            )}
            {level > 1 && (
              <>
                <circle
                  cx={base.x}
                  cy={base.y - unit}
                  r={3.3}
                  stroke={accel}
                  fill="var(--math-canvas-bg)"
                />
                <text
                  x={base.x + (ev.aT < 0 ? 12 : -12)}
                  y={base.y - unit + 4}
                  textAnchor="middle"
                  fill={accel}
                >
                  N
                </text>
              </>
            )}
            {level === 3 && (
              <text x={303} y={196} textAnchor="middle" fill={binormal}>
                B points toward you
              </text>
            )}
            <text x={303} y={154} textAnchor="middle">
              aₜ {id === 'helix' ? '=' : '≈'} {fmt(ev.aT)}
            </text>
            {level >= 2 && (
              <text x={303} y={175} textAnchor="middle">
                aₙ ≈ {fmt(ev.aN)}
              </text>
            )}
            <svg
              y={202}
              width={384}
              height={94}
              role="img"
              aria-label="Speed against time with a moving tangent"
              style={{ cursor: 'ew-resize' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = true;
                setPlay(false);
                move(e);
              }}
              onPointerMove={move}
              onLostPointerCapture={() => (drag.current = false)}
            >
              <rect width={384} height={94} fill="transparent" />
              <g transform="translate(0 -202)">
                {[1, 2, 3].map((s) => (
                  <g key={s}>
                    <path d={`M20 ${Y(s)}H362`} stroke="var(--math-grid-major)" />
                    <text x={6} y={Y(s) + 4}>
                      {s}
                    </text>
                  </g>
                ))}
                <polyline
                  points={samples.map((s) => `${X(s.t)},${Y(s.speed)}`).join(' ')}
                  fill="none"
                  stroke={velocity}
                  strokeWidth={2}
                />
                <path d={`M${X(t)} 203V278`} stroke={active} strokeDasharray="3 2" />
                {level >= 1 && (
                  <line
                    x1={X(t - 0.55)}
                    y1={Y(ev.speed - 0.55 * ev.aT)}
                    x2={X(t + 0.55)}
                    y2={Y(ev.speed + 0.55 * ev.aT)}
                    stroke={accel}
                    strokeWidth={2}
                    strokeDasharray="4 2"
                  />
                )}
                <circle cx={X(t)} cy={Y(ev.speed)} r={4} fill={active} />
                <text x={20} y={292}>
                  Speed ≈ {fmt(ev.speed)}
                </text>
                <text x={362} y={292} textAnchor="end">
                  t ≈ {fmt(t)}
                </text>
              </g>
            </svg>
          </svg>
        </div>
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setPlay(!play)}>
            {play ? 'Pause' : 'Play'}
          </button>
          <button className="btn btn-sm" onClick={() => setLevel(level === 3 ? 0 : level + 1)}>
            {level === 3 ? 'Hide frame' : `Reveal ${frame[level].label}`}
          </button>
          {level > 0 && (
            <button className="btn btn-sm" onClick={() => setLevel(level - 1)}>
              Back
            </button>
          )}
        </div>
        <label>
          Time t ≈ {fmt(t)}
          <input
            className="range-slider"
            type="range"
            min="0"
            max="1000"
            value={Math.round((1000 * t) / tMax)}
            aria-valuetext={String(fmt(t))}
            onChange={(e) => {
              setPlay(false);
              setT((tMax * +e.target.value) / 1000);
            }}
          />
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Speeding up or turning?</h2>
        <div>
          Drag the path to orbit. The right view turns with the particle so velocity always points
          right. Read the angle there.
        </div>
        <div className="insight-callout">
          {level === 0
            ? 'Look for a forward or backward tilt in acceleration. Its signed component along velocity, aₜ, is the rate of change of speed.'
            : level === 1
              ? 'T is one unit along velocity. Compare the tilt of acceleration with the dashed slope on the speed graph.'
              : level === 2
                ? 'N is one unit in the direction of turning. T and N span the shaded plane. Where will their cross product point?'
                : 'B = T × N is perpendicular to the shaded plane. Acceleration stays in the plane, with no B component.'}
        </div>
        {level >= 1 && (
          <div>
            Open circles mark unit tips. <MathTex tex="a_T=\frac{d}{dt}|v|" />
          </div>
        )}
        {level >= 2 && (
          <div>
            <MathTex tex="a_N=\kappa|v|^2" /> with curvature κ ≈ {fmt(ev.curvature)}.
          </div>
        )}
        <details>
          <summary>Position at time t</summary>
          {formulas[id].map((f) => (
            <div key={f}>
              <MathTex tex={f} />
            </div>
          ))}
        </details>
      </aside>
    </div>
  );
}
export default MotionTnbFrameViz;
