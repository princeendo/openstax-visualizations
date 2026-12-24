import { useState, useRef } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { models, xForY, yForX, type Model } from './math';

const X = (x: number) => 26 + 90 * x;
const Y = (y: number) => 228 - 50 * y;
const axis = 'var(--math-axis-label)';
const area = 'var(--math-area)';
const curve = 'var(--math-curve)';
const start = 'var(--math-parameter)';

function trace(a: number, b: number, point: (t: number) => string) {
  return Array.from({ length: 81 }, (_, i) => point(a + ((b - a) * i) / 80)).join(' ');
}

export function SeparableEquationsViz() {
  const [m, setModel] = useState<Model>(models[0]);
  const [zero, setZero] = useState(false);
  const [x, setX] = useState(0.45);
  const drag = useRef<'x' | 'y' | null>(null);
  const y = zero ? 0 : yForX(m, x);
  const end = zero ? 2 : xForY(m, 4);
  const split = xForY(m, 2);
  const bottom = (v: number) => `${X(v)},${254 + 50 * (m.f === '1' ? 1 : v)}`;
  const right = (u: number) => `${216 + 90 / (m.reciprocal === '1/y' ? u : u * u)},${Y(u)}`;
  function move(e: React.PointerEvent<SVGSVGElement>, begin = false) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * 320) / rect.width;
    const py = ((e.clientY - rect.top) * 362) / rect.height;
    if (begin) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = px >= 211 && !zero ? 'y' : 'x';
    }
    if (drag.current === 'x') setX(clamp((px - 26) / 90, 0, end));
    if (drag.current === 'y') setX(xForY(m, clamp((228 - py) / 50, 1, 4)));
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills">
            {models.map((model) => (
              <button
                key={model.equation}
                className={`btn btn-sm ${m === model ? 'is-selected' : ''}`}
                aria-pressed={m === model}
                onClick={() => {
                  setModel(model);
                  setZero(false);
                  setX(0.45);
                }}
              >
                {model.equation}
              </button>
            ))}
          </div>
          <button
            className="btn btn-sm"
            onClick={() => {
              setZero(!zero);
              setX(0.45);
            }}
          >
            Start at y = {zero ? 1 : 0}
          </button>
        </div>
        <div>
          {zero
            ? 'Drag across the graph. Does the height change?'
            : 'Drag across the bottom or up the right edge. Which doubling takes more x?'}
        </div>
        <div className="svg-stage-wrap">
          <svg
            role="img"
            aria-label="Solution with x area folded down and y area folded to the right"
            className="viz-svg"
            viewBox="0 0 320 362"
            style={{ aspectRatio: '320 / 362', maxWidth: 510, margin: 'auto', cursor: 'crosshair' }}
            onPointerDown={(e) => move(e, true)}
            onPointerMove={(e) => move(e)}
            onLostPointerCapture={() => (drag.current = null)}
            fill={axis}
            fontSize={12}
          >
            <text x={12} y={16}>
              y
            </text>
            <text x={193} y={222}>
              x
            </text>
            {[0, 1, 2, 3, 4].map((u) => (
              <g key={u}>
                <line x1={26} x2={206} y1={Y(u)} y2={Y(u)} stroke="var(--math-grid-major)" />
                <text x={16} y={Y(u) + 4} textAnchor="end">
                  {u}
                </text>
                <line
                  x1={X(u / 2)}
                  x2={X(u / 2)}
                  y1={28}
                  y2={228}
                  stroke="var(--math-grid-major)"
                />
                <text x={X(u / 2)} y={246} textAnchor="middle">
                  {u / 2}
                </text>
              </g>
            ))}
            <path d="M26 28V228H206" stroke={axis} fill="none" />
            {!zero && (
              <>
                <text x={216} y={17} fill={area}>
                  width {m.reciprocal}
                </text>
                <text x={222} y={278} fill={area}>
                  height {m.f}
                </text>
                <path d="M26 254H206 M216 28V178" stroke={axis} />
                {[
                  [1, Math.min(y, 2)],
                  [2, y],
                ].map(
                  ([a, b]) =>
                    b > a && (
                      <g key={a} fill={area} opacity={a === 1 ? 0.27 : 0.55}>
                        <polygon
                          points={`${X(xForY(m, a))},254 ${bottom(xForY(m, a))} ${bottom(xForY(m, b))} ${X(xForY(m, b))},254`}
                        />
                        <polygon points={`216,${Y(a)} ${trace(a, b, right)} 216,${Y(b)}`} />
                      </g>
                    ),
                )}
                <g stroke={area} strokeWidth={1.6} fill="none">
                  <polyline points={trace(1, 4, right)} />
                  <polyline points={trace(0, 2, bottom)} />
                  {x >= split && (
                    <path
                      d={`M${bottom(split)} V${Y(2)} H${right(2).split(',')[0]}`}
                      strokeDasharray="2 3"
                    />
                  )}
                  <path
                    d={`M${bottom(x)} V${Y(y)} H${right(y).split(',')[0]}`}
                    strokeDasharray="5 2"
                  />
                  <circle cx={X(x)} cy={254} r={4} fill={area} />
                  <circle cx={216} cy={Y(y)} r={4} fill={area} />
                </g>
                {m.reciprocal === '1/y²' && (
                  <path d="M116 28V228" stroke={axis} strokeDasharray="4 3" />
                )}
              </>
            )}
            <polyline
              points={trace(0, x, (t) => `${X(t)},${Y(zero ? 0 : yForX(m, t))}`)}
              stroke={curve}
              strokeWidth={2.7}
              fill="none"
            />
            <rect x={22} y={Y(zero ? 0 : 1) - 4} width={8} height={8} fill={start} />
            <circle cx={X(x)} cy={Y(y)} r={6} stroke={curve} strokeWidth={2.5} fill="none" />
            {zero && (
              <text x={26} y={278}>
                No division at y = 0
              </text>
            )}
          </svg>
        </div>
        <div className="readout-row">
          <strong>x = {x.toFixed(3)}</strong>
          <strong>y = {y.toFixed(3)}</strong>
          {!zero && <span>Each area ≈ {(m.f === '1' ? x : (x * x) / 2).toFixed(3)}</span>}
        </div>
        <label>
          Move along x
          <input
            className="range-slider"
            type="range"
            min={0}
            max={1000}
            value={Math.round((1000 * x) / end)}
            aria-valuetext={x.toFixed(3)}
            onChange={(e) => setX(end * (+e.target.value / 1000))}
          />
        </label>
        {!zero && (
          <div className="preset-pills">
            {[1, 2, 4].map((u) => (
              <button className="btn btn-sm" key={u} onClick={() => setX(xForY(m, u))}>
                y = {u}
              </button>
            ))}
          </div>
        )}
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">
          {zero ? 'What did division lose?' : 'Two areas trace one solution'}
        </h2>
        {zero ? (
          <div>
            Substitute y = 0 in the original equation. Its slope is always zero, so y ≡ 0 is a
            solution. Dividing by {m.reciprocal === '1/y' ? 'y' : 'y²'} would lose it.
          </div>
        ) : (
          <>
            <div>
              From the square at (0, 1), follow the dashed lines to the edges of the two shaded
              regions. The ring marks where their areas match.
            </div>
            <div className="math-readout-box">
              <MathTex tex={m.integral} />
            </div>
            <div>
              Divide by {m.reciprocal === '1/y' ? 'y' : 'y²'} and integrate. Read the first area
              from left to right below the graph. Read the second from bottom to top on the right.
            </div>
            <div className="insight-callout">
              {x >= end - 1e-8
                ? m.result
                : 'Try y = 2 and then y = 4. Compare the widths of the light and dark bands below the graph.'}
            </div>
            <div>What if the starting height were zero? Try it before dividing.</div>
          </>
        )}
      </aside>
    </div>
  );
}
export default SeparableEquationsViz;
