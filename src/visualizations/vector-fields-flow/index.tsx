import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  VECTOR_FIELD_BOUNDS,
  VECTOR_FIELD_PRESETS,
  advanceTracers,
  timedTrail,
  MARK_INTERVAL,
  buildFieldArrowGrid,
  buildPresetHintCurves,
  createSeedTracers,
  evalDivergenceAndCurl,
  evalVectorField,
  getVectorFieldPreset,
  type Vec2,
  type VectorFieldPresetId,
} from './math';

const {
  toScreenX: X,
  toScreenY: Y,
  toWorldX: wx,
  toWorldY: wy,
} = createPlotTransform(VECTOR_FIELD_BOUNDS, 385, 352);
const colors = ['var(--math-parameter)', 'var(--math-secant)'];
const ink = 'var(--math-axis-label)',
  field = 'var(--math-curve)';
const points = (ps: Vec2[]) => ps.map((p) => X(p.x) + ',' + Y(p.y)).join(' ');
const btn = (active: boolean) => 'btn btn-sm ' + (active ? 'is-selected' : '');
const fmt = (n: number) => formatNum(n, 2);
function starts(id: VectorFieldPresetId) {
  if (id === 'source' || id === 'saddle')
    return [
      { x: 0.35, y: 0.35 },
      { x: 0.7, y: 0.7 },
    ];
  if (id === 'shear')
    return [
      { x: -1.6, y: 0.3 },
      { x: -1.6, y: 0.9 },
    ];
  return [
    { x: 1.2, y: 0 },
    { x: 2, y: 0 },
  ];
}

export function VectorFieldsFlowViz() {
  const [id, setId] = useState<VectorFieldPresetId>('vortex');
  const [seeds, setSeeds] = useState(() => starts(id)),
    [active, setActive] = useState(1);
  const [tick, setTick] = useState(48),
    [play, setPlay] = useState(false);
  const [scale, setScale] = useState(1),
    [density, setDensity] = useState(11),
    [speed, setSpeed] = useState(1);
  const [hints, setHints] = useState(false),
    [free, setFree] = useState(false);
  const [tracers, setTracers] = useState(() => createSeedTracers(id));
  const dragged = useRef(1),
    next = useRef(100);
  const meta = getVectorFieldPreset(id);
  const probe = seeds[active],
    v = evalVectorField(id, probe.x, probe.y),
    { div, curl } = evalDivergenceAndCurl(id, probe.x, probe.y);
  const trails = seeds.map((p) => timedTrail(id, p, tick));
  const arrows = useMemo(
    () => buildFieldArrowGrid(id, density, density - 2, scale),
    [id, density, scale],
  );
  const curves = useMemo(() => buildPresetHintCurves(id), [id]);
  useEffect(() => {
    if (!play) return;
    let raf = 0,
      last = performance.now(),
      time = 0;
    function step(now: number) {
      const dt = Math.min(0.06, (now - last) / 1000) * speed;
      last = now;
      if (free) setTracers((ts) => advanceTracers(ts, id, dt, 28));
      else {
        time += (dt * 8) / MARK_INTERVAL;
        if (time >= 1) {
          const n = Math.floor(time);
          time -= n;
          setTick((k) => Math.min(128, k + n));
        }
      }
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [id, play, speed, free]);
  useEffect(() => {
    if (tick === 128 && !free) setPlay(false);
  }, [tick, free]);
  function reset(q: VectorFieldPresetId) {
    setId(q);
    setSeeds(starts(q));
    setActive(1);
    setTracers(createSeedTracers(q));
    setTick(q === 'source' || q === 'saddle' ? 24 : 48);
    setPlay(free);
  }
  function place(i: number, p: Vec2) {
    setSeeds((prev) => prev.map((q, j) => (j === i ? p : q)));
  }
  function drop(p: Vec2) {
    const key = next.current++;
    setTracers((ts) => [
      ...ts.slice(-25),
      { ...p, seedX: p.x, seedY: p.y, trail: [p], stepsAlive: 0, id: key, isUser: true },
    ]);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const down = e.type === 'pointerdown';
    if (!down && (free || !e.currentTarget.hasPointerCapture(e.pointerId))) return;
    const s = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    );
    const p = {
      x: clamp(Math.round(wx(s.x) * 20) / 20, -3.25, 3.25),
      y: clamp(Math.round(wy(s.y) * 20) / 20, -3, 3),
    };
    if (free) {
      place(active, p);
      drop(p);
      return;
    }
    if (down) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const near = seeds.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.26);
      dragged.current = near < 0 ? active : near;
      setActive(dragged.current);
      setPlay(false);
    }
    place(dragged.current, p);
  }
  const sliders = [
    { name: 'Arrow scale', v: scale, min: 0.5, max: 1.6, step: 0.05, set: setScale },
    { name: 'Grid columns', v: density, min: 9, max: 17, step: 2, set: setDensity },
    { name: 'Playback', v: speed, min: 0.25, max: 2, step: 0.25, set: setSpeed },
  ];
  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="preset-pills">
          {VECTOR_FIELD_PRESETS.map((q) => (
            <button
              key={q.id}
              className={btn(q.id === id)}
              aria-pressed={q.id === id}
              onClick={() => reset(q.id)}
            >
              {q.shortLabel}
            </button>
          ))}
        </div>
        <p>
          {free
            ? 'Tap to drop a tracer.'
            : id === 'vortex'
              ? 'Which particle travels farther in the same time?'
              : 'Which trail will spread its time marks farther apart?'}
        </p>
        <div className="preset-pills">
          {!free &&
            ['● A', '■ B'].map((s, i) => (
              <button
                key={s}
                className={btn(i === active)}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
              >
                Place {s}
              </button>
            ))}
          <button
            className="btn btn-sm"
            onClick={() => {
              setPlay(!free);
              setFree(!free);
              setTracers(createSeedTracers(id));
            }}
          >
            {free ? 'Compare two' : 'Free flow'}
          </button>
        </div>
        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox="0 0 385 352"
            style={{ aspectRatio: '385 / 352', touchAction: 'none', cursor: 'crosshair' }}
            onPointerDown={move}
            onPointerMove={move}
          >
            <path d="M0 176H385M192.5 0V352" stroke={ink} opacity={0.4} />
            {hints && (
              <g stroke={ink} strokeDasharray="4 4" fill="none" opacity={0.55}>
                {[...curves.polylines, ...curves.segments.map((s) => [s.a, s.b])].map((ps, i) => (
                  <polyline key={i} points={points(ps)} />
                ))}
              </g>
            )}
            <g fill={field} opacity={0.6}>
              {arrows.map((a, i) => {
                const p = { x: X(a.x), y: Y(a.y) },
                  q = { x: X(a.endX), y: Y(a.endY) },
                  head = arrowHead2D(p, q, 4.5);
                return (
                  <g key={i}>
                    <line x1={p.x} x2={q.x} y1={p.y} y2={q.y} stroke={field} strokeWidth={1.4} />
                    {head && <polygon points={head} />}
                  </g>
                );
              })}
            </g>
            {free
              ? tracers.map((t) => (
                  <g key={t.id} fill={t.isUser ? colors[active] : 'var(--math-area)'}>
                    <polyline
                      points={points(t.trail)}
                      stroke={t.isUser ? colors[active] : 'var(--math-area)'}
                      strokeWidth={2}
                      fill="none"
                    />
                    <circle cx={X(t.x)} cy={Y(t.y)} r={4} />
                  </g>
                ))
              : trails.map(({ points: ps, marks, exited }, i) => {
                  const p = ps[0],
                    q = ps[ps.length - 1];
                  return (
                    <g key={i} fill={colors[i]}>
                      {id === 'vortex' && (
                        <line
                          x1={X(0)}
                          y1={Y(0)}
                          x2={X(q.x)}
                          y2={Y(q.y)}
                          stroke={colors[i]}
                          strokeDasharray="4 3"
                        />
                      )}
                      <polyline
                        points={points(ps)}
                        fill="none"
                        stroke={colors[i]}
                        strokeWidth={2}
                      />
                      {marks.map((s, j) =>
                        i ? (
                          <rect key={j} x={X(s.x) - 3.5} y={Y(s.y) - 3.5} width={7} height={7} />
                        ) : (
                          <circle key={j} cx={X(s.x)} cy={Y(s.y)} r={3.8} />
                        ),
                      )}
                      {!exited && (
                        <circle cx={X(q.x)} cy={Y(q.y)} r={7} stroke={ink} strokeWidth={1.5} />
                      )}
                      <circle
                        cx={X(p.x)}
                        cy={Y(p.y)}
                        r={10}
                        fill="none"
                        stroke={colors[i]}
                        strokeWidth={i === active ? 3 : 1.5}
                      />
                    </g>
                  );
                })}
          </svg>
        </div>
        {!free && (
          <>
            <p>Drag the start rings. Each mark takes π/8 time units.</p>
            <label>
              Time {fmt((tick * MARK_INTERVAL) / 8)}
              <input
                className="range-slider"
                type="range"
                min={0}
                max={128}
                value={tick}
                onChange={(e) => {
                  setPlay(false);
                  setTick(+e.target.value);
                }}
              />
            </label>
            <div className="math-readout-box">
              {trails.map((t, i) => (
                <span key={i} style={{ color: colors[i] }}>
                  {i ? '■ B' : '● A'} ·{' '}
                  {t.exited ? 'left the grid' : 'distance ≈ ' + fmt(t.distance)}
                </span>
              ))}
            </div>
          </>
        )}
        <div className="preset-pills">
          <button
            className="btn btn-sm"
            onClick={() => {
              if (!free && tick === 128) setTick(0);
              setPlay(!play);
            }}
          >
            {play ? 'Pause' : tick === 128 && !free ? 'Replay' : 'Play'}
          </button>
          <button className="btn btn-sm" onClick={() => reset(id)}>
            Reseed
          </button>
          <button className={btn(hints)} aria-pressed={hints} onClick={() => setHints(!hints)}>
            Guide curves
          </button>
          {free && (
            <button className="btn btn-sm" onClick={() => drop(probe)}>
              Drop here
            </button>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {(['x', 'y'] as const).map((key) => (
            <label key={key}>
              {free ? 'Probe' : active ? 'B' : 'A'} · {key} {fmt(probe[key])}
              <input
                className="range-slider"
                type="range"
                min={key === 'x' ? -3.25 : -3}
                max={key === 'x' ? 3.25 : 3}
                step={0.05}
                value={probe[key]}
                onChange={(e) => place(active, { ...probe, [key]: +e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Read speed from spacing</h2>
        <MathTex tex={meta.formulaTex} />
        <p>
          Arrows are scaled to fit. Change their scale and check whether the particles move
          differently.
        </p>
        <div className="math-readout-box">
          <span>
            {free ? 'Probe' : active ? 'Start B' : 'Start A'} · F = ⟨{fmt(v.x)}, {fmt(v.y)}⟩
          </span>
          <span>
            Speed {fmt(Math.hypot(v.x, v.y))} · div {fmt(div)} · curl {fmt(curl)}
          </span>
        </div>
        <div className="insight-callout">
          {id === 'vortex'
            ? 'Away from the center every particle sweeps the same angle in the same time. Compare the arcs at two radii. What happens at the center?'
            : meta.description}
        </div>
        {hints && <p>{meta.hintLabel}</p>}
        {sliders.map((s) => (
          <label key={s.name}>
            {s.name} {s.v}
            <input
              className="range-slider"
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={s.v}
              onChange={(e) => s.set(+e.target.value)}
            />
          </label>
        ))}
      </aside>
    </div>
  );
}
export default VectorFieldsFlowViz;
