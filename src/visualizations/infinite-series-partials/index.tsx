import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  SERIES_PRESETS,
  getSeriesPreset,
  getSeriesLimit,
  seriesSteps,
  type SeriesPresetId,
} from './math';

const axis = 'var(--math-axis-label)';
const termColor = 'var(--math-curve)';
const benchmark = 'var(--math-secant)';
const partial = 'var(--math-area)';
const current = 'var(--math-parameter)';
const stages = ['Terms', 'Stack groups', 'Lift to sums'];

export function InfiniteSeriesPartialsViz() {
  const [preset, setPreset] = useState<SeriesPresetId>('harmonic');
  const [position, setPosition] = useState(0);
  const [index, setIndex] = useState(3);
  const [r, setR] = useState(0.5);
  const dragging = useRef(false);
  const harmonic = preset === 'harmonic';
  const steps = seriesSteps(preset, r);
  const step = steps[index];
  const limit = getSeriesLimit(preset, r);
  const width = 278 / steps.length;
  const X = (i: number) => 32 + i * width;
  const stack = harmonic ? Math.min(position, 1) : 1;
  const lift = harmonic ? Math.max(0, position - 1) : position / 2;
  const ceiling = harmonic ? 4.4 : Math.max(...steps.map((s) => s.total), limit ?? 0, 1) * 1.12;
  const floor = preset === 'geometric' && r < 0 ? r * 1.1 : 0;
  const scale = 207 / (ceiling - floor);
  const Y = (y: number) => 28 + (ceiling - y) * scale;
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragging.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setIndex(
      clamp(
        Math.floor((((e.clientX - rect.left) * 320) / rect.width - 32) / width),
        0,
        steps.length - 1,
      ),
    );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            {SERIES_PRESETS.map((p) => (
              <button
                key={p.id}
                className={`btn btn-sm ${p.id === preset ? 'is-selected' : ''}`}
                aria-pressed={p.id === preset}
                onClick={() => {
                  setPreset(p.id);
                  setIndex(3);
                  setPosition(0);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <MathTex tex={getSeriesPreset(preset).termTex} />
        </div>
        <div>
          {harmonic
            ? 'Will the terms from 5 to 8 stack as high as ½?'
            : 'Predict the next step before lifting the terms.'}{' '}
          Drag across the columns to choose N.
        </div>
        <div className="preset-pills">
          {stages.map((label, i) =>
            !harmonic && i === 1 ? null : (
              <button
                key={i}
                className={`btn btn-sm ${position === i ? 'is-selected' : ''}`}
                aria-pressed={position === i}
                onClick={() => setPosition(i)}
              >
                {label}
              </button>
            ),
          )}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 320 264"
            style={{ aspectRatio: '320 / 264', cursor: 'ew-resize' }}
            role="img"
            aria-label="Term bars stack within each column and rise to the previous partial sum."
            fill={axis}
            fontSize={12}
            onPointerDown={(e) => {
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (dragging.current = false)}
          >
            <text x={32} y={16} fill={current}>
              N = {step.n}
            </text>
            {harmonic && (
              <text x={104} y={16} fill={benchmark}>
                ┄ ½ above each base
              </text>
            )}
            {limit !== null && (
              <text x={104} y={16} fill={benchmark}>
                ┄ Limit {Number(limit.toPrecision(4))}
              </text>
            )}
            {Array.from(
              { length: Math.floor(ceiling / (ceiling > 5 ? 2 : 1)) + 1 },
              (_, k) => k * (ceiling > 5 ? 2 : 1),
            ).map((v) => (
              <g key={v}>
                <path d={`M32 ${Y(v)}H310`} stroke={v === 0 ? axis : 'var(--math-grid-major)'} />
                <text x={24} y={Y(v) + 4} textAnchor="end">
                  {v}
                </text>
              </g>
            ))}
            {steps.map(({ n, parts, previous, total }, i) => {
              const left = X(i) + 2;
              const base = previous * lift;
              const w = width - 4;
              const col = w / parts.length;
              return (
                <g key={i}>
                  {i === index && (
                    <rect
                      x={left - 1}
                      y={24}
                      width={w + 2}
                      height={214}
                      fill={current}
                      opacity={0.07}
                    />
                  )}
                  {i <= index && (
                    <>
                      <rect
                        x={left}
                        width={w}
                        y={Y(base)}
                        height={base * scale}
                        fill={partial}
                        opacity=".2"
                      />
                      {parts.map((p, j) => {
                        const y0 = base + stack * (p.partialSum - previous - p.term);
                        return (
                          <rect
                            key={p.index}
                            x={left + j * col * (1 - stack)}
                            width={col * 0.85 * (1 - stack) + w * stack}
                            y={Y(y0 + Math.max(0, p.term))}
                            height={Math.abs(p.term) * scale}
                            fill={p.term < 0 ? 'var(--math-tangent)' : termColor}
                            opacity={j % 2 ? 0.65 : 0.95}
                          />
                        );
                      })}
                      {harmonic && (
                        <line
                          x1={left}
                          x2={left + w}
                          y1={Y(base + 0.5)}
                          y2={Y(base + 0.5)}
                          stroke={benchmark}
                          strokeDasharray="4 2"
                          strokeWidth={1.8}
                        />
                      )}
                      {lift === 1 && (
                        <line
                          x1={left}
                          x2={left + w + 2}
                          y1={Y(total)}
                          y2={Y(total)}
                          stroke={partial}
                          strokeWidth={2}
                        />
                      )}
                    </>
                  )}
                  <text
                    x={left + w / 2}
                    y={255}
                    textAnchor="middle"
                    fill={i === index ? current : axis}
                  >
                    {n}
                  </text>
                </g>
              );
            })}
            {limit !== null && (
              <path
                d={`M32 ${Y(limit)}H310`}
                stroke={benchmark}
                strokeDasharray="5 3"
                strokeWidth={1.5}
              />
            )}
            <text x={13} y={255}>
              N
            </text>
          </svg>
        </div>
        <label>
          {harmonic ? 'Stack, then lift' : 'Lift terms onto the previous sum'}
          <input
            type="range"
            className="range-slider"
            min={0}
            max={2}
            step=".02"
            value={position}
            onChange={(e) => setPosition(+e.target.value)}
          />
        </label>
        <label>
          Through N = {step.n}
          <input
            type="range"
            className="range-slider"
            min={0}
            max={steps.length - 1}
            value={index}
            aria-valuetext={String(step.n)}
            onChange={(e) => setIndex(+e.target.value)}
          />
        </label>
        {preset === 'geometric' && (
          <label>
            Ratio r = {r.toFixed(2)}
            <input
              type="range"
              className="range-slider"
              min="-.85"
              max="1.15"
              step=".05"
              value={r}
              onChange={(e) => setR(+e.target.value)}
            />
          </label>
        )}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">
          {harmonic ? 'How much does doubling add?' : 'Each term becomes a step'}
        </h2>
        {harmonic ? (
          <div>
            The first column holds 1. Each new column doubles the number of terms counted so far.
            Its label is the last denominator.
          </div>
        ) : (
          <div>
            The height of a bar is the size of a term. Lift the bars and each begins at the previous
            sum. Negative terms step down.
          </div>
        )}
        <div className="math-readout-box">
          <div>
            Term {step.n} ≈ {Number(step.parts.at(-1)!.term.toPrecision(4))}
          </div>
          {harmonic && position >= 1 && (
            <div>
              Block {step.parts[0].index}–{step.n} ≈ {step.rise.toFixed(4)}
            </div>
          )}
          {lift === 1 && (
            <div>
              Sum through {step.n} ≈ {step.total.toFixed(4)}
            </div>
          )}
        </div>
        {harmonic ? (
          <div className="insight-callout">
            {position < 1 ? (
              'Stack the bars within each column. Watch the dashed half-unit line.'
            ) : step.n === 1 ? (
              'Add the next column to start doubling.'
            ) : (
              <>
                Each of these {step.parts.length} terms is at least 1/{step.n}. Together they add at
                least {step.parts.length}/{step.n} = ½.{' '}
                {lift === 1
                  ? 'There are infinitely many such steps, so no ceiling can hold the sums.'
                  : 'Lift the stacks. Will the staircase flatten out?'}
              </>
            )}
          </div>
        ) : preset === 'telescoping' ? (
          <div className="insight-callout">
            Every negative fraction cancels with the next positive one.{' '}
            <MathTex tex={String.raw`S_{${step.n}}=1-\frac{1}{${step.n + 1}}`} />
          </div>
        ) : (
          <div className="insight-callout">
            {r >= 1 ? (
              'The terms never shrink to zero.'
            ) : r === 0 ? (
              'Only the first term survives.'
            ) : (
              <>
                Each step multiplies the remaining signed gap by r.{' '}
                {r < 0
                  ? 'Its sign flips, so the sums cross the limit each time.'
                  : 'The sums approach the limit from below.'}{' '}
                <MathTex tex="S_{\infty}=1/(1-r)" />
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
export default InfiniteSeriesPartialsViz;
