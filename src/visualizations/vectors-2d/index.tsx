import { useRef, useState, useEffect } from 'react';
import { ScreenArrow } from '../shared/ScreenArrow';
import { PlotGrid } from '../shared/PlotGrid';
import { createPlotTransform, clamp, formatNum } from '../shared/plot';
import { add2, scale2, computeVectors2DMetrics, type Vec2 } from './math';

const blue = 'var(--math-curve)',
  orange = 'var(--math-secant)',
  answer = 'var(--math-tangent)',
  area = 'var(--math-area)';
const startU = { x: 3, y: 1 },
  startV = { x: -1, y: 2 };
const coords = (v: Vec2) => `(${+v.x.toFixed(4)}, ${+v.y.toFixed(4)})`;
export function Vectors2DViz() {
  const [u, setU] = useState(startU),
    [v, setV] = useState(startV);
  const [mode, setMode] = useState('Add');
  const [factor, setC] = useState<number | null>(1);
  const length = Math.hypot(u.x, u.y);
  const c = factor ?? (length ? 1 / length : 0);
  const [slide, setSlide] = useState(0);
  const [playing, setPlaying] = useState(false);
  const drag = useRef<'u' | 'v' | null>(null);
  const diff = mode === 'Subtract',
    scaling = mode === 'Scale';
  const m = computeVectors2DMetrics(u, v, c);
  const result = scaling ? m.uScaled : diff ? m.diff : m.sum;
  const range = 6.5;
  const plot = createPlotTransform(
    { xMin: -range, xMax: range, yMin: -range, yMax: range },
    320,
    320,
  );
  const P = (a: Vec2) => ({ x: plot.toScreenX(a.x), y: plot.toScreenY(a.y) });
  const O = P({ x: 0, y: 0 });
  const tail = scale2(v, 1 - slide);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const start = performance.now();
    function tick(t: number) {
      const value = clamp((t - start - 550) / 1300, 0, 1);
      setSlide(value);
      if (value < 1) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  function choose(next: string) {
    setMode(next);
    setC(1);
    setSlide(0);
    setPlaying(
      next === 'Subtract' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const snap = (w: number) => clamp(Math.round(w * 10) / 10, -3, 3);
    const a = {
      x: snap(plot.toWorldX(((e.clientX - r.left) * 320) / r.width)),
      y: snap(plot.toWorldY(((e.clientY - r.top) * 320) / r.height)),
    };
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const dist = (b: Vec2) => Math.hypot(b.x - a.x, b.y - a.y);
      drag.current = scaling || dist(u) <= dist(v) ? 'u' : 'v';
    }
    if (drag.current === 'u') setU(a);
    if (drag.current === 'v') setV(a);
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {['Add', 'Subtract', 'Scale'].map((label) => (
            <button
              className={`btn btn-sm ${label === mode ? 'is-selected' : ''}`}
              key={label}
              aria-pressed={label === mode}
              onClick={() => choose(label)}
            >
              {label}
            </button>
          ))}
          <button
            className="btn btn-sm"
            onClick={() => {
              setU(startU);
              setV(startV);
              choose('Add');
            }}
          >
            Reset
          </button>
        </div>
        <div>
          {diff
            ? 'Which way must you travel to get from v to u?'
            : scaling
              ? 'What happens to the heading when c crosses zero?'
              : 'Would reversing the two steps change where you land?'}
        </div>
        <div className="readout-row">
          <strong style={{ color: blue }}>● u {coords(u)}</strong>
          {!scaling && <strong style={{ color: orange }}>■ v {coords(v)}</strong>}
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '1', margin: 'auto', maxWidth: 515 }}
            viewBox="0 0 320 320"
            role="img"
            aria-label="Draggable vectors with a circular u handle and a square v handle"
            onPointerDown={move}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <PlotGrid transform={plot} xLabel="x" yLabel="y" />
            {!scaling && (
              <>
                <polygon
                  points={[O, P(u), P(m.sum), P(v)].map((p) => [p.x, p.y].join(',')).join(' ')}
                  fill={area}
                  opacity=".13"
                />
                <ScreenArrow from={P(u)} to={P(m.sum)} color={orange} dashed />
                <ScreenArrow from={P(v)} to={P(m.sum)} color={blue} dashed />
                <ScreenArrow from={O} to={P(v)} color={orange} />
                <rect
                  x={P(v).x - 5}
                  y={P(v).y - 5}
                  width="10"
                  height="10"
                  stroke={orange}
                  strokeWidth="2"
                  fill="none"
                />
              </>
            )}
            <ScreenArrow from={O} to={P(u)} color={blue} />
            <circle cx={P(u).x} cy={P(u).y} r="7" stroke={blue} strokeWidth="2" fill="none" />
            {diff && (
              <g opacity=".6">
                <ScreenArrow from={P(v)} to={P(u)} color={answer} dashed />
                <ScreenArrow from={O} to={P(m.sum)} color={area} dashed />
              </g>
            )}
            {scaling && (
              <circle
                cx={O.x}
                cy={O.y}
                r={320 / 13}
                fill="none"
                stroke={area}
                strokeDasharray="3 2"
              />
            )}
            <ScreenArrow
              from={diff ? P(tail) : O}
              to={diff ? P(add2(tail, m.diff)) : P(result)}
              color={answer}
              width={3}
            />
          </svg>
        </div>
        <strong style={{ color: answer, display: 'block' }}>
          {diff ? 'u − v' : scaling ? 'cu' : 'u + v'} = {coords(result)} · Length{' '}
          {+Math.hypot(result.x, result.y).toPrecision(4)}
        </strong>
        {diff && (
          <>
            <label>
              Slide to the origin · {Math.round(slide * 100)}%
              <input
                type="range"
                className="range-slider"
                min="0"
                max="1"
                step=".01"
                value={slide}
                onChange={(e) => {
                  setPlaying(false);
                  setSlide(+e.target.value);
                }}
              />
            </label>
            <button
              className="btn btn-sm"
              onClick={() => {
                setSlide(0);
                setPlaying(!playing);
              }}
            >
              {playing ? 'Hold at the tips' : 'Replay translation'}
            </button>
          </>
        )}
        {scaling && (
          <>
            {factor !== null ? (
              <label>
                Multiplier c = {+c.toFixed(4)}
                <input
                  type="range"
                  className="range-slider"
                  min="-2"
                  max="2"
                  step=".01"
                  value={c}
                  onChange={(e) => setC(Math.round(+e.target.value * 100) / 100)}
                />
              </label>
            ) : (
              <div>{length ? 'c = 1/|u| ≈ ' + formatNum(c, 4) : 'Zero has no unit vector.'}</div>
            )}
            <button
              disabled={!length && factor !== null}
              className="btn btn-sm"
              onClick={() => setC(factor === null ? 1 : null)}
            >
              {factor === null
                ? 'Return to scaling'
                : m.uNorm
                  ? 'Make a unit vector'
                  : 'Zero has no heading'}
            </button>
          </>
        )}
        <div className="viz-controls-row">
          {(scaling ? ['u'] : ['u', 'v']).map((name) => (
            <div key={name}>
              {(['x', 'y'] as const).map((k) => {
                const a = name === 'u' ? u : v;
                return (
                  <label key={k}>
                    {name} {k} = {a[k]}
                    <input
                      type="range"
                      className="range-slider"
                      min="-3"
                      max="3"
                      step=".1"
                      value={a[k]}
                      onChange={(e) => (name === 'u' ? setU : setV)({ ...a, [k]: +e.target.value })}
                    />
                  </label>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">
          {diff
            ? 'What does moving an arrow change?'
            : scaling
              ? 'One unit in the same direction'
              : 'Two routes to one corner'}
        </h2>
        <div>
          Drag the circle{!scaling ? ' or square' : ''}.{' '}
          {diff
            ? 'Return the slider to zero. Start at v and follow the difference. Which tip do you reach?'
            : scaling
              ? 'The dotted circle is one unit from the origin. Try reaching it, then reverse the sign of c.'
              : 'The dashed arrows are copies. Follow u then v, or v then u. The diagonal takes both steps at once.'}
        </div>
        {diff && (
          <div className="insight-callout">
            v + (u − v) = u. Slide the arrow. Both ends travel together, so its components stay
            fixed. Compare the diagonals. |u + v| ≈ {formatNum(m.sumNorm, 2)} and |u − v| ≈{' '}
            {formatNum(m.diffNorm, 2)}.
          </div>
        )}
        <div className="prompt-list">
          <button
            className="prompt-card"
            onClick={() => {
              setU({ x: 3, y: 1 });
              setV({ x: -1, y: 3 });
              choose('Subtract');
            }}
          >
            Try perpendicular steps. Are the two diagonals equally long? Move one tip.
          </button>
          <button
            className="prompt-card"
            onClick={() => {
              setV(u);
              choose('Subtract');
            }}
          >
            Make the tips coincide. What remains of the difference?
          </button>
        </div>
      </aside>
    </div>
  );
}
export default Vectors2DViz;
