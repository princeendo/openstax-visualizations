import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { ScreenArrow } from '../shared/ScreenArrow';
import { fitOrbit } from '../shared/fitOrbit';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import { add3, build3DPolylinePath, project3D } from '../shared/projection3d';
import { clamp } from '../shared/plot';
import { VECTOR_CALC_PRESETS, evaluateVectorCalc, sampleVectorCalcCurve } from './math';

const curve = 'var(--math-curve)',
  chord = 'var(--math-secant)',
  velocity = 'var(--math-tangent)',
  mark = 'var(--math-parameter)',
  area = 'var(--math-area)',
  axis = 'var(--math-axis-label)';
const fmt = (v: number) => Number(v.toFixed(4));
const left = { x: 16, y: 102 },
  right = { x: 176, y: 102 };
export function VectorFuncCalculusViz() {
  const [m, setModel] = useState(VECTOR_CALC_PRESETS[0]);
  const [t, setT] = useState(m.defaultT);
  const [h, setH] = useState(1);
  const [integral, setIntegral] = useState(false);
  const drag = useRef(false);
  const orbit = useOrbitCamera({ yaw: -0.9, pitch: 0.65 });
  const e = evaluateVectorCalc(m.id, t, h);
  const path = sampleVectorCalcCurve(m.id, m.tMin, m.tMax + 1);
  const tip = add3(e.p, e.derivative);
  const cam = fitOrbit([...path, tip], orbit.yaw, orbit.pitch, 320, 172);
  const p = project3D(e.p, cam),
    q = project3D(e.q, cam);
  // Look straight at the plane of the chord and tangent. Both origins
  // use the same fixed scale throughout the time and step sliders.
  const unit = m.id === 'helix' ? 60 : m.id === 'twisted-cubic' ? 28 : 45;
  const theta = (e.alignmentDeg * Math.PI) / 180;
  const end = (o: typeof left, len: number) => ({
    x: o.x + unit * len * Math.cos(theta),
    y: o.y - unit * len * Math.sin(theta),
  });
  function move(ev: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const f = clamp((((ev.clientX - rect.left) * 320) / rect.width - 16) / 288, 0, 1);
    if (integral) setT(m.tMin + f * (m.tMax - m.tMin));
    else setH(Math.max(0.01, Math.round(f * 100) / 100));
  }
  const fraction = (t - m.tMin) / (m.tMax - m.tMin);
  function reset(next: typeof m) {
    setModel(next);
    setT(next.defaultT);
    setH(1);
    orbit.resetView();
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {VECTOR_CALC_PRESETS.map((v) => (
            <button
              key={v.id}
              className={`btn btn-sm ${v === m ? 'is-selected' : ''}`}
              aria-pressed={v === m}
              onClick={() => reset(v)}
            >
              {v.label}
            </button>
          ))}
          <button className="btn btn-sm" onClick={orbit.resetView}>
            Reset view
          </button>
        </div>
        <div>
          {integral
            ? 'Drag across the three graphs. Can a coordinate’s signed area shrink as time advances?'
            : 'At Δt = 1 the arrows agree. Drag left below the curve. Will both shrink to zero?'}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 172', maxWidth: 560, margin: 'auto' }}
            viewBox="0 0 320 172"
            role="img"
            aria-label="Orbit the space curve. The dot is the current position and the ring is the later position."
            {...orbit.orbitHandlers}
          >
            <path d={build3DPolylinePath(path, cam)} stroke={curve} strokeWidth="2" fill="none" />
            {integral ? (
              <path
                d={build3DPolylinePath(sampleVectorCalcCurve(m.id, m.tMin, t), cam)}
                stroke={area}
                strokeWidth="4"
                fill="none"
              />
            ) : (
              <>
                <ScreenArrow from={p} to={project3D(tip, cam)} color={velocity} width={3} />
                <ScreenArrow from={p} to={q} color={chord} dashed width={3} />
                <circle cx={q.x} cy={q.y} r="6" stroke={chord} fill="none" strokeWidth="2" />
              </>
            )}
            <circle cx={p.x} cy={p.y} r="4" fill={mark} />
          </svg>
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 150', maxWidth: 560, margin: 'auto', cursor: 'ew-resize' }}
            viewBox="0 0 320 150"
            role="img"
            aria-label={
              integral
                ? 'Signed areas under each coordinate'
                : 'Displacement and average velocity shown face on, alongside the instantaneous velocity'
            }
            fontSize="11.5"
            fill={axis}
            onPointerDown={(ev) => {
              ev.currentTarget.setPointerCapture(ev.pointerId);
              drag.current = true;
              move(ev);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = false;
            }}
          >
            {integral ? (
              (['x', 'y', 'z'] as const).map((k, i) => {
                const y = 25 + i * 49;
                const X = 16 + fraction * 288;
                const line = (f: number) =>
                  sampleVectorCalcCurve(m.id, m.tMin, m.tMin + f * (m.tMax - m.tMin), 100)
                    .map((v, j) => `${16 + (288 * f * j) / 100},${y - 8 * v[k]}`)
                    .join(' ');
                return (
                  <g key={k}>
                    <path d={`M16 ${y} H304`} stroke="var(--math-axis)" />
                    <polygon
                      points={`16,${y} ${line(fraction)} ${X},${y}`}
                      fill={area}
                      opacity=".35"
                    />
                    <polyline points={line(1)} fill="none" stroke={curve} strokeWidth="1.5" />
                    <path d={`M${X} ${y - 21} v42`} stroke={mark} strokeDasharray="3 2" />
                    <circle cx={X} cy={y - 8 * e.p[k]} r="3" fill={mark} />
                    <text x="3" y={y + 3}>
                      {k}
                    </text>
                  </g>
                );
              })
            ) : (
              <>
                <text x="16" y="14">
                  |Δr| ≈ {fmt(e.chordLength)}
                </text>
                <text x="176" y="14">
                  |Δr/Δt| ≈ {fmt(e.secantLength)}
                </text>
                {[left, right].map((o) => (
                  <g key={o.x}>
                    <path d={`M${o.x} 102 h132`} stroke="var(--math-grid-major)" />
                    <path d={`M${o.x} 110 v6 m0 -3 h${unit} m0 -3 v6`} stroke={axis} />
                    <text x={o.x + unit + 5} y="117">
                      1 unit
                    </text>
                  </g>
                ))}
                <ScreenArrow
                  from={right}
                  to={{ x: right.x + e.speed * unit, y: right.y }}
                  color={velocity}
                  width={4}
                />
                <ScreenArrow from={left} to={end(left, e.chordLength)} color={chord} width={3} />
                <ScreenArrow
                  from={right}
                  to={end(right, e.secantLength)}
                  color={chord}
                  width={2.5}
                  dashed
                />
                <path d="M16 136 H304" stroke="var(--math-grid-major)" strokeWidth="4" />
                <circle cx={16 + h * 288} cy="136" r="6" fill={mark} />
              </>
            )}
          </svg>
        </div>
        {!integral && (
          <>
            <div className="readout-row">
              <strong style={{ color: velocity }}>Speed ≈ {fmt(e.speed)}</strong>
              <span>Angle ≈ {fmt(e.alignmentDeg)}°</span>
            </div>
            <label>
              Δt = {h}
              <input
                type="range"
                className="range-slider"
                min=".01"
                max="1"
                step=".01"
                value={h}
                onChange={(ev) => setH(+ev.target.value)}
              />
            </label>
            <div className="preset-pills">
              {[1, 0.5, 0.1, 0.01].map((v) => (
                <button className="btn btn-sm" key={v} onClick={() => setH(v)}>
                  Δt = {v}
                </button>
              ))}
            </div>
          </>
        )}
        <label>
          Time t ≈ {fmt(t)}
          <input
            type="range"
            className="range-slider"
            min={m.tMin}
            max={m.tMax}
            step="any"
            value={t}
            onChange={(ev) => setT(+ev.target.value)}
          />
        </label>
        <button className="btn btn-sm" onClick={() => setIntegral(!integral)}>
          {integral ? 'Compare velocities' : 'Integrate coordinates'}
        </button>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">
          {integral ? 'Three signed areas' : 'Where did the time go?'}
        </h2>
        <MathTex tex={m.formulaTex} />
        {integral ? (
          <>
            <div>
              Each graph tracks one coordinate from t = {m.tMin} to {fmt(m.tMax)}. Shading above the
              axis adds area. Shading below subtracts it.
            </div>
            <div className="math-readout-box">
              Integral of r up to t ≈ ({fmt(e.integralComponents.x)}, {fmt(e.integralComponents.y)},{' '}
              {fmt(e.integralComponents.z)})
            </div>
            <div>Try a full cycle of the elliptic wave. What cancels?</div>
          </>
        ) : (
          <>
            <div>
              Orbit the curve above. The chord runs from the dot to the ring. Below, both arrows are
              viewed straight on, with the velocity pointing right. Their rulers share a scale.
            </div>
            <div className="insight-callout">
              Halve Δt. The left arrow joins closer points. Dividing its components by Δt gives the
              dashed arrow on the right. How close does it come to the solid velocity?
            </div>
            <MathTex tex={m.derivTex} />
            <div>Move t. Which path keeps its speed even as the velocity turns?</div>
          </>
        )}
      </aside>
    </div>
  );
}
export default VectorFuncCalculusViz;
