import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, buildTicks, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  CURVE_LABELS,
  type CurveId,
  type Waves,
  findNearestT,
  findOtherVisits,
  getCurve,
  sampleCurve,
  snapToCrossing,
} from './math';

// Four quadrants share their edges: the plane, y(t) beside it, x(t) below it, and the clock that joins them.
const SIZE = 640;
const PLANE = 350;
const TIME = 378;
const TIME_PAD = 14;
const GUTTER_MID = (PLANE + TIME) / 2;

// User units shrink with the drawing, so the type grows as the screen narrows.
const TEXT = { fontSize: 'max(13px, 27px - 2.2vw)', fontFamily: 'var(--font-mono)', fontWeight: 600 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5 } as const;

const X = 'var(--math-secant)';
const Y = 'var(--math-area)';
const T = 'var(--math-parameter)';
const CURVE = 'var(--math-curve)';

const SLIDER_STEPS = 240;
const FIGURE_EIGHT: Waves = { speed: 2, shift: 0 };

type Region = 'plane' | 'right' | 'below' | 'clock';

interface Prompt {
  title: string;
  description: string;
  curve: CurveId;
  t: number;
  waves?: Waves;
  hidden?: boolean;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Two matching waves',
    description: 'Here x and y are the same cosine wave. Sketch the curve they make, then reveal it.',
    curve: 'waves',
    t: Math.PI / 4,
    waves: { speed: 1, shift: Math.PI / 2 },
    hidden: true,
  },
  {
    title: '2. Squeezed waves',
    description: 'Both graphs now start slowly and speed up. Does the curve get squeezed too? Sketch it first.',
    curve: 'pace',
    t: 2,
    hidden: true,
  },
  {
    title: '3. x keeps pace with time',
    description: 'Here x = t, so the x graph is a straight line. What curve do you get? Sketch it first.',
    curve: 'graph',
    t: -1.2,
    hidden: true,
  },
  {
    title: '4. Where the loop crosses',
    description: 'Drag the point around the loop. In one place, a second pair of beams lights up. What is equal on each graph?',
    curve: 'loop',
    t: -0.8,
  },
  {
    title: '5. A corner from smooth graphs',
    description: 'Neither graph has a corner, but the curve does. Drag the point into it. What are both graphs doing there?',
    curve: 'wheel',
    t: 1.4 * Math.PI,
  },
];

function explain(id: CurveId, { speed, shift }: Waves, t: number): string {
  switch (id) {
    case 'circle':
      return 'The right triangle in the circle has legs cos t and sin t. Each graph lines up one leg’s signed lengths, one time after another.';
    case 'pace':
      return 'It is the same circle. The marks spread out as the point speeds up, and only the graphs changed. The curve shows where the point went, not when.';
    case 'wheel':
      return Math.abs(t - 2 * Math.PI) < 0.5
        ? 'At t = 2π both graphs are flat at once. The point stops, the marks bunch up, and the curve can turn a sharp corner.'
        : 'The dashed lines follow the wheel’s center, which moves steadily. The rim point adds a circle to that motion.';
    case 'graph':
      return 'The curve is the y graph again. You have been drawing this case all along: any graph y = f(x) is a parametric curve with x = t. Loop keeps this y graph but bends the x graph, so the curve can turn back.';
    case 'loop':
      return 'y is the same as in y = f(x), but now x falls and then rises, so the curve turns back over the same x values. It is not the graph of a function of x, though x and y are each functions of t.';
    case 'waves':
      if (speed > 1) {
        return `y completes ${speed} waves while x completes one, so the point reaches the top ${speed === 2 ? 'twice' : 'three times'} on each trip left and back.`;
      }
      if (Math.abs(shift - Math.PI / 2) < 1e-6) {
        return 'x and y are always equal, so the point can only move along the line y = x. It goes down the segment and back. Slide the shift δ to pull the waves out of step and watch the segment open.';
      }
      if (shift < 1e-6 || Math.PI - shift < 1e-6) {
        return `The waves are a quarter cycle out of step, which makes the unit circle, traced ${shift < 1 ? 'counterclockwise' : 'clockwise'}.`;
      }
      return 'The waves are partly in step, which makes a tilted ellipse. Slide the shift δ to open it into a circle or flatten it into a segment.';
  }
}

export function ParametricCurvesViz() {
  const [id, setId] = useState<CurveId>('circle');
  const [waves, setWaves] = useState(FIGURE_EIGHT);
  const [t, setT] = useState(Math.PI / 3);
  // 'once' is the trace that follows a reveal: it draws the curve and stops at the end.
  const [playing, setPlaying] = useState<false | 'loop' | 'once'>(false);
  const [hidden, setHidden] = useState(false);
  const [sketch, setSketch] = useState('');
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const dragging = useRef<Region | null>(null);
  const sliderByKey = useRef(false);

  const curve = useMemo(() => getCurve(id, waves), [id, waves]);
  const { tMin, tMax, center, half } = curve;
  const plane = useMemo(
    () =>
      createPlotTransform(
        { xMin: center.x - half, xMax: center.x + half, yMin: center.y - half, yMax: center.y + half },
        PLANE,
        PLANE,
      ),
    [center, half],
  );
  const { toScreenX: sx, toScreenY: sy } = plane;
  const timeScale = (SIZE - TIME - 2 * TIME_PAD) / (tMax - tMin);
  const st = (time: number) => TIME + TIME_PAD + (time - tMin) * timeScale;

  const samples = useMemo(() => sampleCurve(curve), [curve]);
  const marks = useMemo(() => sampleCurve(curve, Math.round((tMax - tMin) / curve.step)), [curve, tMin, tMax]);
  const visits = useMemo(() => (hidden ? [] : findOtherVisits(curve, t)), [curve, t, hidden]);
  const line = (points: Array<[number, number]>) => `M${points.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}`;

  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    let clock = t;
    let hold = 0;
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      frame = requestAnimationFrame(tick);
      if (hold > 0) {
        hold -= elapsed;
        return;
      }
      const next = clock + (elapsed * (tMax - tMin)) / (playing === 'once' ? 5 : 8);
      // Wait at a crossing, or its second pair of beams would show for a single frame.
      const crossing = curve.crossings.find((c) => clock < c && c <= next);
      if (crossing !== undefined) hold = 0.8;
      if (next >= tMax && playing === 'once') setPlaying(false);
      clock = crossing ?? (next <= tMax ? next : playing === 'once' ? tMax : tMin);
      setT(clock);
    });
    return () => cancelAnimationFrame(frame);
    // t is only the starting time.
  }, [playing, curve, tMin, tMax]);

  const show = (next: CurveId, time: number, hide = false) => {
    setPlaying(false);
    setId(next);
    setT(time);
    setHidden(hide);
    setSketch('');
    setPrompt(null);
  };

  const applyPrompt = (next: Prompt) => {
    if (next.waves) setWaves(next.waves);
    show(next.curve, next.t, next.hidden);
    setPrompt(next);
  };

  const changeWaves = (next: Waves) => {
    setWaves(next);
    setPrompt(null);
  };

  const togglePrediction = () => {
    if (hidden) {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setT(still ? tMax : tMin);
      setPlaying(still ? false : 'once');
    } else {
      setPlaying(false);
      setSketch('');
    }
    setHidden(!hidden);
  };

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * SIZE;
    const py = ((event.clientY - rect.top) / rect.height) * SIZE;
    const isStart = event.type === 'pointerdown';
    if (isStart) {
      event.currentTarget.setPointerCapture(event.pointerId);
      const right = px > GUTTER_MID;
      const below = py > GUTTER_MID;
      dragging.current = right ? (below ? 'clock' : 'right') : below ? 'below' : 'plane';
    }
    const region = dragging.current;
    if (!region) return;
    if (region === 'plane' && hidden) {
      const at = `${clamp(px, 0, PLANE).toFixed(1)} ${clamp(py, 0, PLANE).toFixed(1)}`;
      setSketch((prev) => (isStart ? `M${at}` : `${prev}L${at}`));
      return;
    }
    setPlaying(false);
    if (region === 'plane') {
      setT(snapToCrossing(curve, findNearestT(curve, { x: plane.toWorldX(px), y: plane.toWorldY(py) }, t), 0.008));
    } else {
      const along = region === 'right' ? px : region === 'below' ? py : (px + py) / 2;
      setT(snapToCrossing(curve, clamp(tMin + (along - TIME - TIME_PAD) / timeScale, tMin, tMax), 0.02));
    }
  };
  const endDrag = () => {
    dragging.current = null;
  };

  const p = curve.at(t);
  const [px, py] = [sx(p.x), sy(p.y)];
  const [x0, y0] = [sx(0), sy(0)];
  const tracing = playing === 'once';
  // Each arrow keeps to the right of the travel direction, so a retraced stretch shows both lanes.
  // The wheel's second arrow comes later, to leave its corner clear.
  const arrows = [0.2, id === 'wheel' ? 0.9 : 0.8].map((f) => {
    const time = tMin + f * (tMax - tMin);
    const from = curve.at(time);
    const to = curve.at(time + 1e-3);
    const angle = (Math.atan2(sy(to.y) - sy(from.y), sx(to.x) - sx(from.x)) * 180) / Math.PI;
    return { time, transform: `translate(${sx(from.x)} ${sy(from.y)}) rotate(${angle}) translate(0 15)` };
  });
  const isWheel = id === 'wheel';
  const spokeFrom = isWheel ? { x: t, y: 1 } : id === 'circle' || id === 'pace' ? { x: 0, y: 0 } : null;
  const angleArc = Array.from({ length: 41 }, (_, i): [number, number] => {
    const angle = (t * i) / 40;
    return [sx(0.24 * Math.cos(angle)), sy(0.24 * Math.sin(angle))];
  });
  // At a crossing the other time is across the middle of the span, so its beams are below and right in the
  // first half, above and left in the second. Keep the label off them, on whichever side has room.
  const clockT = st(t);
  const clockLabel =
    t < (tMin + tMax) / 2
      ? { x: TIME + 6, y: clockT > 490 ? clockT - 13 : clockT + 27 }
      : { x: clockT > 607 ? clockT - 26 : clockT, y: clockT > 607 ? clockT - 13 : clockT + 27, textAnchor: 'end' as const };
  const timeLabel = (time: number) => {
    const n = Math.round(time / curve.tTick);
    return curve.tTick === 1 || n === 0 ? formatNum(n, 0) : `${n === 1 ? '' : n}π`;
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Curves">
            {(Object.keys(CURVE_LABELS) as CurveId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => {
                  setWaves(FIGURE_EIGHT);
                  show(key, getCurve(key, waves).tMin + (key === 'loop' || key === 'graph' ? 0.8 : Math.PI / 3));
                }}
              >
                {CURVE_LABELS[key]}
              </button>
            ))}
          </div>
          <div className="preset-pills">
            <button type="button" className={`btn btn-sm ${hidden ? 'btn-primary' : ''}`} onClick={togglePrediction}>
              {hidden ? 'Reveal curve' : 'Hide curve'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setPlaying(playing ? false : 'loop')}>
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: '1' }}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            role="img"
            aria-label={`${hidden ? 'Hidden curve' : 'Curve'} with y(t) graphed to its right and x(t) graphed below it. At t = ${formatNum(t)}, x = ${formatNum(p.x)} and y = ${formatNum(p.y)}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <g fill="var(--math-canvas-bg)" stroke="var(--border-strong)">
              <rect width={PLANE} height={PLANE} style={{ cursor: hidden ? 'crosshair' : 'grab' }} />
              <rect x={TIME} width={SIZE - TIME} height={PLANE} style={{ cursor: 'ew-resize' }} />
              <rect y={TIME} width={PLANE} height={SIZE - TIME} style={{ cursor: 'ns-resize' }} />
              <rect x={TIME} y={TIME} width={SIZE - TIME} height={SIZE - TIME} style={{ cursor: 'nwse-resize' }} />
            </g>

            <g pointerEvents="none" fill="none">
              {/* Each grid line runs through both quadrants that share its axis; its label sits between them. */}
              <g stroke="var(--math-grid-major)">
                {buildTicks(plane.bounds.xMin, plane.bounds.xMax, curve.tick).map((v) => (
                  <path key={`x${v}`} d={`M${sx(v)} 0V${PLANE}M${sx(v)} ${TIME}V${SIZE}`} />
                ))}
                {buildTicks(plane.bounds.yMin, plane.bounds.yMax, curve.tick).map((v) => (
                  <path key={`y${v}`} d={`M0 ${sy(v)}H${PLANE}M${TIME} ${sy(v)}H${SIZE}`} />
                ))}
                {buildTicks(tMin, tMax, curve.tTick).map((v) => (
                  <path key={`t${v}`} d={`M${st(v)} 0V${PLANE}M${st(v)} ${TIME}V${SIZE}M0 ${st(v)}H${PLANE}M${TIME} ${st(v)}H${SIZE}`} />
                ))}
              </g>
              <path
                d={`M${x0} 0V${PLANE}M${x0} ${TIME}V${SIZE}M0 ${y0}H${PLANE}M${TIME} ${y0}H${SIZE}`}
                stroke="var(--math-axis)"
                strokeWidth={1.5}
              />
              {/* The clock: a time across the top equals the same time down the side. */}
              <path d={`M${st(tMin)} ${st(tMin)}L${st(tMax)} ${st(tMax)}`} stroke="var(--math-axis)" strokeWidth={1.5} />

              {isWheel && (
                <path
                  d={`M${sx(0)} ${st(0)}L${sx(tMax)} ${st(tMax)}M${st(0)} ${sy(1)}H${st(tMax)}`}
                  stroke="var(--text-muted)"
                  strokeDasharray="4 4"
                />
              )}

              {/* Every past leg, kept in place, builds each graph. */}
              {marks.filter((m) => m.t <= t + 1e-9).map((m) => (
                <g key={m.t} strokeWidth={3} opacity={0.32}>
                  <path d={`M${st(m.t)} ${y0}V${sy(m.y)}`} stroke={Y} />
                  <path d={`M${x0} ${st(m.t)}H${sx(m.x)}`} stroke={X} />
                </g>
              ))}
              <path d={line(samples.map((s) => [st(s.t), sy(s.y)]))} stroke={Y} strokeWidth={2.4} />
              <path d={line(samples.map((s) => [sx(s.x), st(s.t)]))} stroke={X} strokeWidth={2.4} />

              {!hidden && (
                <>
                  {!tracing && (
                    <path d={buildPolylinePath(samples, plane)} stroke={CURVE} strokeWidth={1.6} strokeDasharray="5 5" opacity={0.5} />
                  )}
                  {arrows.filter((arrow) => !tracing || arrow.time <= t).map((arrow) => (
                    <path key={arrow.time} d="M-14 0H12M4 -6L13 0L4 6" transform={arrow.transform} stroke={CURVE} strokeWidth={2.4} />
                  ))}
                  <path d={buildPolylinePath(sampleCurve(curve, 240, t), plane)} stroke={CURVE} strokeWidth="var(--math-curve-width)" />
                  {/* Reversed, so visited marks stay on top where the curve retraces itself. */}
                  {[...marks].reverse().filter((m) => !tracing || m.t <= t + 1e-9).map((m) => (
                    <circle
                      key={m.t}
                      cx={sx(m.x)}
                      cy={sy(m.y)}
                      r={3.6}
                      fill={m.t <= t + 1e-9 ? CURVE : 'var(--math-canvas-bg)'}
                      stroke={CURVE}
                      strokeWidth={1.2}
                    />
                  ))}
                  {spokeFrom && (
                    <path d={`M${sx(spokeFrom.x)} ${sy(spokeFrom.y)}L${px} ${py}`} stroke="var(--text-secondary)" strokeWidth={1.8} />
                  )}
                  {isWheel && <circle cx={sx(t)} cy={sy(1)} r={sx(1) - x0} stroke="var(--text-secondary)" strokeWidth={1.8} />}
                  {id === 'circle' && <path d={line(angleArc)} stroke={T} strokeWidth={3} />}
                </>
              )}
              {sketch && <path d={sketch} stroke="var(--text-primary)" strokeWidth={2.4} strokeDasharray="2 5" strokeLinecap="round" />}

              {/* One loop of beams: point, y graph, clock, x graph, and back to the point. */}
              {[...visits, t].map((time, i) => {
                const at = curve.at(time);
                return (
                  <g key={i} strokeWidth={1.8}>
                    <path d={`M${px} ${py}L${st(time)} ${sy(at.y)}`} stroke={Y} strokeDasharray="6 4" />
                    <path d={`M${px} ${py}L${sx(at.x)} ${st(time)}`} stroke={X} strokeDasharray="6 4" />
                    <path d={`M${st(time)} ${sy(at.y)}V${st(time)}H${sx(at.x)}`} stroke={T} />
                    <path d={`M${st(time)} ${y0}V${sy(at.y)}`} stroke={Y} strokeWidth={5} />
                    <path d={`M${x0} ${st(time)}H${sx(at.x)}`} stroke={X} strokeWidth={5} />
                    <g stroke="var(--math-handle-ring)" strokeWidth={2}>
                      <circle cx={st(time)} cy={sy(at.y)} r={6} fill={Y} />
                      <circle cx={sx(at.x)} cy={st(time)} r={6} fill={X} />
                      <circle cx={st(time)} cy={st(time)} r={time === t ? 9 : 6} fill={T} />
                    </g>
                  </g>
                );
              })}
              {!hidden && (
                <>
                  <path d={`M${x0} ${y0}H${px}`} stroke={X} strokeWidth={5} />
                  <path d={`M${px} ${y0}V${py}`} stroke={Y} strokeWidth={5} />
                  <circle cx={px} cy={py} r={9} fill="var(--math-handle-p)" stroke="var(--math-handle-ring)" strokeWidth={2.5} />
                </>
              )}

              <g style={{ ...TEXT, ...HALO }} fill="var(--math-axis-label)" textAnchor="middle" dominantBaseline="central">
                {buildTicks(plane.bounds.xMin, plane.bounds.xMax, curve.tick).map((v) => (
                  <text key={`x${v}`} x={sx(v)} y={GUTTER_MID}>{formatNum(v, 0)}</text>
                ))}
                {buildTicks(plane.bounds.yMin, plane.bounds.yMax, curve.tick).map((v) => (
                  <text key={`y${v}`} x={GUTTER_MID} y={sy(v)}>{formatNum(v, 0)}</text>
                ))}
                {buildTicks(tMin, tMax, curve.tTick).map((v) => (
                  <g key={`t${v}`}>
                    <text x={st(v)} y={GUTTER_MID}>{timeLabel(v)}</text>
                    <text x={GUTTER_MID} y={st(v)}>{timeLabel(v)}</text>
                  </g>
                ))}
              </g>
              <g style={{ ...TEXT, ...HALO }}>
                <text x={TIME + 8} y={22} fill={Y}>y(t)</text>
                <text x={8} y={SIZE - 10} fill={X}>x(t)</text>
                <text {...clockLabel} fill="var(--text-primary)">t = {formatNum(t)}</text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">Marks on the curve are equally spaced in time, and arrows show the direction of travel. Drag the point, either graph, or the clock dot.</div>

        <div className="viz-controls-row" style={id === 'waves' ? undefined : { gridTemplateColumns: '1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Time t</span>
              <span className="mono-val">{formatNum(t)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={SLIDER_STEPS}
              value={Math.round(((t - tMin) / (tMax - tMin)) * SLIDER_STEPS)}
              aria-valuetext={formatNum(t)}
              onKeyDown={() => {
                sliderByKey.current = true;
              }}
              onPointerDown={() => {
                sliderByKey.current = false;
              }}
              onChange={(e) => {
                setPlaying(false);
                const time = tMin + (Number(e.target.value) / SLIDER_STEPS) * (tMax - tMin);
                // Arrow keys snap only from the nearest stop, so they can always step off a crossing.
                setT(snapToCrossing(curve, time, sliderByKey.current ? 0.5 / SLIDER_STEPS : 0.02));
              }}
            />
          </label>
          {id === 'waves' && (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Shift δ</span>
                  <span className="mono-val">{formatNum(waves.shift / Math.PI)}π</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0}
                  max={24}
                  value={Math.round((waves.shift / Math.PI) * 24)}
                  aria-valuetext={`${formatNum(waves.shift / Math.PI)} pi`}
                  onChange={(e) => changeWaves({ ...waves, shift: (Number(e.target.value) / 24) * Math.PI })}
                />
              </label>
              <div className="control-field" role="group" aria-label="Waves of y for one wave of x">
                <span className="control-label-row">Waves of y per wave of x</span>
                <div className="preset-pills">
                  {[1, 2, 3].map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      className={`btn btn-sm ${waves.speed === speed ? 'is-selected' : ''}`}
                      aria-pressed={waves.speed === speed}
                      onClick={() => changeWaves({ ...waves, speed })}
                    >
                      {speed}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Two Graphs, One Moving Point</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={`x = ${curve.xTex}`} />
            <span className="mono-val">{formatNum(p.x)}</span>
          </div>
          <div className="readout-row">
            <MathTex tex={`y = ${curve.yTex}`} />
            <span className="mono-val">{formatNum(p.y)}</span>
          </div>
        </div>

        <div className="insight-callout">
          {hidden
            ? 'Picture the curve, or draw your guess on the empty plane. Move t for help: the point is where the two dashed beams cross. Then reveal the curve.'
            : tracing
              ? 'Watch the two beams draw the curve.'
              : explain(id, waves, t)}
          {visits.length > 0 && !tracing && (
            <p style={{ margin: '0.6rem 0 0' }}>
              The point is here at t ≈ {[...visits, t].sort((a, b) => a - b).map((v) => formatNum(v)).join(' and ')}. A curve
              meets itself only when both graphs repeat their values at the same pair of times.
            </p>
          )}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item ? 'is-active' : ''}`}
                onClick={() => applyPrompt(item)}
              >
                <span className="prompt-title">{item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default ParametricCurvesViz;
