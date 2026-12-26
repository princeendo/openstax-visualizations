import { useMemo, useState, useId, useEffect, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  SERIES_ODE_PRESETS,
  DEGREE_MAX,
  DEGREE_MIN,
  SAMPLE_STEP,
  TOLERANCE,
  PROBE_X_MIN,
  PROBE_X_MAX,
  computeSeriesCoefficients,
  evaluatePartialSum,
  referenceAt,
  analyticReference,
  estimateAgreementHorizon,
  extractFirstNonZeroCoeffs,
  getSeriesPresetMeta,
  type SeriesOdePresetId,
  type InitialConditionMode,
} from './math';

const ink = 'var(--math-axis-label)',
  ref = 'var(--math-curve)',
  series = 'var(--math-secant)',
  error = 'var(--math-tangent)',
  probe = 'var(--math-parameter)',
  area = 'var(--math-area)';
const btn = (b: boolean) => 'btn btn-sm ' + (b ? 'is-selected' : '');
const fmt = (n: number) =>
  Math.abs(n) > 999 || (n !== 0 && Math.abs(n) < 0.001) ? n.toExponential(2) : formatNum(n, 4);
const X = (x: number) => 209 + 30 * x;
const E = (e: number) => 331 - 76 * Math.min(1, e / (2 * TOLERANCE));
const count = Math.round(PROBE_X_MAX / SAMPLE_STEP);
export function SeriesSolutionsOdeViz() {
  const [preset, setPreset] = useState<SeriesOdePresetId>('airy'),
    [mode, setMode] = useState<InitialConditionMode>('even');
  const [degree, setDegree] = useState(9),
    [x, setX] = useState(-2.6),
    [play, setPlay] = useState(false);
  const clip = useId();
  const meta = getSeriesPresetMeta(preset),
    analytic = analyticReference(preset, mode);
  const coeffs = useMemo(
    () => computeSeriesCoefficients(preset, mode, degree),
    [preset, mode, degree],
  );
  const terms = extractFirstNonZeroCoeffs(coeffs, 19);
  const horizon = useMemo(
    () => estimateAgreementHorizon(coeffs, preset, mode),
    [coeffs, preset, mode],
  );
  const samples = useMemo(
    () =>
      Array.from({ length: 2 * count + 1 }, (_, i) => {
        const u = (i - count) * SAMPLE_STEP;
        return { x: u, y: referenceAt(preset, mode, u) };
      }),
    [preset, mode],
  );
  const ps = samples.map((q) => ({ ...q, s: evaluatePartialSum(coeffs, q.x) }));
  const y = referenceAt(preset, mode, x),
    s = evaluatePartialSum(coeffs, x),
    gap = Math.abs(s - y);
  const peak = Math.max(3, Math.abs(y), Math.abs(s));
  const unit = peak > 999 ? 10 ** Math.floor(Math.log10(peak)) : 1;
  const extent = Math.ceil(peak / unit) * unit;
  const Y = (u: number) => 110 - (86 * u) / extent;
  const top = ps.map((p) => X(p.x) + ',' + clamp(Y(p.y), -500, 700)).join(' ');
  const poly = ps.map((p) => X(p.x) + ',' + clamp(Y(p.s), -500, 700)).join(' ');
  useEffect(() => {
    if (!play) return;
    if (degree === DEGREE_MAX) {
      setPlay(false);
      return;
    }
    const timer = setTimeout(() => setDegree(degree + 1), 850);
    return () => clearTimeout(timer);
  }, [play, degree]);
  function choose(n: number) {
    setPlay(false);
    setDegree(clamp(n, DEGREE_MIN, DEGREE_MAX));
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    setX(clamp(Math.round(((p.x - 209) / 30) * 100) / 100, PROBE_X_MIN, PROBE_X_MAX));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {SERIES_ODE_PRESETS.map((q, i) => (
            <button
              key={i}
              className={btn(preset === q.id)}
              aria-pressed={preset === q.id}
              onClick={() => {
                setPreset(q.id);
                setX(q.defaultProbeX);
                choose(q.defaultDegree);
              }}
            >
              {['Harmonic', 'Airy', 'Gaussian'][i]}
            </button>
          ))}
        </div>
        <MathTex tex={meta.odeTex} />
        <div className="preset-pills">
          {(['even', 'odd'] as const).map((m, i) => (
            <button
              key={m}
              className={btn(m === mode)}
              aria-pressed={m === mode}
              onClick={() => {
                setMode(m);
                setPlay(false);
              }}
            >
              y(0) = {1 - i}, y′(0) = {i}
            </button>
          ))}
        </div>
        <p>
          Will adding the next power change the curve? Watch the shaded band as you step through N.
        </p>
        <div style={{ color: ref }}>
          ━ {analytic ? 'Analytic reference · ' + analytic.label : 'Numerical reference · RK4'}
        </div>
        <div style={{ color: series }}>┄ Partial sum through N = {degree}</div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 390 360"
            className="viz-svg"
            style={{ aspectRatio: '390 / 360', cursor: 'ew-resize', touchAction: 'none' }}
            fill={ink}
            fontSize={14}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={move}
          >
            <clipPath id={clip}>
              <rect x={44} y={14} width={330} height={192} />
            </clipPath>
            <rect
              x={X(-horizon)}
              y={14}
              width={60 * horizon}
              height={317}
              fill={area}
              fillOpacity={0.14}
            />
            {[-horizon, horizon].map((u, i) => (
              <line
                key={i}
                x1={X(u)}
                x2={X(u)}
                y1={14}
                y2={331}
                stroke={area}
                strokeDasharray="3 4"
              />
            ))}
            <path
              d="M44 110H374M209 14V206M44 255V331H374"
              stroke={ink}
              opacity={0.65}
              fill="none"
            />
            {[-extent, 0, extent].map((v) => (
              <text x={39} y={Y(v) + 5} key={v} textAnchor="end">
                {Math.abs(v) > 999 ? v.toExponential(0).replace('+', '') : v}
              </text>
            ))}
            <g clipPath={'url(#' + clip + ')'}>
              <polyline points={top} fill="none" stroke={ref} strokeWidth={3} />
              <polyline
                points={poly}
                fill="none"
                stroke={series}
                strokeDasharray="6 4"
                strokeWidth={2.7}
              />
            </g>
            <line x1={X(x)} x2={X(x)} y1={14} y2={331} stroke={probe} strokeWidth={1.7} />
            <line x1={X(x)} x2={X(x)} y1={Y(s)} y2={Y(y)} stroke={error} strokeWidth={6} />
            <circle cx={X(x)} cy={Y(y)} fill={ref} r={5.5} />
            <circle cx={X(x)} cy={Y(s)} fill={series} r={3.7} />
            <text
              x={209}
              y={235}
              textAnchor="middle"
              stroke="var(--math-canvas-bg)"
              strokeWidth={6}
              paintOrder="stroke"
            >
              Sampled absolute error · capped at 0.10
            </text>
            <line x1={44} x2={374} y1={293} y2={293} stroke={ink} strokeDasharray="5 4" />
            {[0, 0.05, 0.1].map((v) => (
              <text x={38} y={E(v) + 5} key={v} textAnchor="end">
                {v.toFixed(2)}
              </text>
            ))}
            {ps.map((p, i) => (
              <circle key={i} cx={X(p.x)} cy={E(Math.abs(p.y - p.s))} r={1.4} fill={error} />
            ))}
            <circle cx={X(x)} cy={E(gap)} fill={probe} r={5} stroke={ink} />
            {[-5, -3, 0, 3, 5].map((u) => (
              <text key={u} x={X(u)} y={351} textAnchor="middle">
                {u}
              </text>
            ))}
            <text x={372} y={351}>
              x
            </text>
          </svg>
        </div>
        <p style={{ color: area }}>
          Sampled estimate · error ≤ 0.05 at grid points through |x| = {formatNum(horizon, 2)}
        </p>
        <div className="preset-pills">
          <button className="btn btn-sm" disabled={degree === 1} onClick={() => choose(degree - 1)}>
            − Power
          </button>
          <button
            className="btn btn-sm"
            disabled={degree === 18}
            onClick={() => choose(degree + 1)}
          >
            + Power
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              if (degree === 18) setDegree(1);
              setPlay(!play);
            }}
          >
            {play ? 'Pause' : 'Animate N'}
          </button>
        </div>
        <label>
          Highest power N = {degree}
          <input
            type="range"
            className="range-slider"
            min={1}
            max={18}
            value={degree}
            onChange={(e) => choose(+e.target.value)}
          />
        </label>
        <label>
          Probe x = {formatNum(x, 2)}
          <input
            type="range"
            className="range-slider"
            min={PROBE_X_MIN}
            max={PROBE_X_MAX}
            step={0.01}
            value={x}
            onChange={(e) => setX(+e.target.value)}
          />
        </label>
        <div className="math-readout-box">
          <span>
            Reference ≈ {fmt(y)} · sum ≈ {fmt(s)}
          </span>
          <span>Absolute gap ≈ {fmt(gap)}</span>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Which powers survive?</h2>
        <MathTex tex={meta.recurrenceTex} />
        <p>
          At N = {degree}, the new coefficient{' '}
          {coeffs[degree] === 0
            ? 'is zero. The polynomial stays the same.'
            : 'is approximately ' + fmt(coeffs[degree]) + '.'}
        </p>
        <div className="math-readout-box">
          <strong>Nonzero coefficients</strong>
          {terms.map((q) => (
            <span key={q.index}>
              a<sub>{q.index}</sub> ≈ {fmt(q.value)}
            </span>
          ))}
        </div>
        <div className="insight-callout">
          Drag across either plot. The vertical gap above becomes an error height below. The top
          scale adjusts to keep both probe values visible.
        </div>
        <p>
          Starting at zero, we check both sides every 0.05 through ±5.5. Shading stops at the last
          pair before either error exceeds 0.05. Values between samples may differ.
        </p>
        <p>
          {analytic
            ? 'The reference uses the analytic solution ' + analytic.label + '.'
            : 'The reference uses fourth-order Runge–Kutta integration from x = 0. The measured gap includes numerical error.'}
        </p>
      </aside>
    </div>
  );
}
export default SeriesSolutionsOdeViz;
