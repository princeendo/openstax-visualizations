import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp, formatNum } from '../shared/plot';
import {
  STORIES,
  TIME_STEP,
  distanceOf,
  dryTime,
  legsOf,
  ruler,
  shownChange,
  shownDistance,
  snapTime,
  stripsOf,
  type Piece,
  type StoryId,
} from './math';

const S = 'var(--math-curve)';
const V = 'var(--math-tangent)';
const AREA = 'var(--math-area)';
const TIME = 'var(--math-parameter)';
const TEXT = { fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 600 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4 } as const;

const S_RANGE = [-1, 6];
const START_RANGE = [0, 2.5];
const V_RANGE = [-1, 2];
const TOP = 24;
const GAP = 30;

interface Prompt {
  title: string;
  description: string;
  story: StoryId;
  start: number;
  T: number;
  /** What Check plays: the trip, or the fold. */
  plays: 'T' | 'fold';
  answer: number;
  /** Usual wrong answers and what each one leaves out. */
  misses: Array<[number, string]>;
  lesson: string;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Where does the trip end?',
    description: 'The traveler starts at 2 and v runs for 3 seconds. Mark the final position on the road, then check.',
    story: 'road',
    start: 2,
    T: 3,
    plays: 'T',
    answer: 3.5,
    misses: [
      [1.5, 'You marked 1.5. That is only the change. It still has to be added to the start.'],
      [4.5, 'You marked 4.5. That adds the backward part. It counts as minus.'],
      [2.5, 'You marked 2.5. That is the distance walked, not a place.'],
    ],
    lesson: 'Start 2, change −0.5 + 0.5 + 1.5 = 1.5, so the end is 3.5. The graph of v gives the change. It cannot give the 2.',
  },
  {
    title: '2. Back at the start. How far?',
    description:
      'After 2 seconds the traveler is back at 0, so the change is 0. The steps on the road are a folding ruler. Fold the backward leg forward: where will the ruler end?',
    story: 'road',
    start: 0,
    T: 2,
    plays: 'fold',
    answer: 1,
    misses: [
      [0, 'You marked 0. That is the change. The traveler still walked.'],
      [0.5, 'You marked 0.5. That is only one of the two legs.'],
    ],
    lesson: 'Half a meter back and half a meter forward is 1 meter of walking. The areas cancel in the change, but not in the distance.',
  },
  {
    title: '3. Two turns',
    description:
      'The trip starts at 0 and turns around twice in 6 seconds. The change is only 0.6. How long is the straight ruler? Mark its end.',
    story: 'turns',
    start: 0,
    T: 6,
    plays: 'fold',
    answer: distanceOf(STORIES.turns, 6),
    misses: [
      [0.6, 'You marked the change. The middle leg took away 1.4 there.'],
      [2, 'You marked the two forward legs. The backward leg is distance too.'],
    ],
    lesson:
      'Split the time where v is 0, at t ≈ 1.39 and 4.61. The legs are +1.0, −1.4 and +1.0. They add up to 0.6, but their lengths add up to 3.4.',
  },
  {
    title: '4. How low can the tank start?',
    description:
      'The same graph is now a flow in liters per second: water leaves, then enters. Mark the lowest starting level that never runs the tank dry.',
    story: 'tank',
    start: 0.5,
    T: 3,
    plays: 'T',
    answer: 0.5,
    misses: [
      [0, 'You marked 0. The tank ends fuller than it starts, but water leaves first.'],
      [1, 'You marked 1. That is the fastest outflow, 1 liter per second. The amount that leaves is a triangle of area 0.5.'],
    ],
    lesson:
      'By t = 1 the tank has lost 0.5 liters. From 0.5 it touches empty for an instant, then rises to 2. The same strips describe a road or a tank.',
  },
];

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const signed = (value: number) => (value > 0.004 ? '+' : '') + num(value);
const shade = (piece: Piece) => 0.3 + 0.12 * Math.floor(piece.from + 1e-9);

const FOLDING =
  'The hatched part turns out of the page, and the backward leg swings through the same angle. We see the hatched part from the side, so it only looks thinner. Its real area stays the same, as the leg keeps its length.';

export function NetChangeTheoremViz() {
  const uid = useId().replace(/:/g, '');
  const [id, setId] = useState<StoryId>('road');
  const [start, setStart] = useState(1);
  const [stop, setStop] = useState(1);
  const [fold, setFold] = useState(0);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [mark, setMark] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [playing, setPlaying] = useState<'T' | 'fold' | null>(null);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef<'time' | 'road' | null>(null);
  /** From the pointer to the start, so a road drag moves the trip and does not jump to the pointer. */
  const grab = useRef(0);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const story = STORIES[id];
  const { end, unit } = story;
  const tank = id === 'tank';
  const dry = tank ? dryTime(start) : null;
  // An empty tank stops the clock.
  const last = dry ?? end;
  const T = Math.min(stop, last);
  const empty = T === dry;
  /** Show what the empty tank lacks. A fold hides it, unless there is nothing to fold. */
  const lacking = empty && (fold === 0 || T === 0);

  useEffect(() => {
    if (!playing) return;
    const [set, to, rate] = playing === 'T' ? [setStop, last, end > 3 ? 1.5 : 1] : [setFold, 1, 0.5];
    let value = playing === 'T' ? (T >= last ? 0 : T) : fold;
    let before = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      value = Math.min(to, value + rate * clamp((now - before) / 1000, 0, 0.05));
      before = now;
      set(value);
      if (value < to) frame = requestAnimationFrame(tick);
      else setPlaying(null);
    });
    return () => cancelAnimationFrame(frame);
    // T and fold are only the starting values.
  }, [playing, end, last]);

  const open = (next: StoryId, from: number, time: number, by: Prompt | null = null) => {
    setPlaying(null);
    setId(next);
    setStart(from);
    setStop(time);
    setFold(0);
    setPrompt(by);
    setMark(null);
    setChecked(false);
  };

  const waiting = prompt !== null && !checked;
  /** Check has started a run that has not reached its end, so it has no verdict yet. */
  const unfinished = prompt !== null && checked && (prompt.plays === 'T' ? T < last : fold < 1);
  // The trip stays hidden while the student predicts where it goes.
  const hidden = waiting && prompt.plays === 'T';

  /** Any free move ends the prompt, because its answer no longer describes the picture. */
  const move = (change: () => void) => {
    if (waiting) return;
    setPlaying(null);
    setPrompt(null);
    setMark(null);
    setChecked(false);
    change();
  };
  const moveTime = (time: number) => move(() => setStop(snapTime(story, time, 0.03, dry)));
  // In the tank the mark is a start, so Check can run it.
  const markRange = tank ? START_RANGE : S_RANGE;
  const moveRoad = (value: number) => {
    const rounded = Math.round(value * 10) / 10;
    if (waiting) setMark(clamp(rounded, markRange[0], markRange[1]));
    else move(() => setStart(clamp(rounded, START_RANGE[0], START_RANGE[1])));
  };

  const check = () => {
    if (!prompt || mark === null) return;
    setChecked(true);
    if (tank) setStart(mark);
    if (prompt.plays === 'T') setStop(0);
    setPlaying(prompt.plays);
  };

  // The tank ran from the student's mark. The lowest safe start comes next.
  const trial = tank && prompt !== null && checked && !unfinished && start !== prompt.answer;
  const showAnswer = () => {
    setStart(prompt!.answer);
    setStop(0);
    setPlaying('T');
  };

  // Both plots and the road use one vertical unit, so a strip one second wide is as high as its step is long.
  const phone = width < 480;
  const px = phone ? 38 : 46;
  const roadW = phone ? 122 : 186;
  const gx = roadW + (phone ? 20 : 30);
  const kx = (width - gx - 14) / end;
  const sBottom = TOP + (S_RANGE[1] - S_RANGE[0]) * px;
  const vTop = sBottom + GAP;
  const vBottom = vTop + (V_RANGE[1] - V_RANGE[0]) * px;
  const height = vBottom + 10;
  const tx = (time: number) => gx + time * kx;
  const sy = (value: number) => TOP + (S_RANGE[1] - value) * px;
  const vy = (value: number) => vTop + (V_RANGE[1] - value) * px;
  const bars = phone ? [88, 101, 114] : [140, 156, 172];
  const barW = phone ? 7 : 9;
  const legW = phone ? 9 : 13;
  const timeLabelX = clamp(tx(T), gx + 26, width - 30);

  const angle = Math.PI * fold;
  const turned = fold > 0.5;
  // The region and the leg turn through the same angle, so both show the same share of their full height.
  const lean = Math.cos(angle);
  const strips = stripsOf(story, T);
  const lane = (phone ? 13 : 20) * ((1 + lean) / 2);
  const legX = (i: number, x: number) => (phone ? 14 : 22) + i * lane + x * px;
  const legs = ruler(story, T, angle);
  const tip = legs.at(-1);

  const final = start + story.change(T);
  const change = shownChange(story, 0, T);
  const distance = shownDistance(story, T);
  const folding = fold > 0 && fold < 1;
  const backward = strips.some((strip) => strip.change < 0);

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const roadValue = S_RANGE[1] - (y - TOP) / px;
    if (event.type === 'pointerdown') {
      dragging.current = x > gx - 12 ? 'time' : x < roadW && y < sBottom ? 'road' : null;
      if (!dragging.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      grab.current = waiting ? 0 : start - roadValue;
    }
    if (dragging.current === 'time') moveTime((x - gx) / kx);
    if (dragging.current === 'road') moveRoad(roadValue + grab.current);
  };
  const endDrag = () => {
    dragging.current = null;
  };

  const path = (value: (time: number) => number, from: number, to: number) =>
    Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60)
      .map((time) => `${tx(time).toFixed(2)} ${value(time).toFixed(2)}`)
      .join('L');
  const fill = (color: string, negative: boolean) => ({
    fill: negative ? `url(#${uid}-${color === S ? 's' : 'a'})` : color,
    stroke: color,
  });
  const bar = (x: number, from: number, to: number, color: string, opacity = 1, w = barW) => (
    <rect
      x={x - w / 2}
      width={w}
      y={Math.min(sy(from), sy(to))}
      height={Math.abs(to - from) * px}
      {...fill(color, to < from)}
      fillOpacity={opacity}
    />
  );

  const near = prompt?.misses.find(([value]) => mark !== null && Math.abs(mark - value) < (tank ? 0.05 : 0.11));
  const message = waiting
    ? mark === null
      ? `Drag on the ${tank ? 'tank' : 'road'} to place your mark, or use the slider.`
      : 'Move the mark until you are sure, then check it.'
    : unfinished
      ? `${playing ? '' : 'Paused before the end. Press Continue to finish. '}${prompt.plays === 'fold'
          ? FOLDING
          : playing
            ? 'Each strip under v becomes one step, with the same shade.'
            : `At t = ${num(T)} the ${tank ? 'level' : 'position'} is ${num(start + change)}.`}`
      : trial && mark !== null
        ? `${near ? near[1] : `You marked ${num(mark, 1)}.`} ${empty
            ? `${T === 0 ? 'The tank is empty at once' : `The tank is empty at t = ${num(T)}`}, and the outflow still needs ${num(0.5 - start, 1)} liters. The dashed part has no water to take.`
            : `At its lowest, at t = 1, the tank still holds ${num(start - 0.5, 1)} liters that are never used. It can start lower.`} Now run it from 0.5.`
      : prompt && tank
        ? `${mark === prompt.answer ? 'Your mark fits. ' : ''}${prompt.lesson}`
      : prompt && mark !== null
        ? `${Math.abs(mark - prompt.answer) < 0.16 ? 'Your mark fits.' : near ? near[1] : `You marked ${num(mark, 1)}, and the answer is ${num(prompt.answer, 1)}.`} ${prompt.lesson}`
        : lacking
          ? `The tank is empty at t = ${num(T)}, and the outflow still needs ${num(0.5 - start, 1)} liters. The dashed part has no water to take, so the clock stops. What start would be just enough?`
        : T === 0
          ? 'No time has passed, so the change is 0 and the end is the start. Drag T to the right.'
          : fold > 0 && !backward
            ? `Nothing is below zero yet, so there is nothing to fold. The ${tank ? 'total flow' : 'distance'} and the change are the same.`
          : fold === 1
            ? tank
              ? `Every part now counts as plus: ${num(distance)} liters went through the pipe, out or in. The level changed by ${signed(change)}.`
              : `Every leg now points forward. The ruler is ${num(distance)} long. That is the distance, the area under |v|. The change is still ${signed(change)}, because the traveler really did walk back.`
            : fold > 0
              ? FOLDING
              : `${T <= 1 && id !== 'turns' ? `v is below zero, so its strip ${tank ? 'takes water out' : 'is a step back'}.` : `Each strip under v is one step, with the same shade. Hatched strips ${tank ? 'take water out' : 'go back'}.`} The strips add up to ${signed(change)}. From ${num(start, 1)} that ends at ${num(start + change)}. ${tank && start === 0.5 ? 'With a lower start the tank would run dry before t = 1.' : start === 1 ? 'What will change under v if you move the start?' : 'The start moves the whole trip, but no strip under v depends on it.'}`;

  // Labels go on the empty side of the axis. Six seconds is too many strips to label, so there each leg gets one.
  const labels = waiting && id === 'turns' ? [] : end > 3 ? legsOf(story, T) : strips;
  const rows: Array<[string, string, string]> = [
    ['start', waiting && tank ? '?' : num(start), S],
    ['change', hidden ? '?' : signed(change), AREA],
    [tank ? 'level' : 'end', hidden ? '?' : num(start + change), S],
    [tank ? 'total flow' : 'distance', fold === 1 ? num(distance) : '?', AREA],
  ];

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Story">
            {(Object.keys(STORIES) as StoryId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => open(key, 1, 1)}
              >
                {STORIES[key].label}
              </button>
            ))}
          </div>
          {waiting ? (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={mark === null}
              style={{ opacity: mark === null ? 0.5 : 1 }}
              onClick={check}
            >
              Check my mark
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                if (playing) setPlaying(null);
                else if (unfinished) setPlaying(prompt.plays);
                else if (trial) showAnswer();
                else move(() => setPlaying('T'));
              }}
            >
              {playing ? 'Pause' : unfinished ? 'Continue' : trial ? 'Now start at 0.5' : 'Play'}
            </button>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: 'auto', height, touchAction: 'pan-y', cursor: waiting ? 'default' : 'ew-resize' }}
            role="img"
            aria-label={`${tank ? 'A tank' : 'An upright road'} beside the graph of s, with the graph of v below. T = ${num(T)}. ${rows.map(([name, value]) => `${name} ${value === '?' ? 'not shown' : value}`).join(', ')}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              {([['s', S], ['a', AREA]] as const).map(([key, color]) => (
                <pattern key={key} id={`${uid}-${key}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={2.8} height={6} fill={color} />
                </pattern>
              ))}
            </defs>

            <rect width={roadW} y={TOP} height={sBottom - TOP} fill="var(--bg-subtle)" style={{ cursor: 'ns-resize', touchAction: 'none' }} />
            <g pointerEvents="none" fill="none">
              {tank && !hidden && final > 0 && <rect width={roadW} y={sy(final)} height={final * px} fill={S} fillOpacity={0.16} />}
              <g stroke="var(--math-grid-major)">
                {buildTicks(S_RANGE[0], S_RANGE[1], 1).map((n) => (
                  <path key={`s${n}`} d={`M0 ${sy(n)}H${roadW}M${gx} ${sy(n)}H${width}`} />
                ))}
                {buildTicks(V_RANGE[0], V_RANGE[1], 1).map((n) => (
                  <path key={`v${n}`} d={`M${gx} ${vy(n)}H${width}`} />
                ))}
                {buildTicks(0, end, 1).map((n) => (
                  <path key={`t${n}`} d={`M${tx(n)} ${TOP}V${sBottom}M${tx(n)} ${vTop}V${vBottom}`} />
                ))}
              </g>
              <path
                d={`M${gx} ${TOP}V${sBottom}M${gx} ${vTop}V${vBottom}M0 ${sy(0)}H${roadW}M${gx} ${sy(0)}H${width}M${gx} ${vy(0)}H${width}`}
                stroke="var(--math-axis)"
                strokeWidth={1.5}
              />
              {tank && <path d={`M0 ${sy(0)}H${roadW}`} stroke="var(--text-primary)" strokeWidth={4} />}

              {/* The strips under v. Backward ones turn about the time axis. */}
              {strips.map((strip) => {
                const negative = strip.change < 0;
                const k = negative ? lean : 1;
                const level = strip.change / (strip.to - strip.from);
                return (
                  <g key={strip.from}>
                    <path
                      d={`M${tx(strip.from)} ${vy(0)}L${path((time) => vy(k * story.rate(time)), strip.from, strip.to)}L${tx(strip.to)} ${vy(0)}Z`}
                      {...fill(AREA, negative && !turned)}
                      fillOpacity={shade(strip)}
                    />
                    {strip.to - strip.from > 0.999 && !(negative && folding) && (
                      <path d={`M${tx(strip.from)} ${vy(k * level)}H${tx(strip.to)}`} stroke={AREA} strokeWidth={1.8} strokeDasharray="4 3" />
                    )}
                    {negative && fold > 0 && (
                      <path d={`M${path((time) => vy(k * story.rate(time)), strip.from, strip.to)}`} stroke={V} strokeWidth={2.4} />
                    )}
                  </g>
                );
              })}
              <path d={`M${path((time) => vy(story.rate(time)), 0, end)}`} stroke={V} strokeWidth={2.4} strokeOpacity={fold > 0 ? 0.35 : 1} />
              {fold > 0 && strips.filter((strip) => strip.change > 0).map((strip) => (
                <path key={strip.from} d={`M${path((time) => vy(story.rate(time)), strip.from, strip.to)}`} stroke={V} strokeWidth={2.4} />
              ))}

              {/* The outflow that an empty tank cannot give, and the level it would need. */}
              {lacking && (
                <g stroke="var(--math-axis)" strokeWidth={2} strokeDasharray="4 3">
                  <path
                    d={`M${tx(T)} ${vy(0)}L${path((time) => vy(story.rate(time)), T, 1)}Z`}
                    fill="var(--math-axis)"
                    fillOpacity={0.35}
                  />
                  <path d={`M${path((time) => sy(start + story.change(time)), T, 1)}`} />
                </g>
              )}

              <path d={`M${tx(T)} ${TOP}V${vBottom}`} stroke={TIME} strokeWidth={1.5} />

              {!(waiting && tank) && (
                <path d={`M${legX(0, 0)} ${sy(start)}H${gx}`} stroke={S} strokeOpacity={0.6} strokeWidth={1.4} strokeDasharray="5 4" />
              )}
              {!hidden && (
                <g>
                  {/* The same amounts as rises on the graph of s, above their strips. */}
                  {strips.map((strip) => (
                    <g key={strip.from}>
                      <path
                        d={`M${tx(strip.from)} ${sy(start + story.change(strip.from))}H${tx(strip.to)}`}
                        stroke={AREA}
                        strokeOpacity={0.6}
                        strokeDasharray="2 3"
                      />
                      {bar(tx(strip.to), start + story.change(strip.from), start + story.change(strip.to), AREA, shade(strip), 7)}
                    </g>
                  ))}
                  <path d={`M${path((time) => sy(start + story.change(time)), 0, T)}`} stroke={S} strokeWidth="var(--math-curve-width)" />

                  {/* start, change and end, each one from where the last one stops */}
                  <g strokeWidth={1.4} strokeDasharray="5 4" stroke={S}>
                    <path d={`M${bars[1]} ${sy(final)}H${tx(T)}`} />
                  </g>
                  {tank && prompt && checked && start > 0.5 && T >= 1 && bar(tx(1), 0, start - 0.5, S, 0.35)}
                  {bar(bars[0], 0, start, S, 0.35)}
                  {bar(bars[1], start, final, AREA)}
                  {bar(bars[2], 0, final, S)}

                  {/* The trip as a ruler with a hinge at each turn. */}
                  {legs.map((leg, i) => {
                    const negative = leg.change < 0;
                    const x = legX(i, leg.x);
                    const y = sy(start + leg.y);
                    return (
                      <g key={leg.from}>
                        <g transform={`translate(${x} ${y}) rotate(${negative ? 180 - fold * 180 : 0})`}>
                          {strips
                            .filter((strip) => strip.from >= leg.from - 1e-9 && strip.to <= leg.to + 1e-9)
                            .map((strip) => {
                              const from = Math.abs(story.change(strip.from) - story.change(leg.from)) * px;
                              const length = Math.abs(strip.change) * px;
                              return (
                                <rect
                                  key={strip.from}
                                  x={-legW / 2}
                                  width={legW}
                                  y={-from - length}
                                  height={length}
                                  {...fill(AREA, negative && !turned)}
                                  fillOpacity={shade(strip)}
                                />
                              );
                            })}
                        </g>
                        {i > 0 && (
                          <g>
                            <path d={`M${legX(i - 1, leg.x)} ${y}H${x}`} stroke={AREA} strokeWidth={3} />
                            <circle cx={legX(i - 1, leg.x)} cy={y} r={3} fill={AREA} />
                            <circle cx={x} cy={y} r={3} fill={AREA} />
                          </g>
                        )}
                      </g>
                    );
                  })}
                  {tip && (
                    <path
                      d={`M${legX(legs.length - 1, tip.endX) - legW} ${sy(start + tip.endY)}h${legW * 2}`}
                      stroke={AREA}
                      strokeWidth={3}
                    />
                  )}
                </g>
              )}

              {!(waiting && tank) && (
                <circle cx={legX(0, 0)} cy={sy(start)} r={6} fill="var(--math-canvas-bg)" stroke={S} strokeWidth={3} />
              )}
              {!hidden && (
                <g fill={S} stroke="var(--math-handle-ring)" strokeWidth={2}>
                  <circle cx={bars[2]} cy={sy(final)} r={phone ? 6.5 : 8} />
                  <circle cx={tx(T)} cy={sy(final)} r={6} />
                </g>
              )}
              <circle cx={tx(T)} cy={vy(0)} r={7} fill={TIME} stroke="var(--math-handle-ring)" strokeWidth={2} />

              {mark !== null && (
                <path d={`M0 ${sy(mark)}H${width}`} stroke="var(--math-axis)" strokeWidth={2.4} strokeDasharray="8 5" />
              )}

              <g style={{ ...TEXT, ...HALO }} fill="var(--math-axis-label)">
                <g textAnchor="middle" dominantBaseline="central">
                  {buildTicks(S_RANGE[0], S_RANGE[1], 1).map((n) => (
                    <text key={`s${n}`} x={(roadW + gx) / 2} y={sy(n)}>{num(n, 0)}</text>
                  ))}
                  {buildTicks(V_RANGE[0], V_RANGE[1], 1).map((n) => (
                    <text key={`v${n}`} x={(roadW + gx) / 2} y={vy(n)}>{num(n, 0)}</text>
                  ))}
                  {buildTicks(0, end, 1).map((n) =>
                    Math.abs(tx(n) - timeLabelX) > 42 && <text key={`t${n}`} x={tx(n)} y={sBottom + GAP / 2}>{n}</text>,
                  )}
                  <text x={timeLabelX} y={sBottom + GAP / 2} fill={TIME}>T = {num(T)}</text>
                  {labels.map((piece) => {
                    const w = (piece.to - piece.from) * kx;
                    return w > 34 && (
                      <text key={piece.from} x={tx(piece.from) + w / 2} y={vy(0) + (piece.change < 0 && !turned ? -13 : 14)} fill={AREA}>
                        {signed(shownChange(story, piece.from, piece.to) * (piece.change < 0 && turned ? -1 : 1))}
                      </text>
                    );
                  })}
                </g>
                <text x={4} y={15}>{tank ? 'the tank' : 'the road'} ({unit})</text>
                <text x={gx} y={15} fill={S}>{tank ? 'level' : 'position'} s(t)</text>
                <text x={gx + 8} y={vTop + (id === 'turns' ? 8 : 18)} fill={V}>{tank ? 'flow' : 'velocity'} v(t)</text>
                {/* A swinging leg crosses this place. */}
                {!(waiting && tank) && !folding && (
                  <text x={bars[0] - (phone ? 5 : barW)} y={sy(start) - 6} textAnchor="end" fill={S} fontSize={phone ? 11 : 12}>start</text>
                )}
                {lacking && (
                  <g>
                    <text x={tx(T) + 10} y={sy(start) - 22}>empty</text>
                    <text x={tx(1) + 8} y={vy(-0.4)}>{num(0.5 - start, 1)} {unit} missing</text>
                  </g>
                )}
                {tank && prompt && checked && start > 0.5 && T >= 1 && (
                  <text x={tx(1)} y={sy(0) + 16} textAnchor="middle" fill={S}>{num(start - 0.5, 1)} {unit} unused</text>
                )}
                {mark !== null && (
                  // A low mark in the tank is labeled under the floor, where no level curve passes.
                  <text
                    x={tank && mark >= 0.5 ? gx + 6 : width - 6}
                    y={tank && mark < 0.5 ? sy(0) + 16 : sy(mark) - 7}
                    textAnchor={tank && mark >= 0.5 ? 'start' : 'end'}
                  >
                    your mark {num(mark, 1)}
                  </text>
                )}
                {rows.map(([name, value, color], i) => (
                  <g key={name} fill={color}>
                    <text x={4} y={vTop + 22 + i * 24 + (i === 3 ? 10 : 0)}>{name}</text>
                    <text x={roadW - 14} y={vTop + 22 + i * 24 + (i === 3 ? 10 : 0)} textAnchor="end">{value}</text>
                  </g>
                ))}
              </g>
              <path d={`M4 ${vTop + 53}H${roadW - 14}`} stroke="var(--math-axis)" />
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: V }} />
            <MathTex tex={story.rateTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: S }} />
            <MathTex tex={story.amountTex} />
          </span>
          <span>{!waiting && `Drag on the ${tank ? 'tank to change the starting level' : 'road to move the trip'}, or on a graph to move T. `}Stripes count as minus. The dashed line across a one-second strip is as far from zero as its step is long.</span>
        </div>

        <div className="viz-controls-row">
          {waiting ? (
            <label className="control-field">
              <div className="control-label-row">
                <span>Your mark</span>
                <span className="mono-val">{mark === null ? 'not placed' : num(mark, 1)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={markRange[0]}
                max={markRange[1]}
                step={0.1}
                // From the middle, one move reaches either end. A slider that is already at 0 cannot be set to 0.
                value={mark ?? (markRange[0] + markRange[1]) / 2}
                aria-valuetext={mark === null ? 'not placed' : num(mark, 1)}
                onChange={(e) => moveRoad(Number(e.target.value))}
              />
            </label>
          ) : (
            <label className="control-field">
              <div className="control-label-row">
                <span>Start s(0)</span>
                <span className="mono-val">{num(start, 1)} {unit}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={START_RANGE[0]}
                max={START_RANGE[1]}
                step={0.1}
                value={start}
                onChange={(e) => moveRoad(Number(e.target.value))}
              />
            </label>
          )}
          <label className="control-field">
            <div className="control-label-row">
              <span>Stop time T</span>
              <span className="mono-val">{num(T)} s</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={end}
              step={TIME_STEP}
              value={T}
              disabled={waiting}
              aria-valuetext={`${num(T)} seconds`}
              onChange={(e) => moveTime(Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Fold the backward part</span>
              <span className="mono-val">{Math.round(fold * 180)}°</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={fold}
              disabled={waiting}
              aria-valuetext={`${Math.round(fold * 180)} degrees`}
              onChange={(e) => {
                const value = Number(e.target.value);
                move(() => setFold(value));
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">A Rate Gives the Change, Not the Place</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>{tank ? 'Level' : 'End'}</span>
            <MathTex tex={String.raw`s(T) = s(0) + \int_0^T v\,dt`} />
          </div>
          <div className="readout-row">
            <span>{tank ? 'Total flow' : 'Distance'}</span>
            <MathTex tex={String.raw`\int_0^T |v|\,dt`} />
          </div>
        </div>

        <div className="insight-callout" aria-live={playing ? 'off' : 'polite'}>
          {message}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item ? 'is-active' : ''}`}
                onClick={() => open(item.story, item.start, item.T, item)}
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

export default NetChangeTheoremViz;
