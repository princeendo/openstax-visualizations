import { useRef, useState, useId } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  evaluateLogisticRate,
  evaluateLogisticSolution,
  sampleLogisticCurve,
  samplePhaseParabola,
  tangentRun,
  timeAtHeight,
  computeInflectionInfo,
  K_MIN,
  K_MAX,
  R_MIN,
  R_MAX,
  Y0_MIN,
  Y0_MAX,
  T_MAX,
} from './math';

const Y = (y: number) => 213 - 24 * y;
const X = (t: number) => 133 + 16 * t;
const axis = 64;
function signed(v: number) {
  return v !== 0 && Math.abs(v) < 0.001 ? v.toExponential(1) : formatNum(v, 3);
}
const rateColor = 'var(--math-secant)';
const curve = 'var(--math-curve)';
const tangent = 'var(--math-tangent)';

export function LogisticEquationViz() {
  const clip = useId();
  const [start, setStart] = useState(0.5);
  const [K, setK] = useState(6);
  const [r, setR] = useState(0.8);
  const [t, setT] = useState(1);
  const [check, setCheck] = useState(false);
  const side = useRef<'time' | 'height' | null>(null);
  const y = evaluateLogisticSolution(start, r, K, t);
  const rate = evaluateLogisticRate(y, r, K);
  const dt = tangentRun(start, r, K);
  const rise = rate * dt;
  // Keep a visible length of tangent behind the ring even for very short runs.
  const back = 13 / Math.hypot(16, 24 * rate);
  const px = X(t),
    py = Y(y);
  const peak = computeInflectionInfo(start, r, K);
  const phase = samplePhaseParabola(r, K, 0, 8, 240)
    .map((q) => [axis + 24 * dt * q.x, Y(q.y)].join(','))
    .join(' ');
  const solution = sampleLogisticCurve(start, r, K)
    .map((q) => [X(q.x), Y(q.y)].join(','))
    .join(' ');
  function preset(value: number) {
    setStart(value);
    setK(6);
    setR(0.8);
    setT(0);
    setCheck(false);
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * 320) / rect.width;
    const h = (213 - ((e.clientY - rect.top) * 246) / rect.height) / 24;
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId);
      side.current = x < 130 ? 'height' : 'time';
    }
    if (side.current === 'time') setT(clamp((x - 133) / 16, 0, T_MAX));
    if (side.current === 'height') {
      const v = timeAtHeight(h, start, r, K);
      if (v !== null) setT(v);
    }
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {[0.5, 4.5, 6, 7.5].map((v, i) => (
            <button key={v} className="btn btn-sm" onClick={() => preset(v)}>
              {['Small start', 'High start', 'At capacity', 'Above capacity'][i]}
            </button>
          ))}
        </div>
        <div>
          Where does the curve climb fastest? Drag along the curve or slide up the parabola.
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 320 246"
            className="viz-svg"
            style={{ aspectRatio: '320 / 246', maxWidth: 680, margin: 'auto' }}
            role="img"
            aria-label="At the same population the horizontal bar on the left becomes the vertical rise of the tangent on the right."
            onPointerDown={move}
            onPointerMove={move}
            onLostPointerCapture={() => {
              side.current = null;
            }}
            fill="var(--math-axis-label)"
            fontSize="11"
          >
            <defs>
              <clipPath id={clip}>
                <rect x="14" y="20" width="116" height="195" />
              </clipPath>
            </defs>
            <text x={axis} y="14" textAnchor="middle">
              {dt === 1 ? 'Growth rate' : 'Rate × Δt'}
            </text>
            <text x="215" y="14" textAnchor="middle">
              Population over time
            </text>
            {[0, 2, 4, 6, 8].map((v) => (
              <g key={v}>
                <line x1="16" x2="310" y1={Y(v)} y2={Y(v)} stroke="var(--math-grid-major)" />
                <text x="3" y={Y(v) + 4}>
                  {v}
                </text>
              </g>
            ))}
            {[axis, 133].map((x) => (
              <path key={x} d={`M${x} 21 V213`} stroke="var(--math-axis)" />
            ))}
            <path d="M16 213 H130 M133 213 H310" stroke="var(--math-axis)" />
            <text x="19" y="229">
              −
            </text>
            <text x={axis} y="229" textAnchor="middle">
              0
            </text>
            <text x="98" y="229">
              +
            </text>
            {[0, 2, 4, 6, 8, 10].map((v) => (
              <text key={v} x={X(v)} y="229" textAnchor="middle">
                {v}
              </text>
            ))}
            <text x="213" y="243" textAnchor="middle">
              Time
            </text>
            <path d={`M16 ${Y(K)} H308`} stroke="var(--math-axis)" strokeDasharray="5 3" />
            <text x="310" y={Y(K) + 3}>
              K
            </text>
            <polyline
              points={phase}
              clipPath={`url(#${clip})`}
              stroke={rateColor}
              strokeWidth="1.8"
              fill="none"
            />
            <polyline points={solution} stroke={curve} strokeWidth="2.5" fill="none" />
            {check && (
              <g>
                <path d={`M${axis} ${Y(K / 2)} H308`} stroke={rateColor} strokeDasharray="2 3" />
                <circle
                  cx={axis + 24 * dt * peak.maxRate}
                  cy={Y(K / 2)}
                  r="5"
                  fill="none"
                  stroke={rateColor}
                />
              </g>
            )}
            <path
              d={`M${axis + rise * 24} ${py} H${px} V213`}
              stroke="var(--math-parameter)"
              strokeDasharray="2 2"
              fill="none"
            />
            <path
              d={`M${axis} ${py} h${24 * rise} M${X(t + dt)} ${py} v${-24 * rise}`}
              stroke={rateColor}
              strokeWidth={dt < 0.25 ? 2 : 4}
              strokeLinecap="round"
            />
            <circle cx={axis + 24 * rise} cy={py} r="3.5" fill={rateColor} />
            <path d={`M${px} ${py} h${16 * dt}`} stroke="var(--math-axis)" strokeWidth="2" />
            <line
              x1={X(t - back)}
              y1={Y(y - rate * back)}
              x2={X(t + dt)}
              y2={Y(y + rise)}
              stroke={tangent}
              strokeWidth={dt < 0.25 ? 1.5 : 2.5}
            />
            <rect x={X(0) - 3} y={Y(start) - 3} width="6" height="6" fill="var(--math-parameter)" />
            <circle
              cx={px}
              cy={py}
              r="4"
              stroke={curve}
              strokeWidth="2"
              fill="var(--math-canvas-bg)"
            />
          </svg>
        </div>
        <div className="readout-row">
          <strong style={{ color: curve }}>y ≈ {formatNum(y, 3)}</strong>
          <strong style={{ color: rateColor }}>Rate ≈ {signed(rate)}</strong>
        </div>
        <label>
          Time t ≈ {formatNum(t, 2)}
          <input
            type="range"
            className="range-slider"
            min={0}
            max={T_MAX}
            step=".01"
            value={t}
            onChange={(e) => setT(+e.target.value)}
          />
        </label>
        <div>
          For Δt = {dt === 1 ? '1' : `1/${Math.round(1 / dt)}`}, the left bar becomes the tangent’s
          rise ≈ {signed(rise)}.{' '}
          {start === K ? (
            'The population stays fixed. Move time on the right.'
          ) : (
            <>Distance to K ≈ {signed(Math.abs(K - y))}.</>
          )}
        </div>
        <button
          className="btn btn-sm"
          onClick={() => {
            setCheck(!check);
            if (!check && peak.isVisible) setT(peak.tInflect!);
          }}
        >
          {' '}
          {check ? 'Hide' : 'Check'} peak growth
        </button>
        {check && (
          <div>
            The parabola reaches farthest right at y = K/2 = {K / 2}.{' '}
            {start > K / 2
              ? 'This run stays above that height.'
              : start === K / 2
                ? 'The run starts there.'
                : peak.isVisible
                  ? 'The ring marks your current time. The dotted line marks peak growth.'
                  : 'This run takes more than 10 time units to reach it.'}
          </div>
        )}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Does a bigger population grow faster?</h2>
        <MathTex tex="y'=ry(1-y/K)" />
        <div>
          Both graphs use the same height for population. Follow the dotted guide across. A bar to
          the right of zero tips the tangent up. What happens above K?
        </div>
        <div className="insight-callout">
          Try a high start. Can growth slow down while the population keeps rising? Compare with a
          start above capacity.
        </div>
        {[
          { name: 'Starting population', value: start, set: setStart, min: Y0_MIN, max: Y0_MAX },
          { name: 'Capacity K', value: K, set: setK, min: K_MIN, max: K_MAX },
          { name: 'Growth parameter r', value: r, set: setR, min: R_MIN, max: R_MAX },
        ].map(({ name, value, set, min, max }) => (
          <label key={name}>
            {name} = {value}
            <input
              className="range-slider"
              type="range"
              min={min}
              max={max}
              step=".1"
              value={value}
              onChange={(e) => {
                set(+e.target.value);
                setCheck(false);
              }}
            />
          </label>
        ))}
      </aside>
    </div>
  );
}
export default LogisticEquationViz;
