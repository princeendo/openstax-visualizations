import { useState, useRef } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { forcings, measureGap, type Factor, type ForcingPresetId } from './math';

const axis = 'var(--math-axis-label)';
const curve = 'var(--math-curve)';
const initial = 'var(--math-parameter)';
const area = 'var(--math-area)';
const scaled = 'var(--math-secant)';
const X = (t: number) => 32 + t * 67;
const Y = (y: number) => 127 - 24 * y;
const G = (g: number) => 331 - 24 * g;
const factors = [
  { sign: 0, label: '1' },
  { sign: -1, label: 'e⁻ᵃᵗ' },
  { sign: 1, label: 'eᵃᵗ' },
] as const;

export function FirstOrderLinearViz() {
  const [id, setId] = useState<ForcingPresetId>('constant');
  const [a, setA] = useState(0.5);
  const [initialGap, setInitialGap] = useState(3);
  const [t, setT] = useState(1.25);
  const [factor, setFactor] = useState<Factor>(0);
  const dragging = useRef(false);
  const q = forcings.find((f) => f.id === id)!;
  const read = (time: number) => measureGap(id, a, initialGap, time, factor);
  const pair = read(t);
  const points = Array.from({ length: 161 }, (_, i) => read(i / 40));
  const upper = points.map((p, i) => `${X(i / 40)},${Y(p.upper)}`);
  const lower = points.map((p, i) => `${X(i / 40)},${Y(p.lower)}`);
  const raw = points.map((p, i) => `${X(i / 40)},${G(p.gap)}`);
  const adjusted = points.map((p, i) => `${X(i / 40)},${G(p.scaled)}`);
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragging.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setT(
      clamp(
        Math.round(((((e.clientX - rect.left) * 320) / rect.width - 32) / 67) * 100) / 100,
        0,
        4,
      ),
    );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Common forcing">
            {forcings.map((f) => (
              <button
                key={f.id}
                className={`btn btn-sm ${id === f.id ? 'is-selected' : ''}`}
                aria-pressed={id === f.id}
                onClick={() => setId(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <MathTex tex={`y'+ay=${q.tex}`} />
        </div>
        <div>
          Drag the vertical line. Which multiplier will keep the gap at its starting length?
        </div>
        <div className="preset-pills" role="group" aria-label="Multiply the gap by">
          <strong>Gap × </strong>
          {factors.map((f) => (
            <button
              key={f.sign}
              className={`btn btn-sm ${factor === f.sign ? 'is-selected' : ''}`}
              aria-pressed={factor === f.sign}
              onClick={() => setFactor(f.sign)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 320 355"
            style={{ aspectRatio: '320 / 355', maxWidth: 510, margin: 'auto', cursor: 'ew-resize' }}
            role="img"
            aria-label="Two solutions above. Their vertical gap copied to the same time below, with a dashed scaled gap."
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragging.current = true;
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (dragging.current = false)}
            fill={axis}
            fontSize={12}
          >
            <text x={12} y={15}>
              y
            </text>
            <text x={32} y={15}>
              Two starts, same forcing
            </text>
            {[-2, -1, 0, 1, 2, 3, 4].map((v) => (
              <g key={v}>
                <line
                  x1={32}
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
            {[0, 1, 2, 3, 4].map((v) => (
              <g key={v}>
                <path
                  d={`M${X(v)} 22V182 M${X(v)} 228V331 M32 ${G(v)}H300`}
                  stroke="var(--math-grid-major)"
                  fill="none"
                />
                <text x={21} y={G(v) + 4} textAnchor="end">
                  {v}
                </text>
                <text x={X(v)} y={348} textAnchor="middle">
                  {v}
                </text>
              </g>
            ))}
            <text x={312} y={348}>
              t
            </text>
            <polygon
              points={upper.concat([...lower].reverse()).join(' ')}
              fill={area}
              opacity=".14"
            />
            <polygon points={`32,331 ${raw.join(' ')} 300,331`} fill={area} opacity=".14" />
            <g fill="none" strokeWidth={2}>
              <polyline points={upper.join(' ')} stroke={curve} />
              <polyline points={lower.join(' ')} stroke={curve} />
              <polyline points={raw.join(' ')} stroke={area} />
              <line
                x1={32}
                x2={300}
                y1={G(initialGap)}
                y2={G(initialGap)}
                stroke={initial}
                strokeDasharray="2 4"
              />
              {factor !== 0 && (
                <polyline points={adjusted.join(' ')} stroke={scaled} strokeDasharray="6 3" />
              )}
            </g>
            <path d={`M${X(t)} 22V182 M${X(t)} 228V331`} stroke={axis} strokeDasharray="3 2" />
            <path
              d={`M32 ${Y(-initialGap / 2)}V${Y(initialGap / 2)} M32 331V${G(initialGap)}`}
              stroke={initial}
              strokeWidth={4}
            />
            <path
              d={`M${X(t)} ${Y(pair.lower)}V${Y(pair.upper)} M${X(t)} 331V${G(pair.gap)}`}
              stroke={area}
              strokeWidth={5}
            />
            {[Y(pair.lower), Y(pair.upper), 331, G(pair.gap)].map((cy, i) => (
              <circle key={i} cx={X(t)} cy={cy} r={3.5} fill={area} />
            ))}
            {factor !== 0 && (
              <path
                d={`M${X(t) + 7} 331V${G(pair.scaled)}h-7`}
                stroke={scaled}
                strokeWidth={3}
                fill="none"
                strokeDasharray="5 2"
              />
            )}
            <text x={30} y={209} fill={area}>
              ━ Gap
            </text>
            <text x={115} y={209} fill={initial}>
              ··· Start
            </text>
            {factor !== 0 && (
              <text x={204} y={209} fill={scaled}>
                ┄ Scaled gap
              </text>
            )}
          </svg>
        </div>
        <div className="readout-row">
          <strong>t = {t.toFixed(2)}</strong>
          <span>
            Gap {pair.gap.toPrecision(3)}{' '}
            {factor !== 0 && (
              <>
                × {pair.multiplier.toPrecision(3)} ≈ {pair.scaled.toPrecision(3)}
              </>
            )}
          </span>
        </div>
        <label>
          Time
          <input
            type="range"
            className="range-slider"
            min="0"
            max="4"
            step=".01"
            value={t}
            onChange={(e) => setT(+e.target.value)}
          />
        </label>
        <div className="viz-controls-row">
          <label>
            Start gap = {initialGap.toFixed(1)}
            <input
              type="range"
              className="range-slider"
              min="1"
              max="4"
              step=".1"
              value={initialGap}
              onChange={(e) => setInitialGap(+e.target.value)}
            />
          </label>
          <label>
            a = {a.toFixed(2)}
            <input
              type="range"
              className="range-slider"
              min=".25"
              max="1"
              step=".05"
              value={a}
              onChange={(e) => setA(+e.target.value)}
            />
          </label>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Can you undo the shrinking?</h2>
        <div>
          The solid bar between solutions is copied below at the same scale. The dotted line marks
          the starting gap.
        </div>
        <div className="insight-callout">
          {factor === 0 ? (
            'Try the wave. When the paths turn around, will the gap start growing too?'
          ) : factor === -1 ? (
            'The negative exponent shrinks the gap again. Try the opposite sign.'
          ) : (
            <>
              The dashed line stays level. Subtract the two equations and the common forcing
              cancels, leaving <MathTex tex={String.raw`D'=-aD`} /> for the gap. Multiplying by{' '}
              <MathTex tex="e^{at}" /> undoes its exponential decay.
            </>
          )}
        </div>
        {factor === 1 && (
          <>
            <h3 className="panel-heading">The product rule in reverse</h3>
            <MathTex tex={String.raw`(e^{at}y)'=e^{at}(y'+ay)`} />
            <div>
              That same multiplier makes the left side a single derivative. Integrate the scaled
              forcing and add the starting value.
            </div>
            <MathTex tex={String.raw`e^{at}y(t)=y(0)+\int_0^t e^{as}q(s)\,ds`} />
            <MathTex tex={`q(t)=${q.tex}`} />
          </>
        )}
      </aside>
    </div>
  );
}

export default FirstOrderLinearViz;
