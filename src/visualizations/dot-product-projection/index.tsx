import { useRef, useState } from 'react';
import { ScreenArrow } from '../shared/ScreenArrow';
import { clamp } from '../shared/plot';
import { computeDotProjection } from './math';

const uColor = 'var(--math-curve)',
  vColor = 'var(--math-secant)',
  shadow = 'var(--math-area)',
  product = 'var(--math-tangent)',
  axis = 'var(--math-axis-label)';
const X = (x: number) => 160 + 42 * x;
const O = { x: 160, y: 161 };
const signed = (v: number) => (v > 0.00001 ? '+' : '') + String(+v.toPrecision(3));
export function DotProductProjectionViz() {
  const [angle, setAngle] = useState(55),
    [u, setU] = useState(2),
    [v, setV] = useState(3);
  const drag = useRef<'u' | 'v' | null>(null);
  const rad = (angle * Math.PI) / 180;
  const tip = {
    x: angle === 90 ? 0 : v * Math.cos(rad),
    y: angle % 180 === 0 ? 0 : v * Math.sin(rad),
  };
  const { dot, comp } = computeDotProjection({ x: u, y: 0 }, tip);
  const end = { x: X(tip.x), y: 161 - 42 * tip.y },
    foot = X(comp);
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) * 320) / r.width,
      y = ((e.clientY - r.top) * 314) / r.height;
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = Math.abs(y - 161) < 12 && Math.abs(x - X(u)) < 12 && angle !== 0 ? 'u' : 'v';
    }
    if (drag.current === 'u') setU(clamp(Math.round((x - 160) / 4.2) / 10, 0.5, 3));
    if (drag.current === 'v')
      setAngle(
        clamp(Math.round((Math.atan2(Math.max(0, 161 - y), x - 160) * 180) / Math.PI), 0, 180),
      );
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {[0, 55, 90, 125, 180].map((a) => (
            <button
              key={a}
              className={`btn btn-sm ${a === angle ? 'is-selected' : ''}`}
              aria-pressed={a === angle}
              onClick={() => setAngle(a)}
            >
              {a}°
            </button>
          ))}
        </div>
        <div>Drag v across the top of the arc. What changes sign at 90°?</div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '320 / 314', maxWidth: 520, margin: 'auto' }}
            viewBox="0 0 320 314"
            role="img"
            aria-label="Vector v projects onto the horizontal u direction, with its component carried down to a signed ruler and dot product"
            fontSize="11.5"
            fill={axis}
            onPointerDown={move}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <text x="10" y="16" fill={uColor}>
              ■ u · {u} units
            </text>
            <text x="308" y="16" textAnchor="end" fill={vColor}>
              ● v · {v} units
            </text>
            <path
              d={`M${X(-v)} 161 a${42 * v} ${42 * v} 0 0 1 ${84 * v} 0`}
              stroke={vColor}
              opacity=".6"
              fill="none"
              strokeDasharray="3 3"
            />
            <path d="M16 161 H304 M160 26 V214" stroke="var(--math-axis)" fill="none" />
            <path
              d={`M${foot} ${end.y} V218`}
              stroke={shadow}
              strokeWidth="1.6"
              strokeDasharray="4 3"
            />
            {tip.y > 0.32 && (
              <path d={`M${foot} 151 h${comp > 0 ? -10 : 10} v10`} fill="none" stroke={shadow} />
            )}
            <ScreenArrow from={O} to={{ x: X(u), y: 161 }} color={uColor} width={4} />
            <rect
              x={X(u) - 6}
              y="155"
              width="12"
              height="12"
              stroke={uColor}
              fill="none"
              strokeWidth="2"
            />
            <ScreenArrow from={O} to={end} color={vColor} dashed={angle === 0} />
            <circle cx={end.x} cy={end.y} r="4" fill={vColor} />
            <circle cx={foot} cy="161" r="7" stroke={shadow} strokeWidth="2" fill="none" />
            <ScreenArrow
              from={{ x: 160, y: 181 }}
              to={{ x: foot, y: 181 }}
              color={shadow}
              width={3}
            />
            <text
              x="160"
              y="201"
              textAnchor="middle"
              fill={shadow}
              stroke="var(--math-canvas-bg)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              Arrow length {+Math.abs(comp).toPrecision(3)}
            </text>
            <path d="M34 218 H286" stroke={axis} />
            {[-3, -2, -1, 0, 1, 2, 3].map((k) => (
              <g key={k}>
                <path d={`M${X(k)} 214 v8`} stroke={axis} />
                <text x={X(k)} y="235" textAnchor="middle">
                  {k}
                </text>
              </g>
            ))}
            <circle cx={foot} cy="218" r="4" fill={shadow} />
            <text x="160" y="252" textAnchor="middle">
              Signed component {signed(comp)}
            </text>
            <path d="M34 273 H286 M160 261 V285" stroke={axis} />
            <ScreenArrow
              from={{ x: 160, y: 273 }}
              to={{ x: 160 + 14 * dot, y: 273 }}
              color={product}
              width={4}
            />
            <text x="34" y="290" textAnchor="middle">
              −9
            </text>
            <text x="286" y="290" textAnchor="middle">
              9
            </text>
            <text x="160" y="304" textAnchor="middle" fill={product}>
              u · v ≈ {u} × ({signed(comp)}) ≈ {signed(dot)}
            </text>
          </svg>
        </div>
        {[
          { name: 'Angle (degrees)', value: angle, set: setAngle, min: 0, max: 180, step: 1 },
          { name: 'Length of u', value: u, set: setU, min: 0.5, max: 3, step: 0.1 },
          { name: 'Length of v', value: v, set: setV, min: 0.5, max: 3, step: 0.1 },
        ].map(({ name, value, set, min, max, step }) => (
          <label key={name}>
            {name} = {value}
            <input
              className="range-slider"
              type="range"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        ))}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Can a length be negative?</h2>
        <div>
          Look along u, with its tip pointing right. Drop a perpendicular from v. The ring marks the
          landing point. The arrow below copies the displacement from zero.
        </div>
        <div className="insight-callout">
          Compare 55° and 125°. The shadow has the same length on both sides. Its position on the
          ruler gives the sign of |v| cos θ.
        </div>
        <div>
          Try doubling the length of u from 1 to 2. Which marker moves? The bottom ruler multiplies
          the signed component by |u|.
        </div>
        <div>
          For aligned vectors, compare 0° and 180°. Which angle gives the largest dot product?
        </div>
      </aside>
    </div>
  );
}
export default DotProductProjectionViz;
