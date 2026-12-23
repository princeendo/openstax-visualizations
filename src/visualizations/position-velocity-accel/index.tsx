import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp, formatNum } from '../shared/plot';
import { MOTIONS, motionAt, signOf, snapTime, stretches, timeAtPosition, type MotionId } from './math';

const S = 'var(--math-curve)';
const V = 'var(--math-tangent)';
const A = 'var(--math-area)';
const RUN = 'var(--math-secant)';
const T = 'var(--math-parameter)';
const PRODUCT = 'var(--text-secondary)';
const TEXT = { fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 600 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4 } as const;

// Room for the tangent at the last moment, which reaches one second further.
const X_MAX = 6.2;
const STEP = 0.25;
const TOP = 24;
const GAP = 28;
// The strips under the graphs: v, a, the student's marks, and v·a.
const ROWS = [0, 24, 48, 82];
const ROW_H = [20, 20, 30, 20];

type Mark = 'up' | 'down';
const GLYPH: Record<Mark, string> = { up: '↑', down: '↓' };
const WORD: Record<Mark, string> = { up: 'faster', down: 'slower' };

interface Prompt {
  title: string;
  description: string;
  motion: MotionId;
  t: number;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Same speed, same a',
    description:
      'At t = 2 and at t = 3 the speed is 0.5 and a is the same. Is the ball slowing down both times? Decide, then play to the end and mark the speed row.',
    motion: 'ball',
    t: 2,
  },
  {
    title: '2. The very top',
    description: 
      'a is hidden. At t = 2.5 the ball stops for an instant. Is a up, down or 0 there? Decide, then drag t there.',
    motion: 'ball',
    t: 2,
  },
  {
    title: '3. Does a minus slow it down?',
    description:
      'Here a is negative until t = 2.53. Does the object slow down all that time? Play it, mark all four stretches, then check.',
    motion: 'turnaround',
    t: 0.5,
  },
];

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const signText = (sign: number) => (sign > 0 ? '+' : sign < 0 ? '−' : '0');

export function PositionVelocityAccelViz() {
  const uid = useId().replace(/:/g, '');
  const [id, setId] = useState<MotionId>('ball');
  const [t, setT] = useState(1);
  // The v graph and the strips appear only as far as the student has gone.
  const [seen, setSeen] = useState(1);
  const [marks, setMarks] = useState<Array<Mark | undefined>>([]);
  const [checked, setChecked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef<'time' | 'object' | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const motion = MOTIONS[id];
  const { end, noun, sRange, vRange } = motion;
  const parts = useMemo(() => stretches(motion), [motion]);
  const { s, v, a } = motionAt(motion, t);
  // Prompt 2 asks for a at the top, so nothing shows a before the student gets there.
  const aHidden = prompt === PROMPTS[1] && seen < motion.turns[0];

  const goTo = (time: number) => {
    setT(time);
    setSeen((prev) => Math.max(prev, time));
  };

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let clock = t >= end ? 0 : t;
    let frame = requestAnimationFrame(function tick(now) {
      clock = Math.min(end, clock + clamp((now - last) / 1000, 0, 0.05));
      last = now;
      goTo(clock);
      if (clock < end) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(frame);
    // t is only the starting time.
  }, [playing, end]);

  const start = (next: MotionId, time: number, from: Prompt | null = null) => {
    setPlaying(false);
    setId(next);
    setT(time);
    setSeen(time);
    setMarks([]);
    setChecked(false);
    setPrompt(from);
  };

  // Both plots use one vertical unit, so an arrow keeps its length when it moves from one to the other.
  const phone = width < 480;
  const trackW = phone ? 82 : 150;
  const gx = trackW + (phone ? 24 : 32);
  const kx = (width - gx - 20) / X_MAX;
  const unit = (phone ? 400 : 460) / (sRange[1] - sRange[0] + vRange[1] - vRange[0]);
  const sBottom = TOP + (sRange[1] - sRange[0]) * unit;
  const vTop = sBottom + GAP;
  const vBottom = vTop + (vRange[1] - vRange[0]) * unit;
  const stripTop = vBottom + 10;
  const height = stripTop + ROWS[3] + ROW_H[3] + 6;
  const tx = (time: number) => gx + time * kx;
  const sy = (value: number) => TOP + (sRange[1] - value) * unit;
  const vy = (value: number) => vTop + (vRange[1] - value) * unit;
  const timeLabelX = clamp(tx(t), gx + 32, width - 34);

  // Each pass up or down gets its own lane, so its dots do not cover the ones before.
  const laneOf = (time: number) =>
    (phone ? 12 : 22) + (phone ? 11 : 18) * motion.turns.filter((turn) => turn < time - 1e-9).length;
  const vLane = phone ? 58 : 106;
  const aLane = vLane + (phone ? 11 : 14);

  const path = (value: (time: number) => number, to: number) =>
    `M${Array.from({ length: 121 }, (_, i) => (to * i) / 120)
      .map((time) => `${tx(time).toFixed(2)} ${value(time).toFixed(2)}`)
      .join('L')}`;
  const steps = (to: number) => Array.from({ length: Math.floor(to / STEP + 1e-9) + 1 }, (_, i) => i * STEP);

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (event.type === 'pointerdown') {
      dragging.current = px > gx - 12 ? 'time' : py < sBottom ? 'object' : null;
      if (!dragging.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setPlaying(false);
    }
    if (dragging.current === 'time') goTo(snapTime(motion, (px - gx) / kx, 0.03));
    if (dragging.current === 'object') goTo(timeAtPosition(motion, sRange[1] - (py - TOP) / unit, t));
  };
  const endDrag = () => {
    dragging.current = null;
  };

  const cycleMark = (i: number) => {
    setMarks((prev) => {
      const next = [...prev];
      next[i] = prev[i] === 'up' ? 'down' : 'up';
      return next;
    });
  };

  const answers: Mark[] = parts.map((part) => (part.v * part.a > 0 ? 'up' : 'down'));
  const right = answers.filter((answer, i) => marks[i] === answer).length;
  const ready = seen >= end && parts.every((_, i) => marks[i]);

  const signed = (color: string, negative: boolean) => ({
    fill: negative ? `url(#${uid}-${color === V ? 'v' : color === A ? 'a' : 'va'})` : color,
    stroke: color,
  });
  const bar = (x: number, from: number, to: number, color: string, w = 7) => (
    <rect x={x - w / 2} width={w} y={Math.min(from, to)} height={Math.abs(to - from)} {...signed(color, to > from)} />
  );
  const arrow = (x: number, from: number, to: number, color: string) => {
    const length = Math.abs(to - from);
    const head = Math.min(9, length);
    const dir = Math.sign(to - from);
    return (
      length > 0.5 && (
        <g>
          <path d={`M${x} ${from}V${to - dir * head}`} stroke={color} strokeWidth={4} />
          <path d={`M${x} ${to}l${-head * 0.6} ${-dir * head}h${head * 1.2}z`} fill={color} />
        </g>
      )
    );
  };

  const [vSign, aSign] = [signOf(v), signOf(a)];
  const way = vSign > 0 ? 'up' : 'down';
  const landed = id === 'ball' && t === end;
  const message =
    vSign === 0
      ? `The ${noun} stops for an instant, so v is 0. But a is ${num(a)}: v is ${aSign < 0 ? 'falling through zero, from up to down' : 'rising through zero, from down to up'}. It is zero only for that instant, so the ${noun} turns around.`
      : !checked
        ? `The tangent of s climbs or drops by v in one second. Stand that rise beside the ${noun} and it is an arrow. Its tip is where the ${noun} would be one second later if v did not change. ${aHidden ? 'a stays hidden until t = 2.5.' : 'The tangent of v gives a in the same way.'}`
        : aSign === 0
          ? `a is 0, so for this instant the arrow keeps its length. The downward speed has reached its peak, ${num(Math.abs(v))}.`
          : vSign === aSign
            ? `v and a both point ${way}, so a makes the arrow longer. The ${noun} moves ${way} and speeds up${landed ? ' until it lands' : ''}.`
            : `v points ${way} and a points ${way === 'up' ? 'down' : 'up'}, so a makes the arrow shorter. The ${noun} moves ${way} and slows down.`;
  const lesson =
    id === 'ball'
      ? 'a is −1 all the way. It slows the ball on the way up and speeds it up on the way down.'
      : 'a is negative until 2.53, but the object slows down only until 1.26. After that, v is negative too, and it speeds up.';

  const rowLabels = [
    { text: `v = ${num(v)}`, color: V },
    { text: `a = ${aHidden ? '?' : num(a)}`, color: A },
    { text: phone ? `speed ${num(Math.abs(v))}` : `speed = ${num(Math.abs(v))}`, color: 'var(--text-primary)' },
    { text: checked ? `v·a ${signText(vSign * aSign) === '0' ? '= 0' : `is ${signText(vSign * aSign)}`}` : 'v·a', color: PRODUCT },
  ];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Motion">
            {(Object.keys(MOTIONS) as MotionId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => start(key, key === 'ball' ? 1 : 0.5)}
              >
                {MOTIONS[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: 'auto', height, touchAction: 'pan-y', cursor: 'ew-resize' }}
            role="img"
            aria-label={`The ${noun} on a vertical track beside its position graph, with its velocity graph below. At t = ${num(t)}, s = ${num(s)}, v = ${num(v)} and a ${aHidden ? 'is hidden' : `= ${num(a)}`}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              {([['v', V], ['a', A], ['va', PRODUCT]] as const).map(([key, color]) => (
                <pattern key={key} id={`${uid}-${key}`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={5} height={5} fill="var(--math-canvas-bg)" />
                  <rect width={2.4} height={5} fill={color} />
                </pattern>
              ))}
            </defs>

            <rect width={trackW} y={TOP} height={sBottom - TOP} fill="var(--bg-subtle)" style={{ cursor: 'ns-resize', touchAction: 'none' }} />
            <g pointerEvents="none" fill="none">
              <rect width={trackW} y={vTop} height={vBottom - vTop} fill="var(--bg-subtle)" />
              <g stroke="var(--math-grid-major)">
                {buildTicks(sRange[0], sRange[1], 1).map((n) => (
                  <path key={`s${n}`} d={`M0 ${sy(n)}H${trackW}M${gx} ${sy(n)}H${width}`} />
                ))}
                {buildTicks(vRange[0], vRange[1], 1).map((n) => (
                  <path key={`v${n}`} d={`M0 ${vy(n)}H${trackW}M${gx} ${vy(n)}H${width}`} />
                ))}
                {buildTicks(0, X_MAX, 1).map((n) => (
                  <path key={`t${n}`} d={`M${tx(n)} ${TOP}V${sBottom}M${tx(n)} ${vTop}V${vBottom}`} />
                ))}
              </g>
              <path
                d={`M${gx} ${TOP}V${sBottom}M${gx} ${vTop}V${vBottom}M0 ${sy(0)}H${trackW}M${gx} ${sy(0)}H${width}M0 ${vy(0)}H${trackW}M${gx} ${vy(0)}H${width}`}
                stroke="var(--math-axis)"
                strokeWidth={1.5}
              />
              {id === 'ball' && <path d={`M0 ${sy(0)}H${trackW}`} stroke="var(--text-primary)" strokeWidth={4} />}

              {/* The past: dots at equal times on the track, and the arrow of each of those times, left standing. */}
              {steps(t).map((time) => {
                const at = sy(motionAt(motion, time).s);
                return (
                  <g key={time} fill={S} opacity={0.5}>
                    <circle cx={laneOf(time)} cy={at} r={3.5} />
                    <circle cx={tx(time)} cy={at} r={3.5} />
                  </g>
                );
              })}
              <g opacity={0.45}>
                {steps(seen).map((time) => (
                  <g key={time}>{bar(tx(time), vy(0), vy(motionAt(motion, time).v), V, 4)}</g>
                ))}
              </g>
              <path d={path((time) => sy(motionAt(motion, time).s), end)} stroke={S} strokeWidth="var(--math-curve-width)" />
              {/* The answer to the marks: v folded up over zero is the speed. */}
              {checked && (
                <g stroke="var(--text-primary)">
                  <path d={path((time) => vy(Math.abs(motionAt(motion, time).v)), end)} strokeWidth={5.5} />
                  {steps(end).map((time) => {
                    const { v: past } = motionAt(motion, time);
                    return past < 0 && <rect key={time} x={tx(time) - 2} width={4} y={vy(-past)} height={-past * unit} />;
                  })}
                </g>
              )}
              <path d={path((time) => vy(motionAt(motion, time).v), seen)} stroke={V} strokeWidth={2.4} />

              <path d={`M${tx(t)} ${TOP}V${stripTop + ROWS[3] + ROW_H[3]}`} stroke={T} strokeWidth={1.5} />

              {/* s: the tangent rises by v in one second, and that rise is the arrow beside the object. */}
              <path d={`M${laneOf(t)} ${sy(s)}H${tx(t)}`} stroke={S} strokeWidth={1.4} strokeDasharray="5 4" />
              <path d={`M${tx(t)} ${sy(s)}H${tx(t + 1)}`} stroke={RUN} strokeWidth={2} />
              <path d={`M${tx(t)} ${sy(s)}L${tx(t + 1)} ${sy(s + v)}`} stroke={V} strokeWidth={2.4} />
              {vSign !== 0 && <path d={`M${vLane} ${sy(s + v)}H${tx(t + 1)}`} stroke={V} strokeWidth={1.4} strokeDasharray="5 4" />}
              {bar(tx(t + 1), sy(s), sy(s + v), V)}
              {arrow(vLane, sy(s), sy(s + v), V)}

              {/* The same arrow, carried straight down to stand on zero. */}
              {vSign !== 0 && <path d={`M${vLane} ${Math.max(sy(s), sy(s + v))}V${Math.min(vy(0), vy(v))}`} stroke={V} strokeDasharray="2 5" />}
              <path d={`M${vLane} ${vy(v)}H${tx(t)}`} stroke={V} strokeWidth={1.4} strokeDasharray="5 4" />
              {bar(tx(t), vy(0), vy(v), V)}
              {arrow(vLane, vy(0), vy(v), V)}

              {/* v: the same construction again gives a. */}
              {!aHidden && (
                <g>
                  <path d={`M${tx(t)} ${vy(v)}H${tx(t + 1)}`} stroke={RUN} strokeWidth={2} />
                  <path d={`M${tx(t)} ${vy(v)}L${tx(t + 1)} ${vy(v + a)}`} stroke={A} strokeWidth={2.4} />
                  <path d={`M${aLane} ${vy(v + a)}H${tx(t + 1)}`} stroke={A} strokeWidth={1.4} strokeDasharray="5 4" />
                  {bar(tx(t + 1), vy(v), vy(v + a), A)}
                  {arrow(aLane, vy(v), vy(v + a), A)}
                </g>
              )}

              <g stroke="var(--math-handle-ring)" strokeWidth={2}>
                <circle cx={laneOf(t)} cy={sy(s)} r={9} fill={S} strokeWidth={2.5} />
                <circle cx={tx(t)} cy={sy(s)} r={6} fill={S} />
                <circle cx={tx(t)} cy={vy(v)} r={6} fill={V} />
                {checked && v < 0 && <circle cx={tx(t)} cy={vy(-v)} r={6} fill="var(--text-primary)" />}
              </g>

              {/* Strips: the signs so far. */}
              {[0, 1, 3].map((row) => (
                <g key={row}>
                  <rect
                    x={gx}
                    y={stripTop + ROWS[row]}
                    width={end * kx}
                    height={ROW_H[row]}
                    stroke="var(--border-strong)"
                    strokeDasharray="3 3"
                  />
                  {(row === 0 || (row === 1 ? !aHidden : checked)) &&
                    parts.map((part) => {
                      const sign = row === 0 ? part.v : row === 1 ? part.a : part.v * part.a;
                      const w = (Math.min(seen, part.to) - part.from) * kx;
                      if (w <= 0) return null;
                      const y = stripTop + ROWS[row];
                      return (
                        <g key={part.from}>
                          <rect
                            x={tx(part.from)}
                            y={y}
                            width={w}
                            height={ROW_H[row]}
                            opacity={0.35}
                            {...signed(row === 0 ? V : row === 1 ? A : PRODUCT, sign < 0)}
                          />
                          {w > 14 && (
                            <text
                              x={tx(part.from) + w / 2}
                              y={y + ROW_H[row] / 2 + 5}
                              textAnchor="middle"
                              fill="var(--text-primary)"
                              {...HALO}
                              style={{ ...TEXT, fontSize: 15, fontWeight: 800 }}
                            >
                              {signText(sign)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                </g>
              ))}

              <rect x={timeLabelX - 32} y={sBottom + 4} width={64} height={GAP - 8} fill="var(--math-canvas-bg)" />
              <g style={{ ...TEXT, ...HALO }} fill="var(--math-axis-label)">
                <g textAnchor="middle" dominantBaseline="central">
                  {buildTicks(sRange[0], sRange[1], 1).map((n) => (
                    <text key={`s${n}`} x={(trackW + gx) / 2} y={sy(n)}>{num(n, 0)}</text>
                  ))}
                  {buildTicks(vRange[0], vRange[1], 1).map((n) => (
                    <text key={`v${n}`} x={(trackW + gx) / 2} y={vy(n)}>{num(n, 0)}</text>
                  ))}
                  {buildTicks(1, X_MAX, 1).map((n) =>
                    Math.abs(tx(n) - timeLabelX) > 46 && <text key={`t${n}`} x={tx(n)} y={sBottom + GAP / 2}>{n}</text>,
                  )}
                  <text x={timeLabelX} y={sBottom + GAP / 2} fill={T}>t = {num(t)}</text>
                </g>
                <text x={4} y={15}>{phone ? noun : `the ${noun}`}</text>
                <text x={gx} y={15} fill={S}>position s(t)</text>
                <text x={4} y={vTop - 9} fill={V}>{phone ? 'velocity' : 'its velocity'}</text>
                <text x={gx + 6} y={id === 'ball' ? vBottom - 20 : vy(4.5) + 4} fill={V}>velocity v(t)</text>
                {checked && (
                  <text
                    x={id === 'ball' ? tx(4) - 8 : tx(motion.bends[0])}
                    y={vy(id === 'ball' ? 1.5 : 1.21) - 8}
                    textAnchor={id === 'ball' ? 'end' : 'middle'}
                    fill="var(--text-primary)"
                  >
                    speed |v|
                  </text>
                )}
                {id === 'ball' && <text x={4} y={sy(0) + 21}>ground</text>}
                {Math.abs(v) * unit > 12 && (
                  <g fill={V} dominantBaseline="central">
                    <text x={tx(t + 1) + 8} y={sy(s + v / 2)}>v</text>
                    <text x={vLane - 7} y={sy(s + v / 2)} textAnchor="end">v</text>
                    <text x={vLane - 7} y={vy(v / 2)} textAnchor="end">v</text>
                  </g>
                )}
                {!aHidden && Math.abs(a) * unit > 12 && (
                  <g fill={A} dominantBaseline="central">
                    <text x={tx(t + 1) + 8} y={vy(v + a / 2)}>a</text>
                    <text x={aLane + 6} y={vy(v + a / 2)}>a</text>
                  </g>
                )}
                <text x={tx(t + 0.5)} y={sy(s) + (v < 0 ? -6 : 15)} textAnchor="middle" fill={RUN}>1 s</text>
                {rowLabels.map((label, row) => (
                  <text key={row} x={4} y={stripTop + ROWS[row] + ROW_H[row] / 2 + 4} fill={label.color}>{label.text}</text>
                ))}
              </g>
            </g>
          </svg>

          {parts.map((part, i) => {
            const w = (Math.min(seen, part.to) - part.from) * kx;
            if (w <= 0) return null;
            const guess = marks[i];
            const shown = checked ? answers[i] : guess;
            const wrong = checked && guess !== answers[i];
            return (
              <button
                key={`${id}${i}`}
                type="button"
                disabled={checked}
                aria-label={`Speed from ${num(part.from)} to ${num(part.to)} seconds: ${shown ? `getting ${WORD[shown]}` : 'not marked'}${wrong ? ', your mark was different' : ''}`}
                onClick={() => cycleMark(i)}
                style={{
                  position: 'absolute',
                  left: tx(part.from),
                  top: stripTop + ROWS[2],
                  width: w,
                  height: ROW_H[2],
                  padding: 0,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  border: wrong ? '2px dashed var(--math-axis)' : '1px solid var(--border-strong)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  cursor: checked ? 'default' : 'pointer',
                  ...TEXT,
                }}
              >
                {wrong && guess && (
                  <s
                    style={{
                      display: 'inline-block',
                      padding: '0 4px',
                      marginRight: 5,
                      textDecoration: 'none',
                      // A slash, because a line through an arrow reads as another symbol.
                      background: 'linear-gradient(to top right, transparent 45%, var(--math-axis) 45% 55%, transparent 55%)',
                    }}
                  >
                    {GLYPH[guess]}
                  </s>
                )}
                {shown ? `${GLYPH[shown]}${w > 80 ? ` ${WORD[shown]}` : ''}` : '?'}
              </button>
            );
          })}
        </div>

        <div className="viz-legend">
          {motion.tex.map((tex, i) => (
            <span key={tex} className="legend-item">
              <span className="legend-swatch" style={{ background: [S, V, A][i] }} />
              <MathTex tex={aHidden && i === 2 ? 'a = {?}' : tex} />
            </span>
          ))}
          <span>Dots and bars are {STEP} s apart. Stripes mean negative.</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: phone ? '1fr' : '1.6fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Time t</span>
              <span className="mono-val">{num(t)} s</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={Math.ceil(end * 20) / 20}
              step={0.05}
              value={t}
              aria-valuetext={`${num(t)} seconds`}
              onChange={(e) => {
                setPlaying(false);
                goTo(snapTime(motion, Number(e.target.value), 0.03));
              }}
            />
          </label>
          <div className="control-field">
            <span className="control-label-row">
              {checked
                ? `${right} of ${parts.length} right`
                : seen < end
                  ? 'Speed row: play to the end to check it'
                  : 'Speed row: tap for ↑ faster or ↓ slower'}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!checked && !ready}
              style={{ opacity: checked || ready ? 1 : 0.5 }}
              onClick={() => {
                if (checked) setMarks([]);
                setChecked(!checked);
              }}
            >
              {checked ? 'Mark again' : 'Check my marks'}
            </button>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">When does it speed up?</h2>
        </div>

        <div className="insight-callout" aria-live={playing ? 'off' : 'polite'}>
          {message}
          {checked && (
            <p style={{ margin: '0.6rem 0 0' }}>
              {right < parts.length && 'A dashed box keeps your wrong mark, crossed out. '}
              Fold the bars below zero upward and you see the speed. {lesson} Speed grows exactly where v·a is +.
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
                onClick={() => start(item.motion, item.t, item)}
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

export default PositionVelocityAccelViz;
