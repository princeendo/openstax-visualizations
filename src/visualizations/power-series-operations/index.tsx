import { useRef, useState, useId } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  MAX_OPS_N as max,
  POWER_OPS_PRESETS as modes,
  operationRows,
  evaluatePowerOpTarget,
  samplePowerOpPartialSum,
  samplePowerOpTargetSegments,
} from './math';

const X = (x: number) => 172 + 100 * x;
const K = (k: number) => 48 + 14 * k;
const base = 'var(--math-curve)',
  result = 'var(--math-secant)',
  probe = 'var(--math-parameter)',
  axis = 'var(--math-axis-label)';
const fmt = (v: number) => Number(v.toPrecision(4));
const plotY = (v: number) => 224 - 31 * v;
function heightLabel(v: number) {
  if (!Number.isFinite(v)) return 'undefined';
  const side = plotY(v) < 126 ? ' (above plot)' : plotY(v) > 297 ? ' (below plot)' : '';
  return '≈ ' + fmt(v) + side;
}
export function PowerSeriesOperationsViz() {
  const [model, setModel] = useState(modes[1]);
  const [x, setX] = useState(-1);
  const [n, setN] = useState(5);
  const [curves, setCurves] = useState(false);
  const clip = useId();
  const drag = useRef<'x' | 'n' | null>(null);
  const id = model.id,
    diff = id === 'diff-sq',
    atan = id === 'sub-atan';
  const rows = operationRows(id, x);
  const picked = rows[n];
  const target = evaluatePowerOpTarget(id, x);
  const image = diff
    ? 'kx^{k-1}'
    : atan
      ? String.raw`(-1)^k\frac{x^{2k+1}}{2k+1}`
      : String.raw`\frac{x^{k+1}}{k+1}`;
  const interval = Math.abs(x) === 1;
  const t = (pts: { x: number; y: number }[]) =>
    pts.map((p) => [X(p.x), plotY(p.y)].join(',')).join(' ');
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = ((e.clientX - rect.left) * 320) / rect.width;
    const v = ((e.clientY - rect.top) * 320) / rect.height;
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = v < 109 || curves ? 'x' : 'n';
    }
    if (drag.current === 'x') {
      const a = clamp(Math.round((u - 172) / 5) / 20, -1.25, 1.25);
      setX(v < 109 && Math.abs(Math.abs(a) - 1) < 0.09 ? Math.sign(a) : a);
    } else if (drag.current === 'n') setN(clamp(Math.round((u - 48) / 14), 0, max));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {[modes[1], modes[2], modes[0]].map((m) => (
            <button
              className={`btn btn-sm ${m === model ? 'is-selected' : ''}`}
              key={m.id}
              aria-pressed={m === model}
              onClick={() => setModel(m)}
            >
              {m.id === 'diff-sq'
                ? 'Differentiate'
                : m.id === 'sub-atan'
                  ? 'Substitute, integrate'
                  : 'Integrate'}
            </button>
          ))}
        </div>
        <div>
          Both radii are 1. Must both sums settle at the same endpoints? Drag along either interval.
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 320 320"
            className="viz-svg"
            style={{ aspectRatio: '1', maxWidth: 550, margin: 'auto' }}
            role="img"
            aria-label="Two convergence intervals share x. Compare the geometric series with its transformed terms."
            fontSize="11"
            fill={axis}
            onPointerDown={move}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <path
              d={`M${X(x)} 22 V${curves ? 298 : 89}`}
              stroke={probe}
              strokeWidth="2"
              strokeDasharray="3 2"
            />
            {[-1, 0, 1].map((v) => (
              <text key={v} x={X(v)} y="15" textAnchor="middle">
                {v}
              </text>
            ))}
            {['Original', 'Result'].map((label, i) => (
              <g key={i} transform={`translate(0,${35 + i * 35})`}>
                <text x="5" y="4" fill={i ? result : base}>
                  {label}
                </text>
                <path d="M72 0 H272" stroke={i ? result : base} strokeWidth="3" />
                {[-1, 1].map((v) => (
                  <circle
                    key={v}
                    cx={X(v)}
                    cy="0"
                    r="5"
                    stroke={i ? result : base}
                    strokeWidth="2"
                    fill={
                      i && (v < 0 ? model.leftClosed : model.rightClosed)
                        ? result
                        : 'var(--math-canvas-bg)'
                    }
                  />
                ))}
                <circle cx={X(x)} cy="0" r="9" stroke={probe} fill="none" strokeWidth="1.6" />
              </g>
            ))}
            <text x="172" y="99" textAnchor="middle">
              ○ excludes · ● includes
            </text>
            {curves ? (
              <g>
                <defs>
                  <clipPath id={clip}>
                    <rect x="47" y="126" width="250" height="171" />
                  </clipPath>
                </defs>
                <text x="8" y="120">
                  Function and dashed transformed polynomial
                </text>
                <path d="M47 224 H297 M172 126 V298" stroke={axis} />
                {[-2, 0, 2].map((v) => (
                  <text key={v} x="35" y={228 - 31 * v} textAnchor="end">
                    {v}
                  </text>
                ))}
                <g clipPath={`url(#${clip})`} fill="none">
                  {samplePowerOpTargetSegments(id, -1.25, 1.25).map((pts, i) => (
                    <polyline key={i} points={t(pts)} stroke={base} strokeWidth="2" />
                  ))}
                  <polyline
                    points={
                      n === 0
                        ? t([
                            { x: -1.25, y: diff ? 0 : -1.25 },
                            { x: 1.25, y: diff ? 0 : 1.25 },
                          ])
                        : t(
                            samplePowerOpPartialSum(
                              id,
                              -1.25,
                              1.25,
                              id === 'integrate-ln' ? n + 1 : n,
                            ),
                          )
                    }
                    stroke={result}
                    strokeDasharray="5 3"
                    strokeWidth="2.5"
                  />
                  {Number.isFinite(target) && (
                    <circle cx={X(x)} cy={plotY(target)} r="6" stroke={base} strokeWidth="2" />
                  )}
                  <circle cx={X(x)} cy={plotY(picked.result)} r="4" fill={probe} />
                </g>
              </g>
            ) : (
              <>
                <path
                  d={`M${K(n)} 133 V196 M${K(n)} 226 V293`}
                  stroke={probe}
                  strokeDasharray="3 3"
                />
                {(['parent', 'result'] as const).map((key, i) => {
                  const values = rows.map((r) => r[key]);
                  const lo = Math.min(0, ...values),
                    hi = Math.max(0, ...values);
                  const Y = (v: number) => 190 + 96 * i - (55 * (v - lo)) / (hi - lo || 1);
                  const color = i ? result : base;
                  return (
                    <g key={key}>
                      <text x="8" y={121 + i * 96} fill={color}>
                        {i ? 'Result' : 'Original'} sum ≈ {fmt(values[n])}
                      </text>
                      <path d={`M44 ${Y(0)} H305`} stroke="var(--math-axis)" />
                      <text x="40" y={Y(hi) + 4} textAnchor="end">
                        {+hi.toPrecision(3)}
                      </text>
                      {lo !== hi && (
                        <text x="40" y={Y(lo) + 4} textAnchor="end">
                          {+lo.toPrecision(3)}
                        </text>
                      )}
                      <polyline
                        points={values.map((v, k) => [K(k), Y(v)].join(',')).join(' ')}
                        fill="none"
                        stroke={color}
                        strokeWidth="1.5"
                      />
                      {values.map((v, k) => (
                        <circle
                          key={k}
                          cx={K(k)}
                          cy={Y(v)}
                          r={k === n ? 4 : 2}
                          fill={k === n ? probe : color}
                        />
                      ))}
                    </g>
                  );
                })}
                {[0, 3, 6, 9, 12, 15, 18].map((k) => (
                  <text key={k} x={K(k)} y="307" textAnchor="middle">
                    {k}
                  </text>
                ))}
                <text x="18" y="307">
                  k
                </text>
              </>
            )}
          </svg>
        </div>
        {curves && (
          <div>
            <div style={{ color: base }}>Function {heightLabel(target)}</div>
            <div style={{ color: result }}>Transformed sum {heightLabel(picked.result)}</div>
          </div>
        )}
        <div className="preset-pills">
          {[-1, -0.5, 1].map((v) => (
            <button key={v} className="btn btn-sm" onClick={() => setX(v)}>
              x = {v}
            </button>
          ))}
          <button className="btn btn-sm" onClick={() => setCurves(!curves)}>
            {curves ? 'Compare sums' : 'See curves'}
          </button>
        </div>
        <label>
          x = {x}
          <input
            className="range-slider"
            type="range"
            min="-1.25"
            max="1.25"
            step=".05"
            value={x}
            onChange={(e) => setX(+e.target.value)}
          />
        </label>
        <label>
          Through original power k = {n}
          <input
            className="range-slider"
            type="range"
            min="0"
            max={max}
            value={n}
            onChange={(e) => setN(+e.target.value)}
          />
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">What happens to one term?</h2>
        <MathTex
          tex={String.raw`${n === 0 ? '1' : 'x^k'} \longmapsto ${diff && n === 0 ? '0' : image}`}
        />
        <div>
          At k = {n}, the term changes from {fmt(picked.term)} to {fmt(picked.image)} (rounded).
        </div>
        <div>
          {atan
            ? 'Replace the input by −t², then integrate from 0 to x.'
            : diff
              ? 'The constant disappears. Each higher power supplies its exponent as a multiplier.'
              : 'Integrate from 0 to x. Each power gains one degree and divides by that new degree.'}
        </div>
        <MathTex tex={model.operationStepTex + '=' + model.targetTex} />
        <div className="insight-callout">
          {interval
            ? diff
              ? 'At either end the new terms have magnitude k. They cannot approach zero.'
              : atan
                ? 'The odd denominators shrink the alternating steps at both ends. The sums approach ±π/4.'
                : x === -1
                  ? 'The original sums bounce between 1 and 0. Dividing by the new degree turns those jumps into shrinking alternating steps toward −ln 2.'
                  : 'Every new term is positive here. The harmonic sum grows without bound even though its steps shrink.'
            : Math.abs(x) < 1
              ? 'Both sums settle here. Try moving to −1, then +1.'
              : 'Both series diverge here. Having a function value does not guarantee that the series reaches it.'}
        </div>
        <div>
          {curves
            ? 'Drag across the curves to change x. Increase k and watch where the dashed polynomial follows the function.'
            : 'Drag across the sums to follow the same original power. The rows use separate height scales. Compare how the jumps change within each row.'}
        </div>
      </aside>
    </div>
  );
}
export default PowerSeriesOperationsViz;
