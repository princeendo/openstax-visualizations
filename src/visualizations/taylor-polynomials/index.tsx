import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  TAYLOR_PRESETS,
  derivativePair,
  evaluateTaylorComparison,
  evaluateTaylorPolynomial,
} from './math';

const axis = 'var(--math-axis-label)';
const curve = 'var(--math-curve)';
const approx = 'var(--math-secant)';
const gap = 'var(--math-tangent)';
const probe = 'var(--math-parameter)';
const X = (x: number) => 166 + x * 35;
const fmt = (v: number) => String(Number(v.toPrecision(4)));
const samples = Array.from({ length: 321 }, (_, i) => i / 40 - 4);

export function TaylorPolynomialsViz() {
  const [meta, setMeta] = useState(TAYLOR_PRESETS[0]);
  const [a, setA] = useState(0);
  const [x, setX] = useState(meta.defaultX);
  const [n, setN] = useState(meta.defaultDegree);
  const [k, setK] = useState(3);
  const drag = useRef<'center' | 'probe' | null>(null);
  const ev = evaluateTaylorComparison(meta.id, a, n, x);
  const pair = derivativePair(ev, k, a);
  const match = pair.target === pair.polynomial;
  const centerScale = Math.max(2, ev.fa * 1.25, ev.fx * 1.1, Math.min(Math.abs(ev.tnx) * 1.1, 18));
  const derivativeScale =
    meta.id === 'runge'
      ? Math.max(1, 1.2 * Math.abs(pair.target))
      : meta.id === 'exp'
        ? Math.max(0.2, 1.2 * Math.abs(pair.target))
        : 1.25;
  const Y = (v: number) => 74 - (v * 69) / centerScale;
  const D = (v: number) => 69 - (v * 62) / derivativeScale;
  const pairs = samples.map((t) => derivativePair(ev, k, t));
  const path = (fn: (t: number, i: number) => number) =>
    samples.map((t, i) => `${X(t)},${clamp(fn(t, i), -500, 650)}`).join(' ');
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const t = (((e.clientX - rect.left) * 320) / rect.width - 166) / 35;
    if (drag.current === 'center') setA(clamp(Math.round(t * 20) / 20, -3, 3));
    else setX(clamp(Math.round(t * 20) / 20, -3.8, 3.8));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {TAYLOR_PRESETS.map((p) => (
            <button
              className={`btn btn-sm ${p === meta ? 'is-selected' : ''}`}
              key={p.id}
              aria-pressed={p === meta}
              onClick={() => {
                setMeta(p);
                setA(0);
                setN(p.defaultDegree);
                setX(p.defaultX);
                setK(p.id === 'sine' ? 3 : 1);
              }}
            >
              <MathTex tex={p.formulaTex.slice(7)} />
            </button>
          ))}
        </div>
        <div>
          {meta.id === 'sine' && a === 0
            ? 'Will the quadratic term change the line? Try n = 2, then 3.'
            : 'Which derivative changes first when you add a power?'}
        </div>
        <div className="readout-row">
          <span style={{ color: curve }}>━ Function</span>
          <span style={{ color: approx }}>┄ Taylor polynomial</span>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            role="img"
            aria-label="Function and Taylor polynomial above, selected derivatives below, sharing the expansion center."
            viewBox="0 0 320 355"
            style={{ aspectRatio: '320 / 355', maxWidth: 500, margin: 'auto', cursor: 'ew-resize' }}
            fill={axis}
            fontSize={12}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              drag.current =
                ((e.clientY - rect.top) * 355) / rect.height < 173 ? 'probe' : 'center';
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (drag.current = null)}
          >
            <text x={25} y={14}>
              Values
            </text>
            <text x={304} y={14} textAnchor="end" fill={probe}>
              {Math.abs(ev.tnx) > centerScale &&
                (ev.tnx > 0 ? 'Taylor above plot · ' : 'Taylor below plot · ')}
              Probe x = {x}
            </text>
            <text x={25} y={184}>
              {k === 0 ? 'Values' : `Derivative order ${k}`}
            </text>
            <text x={304} y={184} textAnchor="end" fill={probe}>
              Center a = {a}
            </text>
            {[false, true].map((low) => {
              const F = low ? D : Y;
              const target = low ? pair.target : ev.fa;
              const polynomial = low ? pair.polynomial : ev.fa;
              return (
                <svg
                  key={String(low)}
                  y={low ? 190 : 18}
                  width={320}
                  height={145}
                  overflow="hidden"
                >
                  {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
                    <line
                      key={t}
                      x1={X(t)}
                      x2={X(t)}
                      y1={0}
                      y2={145}
                      stroke={t === 0 ? axis : 'var(--math-grid-major)'}
                    />
                  ))}
                  <path d={`M26 ${F(0)}H306`} stroke={axis} />
                  <text x={7} y={F(0) + 4}>
                    0
                  </text>
                  <polyline
                    points={path((t, i) => F(low ? pairs[i].target : meta.fn(t)))}
                    stroke={curve}
                    strokeWidth={2}
                    fill="none"
                  />
                  <polyline
                    points={path((t, i) =>
                      F(low ? pairs[i].polynomial : evaluateTaylorPolynomial(ev.coeffs, a, n, t)),
                    )}
                    stroke={approx}
                    strokeDasharray="5 3"
                    strokeWidth={2.5}
                    fill="none"
                  />
                  <line x1={X(a)} x2={X(a)} y1={0} y2={145} stroke={probe} strokeDasharray="3 2" />
                  {low && (
                    <line
                      x1={X(a)}
                      x2={X(a)}
                      y1={F(target)}
                      y2={F(polynomial)}
                      stroke={gap}
                      strokeWidth={3}
                    />
                  )}
                  {!low && (
                    <>
                      <line x1={X(x)} x2={X(x)} y1={0} y2={145} stroke={probe} opacity=".55" />
                      <line
                        x1={X(x)}
                        x2={X(x)}
                        y1={Y(ev.fx)}
                        y2={Y(ev.tnx)}
                        stroke={gap}
                        strokeWidth={3}
                      />
                    </>
                  )}
                  <circle cx={X(a)} cy={F(target)} r={4} fill={curve} />
                  <circle
                    cx={X(a)}
                    cy={F(polynomial)}
                    r={7}
                    fill="none"
                    stroke={approx}
                    strokeWidth={2}
                  />
                </svg>
              );
            })}
            {[-4, -2, 0, 2, 4].map((t) => (
              <text key={t} x={X(t)} y={350} textAnchor="middle">
                {t}
              </text>
            ))}
          </svg>
        </div>
        <div className="readout-row">
          <strong style={{ color: curve }}>● {fmt(pair.target)}</strong>
          <span>at a = {a}</span>
          <strong style={{ color: approx }}>○ {fmt(pair.polynomial)}</strong>
        </div>
        <div className="viz-controls-row">
          <label>
            Taylor order n = {n}
            <input
              type="range"
              className="range-slider"
              value={n}
              min={0}
              max={11}
              onChange={(e) => setN(+e.target.value)}
            />
          </label>
          <label>
            Derivative k = {k}
            <input
              type="range"
              className="range-slider"
              value={k}
              min={0}
              max={11}
              onChange={(e) => setK(+e.target.value)}
            />
          </label>
        </div>
        <div className="viz-controls-row">
          <label>
            Center a = {a}
            <input
              type="range"
              className="range-slider"
              min={-3}
              max={3}
              step=".05"
              value={a}
              onChange={(e) => setA(+e.target.value)}
            />
          </label>
          <label>
            Probe x = {x}
            <input
              type="range"
              className="range-slider"
              min={-3.8}
              max={3.8}
              step=".05"
              value={x}
              onChange={(e) => setX(+e.target.value)}
            />
          </label>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">What does one more power buy?</h2>
        <div>
          Drag below to move the center. Watch the dot and ring there. Choose k = 1 to compare
          slopes, or k = 0 for values.
        </div>
        <div className="insight-callout">
          {k <= n
            ? 'They match. Each derivative through order n agrees at the center.'
            : match
              ? 'They agree even though k exceeds n. This derivative happens to be zero here.'
              : 'The ring is at zero because k exceeds n. Raise n to k and watch it meet the dot.'}
        </div>
        <div>
          At the center, the k-th derivative of <MathTex tex="(x-a)^k" /> is k!. To match the dot,
          use the term
        </div>
        <MathTex tex={String.raw`\frac{f^{(${k})}(a)}{${k}!}(x-a)^{${k}}`} />
        <div>
          Drag above to check the gap away from the center. The upper graph rescales to include the
          target at x.
        </div>
        <div className="math-readout-box">
          <div>
            f({x}) ≈ {fmt(ev.fx)}
          </div>
          <div>Polynomial ≈ {fmt(ev.tnx)}</div>
          <div>Absolute gap ≈ {fmt(ev.error)}</div>
        </div>
        {meta.id === 'runge' && (
          <div>
            Radius ≈ {fmt(ev.convergenceRadius)}.{' '}
            {ev.insideConvergence
              ? 'The probe lies inside the radius.'
              : 'At or beyond the radius, adding powers need not help.'}
          </div>
        )}
      </aside>
    </div>
  );
}
export default TaylorPolynomialsViz;
