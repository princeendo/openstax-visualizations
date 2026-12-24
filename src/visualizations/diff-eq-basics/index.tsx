import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  DIFF_EQ_BASICS_BOUNDS as bounds,
  DIFF_EQ_BASICS_PRESETS as presets,
  buildGhostFamilyCurves,
  buildScreenTangentSegment,
  buildSlopeFieldSegments,
  clampInitialPoint,
  trialPath,
  sampleSolutionCurve,
  type DiffEqBasicsPresetMeta,
} from './math';

const plot = createPlotTransform(bounds, 320, 300);
const { toScreenX: X, toScreenY: Y } = plot;
const round = (v: number) => Math.round(v * 100) / 100;

export function DiffEqBasicsViz() {
  const [meta, setMeta] = useState(presets[0]);
  const [seed, setSeed] = useState({ x0: 0, y0: 1 });
  const [straight, setStraight] = useState(true);
  const [offset, setOffset] = useState(0);
  const [place, setPlace] = useState(false);
  const drag = useRef(false);
  const { x0, y0 } = seed;
  const path = trialPath(meta.id, x0, y0, straight);
  const trace = straight
    ? [bounds.xMin, bounds.xMax].map((x) => ({ x, y: y0 + path[0].slope * (x - x0) }))
    : sampleSolutionCurve(meta.id, x0, y0, bounds, 500);
  const origin = path.findIndex((p) => p.x === x0);
  const index = clamp(origin + offset, 0, path.length - 1);
  const p = path[index];
  const constant =
    meta.id === 'circle-slope'
      ? x0 * x0 + y0 * y0
      : meta.id === 'exp-growth'
        ? y0 * Math.exp(-0.6 * x0)
        : (y0 - x0 + 1) * Math.exp(x0);
  const actual = buildScreenTangentSegment(p.x, p.y, p.slope, plot, 24);
  const required = buildScreenTangentSegment(p.x, p.y, p.required, plot, 35);

  function choose(next: DiffEqBasicsPresetMeta, x = next.defaultX0, y = next.defaultY0) {
    setMeta(next);
    setSeed(clampInitialPoint(next.id, round(x), round(y)));
    setOffset(0);
    setStraight(true);
    setPlace(false);
  }

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = plot.toWorldX(((e.clientX - rect.left) * plot.width) / rect.width);
    const y = plot.toWorldY(((e.clientY - rect.top) * plot.height) / rect.height);
    if (!drag.current) return;
    if (place) {
      setSeed(clampInitialPoint(meta.id, round(x), round(y)));
      setOffset(0);
    } else {
      setOffset(Math.round((x - x0) * 100));
    }
  }

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            {presets.map((m) => (
              <button
                key={m.id}
                aria-label={m.label}
                aria-pressed={meta === m}
                className={`btn btn-sm ${meta === m ? 'is-selected' : ''}`}
                onClick={() => choose(m)}
              >
                <MathTex tex={m.shortTex} />
              </button>
            ))}
          </div>
          <button className="btn btn-sm" onClick={() => choose(meta)}>
            Reset
          </button>
        </div>
        <div>
          {place
            ? 'Drag anywhere to move the square. Switch back to test slopes.'
            : 'Slide the ring sideways. Will the dashed slope stay on the solid one?'}
        </div>
        <div className="preset-pills">
          {['Tangent line', 'Solution curve'].map((name, i) => (
            <button
              key={name}
              aria-pressed={straight === (i === 0)}
              className={`btn btn-sm ${straight === (i === 0) ? 'is-selected' : ''}`}
              onClick={() => {
                setPlace(false);
                setOffset(index - origin);
                setStraight(i === 0);
              }}
            >
              {name}
            </button>
          ))}
          <button className="btn btn-sm" aria-pressed={place} onClick={() => setPlace(!place)}>
            {place ? 'Test slopes' : 'Move start'}
          </button>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 300', maxWidth: 560, margin: 'auto' }}
            viewBox="0 0 320 300"
            role="img"
            aria-label="Square marks the start. Ring compares the path slope with the field."
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = true;
              move(e);
            }}
            onLostPointerCapture={() => {
              drag.current = false;
            }}
            onPointerMove={move}
          >
            <PlotGrid transform={plot} xLabel="x" yLabel="y" />
            {buildSlopeFieldSegments(meta.id, plot, 15, 13, 5).map(
              (s, i) =>
                s.slope !== null && (
                  <line
                    key={i}
                    x1={s.x1}
                    x2={s.x2}
                    y1={s.y1}
                    y2={s.y2}
                    stroke="var(--math-axis)"
                    opacity=".45"
                  />
                ),
            )}
            {!straight &&
              meta.id !== 'circle-slope' &&
              buildGhostFamilyCurves(meta.id, bounds).map((g) => (
                <path
                  key={g.id}
                  d={buildPolylinePath(g.points, plot)}
                  fill="none"
                  stroke="var(--math-curve)"
                  opacity=".3"
                  strokeDasharray="2 3"
                />
              ))}
            <path
              d={buildPolylinePath(trace, plot)}
              stroke="var(--math-curve)"
              strokeWidth="2"
              fill="none"
            />
            {meta.id === 'circle-slope' &&
              !straight &&
              [-1, 1].map((sign) => (
                <circle
                  key={sign}
                  cx={X(sign * Math.hypot(x0, y0))}
                  cy={Y(0)}
                  r={3}
                  stroke="var(--math-curve)"
                  fill="var(--math-canvas-bg)"
                />
              ))}
            {meta.id === 'circle-slope' && !straight && (
              <line
                x1={X(0)}
                y1={Y(0)}
                x2={X(p.x)}
                y2={Y(p.y)}
                stroke="var(--math-parameter)"
                strokeDasharray="3 2"
              />
            )}
            <line {...actual} stroke="var(--math-tangent)" strokeWidth="5" />
            {p.required !== null && (
              <line
                {...required}
                stroke="var(--math-secant)"
                strokeWidth="2.5"
                strokeDasharray="6 3"
              />
            )}
            <rect x={X(x0) - 5} y={Y(y0) - 5} width="10" height="10" fill="var(--math-parameter)" />
            <circle
              cx={X(p.x)}
              cy={Y(p.y)}
              r="9"
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="2.5"
            />
          </svg>
        </div>
        <div className="readout-row">
          <strong style={{ color: 'var(--math-tangent)' }}>━ Path {formatNum(p.slope, 3)}</strong>
          <strong style={{ color: 'var(--math-secant)' }}>
            ┄ Field {p.required === null ? 'undefined' : formatNum(p.required, 3)}
          </strong>
        </div>
        <label>
          Test at x = {formatNum(p.x, 2)}
          <input
            className="range-slider"
            type="range"
            min={0}
            max={path.length - 1}
            value={index}
            aria-valuetext={formatNum(p.x, 2)}
            onChange={(e) => setOffset(+e.target.value - origin)}
          />
        </label>
        <div className="viz-controls-row">
          {(['x0', 'y0'] as const).map((key) => (
            <label key={key}>
              Start {key === 'x0' ? 'x' : 'y'} = {formatNum(seed[key], 2)}
              <input
                className="range-slider"
                type="range"
                min={key === 'x0' ? -3 : -2.8}
                max={key === 'x0' ? 3 : 2.8}
                step=".01"
                value={seed[key]}
                onChange={(e) => {
                  const v = +e.target.value;
                  const gap =
                    meta.id === 'circle-slope' ? 0.15 : meta.id === 'exp-growth' ? 0.06 : 0;
                  const y =
                    Math.abs(v) >= gap
                      ? v
                      : y0 === 0
                        ? Math.sign(v) * gap
                        : meta.id === 'circle-slope'
                          ? -Math.sign(y0) * gap
                          : 0;
                  setSeed(key === 'x0' ? { x0: v, y0 } : { x0, y0: y });
                  setOffset(0);
                }}
              />
            </label>
          ))}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Is one matching slope enough?</h2>
        <div>
          The square fixes the starting point. Compare both paths at the same x where both are
          visible. Which one turns as the field changes?
        </div>
        <div className="insight-callout">
          {straight ? (
            'Move the ring away from the square. Then switch to the solution curve.'
          ) : (
            <>
              A solution follows the prescribed slope at every point of its interval. Move the
              square to pick a member of this family. <MathTex tex={meta.generalFamilyTex} />
              <div>
                {meta.id === 'circle-slope' ? 'R²' : 'C'} ≈ {formatNum(constant, 4)}
              </div>
            </>
          )}
          {meta.id === 'circle-slope' &&
            ' On the curve the radius meets the tangent at a right angle. At y = 0 the equation is undefined. Each solution follows just one open semicircle.'}
        </div>
        <div className="prompt-list">
          <button className="prompt-card" onClick={() => choose(presets[0], 0, 0)}>
            Start at (0, 0) with y′ = 0.6y. Can a horizontal line work everywhere?
          </button>
          <button className="prompt-card" onClick={() => choose(presets[1], 0, 2)}>
            Start at the top of a circle. Does a flat start mean the path stays flat?
          </button>
          <button className="prompt-card" onClick={() => choose(presets[2], 0, -1)}>
            Try y′ = x − y at (0, −1). Can a rising line work everywhere? Raise the start a little.
          </button>
        </div>
      </aside>
    </div>
  );
}

export default DiffEqBasicsViz;
