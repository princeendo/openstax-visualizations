import { useState, useEffect, useRef, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  WORK_FIELD_PRESETS,
  clampHandlePoint,
  computeWorkIntegralSummary,
  density,
  evalWorkField,
  getWorkFieldPreset,
  type Vec2,
  type WorkFieldPresetId,
} from './math';

const ink = 'var(--math-axis-label)',
  curve = 'var(--math-curve)',
  area = 'var(--math-area)',
  negative = 'var(--math-tangent)',
  probe = 'var(--math-parameter)',
  direction = 'var(--math-secant)';
const btn = (b: boolean) => 'btn btn-sm ' + (b ? 'is-selected' : '');
const fmt = (n: number) => formatNum(Math.abs(n) < 1e-9 ? 0 : n, 3);
const arch = [
  { x: 2.2, y: 0 },
  { x: 0, y: 2.2 },
  { x: -2.2, y: 0 },
];
const screen = (p: Vec2) => ({ x: 195 + 38 * p.x, y: 150 - 38 * p.y });
function Arrow({
  at,
  v,
  len,
  color,
  light = false,
}: {
  at: Vec2;
  v: Vec2;
  len: number;
  color: string;
  light?: boolean;
}) {
  const a = screen(at),
    b = { x: a.x + len * v.x, y: a.y - len * v.y };
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return null;
  const head = arrowHead2D(a, b, light ? 4 : 8);
  return (
    <g opacity={light ? 0.42 : 1}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={light ? 1.4 : 2.8} />
      {head && <polygon points={head} fill={color} />}
    </g>
  );
}
export function LineIntegralsWorkViz() {
  const [id, setId] = useState<WorkFieldPresetId>('vortex');
  const [wire, setWire] = useState(false),
    [reverse, setReverse] = useState(false);
  const [handles, setHandles] = useState(arch),
    [s, setS] = useState(0.22),
    [play, setPlay] = useState(false),
    [scale, setScale] = useState(1);
  const drag = useRef(-1);
  const [a, m, b] = handles,
    t = reverse ? 1 - s : s;
  const summary = computeWorkIntegralSummary(id, a, m, b, t, reverse, 60);
  const { segments, particle: p, totalWork, totalMass } = summary;
  const at = screen(p.pos),
    meta = getWorkFieldPreset(id);
  const bars = (reverse ? [...segments].reverse() : segments).map((q) =>
    wire ? q.deltaMass : q.deltaWork,
  );
  const max = Math.max(0.001, ...bars.map(Math.abs));
  const color = (v: number) => (Math.abs(v) < 1e-10 ? ink : v < 0 ? negative : area);
  const total = wire ? totalMass : totalWork,
    soFar = wire ? p.cumulativeMass : p.cumulativeWork;
  const name = wire ? 'Mass' : 'Work';
  const valid = Math.hypot(p.tangent.x, p.tangent.y) > 0.5;
  useEffect(() => {
    if (!play) return;
    const timer = setInterval(() => setS((u) => clamp(u + (reverse ? -0.005 : 0.005), 0, 1)), 25);
    return () => clearInterval(timer);
  }, [reverse, play]);
  useEffect(() => {
    if (t === 1) setPlay(false);
  }, [t]);
  function update(i: number, q: Vec2) {
    setHandles((h) => h.map((v, k) => (i === k ? clampHandlePoint(q) : v)));
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    if (e.type === 'pointerdown') {
      setPlay(false);
      drag.current =
        q.y >= 290
          ? -1
          : handles.findIndex((h) => Math.hypot(screen(h).x - q.x, screen(h).y - q.y) < 16);
    }
    if (drag.current >= 0) update(drag.current, { x: (q.x - 195) / 38, y: (150 - q.y) / 38 });
    else if (q.y >= 290) setS(clamp((q.x - 30) / 330, 0, 1));
    else {
      let best = Infinity,
        nearest = 0;
      segments.forEach((h) => {
        const v = screen(h.mid),
          d = Math.hypot(v.x - q.x, v.y - q.y);
        if (d < best) {
          best = d;
          nearest = (h.t0 + h.t1) / 2;
        }
      });
      setS(reverse ? 1 - nearest : nearest);
    }
  }
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {['Vector work', 'Wire mass'].map((label, i) => (
            <button
              key={i}
              className={btn(wire === !!i)}
              aria-pressed={wire === !!i}
              onClick={() => setWire(!!i)}
            >
              {label}
            </button>
          ))}
          <button
            className="btn btn-sm"
            onClick={() => {
              setPlay(false);
              setReverse(!reverse);
            }}
          >
            Reverse
          </button>
        </div>
        <p>Reverse at the same point. Will {wire ? 'mass' : 'work'} change sign?</p>
        {wire ? <MathTex tex="\rho(x,y)=1+x/5" /> : <MathTex tex={meta.formulaTex} />}
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 390 410"
            style={{ aspectRatio: '390 / 410', touchAction: 'none', cursor: 'crosshair' }}
            fontSize={14}
            fill={ink}
            textAnchor="middle"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={move}
          >
            <path d="M0 150H390M195 5V287" stroke={ink} opacity={0.3} />
            {!wire &&
              Array.from({ length: 63 }, (_, i) => {
                const u = { x: ((i % 9) - 4) * 1.05, y: (Math.floor(i / 9) - 3) * 1.02 },
                  v = evalWorkField(id, u.x, u.y);
                return (
                  <Arrow
                    key={i}
                    at={u}
                    v={v}
                    len={(scale * 15) / Math.max(1, Math.hypot(v.x, v.y))}
                    color={curve}
                    light
                  />
                );
              })}
            {segments.map((q, i) => {
              const v = screen(q.p0),
                w = screen(q.p1);
              return (
                <line
                  key={i}
                  x1={v.x}
                  x2={w.x}
                  y1={v.y}
                  y2={w.y}
                  stroke={wire ? area : color(q.deltaWork)}
                  opacity={q.t1 <= t + 0.000001 ? 1 : 0.53}
                  strokeWidth={wire ? 8 * density(q.mid) : 6}
                  strokeLinecap="round"
                />
              );
            })}
            {handles.map((h, i) => {
              const q = screen(h);
              return (
                <g
                  key={i}
                  role="button"
                  tabIndex={0}
                  aria-label={'Move ' + 'AMB'[i] + ' with arrow keys'}
                  style={{ cursor: 'grab' }}
                  onKeyDown={(e) => {
                    if (e.key.startsWith('Arrow')) {
                      e.preventDefault();
                      update(i, {
                        x: h.x + (e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0),
                        y: h.y + (e.key === 'ArrowDown' ? -0.1 : e.key === 'ArrowUp' ? 0.1 : 0),
                      });
                    }
                  }}
                >
                  <circle cx={q.x} cy={q.y} r={12} fill="var(--math-canvas-bg)" stroke={ink} />
                  <text x={q.x} y={q.y + 5}>
                    {'AMB'[i]}
                  </text>
                </g>
              );
            })}
            {!wire && <Arrow at={p.pos} v={p.force} len={12} color={curve} />}
            <Arrow at={p.pos} v={p.tangent} len={33} color={direction} />
            <circle cx={at.x} cy={at.y} r={8} fill="none" stroke={probe} strokeWidth={3} />
            <text x={195} y={303}>
              {name} per segment · {reverse ? 'B → A' : 'A → B'}
            </text>
            <path d="M30 354H360" stroke={ink} />
            {bars.map((v, i) => (
              <rect
                key={i}
                x={30 + 5.5 * i}
                width={5}
                y={354 - (Math.max(0, v) * 40) / max}
                height={(40 * Math.abs(v)) / max}
                fill={color(v)}
                opacity={(i + 0.5) / 60 <= s ? (!reverse ? 1 : 0.45) : reverse ? 1 : 0.45}
              />
            ))}
            <text x={15} y={359}>
              A
            </text>
            <text x={375} y={359}>
              B
            </text>
            <line
              x1={30 + 330 * s}
              x2={30 + 330 * s}
              y1={312}
              y2={395}
              stroke={probe}
              strokeWidth={2}
            />
            <circle cx={30 + 330 * s} cy={354} r={5} fill={probe} />
          </svg>
        </div>
        <div className="math-readout-box">
          <span>
            {name} so far ≈ {fmt(soFar)} · total ≈ {fmt(total)}
          </span>
          <span>
            {wire
              ? 'Density ' + fmt(density(p.pos))
              : valid
                ? 'F · T = ' + fmt(p.fDotT)
                : 'T undefined at rest'}{' '}
            · length ≈ {fmt(summary.arcLength)}
          </span>
        </div>
        <label>
          Position from A to B
          <input
            type="range"
            className="range-slider"
            min={0}
            max={1}
            step={0.005}
            value={s}
            onChange={(e) => {
              setPlay(false);
              setS(+e.target.value);
            }}
          />
        </label>
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            onClick={() => {
              if (t === 1) setS(reverse ? 1 : 0);
              setPlay(!play);
            }}
          >
            {play ? 'Pause' : 'Trace'}
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              setId('vortex');
              setHandles(arch);
              setReverse(false);
              setS(0.22);
              setPlay(false);
            }}
          >
            Reset arch
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              setId('constant');
              setHandles([
                { x: -1, y: 1.8 },
                { x: -0.5, y: 0.6 },
                { x: 0, y: -0.6 },
              ]);
              setWire(false);
            }}
          >
            Crosswind
          </button>
        </div>
        <p>
          Move A, M or B by dragging or using arrow keys. Slide along the bars to find each piece on
          the path.
        </p>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">What does each piece add?</h2>
        <p>The orange arrow follows the motion. Darker pieces have already been covered.</p>
        {wire ? (
          <>
            <MathTex tex="m=\int_C\rho\,ds" />
            <p>
              Thicker wire marks higher density. Each piece adds its density times its length.
              Reversing keeps both factors.
            </p>
          </>
        ) : (
          <>
            <MathTex tex="W=\int_C \mathbf F\cdot\mathbf T\,ds" />
            <p>
              Compare the field arrows with the direction of travel. Tailwinds add work above the
              line. Headwinds subtract below it.
            </p>
            <div className="preset-pills">
              {WORK_FIELD_PRESETS.map((q, i) => (
                <button
                  className={btn(id === q.id)}
                  key={q.id}
                  aria-pressed={id === q.id}
                  onClick={() => setId(q.id)}
                >
                  {['Constant', 'Vortex', 'Radial'][i]}
                </button>
              ))}
            </div>
            <label>
              Background arrows ×{scale}
              <input
                className="range-slider"
                type="range"
                min={0.5}
                max={1.5}
                step={0.1}
                value={scale}
                onChange={(e) => setScale(+e.target.value)}
              />
            </label>
            <p>
              Tailwind {fmt(summary.positiveWork)} · headwind {fmt(summary.negativeWork)}
            </p>
          </>
        )}
        <div className="insight-callout">
          Try Crosswind. Can a wire have positive mass along a path where the force does no work?
        </div>
      </aside>
    </div>
  );
}
export default LineIntegralsWorkViz;
