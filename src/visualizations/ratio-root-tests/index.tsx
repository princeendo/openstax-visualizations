import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { RATIO_ROOT_PRESETS, computeRatioRootSequence, geometricWindow } from './math';
const main = 'var(--math-curve)',
  guide = 'var(--math-secant)',
  mark = 'var(--math-parameter)',
  threshold = 'var(--math-tangent)';
const max = 32;
const X = (i: number) => 20 + 9 * i;
export function RatioRootTestsViz() {
  const [m, setModel] = useState(RATIO_ROOT_PRESETS[0]);
  const [root, setRoot] = useState(false);
  const [n, setN] = useState(1);
  const [q, setQ] = useState(0.8);
  const [harmonic, setHarmonic] = useState(false);
  const [show, setShow] = useState(false);
  const pair = m.id === 'inconclusive-p';
  const points = computeRatioRootSequence(m.id, max);
  const Y = (v: number) => 175 - v * (root && m.id === 'factorial-win' ? 45 : 90);
  const value = (p: (typeof points)[number], other: boolean) =>
    other ? (root ? p.compRoot! : p.compRatio!) : root ? p.root : p.ratio;
  const explanation =
    root && m.id === 'factorial-win'
      ? 'At least half the factors of n! are at least n/2. So for n ≥ 2 its nth root is at least √(n/2). Dividing 3 by that growing denominator drives the root of the term to zero.'
      : root && m.id === 'exponential-blow'
        ? 'The nth root of n² approaches 1. The plotted root therefore approaches 1.35, even though its early values dip below 1.'
        : !root && m.id === 'root-power'
          ? 'The ratio is the next base times the nth power of the change factor between bases. That factor is 1 − 1/((3n+4)(2n+1)), whose nth power tends to 1. The next base tends to 2/3.'
          : m.description;
  const bars = geometricWindow(m.id, n, q, root, harmonic);
  const unit = 76 / Math.max(...bars.flatMap((b) => [b.actual, b.guide]));
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setN(clamp(Math.round((((e.clientX - rect.left) * 320) / rect.width - 20) / 9), 1, max));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {RATIO_ROOT_PRESETS.map((item) => (
            <button
              key={item.id}
              className={`btn btn-sm ${m === item ? 'is-selected' : ''}`}
              aria-pressed={m === item}
              onClick={() => {
                setModel(item);
                setRoot(item.id === 'root-power');
                setHarmonic(false);
                setShow(false);
                setN(1);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div>
          Will the terms eventually stay under a shrinking geometric ceiling? Drag across the dots.
        </div>
        <div className="preset-pills">
          {['Ratio', 'Root'].map((label, i) => (
            <button
              key={label}
              className={`btn btn-sm ${root === (i === 1) ? 'is-selected' : ''}`}
              aria-pressed={root === (i === 1)}
              onClick={() => setRoot(i === 1)}
            >
              {label}
            </button>
          ))}
          {pair && (
            <button className="btn btn-sm" onClick={() => setHarmonic(!harmonic)}>
              Inspect {harmonic ? '1/n²' : '1/n'}
            </button>
          )}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 335', maxWidth: 550, margin: 'auto' }}
            viewBox="0 0 320 335"
            role="img"
            aria-label="Factors against one and q above. Six terms and their geometric comparison below."
            fontSize="11"
            fill="var(--math-axis-label)"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={move}
          >
            <text x="8" y="15" fill={threshold}>
              Decision threshold = 1
            </text>
            <text x="306" y="15" textAnchor="end">
              {pair ? '● 1/n²   □ 1/n' : root ? 'nth root' : 'Successive ratio'}
            </text>
            {[0, 1, ...(root && m.id === 'factorial-win' ? [2, 3] : [])].map((v) => (
              <g key={v}>
                <text x="6" y={Y(v) + 4}>
                  {v}
                </text>
                <path
                  d={`M22 ${Y(v)} H314`}
                  stroke={v === 1 ? threshold : 'var(--math-grid-major)'}
                />
              </g>
            ))}
            <path d={`M22 ${Y(q)} H314`} stroke={guide} strokeWidth="2" strokeDasharray="5 3" />
            <text x="3" y={Y(q) + 4} fill={guide}>
              q
            </text>
            {points.map((p) => (
              <g key={p.n}>
                <circle cx={X(p.n)} cy={Y(value(p, false))} r="2.6" fill={main} />
                {pair && (
                  <rect
                    x={X(p.n) - 3}
                    y={Y(value(p, true)) - 3}
                    width="6"
                    height="6"
                    stroke={main}
                    fill="none"
                  />
                )}
                {(p.n === 1 || p.n % 8 === 0) && (
                  <text x={X(p.n)} y="190" textAnchor="middle">
                    {p.n}
                  </text>
                )}
              </g>
            ))}
            <circle
              cx={X(n)}
              cy={Y(value(points[n - 1], harmonic))}
              r="6"
              stroke={mark}
              strokeWidth="2"
              fill="none"
            />
            <path
              d={`M${X(n)} ${Y(value(points[n - 1], harmonic)) + 6} V175`}
              stroke={mark}
              strokeDasharray="2 3"
              fill="none"
            />
            <text x="8" y="210">
              Solid: {pair ? (harmonic ? '1/k' : '1/k²') : 'term'} · Outline:{' '}
              {root ? 'qᵏ' : 'geometric from first bar'}
            </text>
            {bars.map(({ k, actual, guide: g }, i) => (
              <g key={k} transform={`translate(${44 + i * 46},302)`}>
                <rect x="-13" y={-unit * actual} height={unit * actual} width="12" fill={main} />
                <rect x="1" y={-unit * g} height={unit * g} width="12" fill={guide} />
                <rect
                  x="3"
                  y={-unit * g + 2}
                  height={Math.max(0, unit * g - 4)}
                  width="8"
                  fill="var(--math-canvas-bg)"
                />
                <text y="18" textAnchor="middle">
                  {k}
                </text>
              </g>
            ))}
            <text x="6" y="320">
              k
            </text>
          </svg>
        </div>
        <label>
          n = {n} · {root ? 'Root' : 'Ratio'} ≈ {value(points[n - 1], harmonic).toFixed(4)}
          <input
            className="range-slider"
            type="range"
            min={1}
            max={max}
            value={n}
            onChange={(e) => setN(+e.target.value)}
          />
        </label>
        <label>
          Geometric factor q = {q}
          <input
            className="range-slider"
            type="range"
            min=".4"
            max=".85"
            step=".05"
            value={q}
            onChange={(e) => setQ(+e.target.value)}
          />
        </label>
        <button className="btn btn-sm" onClick={() => setShow(!show)}>
          {show ? 'Hide' : 'Reveal'} limit and verdict
        </button>
        {show && (
          <div className="insight-callout">
            <MathTex tex={m.limitTex} /> · Test{' '}
            {m.verdict === 'inconclusive'
              ? 'cannot decide'
              : m.verdict === 'converges'
                ? 'proves convergence'
                : 'proves divergence'}
            . {explanation}
          </div>
        )}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Can one factor cover the whole tail?</h2>
        <MathTex tex={m.termTex} />
        <MathTex
          tex={
            harmonic
              ? root
                ? 'b_n^{1/n}=n^{-1/n}'
                : String.raw`b_{n+1}/b_n=\frac{n}{n+1}`
              : root
                ? m.rootTex
                : m.ratioTex
          }
        />
        <div>
          {root
            ? 'A root at or below q means the term fits under q raised to its index. Compare the first pair.'
            : 'Start both bars at the selected term. The outline multiplies by q each step. If the ratio is at most q, the next solid bar fits.'}
        </div>
        <div>
          The lower view rescales as you move. A tiny positive bar can be too short to see. Find
          where the terms first fit. Do they keep fitting?
        </div>
        <div className="insight-callout">
          One good stretch can fool you. If the limiting factor is below 1, choose q strictly
          between it and 1. From some point on, a convergent geometric series bounds the tail.
        </div>
        <div>Try 1.35ⁿ/n². Then compare 1/n² and 1/n. Is staying below 1 enough?</div>
      </aside>
    </div>
  );
}
export default RatioRootTestsViz;
