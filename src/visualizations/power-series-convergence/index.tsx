import { useId, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  MAX_POWER_N as max,
  POWER_SERIES_PRESETS as models,
  evaluatePowerPartialSum,
  samplePowerTargetSegments,
  samplePowerPartialSum,
} from './math';

const exact = 'var(--math-curve)',
  sum = 'var(--math-secant)',
  mark = 'var(--math-parameter)',
  span = 'var(--math-area)',
  axis = 'var(--math-axis-label)';
const X = (x: number) => 120 + 68 * x;
const K = (n: number) => 226 + 4.6 * n;
const fmt = (v: number) => Number(v.toPrecision(4));

export function PowerSeriesConvergenceViz() {
  const [model, setModel] = useState(models[1]);
  const [x, setX] = useState(0.5);
  const [n, setN] = useState(6);
  const [seen, setSeen] = useState<number[]>([]);
  const drag = useRef<'x' | 'n' | null>(null);
  const clip = useId();
  const id = model.id;
  const entire = id === 'exp-entire';
  const log = id === 'ln-series';
  const probe = evaluatePowerPartialSum(id, x, n);
  const values = Array.from(
    { length: max },
    (_, i) => evaluatePowerPartialSum(id, x, i + 1).partialSum,
  );
  const outward = (v: number) => (v < 10 ? Math.ceil(v * 10) / 10 : Math.ceil(v));
  const lo = -outward(-Math.min(-0.5, ...values));
  const hi = outward(Math.max(1, ...values));
  const Y = (y: number) => 200 - (160 * (y - lo)) / (hi - lo);
  const trace = (points: { x: number; y: number }[]) =>
    points.map((p) => [X(p.x), Y(p.y)].join(',')).join(' ');
  const endpoint = !entire && Math.abs(x) === 1;
  function select(v: number) {
    setX(v);
    if (Math.abs(v) === 1 && !seen.includes(v)) setSeen([...seen, v]);
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = ((e.clientX - rect.left) * 350) / rect.width;
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = u > 219 ? 'n' : 'x';
    }
    if (drag.current === 'n') setN(clamp(Math.round((u - 226) / 4.6), 1, max));
    if (drag.current === 'x') {
      const v = clamp(Math.round(((u - 120) / 68) * 20) / 20, -1.25, 1.25);
      const onRail = ((e.clientY - rect.top) * 274) / rect.height > 215;
      select(onRail && Math.abs(Math.abs(v) - 1) < 0.11 ? Math.sign(v) : v);
    }
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {models.map((m) => (
            <button
              key={m.id}
              className={`btn btn-sm ${model === m ? 'is-selected' : ''}`}
              aria-pressed={model === m}
              onClick={() => {
                setModel(m);
                setX(0.5);
                setSeen([]);
                setN(6);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div>
          {entire
            ? 'Try a point beyond 1. Do the sums settle?'
            : 'Which ends belong? Test both before deciding.'}{' '}
          Drag x on the left or N on the right.
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '350 / 274', maxWidth: 680, margin: 'auto' }}
            viewBox="0 0 350 274"
            role="img"
            aria-label="Function and partial sum polynomial linked by height to successive sums at the selected x"
            fontSize="12"
            fill={axis}
            onPointerDown={move}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <defs>
              <clipPath id={clip}>
                <rect x="35" y="28" width="170" height="184" />
              </clipPath>
            </defs>
            <text x="34" y="16" fill={exact}>
              f(x)
            </text>
            <text x="98" y="16" fill={sum}>
              Dashed: Sₙ(x)
            </text>
            <text x="226" y="16">
              Sums at x
            </text>
            <rect
              x={X(entire ? -1.25 : -1)}
              width={entire ? 170 : 136}
              y="28"
              height="184"
              fill={span}
              opacity=".09"
            />
            {[lo, hi].map((v) => (
              <g key={v}>
                <text x="32" y={Y(v) + 4} textAnchor="end">
                  {v}
                </text>
                <path d={`M35 ${Y(v)} H340`} stroke="var(--math-grid-major)" />
              </g>
            ))}
            <path
              d={`M35 ${Y(0)} H205 M226 ${Y(0)} H340 M120 28 V212`}
              stroke="var(--math-axis)"
              fill="none"
            />
            <g clipPath={`url(#${clip})`} fill="none">
              {samplePowerTargetSegments(id, -1.25, 1.25).map((pts, i) => (
                <polyline key={i} points={trace(pts)} stroke={exact} strokeWidth="2.6" />
              ))}
              <polyline
                points={trace(samplePowerPartialSum(id, -1.25, 1.25, n, 340))}
                stroke={sum}
                strokeWidth="2"
                strokeDasharray="5 3"
              />
            </g>
            <path
              d={`M${X(x)} 250 V${Y(probe.partialSum)} H${K(n)} V212`}
              stroke={mark}
              strokeDasharray="3 2"
              fill="none"
            />
            <polyline
              points={values.map((v, i) => [K(i + 1), Y(v)].join(',')).join(' ')}
              stroke={sum}
              fill="none"
            />
            {values.map((v, i) => (
              <circle key={i} cx={K(i + 1)} cy={Y(v)} r="1.8" fill={sum} />
            ))}
            {[X(x), K(n)].map((cx) => (
              <circle
                key={cx}
                cx={cx}
                cy={Y(probe.partialSum)}
                r="4"
                fill="var(--math-canvas-bg)"
                stroke={mark}
                strokeWidth="2"
              />
            ))}
            {[1, 12, 24].map((k) => (
              <text key={k} x={K(k)} y="229" textAnchor="middle">
                {k}
              </text>
            ))}
            <text x="275" y="250">
              N = {n}
            </text>
            <path
              d={
                entire
                  ? 'M35 245 H205 M42 239 L35 245 L42 251 M198 239 L205 245 L198 251'
                  : 'M52 245 H188'
              }
              fill="none"
              stroke={span}
              strokeWidth="3"
            />
            {[-1, 0, 1].map((v) => (
              <g key={v}>
                <text x={X(v)} y="229" textAnchor="middle">
                  {v}
                </text>
                {!entire && v !== 0 && (
                  <>
                    <circle
                      cx={X(v)}
                      cy="245"
                      r="7"
                      stroke={span}
                      strokeWidth="2"
                      fill={seen.includes(v) && v === 1 && log ? span : 'var(--math-canvas-bg)'}
                    />
                    {!seen.includes(v) && (
                      <text x={X(v)} y="249" textAnchor="middle">
                        ?
                      </text>
                    )}
                  </>
                )}
              </g>
            ))}
            <path d={`M${X(x)} 254 l-6 10 h12 Z`} fill={mark} />
          </svg>
        </div>
        <div className="preset-pills">
          {[-1.25, -1, 0, 1, 1.25].map((v) => (
            <button
              key={v}
              aria-pressed={x === v}
              className={`btn btn-sm ${v === x ? 'is-selected' : ''}`}
              onClick={() => select(v)}
            >
              {v === 1 ? '+1' : v}
            </button>
          ))}
        </div>
        <label>
          Probe x = {x}
          <input
            type="range"
            className="range-slider"
            min="-1.25"
            max="1.25"
            step=".05"
            value={x}
            onChange={(e) => select(+e.target.value)}
          />
        </label>
        <label>
          Through degree N = {n} · Sum ≈ {fmt(probe.partialSum)}
          <input
            type="range"
            className="range-slider"
            min={1}
            max={max}
            value={n}
            onChange={(e) => setN(+e.target.value)}
          />
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Does the sum settle?</h2>
        <MathTex tex={model.targetTex} />
        <MathTex tex={model.seriesTex} />
        <div>
          The two rings show the same sum. The right plot follows it from degree 1 to 24. Both
          height scales adjust together as x moves.
        </div>
        {endpoint ? (
          <div className="insight-callout">
            <strong>At x = {x}</strong>
            <div>
              {log
                ? x === 1
                  ? '1 − ½ + ⅓ − ¼ + ⋯'
                  : '−1 − ½ − ⅓ − ¼ − ⋯'
                : x === 1
                  ? '1 + 1 + 1 + ⋯'
                  : '1 − 1 + 1 − 1 + ⋯'}
            </div>
            {log
              ? x === 1
                ? 'The steps alternate and shrink to zero. They trap ln 2. Fill this endpoint.'
                : 'Each doubling subtracts at least ½. The sums fall without bound. Leave this endpoint open.'
              : x === 1
                ? 'Each term adds 1. The sums grow without bound.'
                : 'The sums bounce between 0 and 1 forever, even though f(−1) = ½.'}
          </div>
        ) : (
          <div className="insight-callout">
            {entire
              ? 'For any fixed nonzero x, the next term’s magnitude is |x|/(n+1) times the current one. That factor tends to zero. At x = 0 only the constant survives.'
              : Math.abs(x) > 1
                ? 'Outside the band the terms eventually grow in magnitude. The sum cannot converge.'
                : 'Inside the band the powers shrink geometrically. At the ends, substitute first and test the resulting series.'}
          </div>
        )}
        {(entire || seen.length === 2) && <MathTex tex={model.intervalTex} />}
      </aside>
    </div>
  );
}
export default PowerSeriesConvergenceViz;
