import { useState, useId } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  GENERAL_REGIONS,
  buildIteratedIntegralTex,
  getGeneralRegion,
  evaluateIntegrand,
  evaluateInnerStripIntegral,
  numericalIteratedIntegral,
  sampleBoundaryCurves,
  sampleRegionPolygon,
  type1BoundsAtX,
  type2BoundsAtY,
  type GeneralRegionId,
  type IntegrationOrder,
  type GeneralIntegrandId,
} from './math';
const area = 'var(--math-area)',
  curve = 'var(--math-curve)',
  probe = 'var(--math-parameter)',
  ink = 'var(--math-axis-label)',
  entry = 'var(--math-secant)',
  exit = 'var(--math-tangent)';
const fmt = (v: number) => formatNum(v, 2);
const btn = (active: boolean) => 'btn btn-sm ' + (active ? 'is-selected' : '');
export function DoubleIntegralGeneralViz() {
  const [region, setRegion] = useState<GeneralRegionId>('triangle'),
    [order, setOrder] = useState<IntegrationOrder>('type-2'),
    [f, setF] = useState<GeneralIntegrandId>('exp-square');
  const [t, setT] = useState(0.75);
  const clip = useId();
  const meta = getGeneralRegion(region),
    vertical = order === 'type-1',
    max = meta.xOuter[1],
    exponential = f === 'exp-square';
  const outer = vertical ? 'x' : 'y',
    inner = vertical ? 'y' : 'x';
  const { yBot, yTop } = type1BoundsAtX(region, t),
    { xLeft, xRight } = type2BoundsAtY(region, t);
  const a = vertical ? yBot : xLeft,
    b = vertical ? yTop : xRight;
  const { primaryCurve, secondaryCurve, primaryLabel, secondaryLabel } = sampleBoundaryCurves(
    region,
    order,
  );
  const scale = 145 / max,
    X = (x: number) => 26 + x * scale,
    Y = (y: number) => 190 - y * scale;
  const polygon = (pts: { x: number; y: number }[]) =>
    pts.map(({ x, y }) => X(x) + ',' + Y(y)).join(' ');
  const point = (s: number) => (vertical ? { x: X(t), y: Y(s) } : { x: X(s), y: Y(t) });
  const A = point(a),
    B = point(b);
  const value = (s: number) => (vertical ? evaluateIntegrand(f, t, s) : evaluateIntegrand(f, s, t));
  const U = (u: number) => 222 + u * scale,
    top = Math.max(1, value(b)),
    V = (u: number) => 190 - (112 * value(u)) / top;
  const profile = Array.from({ length: 81 }, (_, k) => {
    const s = a + ((b - a) * k) / 80;
    return U(s) + ',' + V(s);
  }).join(' ');
  const strip = evaluateInnerStripIntegral(region, order, f, t);
  const [integral, answer] = buildIteratedIntegralTex(region, order, f).split(' = ');
  const pretty = (s: string) => s.replace('^2', '²').replace('sqrt', '√');
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    setT(clamp(Math.round((100 * (vertical ? p.x - 26 : 190 - p.y)) / scale) / 100, 0, max));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {GENERAL_REGIONS.map((r) => (
            <button
              key={r.id}
              className={btn(region === r.id)}
              aria-pressed={region === r.id}
              onClick={() => {
                setRegion(r.id);
                setT(r.defaultStrip);
                if (r.id !== 'triangle' && exponential) setF('one');
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
        <p>{meta.regionDesc}</p>
        <div className="preset-pills">
          {(['one', 'x-plus-y', 'exp-square'] as const).map((id, i) =>
            id !== 'exp-square' || region === 'triangle' ? (
              <button
                key={id}
                className={btn(f === id)}
                aria-pressed={f === id}
                onClick={() => setF(id)}
              >
                f = {['1', 'x + y', 'exp(x²)'][i]}
              </button>
            ) : null,
          )}
        </div>
        <p>
          {exponential
            ? 'Which direction makes the height constant along the whole strip?'
            : region === 'triangle'
              ? 'As you sweep toward 2, which direction gives a shorter strip?'
              : 'Will switching directions change the strip length at this position?'}
        </p>
        <div className="preset-pills">
          {(['type-2', 'type-1'] as const).map((o) => (
            <button
              key={o}
              className={btn(order === o)}
              aria-pressed={order === o}
              onClick={() => setOrder(o)}
            >
              {o === 'type-1' ? 'Vertical · dy dx' : 'Horizontal · dx dy'}
            </button>
          ))}
        </div>
        <div className="svg-stage-wrap">
          <svg
            viewBox="0 0 390 260"
            className="viz-svg"
            style={{ aspectRatio: '390 / 260' }}
            fill={ink}
            fontSize={14}
            textAnchor="middle"
          >
            <text x={97} y={21}>
              Drag across D
            </text>
            <text x={294} y={21}>
              Height along strip
            </text>
            <clipPath id={clip}>
              <polygon points={polygon(sampleRegionPolygon(region))} />
            </clipPath>
            <g clipPath={'url(#' + clip + ')'}>
              <rect x={26} y={45} width={145} height={145} fill={area} opacity={0.15} />
              {f !== 'one' &&
                Array.from({ length: 12 }, (_, i) => (
                  <line
                    key={i}
                    x1={X((max * i) / (exponential ? 12 : 6))}
                    y1={Y(0)}
                    x2={X(max * (i / (exponential ? 12 : 6) - (exponential ? 0 : 1)))}
                    y2={Y(max)}
                    stroke={curve}
                    strokeWidth={4}
                    opacity={0.08 + 0.05 * i}
                  />
                ))}
            </g>
            <path d="M26 36V190H185 M222 65V190H377" fill="none" stroke={ink} />
            <text x={12} y={45}>
              y
            </text>
            <text x={188} y={208}>
              x
            </text>
            <text x={13} y={207}>
              0
            </text>
            <text x={166} y={207}>
              {max}
            </text>
            <polyline
              points={polygon(secondaryCurve)}
              fill="none"
              stroke={entry}
              strokeWidth={2.5}
            />
            <polyline points={polygon(primaryCurve)} fill="none" stroke={exit} strokeWidth={2.5} />
            <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={probe} strokeWidth={6} />
            <text x={294} y={53}>
              Peak {fmt(value(b))}
            </text>
            <polygon
              points={U(a) + ',190 ' + profile + ' ' + U(b) + ',190'}
              fill={area}
              fillOpacity={0.28}
            />
            <polyline points={profile} stroke={curve} strokeWidth={3} fill="none" />
            <line x1={U(a)} x2={U(b)} y1={190} y2={190} stroke={probe} strokeWidth={6} />
            {[a, b].map((u, k) => {
              const color = k ? exit : entry,
                P = point(u);
              return (
                <g key={k} fill={color}>
                  <line
                    x1={U(u)}
                    x2={U(u)}
                    y1={190}
                    y2={V(u)}
                    stroke={color}
                    strokeDasharray="4 3"
                  />
                  <circle cx={P.x} cy={P.y} r={k ? 4 : 6} />
                  <circle cx={U(u)} cy={190} r={k ? 4 : 6} />
                  <text x={k ? 289 : 97} y={242}>
                    {pretty(k ? primaryLabel : secondaryLabel)} · {fmt(u)}
                  </text>
                </g>
              );
            })}
            <text x={222} y={208}>
              0
            </text>
            <text x={294} y={208}>
              {inner}
            </text>
            <text x={367} y={208}>
              {max}
            </text>
            <svg
              width={202}
              height={220}
              style={{ touchAction: 'none', cursor: vertical ? 'ew-resize' : 'ns-resize' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                move(e);
              }}
              onPointerMove={move}
            >
              <rect width={202} height={220} fill="transparent" />
            </svg>
          </svg>
        </div>
        <label>
          Fix {outer} = {fmt(t)}
          <input
            className="range-slider"
            type="range"
            min={0}
            max={max}
            value={t}
            step={0.01}
            onChange={(e) => setT(+e.target.value)}
          />
        </label>
        <div className="math-readout-box">
          <MathTex tex={integral} />
          <span>
            Strip length {fmt(b - a)} · inner integral ≈ {formatNum(strip, 4)}
          </span>
        </div>
        <p>
          {b === a
            ? 'The two ends meet, so this strip contributes zero.'
            : exponential && vertical
              ? 'Width x times height exp(x²) gives the area of this rectangle.'
              : 'The shaded area under the height graph gives the inner integral.'}{' '}
          The height axis adjusts to the strip.
        </p>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">One region, two orders</h2>
        <p>
          Follow the colored ends from the region to the graph. Drag to sweep the strip, then switch
          directions.
        </p>
        <div className="insight-callout">
          {exponential ? (
            vertical ? (
              <>
                Holding x fixed gives <MathTex tex="x e^{x^2}" /> after integrating in y. Now use{' '}
                <MathTex tex="u=x^2" /> so <MathTex tex="du=2x\,dx" />.
              </>
            ) : (
              'Integrating exp(x²) in x has no elementary antiderivative. Can the length of a vertical strip supply the missing factor for substitution?'
            )
          ) : (
            meta.note
          )}
        </div>
        {(!exponential || vertical) && (
          <div className="math-readout-box">
            {exponential && <MathTex tex="\int_0^2 x e^{x^2}\,dx=\tfrac12\int_0^4 e^u\,du" />}
            <MathTex tex={'I = ' + answer} />
            <span>
              Type I · dy dx ≈ {formatNum(numericalIteratedIntegral(region, 'type-1', f, 4000), 4)}
            </span>
            <span>
              Type II · dx dy ≈ {formatNum(numericalIteratedIntegral(region, 'type-2', f, 4000), 4)}
            </span>
          </div>
        )}
      </aside>
    </div>
  );
}
export default DoubleIntegralGeneralViz;
