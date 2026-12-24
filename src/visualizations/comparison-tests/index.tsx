import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { COMPARISON_MAX_N as max, COMPARISON_PRESETS, computeComparisonSummary } from './math';

const target = 'var(--math-curve)',
  benchmark = 'var(--math-secant)',
  mark = 'var(--math-parameter)';
const choices = ['a below b', 'a above b'];
const X = (n: number) => 24 + 14 * n;
const ratios = [
  String.raw`\frac{n^2}{n^2+2}`,
  String.raw`\frac{\sqrt n}{\sqrt n-0.3}`,
  String.raw`\frac{n}{n-0.5}`,
];

export function ComparisonTestsViz() {
  const [caseIndex, setCase] = useState(0);
  const [n, setN] = useState(3);
  const [guess, setGuess] = useState<number | null>(null);
  const [scale, setScale] = useState(false);
  const {
    rows,
    currentRow: q,
    meta,
    partialSumA,
    partialSumB,
  } = computeComparisonSummary(COMPARISON_PRESETS[caseIndex].id, n);
  const needed = meta.benchmarkConverges ? 0 : 1;
  const top = scale ? 2 : Math.max(rows[0].a, rows[0].b);
  const Y = (value: number) => 150 - (115 * value) / top;
  const zoom = 112 / Math.max(q.a, q.b);
  const sumScale =
    210 / Math.max(...['a', 'b'].map((k) => rows.reduce((s, p) => s + (k === 'a' ? p.a : p.b), 0)));
  function drag(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setN(clamp(Math.round((((e.clientX - rect.left) * 320) / rect.width - 24) / 14), 1, max));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {['n² + 2', '√n − 0.3', 'n² − 0.5n'].map((label, i) => (
            <button
              key={label}
              className={`btn btn-sm ${caseIndex === i ? 'is-selected' : ''}`}
              aria-pressed={caseIndex === i}
              onClick={() => {
                setCase(i);
                setN(3);
                setScale(false);
                setGuess(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="readout-row">
          <strong style={{ color: target }}>
            <MathTex tex={meta.aTex} />
          </strong>
          <strong style={{ color: benchmark }}>
            <MathTex tex={meta.bTex} />
          </strong>
        </div>
        <div>
          Σbₙ {meta.benchmarkConverges ? 'converges' : 'diverges'}. Which order would prove the same
          for Σaₙ by direct comparison?
        </div>
        <div className="preset-pills">
          {choices.map((label, i) => (
            <button
              key={label}
              aria-pressed={guess === i}
              className={`btn btn-sm ${guess === i ? 'is-selected' : ''}`}
              onClick={() => setGuess(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 295', maxWidth: 560, margin: 'auto' }}
            viewBox="0 0 320 295"
            role="img"
            aria-label="Paired terms, selected pair enlarged, and partial sums through the selected column"
            fill="var(--math-axis-label)"
            fontSize="11"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag(e);
            }}
            onPointerMove={drag}
          >
            <text x="8" y="16">
              {scale ? 'Each pair divided by its own bₙ' : 'Terms at their actual scale'}
            </text>
            <text x="309" y="16" textAnchor="end">
              n = {n}
            </text>
            <rect x={X(n) - 7} y="24" width="14" height="128" fill={mark} opacity=".15" />
            {[0, top / 2, top].map((v) => (
              <g key={v}>
                <text x="32" y={Y(v) + 3} textAnchor="end">
                  {+v.toFixed(2)}
                </text>
                <path d={`M34 ${Y(v)} H312`} stroke="var(--math-grid-major)" />
              </g>
            ))}
            {rows.map((p) => (
              <g key={p.index}>
                <rect
                  x={X(p.index) - 5}
                  y={Y(scale ? p.ratio : p.a)}
                  width="5"
                  height={150 - Y(scale ? p.ratio : p.a)}
                  fill={target}
                />
                <rect
                  x={X(p.index) + 1}
                  y={Y(scale ? 1 : p.b)}
                  width="5"
                  height={150 - Y(scale ? 1 : p.b)}
                  fill={benchmark}
                />
                <rect
                  x={X(p.index) + 2}
                  y={Y(scale ? 1 : p.b) + 1}
                  width="3"
                  height={Math.max(0, 148 - Y(scale ? 1 : p.b))}
                  fill="var(--math-canvas-bg)"
                />
                {(p.index === 1 || p.index % 5 === 0) && (
                  <text x={X(p.index)} y="164" textAnchor="middle">
                    {p.index}
                  </text>
                )}
              </g>
            ))}
            <path
              d={`M${X(n)} 151 L110 178 M${X(n)} 151 L154 178`}
              stroke={mark}
              strokeDasharray="2 3"
              fill="none"
            />
            <text x="8" y="189">
              Pair {n}
            </text>
            <rect x="76" y="179" width={zoom * q.a} height="10" fill={target} />
            <rect
              x="76.5"
              y="194.5"
              width={zoom * q.b - 1}
              height="9"
              stroke={benchmark}
              fill="none"
            />
            <text x="198" y="189">
              a ≈ {q.a.toFixed(5)}
            </text>
            <text x="198" y="204">
              b ≈ {q.b.toFixed(5)}
            </text>
            <text x="8" y="224">
              Partial sums through {n} · last piece marked
            </text>
            {(['a', 'b'] as const).map((k, i) => {
              const w = sumScale * (i ? partialSumB : partialSumA),
                c = i ? benchmark : target;
              return (
                <g key={k} transform={`translate(0,${234 + i * 28})`}>
                  <text x="6" y="11">
                    Σ{k}
                  </text>
                  <rect x="28" width={w} height="14" fill={c} opacity=".35" stroke={c} />
                  <rect x={28 + w - q[k] * sumScale} width={q[k] * sumScale} height="14" fill={c} />
                  <line x1={28 + w} x2={28 + w} y1="-2" y2="16" stroke={c} strokeWidth="1.5" />
                  <text x="246" y="11">
                    ≈ {(i ? partialSumB : partialSumA).toFixed(4)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <label>
          Drag across the pairs · n = {n}
          <input
            type="range"
            className="range-slider"
            min="1"
            max={max}
            value={n}
            onChange={(e) => setN(+e.target.value)}
          />
        </label>
        <button className="btn btn-sm" onClick={() => setScale(!scale)}>
          {scale ? 'Restore term heights' : 'Make every bₙ one unit'}
        </button>
        {scale && <div>aₙ/bₙ ≈ {q.ratio.toFixed(4)} · Limit = 1</div>}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Which sum sets the bound?</h2>
        <div>
          Drag across the solid a bars and outlined b bars. The enlarged pair uses one scale for
          both terms. Watch each pair add to the totals.
        </div>
        {guess === null ? (
          <div>Choose the order you need above. Does the given pair actually have that order?</div>
        ) : (
          <div className="insight-callout">
            <strong>{guess === needed ? 'That order works.' : 'Reverse that order.'}</strong>{' '}
            {needed === 0
              ? 'A convergent sum gives a ceiling for smaller positive terms.'
              : 'A divergent sum forces a larger one to grow without bound.'}
            <p>
              {caseIndex === 0
                ? 'Adding 2 to the denominator makes every a smaller. So Σaₙ converges.'
                : caseIndex === 1
                  ? 'Subtracting 0.3 from √n makes every a larger. So Σaₙ diverges.'
                  : 'Here a is larger. Being above a finite sum settles nothing. Can you bound a by a multiple of b?'}
            </p>
          </div>
        )}
        {scale && guess !== null && (
          <>
            <h3 className="panel-heading">Measure in units of bₙ</h3>
            <MathTex tex={String.raw`\frac{a_n}{b_n}=${ratios[caseIndex]}\to 1`} />
            <div>
              The ratio tends to a finite positive number. Eventually a lies between ½b and 2b, so
              both series {meta.benchmarkConverges ? 'converge' : 'diverge'}.{' '}
              {caseIndex === 2 ? 'In this case a ≤ 2b even at n = 1.' : ''}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
export default ComparisonTestsViz;
