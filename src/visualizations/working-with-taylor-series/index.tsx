import { useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import {
  type NonElemIntegralId,
  type ToleranceFnId,
  numericalIntegral,
  evalIntegralTaylor,
  evalIntegrandTaylor,
  evalNonElemIntegrand,
  evaluateToleranceDesign,
  sampleErrors,
  meetsBound,
} from './math';

const axis = 'var(--math-axis-label)';
const curve = 'var(--math-curve)';
const approx = 'var(--math-secant)';
const error = 'var(--math-tangent)';
const probe = 'var(--math-parameter)';
const area = 'var(--math-area)';
const fmt = (v: number) => String(Number(v.toPrecision(4)));

function Tolerance() {
  const [fn, setFn] = useState<ToleranceFnId>('sine');
  const [m, setM] = useState(1);
  const [eps, setEps] = useState(0.01);
  const [n, setN] = useState(3);
  const [choice, setChoice] = useState('');
  const drag = useRef(false);
  const ev = evaluateToleranceDesign(fn, m, eps, n);
  const samples = sampleErrors(fn, m, n);
  const peak = samples.reduce((best, p) => (p.error >= best.error ? p : best));
  const certifies = meetsBound(ev.lagrangeBound, eps);
  const failed = ev.sampleMax > eps;
  const X = (x: number) => 105 + 28 * x;
  const Y = (v: number) => 213 - (165 * v) / Math.max(eps, ev.lagrangeBound);
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setM(
      clamp(
        Math.round((Math.abs(((e.clientX - rect.left) * 320) / rect.width - 105) * 20) / 28) / 20,
        0.5,
        3.2,
      ),
    );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            {(['sine', 'exp'] as const).map((f) => (
              <button
                className={`btn btn-sm ${fn === f ? 'is-selected' : ''}`}
                key={f}
                aria-pressed={fn === f}
                onClick={() => setFn(f)}
              >
                {f === 'sine' ? 'sin x' : 'eˣ'}
              </button>
            ))}
          </div>
          <button
            className="btn btn-sm"
            onClick={() => {
              setFn('sine');
              setN(3);
              setM(1);
              setEps(0.01);
              setChoice('');
            }}
          >
            Reset
          </button>
        </div>
        <div>
          Drag either edge of the interval. Which measure can certify the tolerance between dots?
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 320 246"
            className="viz-svg"
            style={{ aspectRatio: '320 / 246', cursor: 'ew-resize' }}
            role="img"
            aria-label="161 absolute errors, the largest sample and the Taylor bound share one vertical scale."
            fontSize={12}
            fill={axis}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = true;
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (drag.current = false)}
          >
            <text x={13} y={18}>
              Absolute error
            </text>
            <text x={13} y={34} fill={probe}>
              ┄ ε = {eps}
            </text>
            <text x={237} y={23} textAnchor="middle" fill={error}>
              Sample
            </text>
            <text x={290} y={23} textAnchor="middle" fill={approx}>
              Bound
            </text>
            <rect x={X(-m)} y={45} width={56 * m} height={168} fill={probe} opacity=".06" />
            <path d={`M${X(-m)} 45V213 M${X(m)} 45V213`} stroke={probe} />
            {[-m, m].map((t) => (
              <g key={t}>
                <circle cx={X(t)} cy={45} r={4.5} fill={probe} />
                <text x={X(t)} y={233} textAnchor="middle">
                  {t}
                </text>
              </g>
            ))}
            <path d="M14 213H308" stroke={axis} />
            <text x={4} y={217}>
              0
            </text>
            {samples.map(({ x, error: v }, i) => (
              <circle key={i} cx={X(x)} cy={Y(v)} r={1.6} fill={error} />
            ))}
            <circle cx={X(peak.x)} cy={Y(peak.error)} r="4" stroke={error} fill="none" />
            <path d={`M${X(peak.x)} ${Y(peak.error)} H237`} stroke={error} strokeDasharray="2 2" />
            <rect
              x={223}
              y={Y(ev.sampleMax)}
              width={28}
              height={213 - Y(ev.sampleMax)}
              fill={error}
              opacity=".85"
            />
            <rect
              x={276}
              y={Y(ev.lagrangeBound)}
              width={28}
              height={213 - Y(ev.lagrangeBound)}
              fill={approx}
              opacity=".85"
            />
            <path d={`M12 ${Y(eps)}H309`} stroke={probe} strokeWidth={2} strokeDasharray="5 3" />
          </svg>
        </div>
        <div className="readout-row">
          <span>Largest sampled error</span>
          <strong style={{ color: error }}>{fmt(ev.sampleMax)}</strong>
        </div>
        <div className="readout-row">
          <span>Taylor bound</span>
          <strong style={{ color: approx }}>{fmt(ev.lagrangeBound)}</strong>
        </div>
        <label>
          Taylor order n = {n}
          <input
            type="range"
            className="range-slider"
            min="0"
            max="25"
            value={n}
            onChange={(e) => setN(+e.target.value)}
          />
        </label>
        <div className="viz-controls-row">
          <label>
            Half-width M = {m}
            <input
              type="range"
              className="range-slider"
              min=".5"
              max="3.2"
              step=".05"
              value={m}
              onChange={(e) => setM(+e.target.value)}
            />
          </label>
          <label>
            Tolerance ε = {eps}
            <input
              type="range"
              className="range-slider"
              min=".001"
              max=".5"
              step=".001"
              value={eps}
              onChange={(e) => setEps(+e.target.value)}
            />
          </label>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Which measure covers every x?</h2>
        <div>
          We need <MathTex tex="|f(x)-T_n(x)|\le\varepsilon" /> everywhere on [−M, M]. The dots
          check 161 evenly spaced points.
        </div>
        <div className="preset-pills">
          {['Largest sample', 'Taylor bound'].map((c) => (
            <button
              className={`btn btn-sm ${choice === c ? 'is-selected' : ''}`}
              key={c}
              aria-pressed={choice === c}
              onClick={() => setChoice(c)}
            >
              {c}
            </button>
          ))}
        </div>
        {choice && (
          <>
            <div className="insight-callout">
              {choice === 'Largest sample'
                ? 'A sample can disprove the claim, but misses the spaces between dots.'
                : 'Taylor’s inequality bounds the error at every point.'}{' '}
              {failed
                ? 'At least one dot exceeds ε.'
                : certifies
                  ? 'The bound is at most ε. This order works throughout the interval.'
                  : 'The samples pass, but this bound is too large to settle the question.'}
            </div>
            <MathTex
              tex={String.raw`|R_n(x)|\le\frac{${fn === 'exp' ? 'e^M' : ''} M^{n+1}}{(n+1)!}`}
            />
            <div>
              {fn === 'exp'
                ? 'Every derivative of eˣ is at most eᴹ here.'
                : 'Every sine derivative has magnitude at most 1.'}{' '}
              The polynomial is centered at zero.
              {fn === 'sine' &&
                ' Compare orders 3 and 4. The fourth derivative vanishes at zero. Can the bound change when the polynomial stays the same?'}
            </div>
            <div className="preset-pills">
              <button className="btn btn-sm" onClick={() => setN(ev.minSampleN)}>
                First sample pass · {ev.minSampleN}
              </button>
              <button className="btn btn-sm" onClick={() => setN(ev.minLagrangeN)}>
                First bound pass · {ev.minLagrangeN}
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function Integrals() {
  const [id, setId] = useState<NonElemIntegralId>('gaussian');
  const [k, setK] = useState(2);
  const [x, setX] = useState(1.3);
  const drag = useRef(false);
  const X = (t: number) => 160 + t * 50;
  const Y = (v: number) => 105 - v * 83;
  const A = (v: number) => 76 - v * 34;
  const actual = numericalIntegral(id, x);
  const estimate = evalIntegralTaylor(id, k, x);
  const pts = (f: (t: number) => number, a = -3, b = 3) =>
    Array.from({ length: 201 }, (_, i) => {
      const t = a + ((b - a) * i) / 200;
      return `${X(t)},${clamp(f(t), -500, 650)}`;
    }).join(' ');
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setX(
      clamp(Math.round((((e.clientX - rect.left) * 320) / rect.width - 160) * 2) / 100, -2.8, 2.8),
    );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {(['gaussian', 'sinc'] as const).map((f) => (
            <button
              className={`btn btn-sm ${id === f ? 'is-selected' : ''}`}
              key={f}
              aria-pressed={id === f}
              onClick={() => setId(f)}
            >
              {f === 'gaussian' ? <MathTex tex="e^{-t^2}" /> : 'sin(t)/t'}
            </button>
          ))}
        </div>
        <div>Drag across either graph. If x changes sign, what happens to the integral?</div>
        <div className="readout-row">
          <span style={{ color: curve }}>━ Target</span>
          <span style={{ color: approx }}>┄ Taylor</span>
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 320 355"
            className="viz-svg"
            style={{ aspectRatio: '320 / 355', maxWidth: 520, margin: 'auto', cursor: 'ew-resize' }}
            role="img"
            aria-label="Shaded interval above links to the integral below through one moving line."
            fill={axis}
            fontSize={12}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = true;
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (drag.current = false)}
          >
            <text x={10} y={15}>
              Integrand
            </text>
            <text x={310} y={15} textAnchor="end" fill={probe}>
              x = {x}
            </text>
            <text x={10} y={170}>
              Integral from 0 to x
            </text>
            {[false, true].map((low) => (
              <svg
                key={String(low)}
                y={low ? 178 : 20}
                height={low ? 150 : 135}
                width={320}
                overflow="hidden"
              >
                <path d={`M10 ${low ? A(0) : Y(0)}H310 M160 0V150`} stroke={axis} />
                {!low && (
                  <polygon
                    points={`160,105 ${pts((t) => Y(evalNonElemIntegrand(id, t)), 0, x)} ${X(x)},105`}
                    fill={area}
                    opacity=".28"
                  />
                )}
                <polyline
                  points={pts((t) =>
                    low ? A(numericalIntegral(id, t)) : Y(evalNonElemIntegrand(id, t)),
                  )}
                  stroke={curve}
                  strokeWidth={2}
                  fill="none"
                />
                <polyline
                  points={pts((t) =>
                    low ? A(evalIntegralTaylor(id, k, t)) : Y(evalIntegrandTaylor(id, k, t)),
                  )}
                  stroke={approx}
                  strokeWidth={2.3}
                  strokeDasharray="5 3"
                  fill="none"
                />
                <path d={`M${X(x)} 0V150`} stroke={probe} strokeDasharray="3 2" />
                {low && (
                  <>
                    <line
                      x1={X(x)}
                      x2={X(x)}
                      y1={A(0)}
                      y2={A(actual)}
                      stroke={area}
                      strokeWidth={4}
                    />
                    <line
                      x1={X(x)}
                      x2={X(x)}
                      y1={A(actual)}
                      y2={A(estimate)}
                      stroke={error}
                      strokeWidth={2}
                    />
                  </>
                )}
                <circle
                  cx={X(x)}
                  cy={low ? A(actual) : Y(evalNonElemIntegrand(id, x))}
                  r={4}
                  fill={curve}
                />
              </svg>
            ))}
            {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
              <text key={t} x={X(t)} y={347} textAnchor="middle">
                {t}
              </text>
            ))}
          </svg>
        </div>
        <label>
          Endpoint x = {x}
          <input
            type="range"
            className="range-slider"
            min="-2.8"
            max="2.8"
            step=".01"
            value={x}
            onChange={(e) => setX(+e.target.value)}
          />
        </label>
        <label>
          Terms = {k}
          <input
            type="range"
            className="range-slider"
            min={1}
            max={8}
            value={k}
            onChange={(e) => setK(+e.target.value)}
          />
        </label>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Integrate one term at a time</h2>
        <div>
          Each shaded slice contributes to the vertical bar.{' '}
          {x < 0
            ? 'Moving left reverses the limits, so this integral is negative.'
            : 'Both integrands are even. Try the same distance to the left.'}
        </div>
        {id === 'sinc' && <div>At zero use the limiting value 1.</div>}
        <div className="math-readout-box">
          <div>Numerical integral ≈ {fmt(actual)}</div>
          <div>Integrated polynomial ≈ {fmt(estimate)}</div>
        </div>
        <div>The last term of this polynomial changes by the power rule.</div>
        <MathTex
          tex={String.raw`\int_0^x c\,t^{${2 * k - 2}}dt = c\,\frac{x^{${2 * k - 1}}}{${2 * k - 1}}`}
        />
        <MathTex
          tex={String.raw`c=\frac{(-1)^{${k - 1}}}{${id === 'gaussian' ? k - 1 : 2 * k - 1}!}`}
        />
        <div>
          {A(estimate) < 0 || A(estimate) > 150
            ? 'The approximation has left the lower plot. Move closer to zero.'
            : 'Check whether adding a term always reduces the gap far from zero.'}
        </div>
      </aside>
    </div>
  );
}

export function WorkingWithTaylorSeriesViz() {
  const [integrate, setIntegrate] = useState(false);
  return (
    <>
      <div className="preset-pills" style={{ marginBottom: 12 }}>
        <button
          className={`btn btn-sm ${!integrate ? 'is-selected' : ''}`}
          aria-pressed={!integrate}
          onClick={() => setIntegrate(false)}
        >
          Check tolerance
        </button>
        <button
          className={`btn btn-sm ${integrate ? 'is-selected' : ''}`}
          aria-pressed={integrate}
          onClick={() => setIntegrate(true)}
        >
          Integrate a series
        </button>
      </div>
      {integrate ? <Integrals /> : <Tolerance />}
    </>
  );
}
export default WorkingWithTaylorSeriesViz;
