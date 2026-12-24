import { useRef, useState } from 'react';
import { SeriesChoice } from './SeriesChoice';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  computeIntegralTestSummary,
  evaluateTerm,
  sampleIntegralCurve,
  type StaircaseShiftMode,
} from './math';

const examples = [
  { name: 'n/(2n+1)', p: 0 },
  { name: '1/n', p: 1 },
  { name: '1/n²', p: 2 },
];
const axis = 'var(--math-axis-label)';
const term = 'var(--math-curve)';
const integral = 'var(--math-secant)';
const sum = 'var(--math-area)';
const initial = 'var(--math-parameter)';
const X = (x: number) => 30 + 27 * (x - 1);
const Y = (y: number) => 193 - 155 * y;

export function DivergenceIntegralTestsViz() {
  const [p, setP] = useState(0);
  const [N, setN] = useState(6);
  const [mode, setMode] = useState<'terms' | 'checked' | StaircaseShiftMode>('terms');
  const dragging = useRef(false);
  const id = p === 0 ? 'div-test' : 'p-series';
  const bars = mode === 'left' || mode === 'right';
  const view = computeIntegralTestSummary(id, N, p, bars ? mode : 'left');
  const { integralEnd, integralValue, partialSum, converges, termLimit } = view;
  const curve = sampleIntegralCurve(id, p, 1, integralEnd)
    .map((point) => `${X(point.x)},${Y(point.y)}`)
    .join(' ');
  const terms = Array.from({ length: N }, (_, i) => i + 1);
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragging.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setN(clamp(1 + Math.round((((e.clientX - rect.left) * 320) / rect.width - 30) / 27), 3, 10));
  }
  return (
    <>
      <SeriesChoice />
      <div className="viz-workspace">
        <div className="surface-card viz-stage-card">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 5 }}>
            {examples.map((ex) => (
              <button
                key={ex.name}
                className={`btn btn-sm ${ex.p === p ? 'is-selected' : ''}`}
                aria-pressed={ex.p === p}
                style={{ display: 'grid', padding: 4 }}
                onClick={() => {
                  setP(ex.p);
                  setMode('terms');
                }}
              >
                {ex.name}
                <svg
                  viewBox="0 0 80 40"
                  style={{ width: '100%', maxWidth: 135, margin: 'auto' }}
                  aria-hidden="true"
                >
                  <path d="M2 37H78" stroke={axis} />
                  {Array.from({ length: 10 }, (_, i) => (
                    <line
                      key={i}
                      x1={4 + 8 * i}
                      x2={4 + 8 * i}
                      y1={37}
                      y2={37 - 34 * evaluateTerm(ex.p === 0 ? 'div-test' : 'p-series', i + 1, ex.p)}
                      stroke={term}
                      strokeWidth={4}
                    />
                  ))}
                </svg>
              </button>
            ))}
          </div>
          <div>
            {bars
              ? 'Which placement puts the bars under the curve?'
              : 'Which series can you rule out just from its terms?'}{' '}
            Drag across the plot to change N.
          </div>
          <div className="preset-pills">
            {mode === 'terms' ? (
              <button className="btn btn-sm" onClick={() => setMode('checked')}>
                Check term limit
              </button>
            ) : mode === 'checked' ? (
              <>
                <strong>{p === 0 ? 'Diverges' : 'Inconclusive'}</strong>
                {p > 0 && (
                  <button className="btn btn-sm" onClick={() => setMode('left')}>
                    Try integral test
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  className={`btn btn-sm ${mode === 'left' ? 'is-selected' : ''}`}
                  aria-pressed={mode === 'left'}
                  onClick={() => setMode('left')}
                >
                  Extend right
                </button>
                <button
                  className={`btn btn-sm ${mode === 'right' ? 'is-selected' : ''}`}
                  aria-pressed={mode === 'right'}
                  onClick={() => setMode('right')}
                >
                  Extend left
                </button>
                <button className="btn btn-sm" onClick={() => setMode('checked')}>
                  Terms
                </button>
              </>
            )}
          </div>
          <div className="svg-stage-wrap">
            <svg
              className="viz-svg"
              role="img"
              aria-label="Term heights and unit rectangles with shared corners. The dashed vertical line marks N."
              viewBox="0 0 320 220"
              style={{ aspectRatio: '320 / 220', cursor: 'ew-resize' }}
              fontSize={12}
              fill={axis}
              onPointerDown={(e) => {
                dragging.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                move(e);
              }}
              onPointerMove={move}
              onLostPointerCapture={() => (dragging.current = false)}
            >
              <text x={30} y={17} fill={term}>
                {p === 0 ? 'aₙ = n/(2n+1)' : `aₙ = 1/n^${p}`}
              </text>
              {mode === 'checked' && (
                <text x={187} y={17} fill={integral}>
                  Term limit {termLimit}
                </text>
              )}
              {bars && (
                <text x={184} y={17} fill={integral}>
                  f(x) = 1/x^{p}
                </text>
              )}
              {[0, 0.5, 1].map((v) => (
                <g key={v}>
                  <line
                    x1={30}
                    x2={300}
                    y1={Y(v)}
                    y2={Y(v)}
                    stroke={v === 0 ? axis : 'var(--math-grid-major)'}
                  />
                  <text x={21} y={Y(v) + 4} textAnchor="end">
                    {v}
                  </text>
                </g>
              ))}
              {Array.from({ length: 11 }, (_, i) => (
                <text
                  key={i}
                  x={X(i + 1)}
                  y={212}
                  textAnchor="middle"
                  fill={i + 1 === N ? initial : axis}
                >
                  {i + 1}
                </text>
              ))}
              {mode === 'checked' && (
                <path
                  d={`M30 ${Y(termLimit)}H300`}
                  stroke={integral}
                  strokeDasharray="4 3"
                  strokeWidth={2}
                />
              )}
              {bars && (
                <>
                  <polygon
                    points={`30,193 ${curve} ${X(integralEnd)},193`}
                    fill={integral}
                    opacity=".14"
                  />
                  {view.bars.map((b) => (
                    <rect
                      key={b.index}
                      x={X(b.x0)}
                      width={27}
                      y={Y(b.height)}
                      height={155 * b.height}
                      fill={sum}
                      fillOpacity=".28"
                      stroke={sum}
                    />
                  ))}
                  <polyline points={curve} fill="none" stroke={integral} strokeWidth={2} />
                </>
              )}
              <path d={`M${X(N)} 29V193`} stroke={initial} strokeDasharray="4 3" />
              {terms.map((n) => {
                const y = Y(evaluateTerm(id, n, p));
                return (
                  <g key={n}>
                    {(!bars || (mode === 'right' && n === 1)) && (
                      <line x1={X(n)} x2={X(n)} y1={193} y2={y} stroke={term} strokeWidth={2} />
                    )}
                    <circle cx={X(n)} cy={y} r={3} fill={term} />
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="readout-row">
            <span>
              Term {N} ≈ {evaluateTerm(id, N, p).toFixed(4)}
            </span>
            <span>Sum ≈ {partialSum.toFixed(4)}</span>
          </div>
          <label>
            Terms N = {N}
            <input
              type="range"
              className="range-slider"
              min="3"
              max="10"
              value={N}
              onChange={(e) => setN(+e.target.value)}
            />
          </label>
          {bars && (
            <label>
              Power p = {p.toFixed(1)}
              <input
                type="range"
                className="range-slider"
                min=".5"
                max="2.5"
                step=".1"
                value={p}
                onChange={(e) => setP(+e.target.value)}
              />
            </label>
          )}
        </div>
        <aside className="surface-card viz-guide-panel">
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">
            {bars ? 'Turn terms into areas' : 'How small are the steps?'}
          </h2>
          {!bars ? (
            <div>
              The dots are the steps added to the sum. If the sum settles, the difference between
              consecutive sums must approach zero.
            </div>
          ) : (
            <div>
              Each unit-wide rectangle starts at a dot. Its area equals the term. The curve is
              positive, continuous and decreasing for x ≥ 1.
            </div>
          )}
          {mode === 'checked' && (
            <div className="insight-callout">
              {p === 0
                ? 'Divide top and bottom by n. The terms approach ½, so the sum keeps taking steps that never shrink to zero.'
                : 'The terms approach zero. Both 1/n and 1/n² pass this check. Does that mean both sums converge?'}
            </div>
          )}
          {bars && (
            <>
              <div>
                {mode === 'left'
                  ? 'From each left endpoint the rectangle reaches over the curve. The integral is a lower bound.'
                  : 'From each right endpoint the rectangle fits under the curve. Add the first term separately for an upper bound.'}
              </div>
              <MathTex
                tex={
                  mode === 'left'
                    ? String.raw`\int_1^{${integralEnd}} x^{-${p}}\,dx < S_{${N}}`
                    : String.raw`S_{${N}} < 1+\int_1^{${N}} x^{-${p}}\,dx`
                }
              />
              <div>
                {mode === 'left'
                  ? `${integralValue.toFixed(4)} < ${partialSum.toFixed(4)}`
                  : `${partialSum.toFixed(4)} < 1 + ${integralValue.toFixed(4)}`}
              </div>
              <div className="insight-callout">
                {mode === 'left'
                  ? converges
                    ? 'A bounded lower estimate cannot prove the sum converges. Extend the rectangles left.'
                    : p === 1
                      ? 'The area is ln(N + 1), which grows without bound. The sum above it diverges too.'
                      : 'Since 1 − p > 0, the integral grows without bound like a positive power of N. The sum above it diverges too.'
                  : converges
                    ? `The integral approaches 1/(p − 1) ≈ ${view.improperIntegralBound!.toFixed(3)}. The sums grow but stay below 1 + 1/(p − 1), so the series converges.`
                    : 'An unbounded upper estimate cannot prove divergence. Extend the rectangles right.'}
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
export default DivergenceIntegralTestsViz;
