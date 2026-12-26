import { useState, useRef, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  sampleHomogeneousTimeSeries,
  sampleEnvelopeCurves,
  sampleRootLocusArc,
  computeCharacteristicRoots,
  evaluateParamsFromRootDrag,
  getRegimeLabel,
  criticalCrossing,
  computeSettlingTime2Percent,
  INITIAL_Y0 as y0,
  T_MAX,
} from './math';
const ink = 'var(--math-axis-label)',
  curve = 'var(--math-curve)',
  reference = 'var(--math-secant)',
  probe = 'var(--math-parameter)',
  guide = 'var(--math-grid-major)',
  error = 'var(--math-tangent)';
const fmt = (n: number) => formatNum(n, 3);
const btn = (selected: boolean) => 'btn btn-sm ' + (selected ? 'is-selected' : '');
const X = (t: number) => 32 + 34 * t,
  R = (x: number) => 213 + 37 * x,
  I = (y: number) => 112 - 37 * y;

export function SecondOrderHomogeneousViz() {
  const [b, setB] = useState(4),
    [c, setC] = useState(1),
    [v, setV] = useState(0);
  const [frozen, setFrozen] = useState<number | null>(null);
  const prev = useRef({ b, c });
  const { r1, r2, regime, criticalB, discriminant } = computeCharacteristicRoots(b, c);
  const critical = regime === 'critical',
    otherB = critical ? 5 : criticalB;
  const selected = sampleHomogeneousTimeSeries(b, c, T_MAX, 360, y0, v);
  const comparison = sampleHomogeneousTimeSeries(otherB, c, T_MAX, 360, y0, v);
  const env = sampleEnvelopeCurves(b, c, T_MAX, 240, y0, v);
  const crossing = criticalCrossing(c, v),
    decay = computeSettlingTime2Percent(b, c);
  const scale =
    frozen ??
    Math.min(
      34,
      94 /
        Math.max(...selected.concat(comparison).map((p) => Math.abs(p.y)), Math.abs(y0 + v * 0.55)),
    );
  const Y = (y: number) => 123 - scale * y;
  const points = (ps: typeof selected) => ps.map((p) => X(p.x) + ',' + Y(p.y)).join(' ');
  const primary = critical ? reference : curve;
  const name =
    regime === 'overdamped' || critical
      ? 'Overdamped'
      : regime === 'undamped'
        ? 'Undamped'
        : 'Underdamped';
  function move(e: PointerEvent<SVGSVGElement>, root = false) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    if (root) {
      const q = evaluateParamsFromRootDrag(
        (p.x - 213) / 37,
        (112 - p.y) / 37,
        prev.current.b,
        prev.current.c,
      );
      setB(q.b);
      setC(q.c);
    } else setV(clamp(Math.round((((123 - p.y) / scale - y0) / 0.55) * 10) / 10, -8, 4));
  }
  function setExample(v0: number) {
    setV(v0);
    setC(1);
    setB(4);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          <button className="btn btn-sm" onClick={() => setExample(0)}>
            Release from rest
          </button>
          <button className="btn btn-sm" onClick={() => setExample(-5)}>
            Push toward zero
          </button>
        </div>
        <p>
          Starting at y = 2, can a critically damped solution cross zero? Drag the slope up or down.
        </p>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 250"
            style={{ aspectRatio: '390 / 250', touchAction: 'none', cursor: 'ns-resize' }}
            fontSize={14}
            fill={ink}
            onPointerDown={(e) => {
              setFrozen(scale);
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={(e) => move(e)}
            onLostPointerCapture={() => setFrozen(null)}
          >
            <text x={8} y={17}>
              y
            </text>
            {[-2, 0, 2].map((y) => (
              <g key={y}>
                <text x={23} y={Y(y) + 5} textAnchor="end">
                  {y}
                </text>
                <line x1={32} x2={372} y1={Y(y)} y2={Y(y)} stroke={y === 0 ? ink : guide} />
              </g>
            ))}
            <path d="M32 18V224H372" fill="none" stroke={ink} />
            {[0, 2, 4, 6, 8, 10].map((t) => (
              <g key={t}>
                <line x1={X(t)} x2={X(t)} y1={219} y2={227} stroke={ink} />
                <text x={X(t)} y={243} textAnchor="middle">
                  {t}
                </text>
              </g>
            ))}
            <text x={376} y={219}>
              t
            </text>
            {env &&
              [env.upper, env.lower].map((ps, i) => (
                <polyline
                  key={i}
                  points={points(ps)}
                  stroke={primary}
                  strokeOpacity={0.55}
                  strokeDasharray="2 4"
                  fill="none"
                />
              ))}
            <polyline
              points={points(critical ? comparison : selected)}
              stroke={curve}
              strokeWidth={3}
              fill="none"
            />
            <polyline
              points={points(critical ? selected : comparison)}
              stroke={reference}
              strokeWidth={3}
              strokeDasharray="7 4"
              fill="none"
            />
            {crossing !== null && crossing <= T_MAX && (
              <circle cx={X(crossing)} cy={Y(0)} r={4} fill={error} />
            )}
            <line
              x1={X(0)}
              x2={X(0.55)}
              y1={Y(y0)}
              y2={Y(y0 + 0.55 * v)}
              stroke={probe}
              strokeWidth={3}
            />
            <circle cx={X(0.55)} cy={Y(y0 + 0.55 * v)} r={7} fill={probe} stroke={ink} />
          </svg>
        </div>
        <div style={{ color: curve }}>
          ━ {name} · b ≈ {fmt(critical ? otherB : b)}
        </div>
        <div style={{ color: reference }}>┄ Critical · b = 2√c ≈ {fmt(criticalB)}</div>
        <label>
          Shared initial velocity {v}
          <input
            className="range-slider"
            type="range"
            min={-8}
            max={4}
            step={0.1}
            value={v}
            onChange={(e) => setV(+e.target.value)}
          />
        </label>
        <p>
          {v === 0
            ? 'From rest, critical damping returns closer to zero than overdamping at every positive time. Try a push.'
            : crossing === null
              ? 'The critical curve stays above zero. Can you make it cross?'
              : 'The critical curve crosses zero at t ≈ ' +
                fmt(crossing) +
                (crossing > 10 ? ' (beyond the plot).' : '.')}
        </p>
        <div className="preset-pills">
          {(['undamped', 'underdamped', 'critical', 'overdamped'] as const).map((r, i) => (
            <button
              key={r}
              className={btn(regime === r)}
              aria-pressed={regime === r}
              onClick={() => setB([0, criticalB / 2, criticalB, 5][i])}
            >
              {['Undamped', 'Underdamped', 'Critical', 'Overdamped'][i]}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label>
            Damping b ≈ {fmt(b)}
            <input
              className="range-slider"
              type="range"
              min={0}
              max={5}
              step={0.01}
              value={b}
              onChange={(e) => setB(+e.target.value)}
            />
          </label>
          <label>
            Stiffness c ≈ {fmt(c)}
            <input
              className="range-slider"
              type="range"
              min={0.5}
              max={6}
              step={0.01}
              value={c}
              onChange={(e) => setC(+e.target.value)}
            />
          </label>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 224"
            style={{ aspectRatio: '390 / 224', touchAction: 'none', cursor: 'crosshair' }}
            fontSize={14}
            fill={ink}
            onPointerDown={(e) => {
              prev.current = { b, c };
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e, true);
            }}
            onPointerMove={(e) => move(e, true)}
          >
            <path d="M20 112H242M213 10V214" stroke={ink} />
            {[-5, -4, -3, -2, -1, 0].map((x) => (
              <g key={x}>
                <line x1={R(x)} x2={R(x)} y1={9} y2={204} stroke={guide} />
                <text x={R(x)} y={218} textAnchor="middle">
                  {x}
                </text>
              </g>
            ))}
            {[-2, -1, 1, 2].map((y) => (
              <text x={222} y={I(y) + 4} key={y}>
                {y}
              </text>
            ))}
            <text x={237} y={104}>
              Re
            </text>
            <text x={187} y={17}>
              Im
            </text>
            <polyline
              points={sampleRootLocusArc(c)
                .map((p) => R(p.x) + ',' + I(p.y))
                .join(' ')}
              stroke={reference}
              fill="none"
              strokeDasharray="4 3"
            />
            <circle
              cx={R(-Math.sqrt(c))}
              cy={I(0)}
              r={9}
              fill="none"
              stroke={reference}
              strokeWidth={2}
            />
            {[r1, r2].map((r, i) => (
              <circle key={i} cx={R(r.re)} cy={I(r.im)} r={6} fill={primary} stroke={ink} />
            ))}
            <text x={317} y={64} textAnchor="middle">
              Drag a root
            </text>
            <text x={317} y={88} textAnchor="middle" fill={primary}>
              ● Selected b
            </text>
            <text x={317} y={112} textAnchor="middle" fill={reference}>
              ○ Critical
            </text>
            <text x={317} y={152} textAnchor="middle">
              |r| = √c
            </text>
            <text x={317} y={173} textAnchor="middle">
              on the arc
            </text>
          </svg>
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">One start, two responses</h2>
        <MathTex tex="y''+by'+cy=0" />
        <p>
          The curves share stiffness c and the same starting tangent. The dashed curve always uses
          critical damping. Selecting Critical compares it with b = 5.
        </p>
        <div className="math-readout-box">
          <strong>{getRegimeLabel(regime)}</strong>
          <MathTex tex="r^2+br+c=0" />
          <span>b² − 4c ≈ {fmt(discriminant)}</span>
          <span>
            Roots ≈ {fmt(r1.re)}
            {critical ? ' (double)' : r1.im ? ' ± ' + fmt(r1.im) + 'i' : ', ' + fmt(r2.re)}
          </span>
          {decay && <span>Slow exponential reaches 2% at t ≈ {fmt(decay)}</span>}
        </div>
        <p>
          {env
            ? 'The imaginary part sets the frequency. Dotted curves bound the oscillation.'
            : 'Changing the velocity changes the weights of the solution terms while the roots stay fixed.'}
        </p>
        <div className="insight-callout">
          At critical damping,
          <MathTex display tex="y=(2+(v_0+2\sqrt c)t)e^{-\sqrt c\,t}" />
          The exponential stays positive. Only the linear factor can cross zero.
        </div>
      </aside>
    </div>
  );
}
export default SecondOrderHomogeneousViz;
