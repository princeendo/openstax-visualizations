import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  EULER_PRESETS,
  buildDirectionField,
  computeEulerPath,
  evalSlope,
  evalExactSolution,
  sampleExactCurve,
  type EulerPresetId,
} from './math';

export function DirectionFieldsEulerViz() {
  const [id, setId] = useState<EulerPresetId>('saddle');
  const [seed, setSeed] = useState({ x: 0, y: 2 });
  const [h, setH] = useState(1);
  const [span, setSpan] = useState(1);
  const [step, setStep] = useState(1);
  const [show, setShow] = useState(false);
  const { x, y } = seed;
  const limit = id === 'exp' ? 0.4 : 2;
  const end = x + span;
  const run = computeEulerPath(id, x, y, h, end);
  const long = computeEulerPath(id, x, y, 1, end);
  const a = run.points[step - 1],
    b = run.points[step];
  const slope = evalSlope(id, a.x, a.y);
  const plot = createPlotTransform({ xMin: -1.5, xMax: 3.5, yMin: -2.5, yMax: 2.5 }, 320, 320);
  const { toScreenX: X, toScreenY: Y } = plot;
  const exact = sampleExactCurve(id, x, y, x, end);

  function reset(next: EulerPresetId, start = next === 'exp' ? 0.4 : next === 'wave' ? 0 : 2) {
    setId(next);
    setSeed({ x: 0, y: start });
    setH(1);
    setStep(1);
    setSpan(1);
    setShow(false);
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setSeed({
      x: clamp(Math.round(plot.toWorldX(((e.clientX - r.left) * 320) / r.width) * 10) / 10, -1, 0),
      y: clamp(
        Math.round(plot.toWorldY(((e.clientY - r.top) * 320) / r.height) * 20) / 20,
        -limit,
        limit,
      ),
    });
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {[...EULER_PRESETS].reverse().map((m) => (
            <button
              key={m.id}
              aria-label={m.label}
              aria-pressed={id === m.id}
              className={`btn btn-sm ${id === m.id ? 'is-selected' : ''}`}
              onClick={() => reset(m.id)}
            >
              <MathTex tex={m.shortTex} />
            </button>
          ))}
          <button className="btn btn-sm" onClick={() => reset(id)}>
            Reset
          </button>
        </div>
        <div>Where will two half steps land compared with one whole step?</div>
        <div className="preset-pills">
          {[1, 0.5, 0.25, 0.1].map((v) => (
            <button
              key={v}
              className={`btn btn-sm ${h === v ? 'is-selected' : ''}`}
              aria-pressed={h === v}
              onClick={() => {
                setH(v);
                setStep(Math.round(span / v));
              }}
            >
              h = {v}
            </button>
          ))}
        </div>
        <div className="svg-stage-wrap">
          <svg
            role="img"
            aria-label="Euler steps with a slope triangle and the field tick at the last landing"
            viewBox="0 0 320 320"
            className="viz-svg"
            style={{ aspectRatio: '1', maxWidth: 510, margin: 'auto' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
            }}
          >
            <PlotGrid transform={plot} xLabel="x" yLabel="y" />
            {buildDirectionField(id, plot, 16, 16, 5).map((s, i) => (
              <line
                key={i}
                x1={s.x1}
                x2={s.x2}
                y1={s.y1}
                y2={s.y2}
                stroke="var(--math-axis)"
                opacity=".42"
              />
            ))}
            <line
              x1={X(end)}
              x2={X(end)}
              y1={0}
              y2={320}
              stroke="var(--math-axis)"
              strokeDasharray="2 4"
            />
            {show && (
              <path
                d={buildPolylinePath(exact, plot)}
                stroke="var(--math-curve)"
                strokeWidth="3"
                fill="none"
              />
            )}
            {h !== 1 && (
              <path
                d={buildPolylinePath(long.points, plot)}
                stroke="var(--math-tangent)"
                strokeDasharray="4 4"
                strokeWidth="2"
                fill="none"
              />
            )}
            <path
              d={`M${X(a.x)} ${Y(a.y)} H${X(b.x)} V${Y(b.y)} Z`}
              fill="var(--math-area)"
              fillOpacity=".17"
              stroke="var(--math-area)"
              strokeWidth="1.5"
            />
            <path
              d={buildPolylinePath(run.points.slice(0, step + 1), plot)}
              stroke="var(--math-tangent)"
              strokeWidth="2"
              fill="none"
            />
            {run.points.slice(1, step + 1).map((q, i) => (
              <circle key={i} cx={X(q.x)} cy={Y(q.y)} r="2.5" fill="var(--math-tangent)" />
            ))}
            {[a, b].map((q, i) => (
              <line
                key={i}
                transform={`translate(${X(q.x)} ${Y(q.y)}) rotate(${(-Math.atan(evalSlope(id, q.x, q.y)) * 180) / Math.PI})`}
                x1="-19"
                x2="19"
                stroke="var(--math-secant)"
                strokeWidth="3"
                strokeDasharray="5 2"
              />
            ))}
            <rect x={X(x) - 5} y={Y(y) - 5} width="10" height="10" fill="var(--math-parameter)" />
            <circle
              cx={X(b.x)}
              cy={Y(b.y)}
              r="5"
              fill="none"
              stroke="var(--math-tangent)"
              strokeWidth="2"
            />
          </svg>
        </div>
        <div>
          Step {step} of {run.steps} · Rise ≈ {h} × ({formatNum(slope, 3)}) ≈{' '}
          {formatNum(b.y - a.y, 3)}
        </div>
        {run.steps === 1 ? (
          <div>Choose a smaller h or go 3 units to trace multiple steps.</div>
        ) : (
          <label>
            Trace the steps to x = {formatNum(b.x, 2)}
            <input
              className="range-slider"
              type="range"
              min="1"
              max={run.steps}
              value={step}
              onChange={(e) => setStep(+e.target.value)}
            />
          </label>
        )}
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            onClick={() => {
              const n = span === 1 ? 3 : 1;
              setSpan(n);
              setStep(Math.round(n / h));
            }}
          >
            {span === 1 ? 'Go 3 units' : 'Go 1 unit'}
          </button>
          <button className="btn btn-sm" onClick={() => setShow(!show)}>
            {show ? 'Hide' : 'Show'} exact curve
          </button>
        </div>
        {show && (
          <div>
            At x = {formatNum(b.x, 2)} · Euler {formatNum(b.y, 3)} · Exact{' '}
            {formatNum(evalExactSolution(id, x, y, b.x), 3)}
          </div>
        )}
        {(['x', 'y'] as const).map((k) => (
          <label key={k}>
            Start {k} = {seed[k]}
            <input
              className="range-slider"
              type="range"
              min={k === 'x' ? -1 : -limit}
              max={k === 'x' ? 0 : limit}
              step={k === 'x' ? 0.1 : 0.05}
              value={seed[k]}
              onChange={(e) => setSeed({ ...seed, [k]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Where do you turn?</h2>
        <div>
          Follow a dashed tick for a horizontal distance h. The triangle shows how far you rise or
          fall. At the ring, which way does the next tick point?
        </div>
        <div className="insight-callout">
          Try h = 0.5. The broken path keeps the old unit steps for comparison. Trace the new steps.
          Each turn uses the slope where you actually landed.
        </div>
        <div>
          Drag the square to change the start. The dotted vertical marks the target. Reveal the
          exact curve to check the gap.
        </div>
        <div className="prompt-list">
          <button className="prompt-card" onClick={() => reset('saddle', -1)}>
            Start on y = x − 1. Can one large step be exact? Try moving the square up.
          </button>
          <button className="prompt-card" onClick={() => reset('exp', -0.4)}>
            Start below zero with y′ = 0.55y. Go 3 units. Does Euler always land below the solution?
          </button>
          <button className="prompt-card" onClick={() => reset('wave')}>
            Start with y′ = cos x − 0.3y. Go 3 units. When do the steps first turn downhill?
          </button>
        </div>
      </aside>
    </div>
  );
}
export default DirectionFieldsEulerViz;
