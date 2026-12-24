import { useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { ALTERNATING_PRESETS, computeAlternatingSteps } from './math';

const sum = 'var(--math-area)',
  bound = 'var(--math-tangent)',
  goal = 'var(--math-secant)',
  mark = 'var(--math-parameter)';
const X = (value: number) => 40 + 520 * (value - 0.5);
const Y = (k: number) => 22 + 10 * k;
const max = 20;
export function AlternatingSeriesViz() {
  const [model, setModel] = useState(ALTERNATING_PRESETS[0]);
  const [n, setN] = useState(4);
  const [tol, setTol] = useState(0.1);
  const [check, setCheck] = useState(false);
  const rows = computeAlternatingSteps(model.id, max);
  const q = rows[n - 1];
  const first = rows.find((s) => s.nextBk <= tol)!.k;
  const scale = 205 / Math.max(q.nextBk, tol);
  const left = q.isOdd ? 285 : 80;
  const dir = q.isOdd ? -1 : 1;
  const stop = left + dir * scale * q.nextBk;
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    setN(clamp(Math.round((((e.clientY - r.top) * 330) / r.height - 22) / 10), 1, max));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {ALTERNATING_PRESETS.map((m) => (
            <button
              key={m.id}
              className={`btn btn-sm ${m === model ? 'is-selected' : ''}`}
              aria-pressed={m === model}
              onClick={() => {
                setModel(m);
                setCheck(false);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div>Find the first N whose next step fits the tolerance. Drag down the rows.</div>
        <div className="preset-pills">
          Tolerance{' '}
          {[0.2, 0.1, 0.05].map((v) => (
            <button
              key={v}
              className={`btn btn-sm ${v === tol ? 'is-selected' : ''}`}
              aria-pressed={v === tol}
              onClick={() => {
                setTol(v);
                setCheck(false);
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 320 330"
            className="viz-svg"
            style={{ aspectRatio: '320 / 330', maxWidth: 510, margin: 'auto', cursor: 'ns-resize' }}
            role="img"
            aria-label="Nested intervals from each partial sum to the next. The selected interval and tolerance share a common scale below."
            fill="var(--math-axis-label)"
            fontSize="11"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={move}
          >
            <text x="8" y="14">
              N
            </text>
            {[0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => (
              <g key={v}>
                <text x={X(v)} y="14" textAnchor="middle">
                  {v}
                </text>
                <path d={`M${X(v)} 20 V228`} stroke="var(--math-grid-major)" />
              </g>
            ))}
            <rect x="3" y={Y(n) - 5} width="311" height="10" fill={mark} opacity=".17" />
            {rows.map((s) => (
              <g key={s.k}>
                {(s.k === n || (s.k % 5 === 0 && Math.abs(n - s.k) > 1)) && (
                  <text x="8" y={Y(s.k) + 4} fill={s.k === n ? mark : undefined}>
                    {s.k}
                  </text>
                )}
                <path
                  d={`M${X(s.partialSum)} ${Y(s.k)} H${X(s.nextPartialSum)}`}
                  stroke={s.k === n ? bound : sum}
                  strokeWidth={s.k === n ? 5 : 2}
                />
                {s.k < max && (
                  <path d={`M${X(s.nextPartialSum)} ${Y(s.k)} v10`} stroke={sum} opacity=".55" />
                )}
                <circle
                  cx={X(s.partialSum)}
                  cy={Y(s.k)}
                  r={s.k === n ? 4 : 2.6}
                  fill={s.k === n ? mark : sum}
                />
              </g>
            ))}
            {check && (
              <path
                d={`M${X(model.trueSum)} 20 V228`}
                stroke="var(--math-axis-label)"
                strokeDasharray="3 2"
              />
            )}
            <text x="8" y="246">
              Row {n} rescaled · start at the tall tick
            </text>
            <text x="7" y="269">
              Next step
            </text>
            <text x="7" y="295">
              Tolerance
            </text>
            <path d={`M${left} 265 H${stop}`} stroke={bound} strokeWidth="4" />
            <path
              d={`M${left} 291 h${dir * scale * tol}`}
              stroke={goal}
              strokeWidth="4"
              strokeDasharray="5 2"
            />
            <path d={`M${left + dir * scale * tol} 255 v44`} stroke={goal} />
            <path d={`M${left} 255 v20`} stroke={mark} strokeWidth="1" />
            <path d={`M${stop} 259 v12`} stroke={bound} strokeWidth="1" />
            {check && (
              <path
                d={`M${left + dir * scale * q.absError} 274 v10`}
                stroke="var(--math-axis-label)"
                strokeWidth="2"
                strokeDasharray="3 2"
              />
            )}
            <text x="8" y="319">
              S{n} ≈ {q.partialSum.toFixed(5)} · Next width ≈ {q.nextBk.toFixed(5)}
            </text>
          </svg>
        </div>
        <label>
          Terms kept · N = {n}
          <input
            className="range-slider"
            type="range"
            min={1}
            max={max}
            value={n}
            onChange={(e) => setN(+e.target.value)}
          />
        </label>
        <button className="btn btn-sm" onClick={() => setCheck(!check)}>
          {check ? 'Hide answer' : 'Check my N'}
        </button>
        {check && (
          <div className="insight-callout">
            {n === first
              ? 'First fit.'
              : n < first
                ? 'The next step is still too long.'
                : 'This works, but an earlier row also fits.'}{' '}
            The first N with bₙ₊₁ ≤ {tol} is {first}. Actual error ≈ {q.absError.toFixed(5)}. The
            dashed vertical marks the sum.
          </div>
        )}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">How far could the sum move?</h2>
        <div>
          Start at 1. Subtract the second term’s magnitude, add the third and keep alternating.
        </div>
        <MathTex tex={model.termTex} />
        <div>
          Each dot is a partial sum. Follow its horizontal step to the next row’s dot. Can any later
          dot escape the selected interval?
        </div>
        <div className="insight-callout">
          Each step reverses direction and gets shorter. As the lengths go to zero, the sum is
          trapped between Sₙ and Sₙ₊₁. The first omitted step gives a bound on the error.
        </div>
        <div>Switch to 1/n² with the same tolerance. How many terms can you leave out?</div>
        {check && (
          <>
            <MathTex tex={model.formulaTex} />
            <div>
              The actual error can pass your test before the bound does. The guarantee uses only the
              next term.
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
export default AlternatingSeriesViz;
