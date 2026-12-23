import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import {
  FOOT_MAX,
  LADDER,
  TANK_DEPTH,
  TANK_RADIUS,
  depthOf,
  depthRate,
  marksUpTo,
  surfaceReading,
  topAt,
  topRate,
  volumeAt,
} from './math';

const CURVE = 'var(--math-curve)';
const RUN = 'var(--math-secant)';
const RISE = 'var(--math-area)';
const SLOPE = 'var(--math-tangent)';
const TIME = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const MUTED = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4 } as const;

type Scene = 'ladder' | 'tank';
type Target = 'corner' | 'foot' | 'top' | 'pull' | 'water' | 'time' | 'guess';

// Both scenes start at time 0: the ladder upright against the wall, the tank empty.
const SCENES = {
  ladder: { label: 'Sliding ladder', step: 0.5, end: FOOT_MAX, target: 4.5 },
  tank: { label: 'Filling tank', step: 1, end: TANK_DEPTH, target: depthOf(volumeAt(TANK_DEPTH) / 2) },
};
const FULL = volumeAt(TANK_DEPTH);
const PULL_STEP = 0.25;
const PULL_MAX = 2;

// The ladder's frame, in meters.
const LEFT = 1.25;
const ABOVE = 5.5;
const BELOW = 1.25;

/** Where the top would be if it kept the average speed of the first 2 m. */
const STEADY_TOP = LADDER - ((LADDER - topAt(2)) / 2) * SCENES.ladder.target;
/** The pose of prompt 2. */
const POSE = 3;
/** The squares are drawn for this many seconds. At top speed each lost strip still fits in the y-square. */
const STRIP_TIME = 0.2;
const SQUARE = 30;

const PROMPTS: Array<{ title: string; description: string; scene: Scene; at: number; guess?: number }> = [
  {
    title: '1. Steady foot, steady top?',
    description:
      'The foot has moved 2 m and the top has dropped 0.42 m. How high is the top when the foot reaches 4.5 m? Set the dashed line, then play.',
    scene: 'ladder',
    at: 2,
    guess: 3,
  },
  {
    title: '2. Pull twice as fast',
    description:
      'Does the arrow at C turn, or only grow? Decide, then drag the tip of the arrow on the floor from 1 to 2 m/s. After that, move C and compare.',
    scene: 'ladder',
    at: POSE,
  },
  {
    title: '3. Put in x = 3 first?',
    description:
      'The question says “find dy/dt when x = 3”. Someone writes 3² + y² = 25 and then takes the derivative. See the ladder that this describes.',
    scene: 'ladder',
    at: POSE,
  },
  {
    title: '4. Half the water',
    description: 'How deep is the water when the tank is half full? Set the dashed line, then play.',
    scene: 'tank',
    at: depthOf(2),
    guess: 3,
  },
];

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');

export function RelatedRatesViz() {
  const [scene, setScene] = useState<Scene>('ladder');
  const [x, setX] = useState(3);
  const [pull, setPull] = useState(1);
  const [depth, setDepth] = useState(depthOf(6));
  const [inflow, setInflow] = useState(2);
  const [guess, setGuess] = useState<number | null>(null);
  const [guessed, setGuessed] = useState(false);
  const [prompt, setPrompt] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(700);
  const lost = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ target: Target; dx: number; dy: number } | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const ladder = scene === 'ladder';
  const { step, end, target } = SCENES[scene];
  const place = ladder ? x : depth;
  const reached = place >= target - 1e-6;
  const guessing = guess !== null && !reached;
  const revealed = guess !== null && reached;
  const blocked = (ladder && pull === 0) || (guessing && !guessed);
  const timeAt = (at: number) => (ladder ? (at === 0 ? 0 : at / pull) : volumeAt(at) / inflow);
  const time = timeAt(place);
  const goToTime = (t: number) => (ladder ? setX(clamp(pull * t, 0, FOOT_MAX)) : setDepth(clamp(depthOf(inflow * t), 0, TANK_DEPTH)));

  useEffect(() => {
    if (!playing) return;
    const stop = guessing ? timeAt(target) : timeAt(end);
    let last = performance.now();
    let clock = time >= stop - 1e-6 ? 0 : time;
    let frame = requestAnimationFrame(function tick(now) {
      clock = Math.min(stop, clock + clamp((now - last) / 1000, 0, 0.05));
      last = now;
      goToTime(clock);
      if (clock < stop) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(frame);
    // The place and the guess are read once, when play starts.
  }, [playing, scene, pull, inflow]);

  const show = (next: Scene) => {
    setPlaying(false);
    setScene(next);
    setGuess(null);
    setGuessed(false);
    setPrompt(null);
    setPull(1);
    setInflow(2);
  };
  const start = (index: number) => {
    const { scene: next, at, guess: first } = PROMPTS[index];
    show(next);
    setPrompt(index);
    setGuess(first ?? null);
    if (next === 'ladder') setX(at);
    else setDepth(at);
    if (index === 2) setPull(0);
  };

  const phone = width < 480;
  const text = { fontSize: phone ? 11 : 12.5, fontFamily: 'var(--font-mono)', fontWeight: 600 };
  // The ladder's frame keeps room on the right for the name of the longest arrow's leg.
  const k = ladder ? (width - 46) / (LEFT + FOOT_MAX + PULL_MAX) : width / 8.05;
  const floor = ABOVE * k;
  const height = ladder ? floor + BELOW * k : floor + 42;
  const sy = (h: number) => floor - h * k;
  const sx = (m: number) => (LEFT + m) * k;

  // Tank: the cone, a ruler, and the depth graph share one vertical scale.
  const cx = TANK_RADIUS * k + 8;
  const axisX = cx + TANK_RADIUS * k + (phone ? 42 : 62);
  const graphEnd = width - 24;
  const perSecond = (graphEnd - axisX) / (FULL / 2 + 0.3);
  const tx = (t: number) => axisX + t * perSecond;
  const wall = (h: number) => (TANK_RADIUS / TANK_DEPTH) * h * k;
  // Round levels, seen from a little above. The middle of each one is at its true height.
  const TILT = 0.15;
  const front = (h: number, r = wall(h)) => `A${r} ${r * TILT} 0 0 0 ${cx + r} ${sy(h)}`;
  const slice = (from: number, to: number) =>
    `M${cx - wall(from)} ${sy(from)}${front(from)}L${cx + wall(to)} ${sy(to)}A${wall(to)} ${wall(to) * TILT} 0 0 1 ${cx - wall(to)} ${sy(to)}Z`;

  const y = topAt(x);
  const vy = pull === 0 ? 0 : topRate(x, pull);
  const vh = depthRate(depth, inflow);
  const reading = surfaceReading(depth, inflow);
  const marks = marksUpTo(time, step, (t) => (ladder ? topAt(pull * t) : depthOf(inflow * t)));

  const guessX = width - (ladder ? 18 : 42);
  const spots: Record<Target, [number, number]> = {
    corner: [sx(x), sy(y)],
    foot: [sx(x), floor],
    top: [sx(0), sy(y)],
    pull: [sx(x + pull), floor],
    water: [cx, sy(depth)],
    time: [tx(time), sy(depth)],
    guess: [guessX, sy(guess ?? 0)],
  };

  const pointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  };
  const onDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const name = (event.target as Element).getAttribute('data-drag') as Target | null;
    if (!name) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPlaying(false);
    if (name === 'guess') setGuessed(true);
    const [px, py] = pointer(event);
    drag.current = { target: name, dx: spots[name][0] - px, dy: spots[name][1] - py };
  };
  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const [px, py] = pointer(event);
    const mx = (px + drag.current.dx) / k - LEFT;
    const my = (floor - py - drag.current.dy) / k;
    const foot = (value: number) => setX(clamp(value, 0, FOOT_MAX));
    switch (drag.current.target) {
      case 'corner':
        return foot(LADDER * Math.cos(Math.atan2(Math.max(0, my), Math.max(0, mx))));
      case 'foot':
        return foot(mx);
      case 'top':
        return foot(topAt(clamp(my, 0, LADDER)));
      case 'pull':
        return setPull(clamp(Math.round((mx - x) / PULL_STEP) * PULL_STEP, 0, PULL_MAX));
      case 'water':
        return setDepth(clamp(my, 0, TANK_DEPTH));
      case 'time':
        return goToTime((px + drag.current.dx - axisX) / perSecond);
      case 'guess':
        return setGuess(clamp(Math.round(my * 20) / 20, 0, 5));
    }
  };
  const endDrag = () => {
    drag.current = null;
  };

  const line = (x1: number, y1: number, x2: number, y2: number, color: string, w = 1.4, dash?: string) => (
    <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={color} strokeWidth={w} strokeDasharray={dash} />
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number, color: string, w = 4) => {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 1) return null;
    const head = Math.min(11, length);
    const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
    const [bx, by] = [x2 - ux * head, y2 - uy * head];
    return (
      <g>
        {line(x1, y1, bx, by, color, w)}
        <path d={`M${x2} ${y2}L${bx - uy * head * 0.55} ${by + ux * head * 0.55}L${bx + uy * head * 0.55} ${by - ux * head * 0.55}Z`} fill={color} />
      </g>
    );
  };
  const handle = (name: Target, color: string, label: string, cursor: string, r = 8) => (
    <g>
      <circle cx={spots[name][0]} cy={spots[name][1]} r={r} fill={color} stroke="var(--math-handle-ring)" strokeWidth={2.5} pointerEvents="none" />
      <circle data-drag={name} cx={spots[name][0]} cy={spots[name][1]} r={phone ? 20 : 18} fill="transparent" style={{ cursor, touchAction: 'none' }}>
        <title>{label}</title>
      </circle>
    </g>
  );
  /** The unequal steps, written beside the wall or the depth ruler. */
  const stepSizes = (rulerX: number) =>
    marks.slice(1).map((h, i) => {
      const from = marks[i];
      return (
        Math.abs(h - from) * k > 14 && (
          <text key={i} x={rulerX - 9} y={sy((h + from) / 2)} dominantBaseline="central" textAnchor="end" fill={RISE}>
            {num(Math.abs(h - from))}
          </text>
        )
      );
    });

  // Drawn before the labels, so their halos cut it.
  const guessDash = guess !== null && line(ladder ? sx(0) : cx - TANK_RADIUS * k, sy(guess), guessX, sy(guess), GUESS, 2, '7 5');
  const guessLine = guess !== null && (
    <g>
      <text x={guessX - (guessing ? 16 : 0)} y={sy(guess) - 8} textAnchor="end" fill={GUESS} {...HALO} style={text}>
        guess{phone && revealed && !ladder ? '' : ` ${num(guess)}`}
      </text>
      {guessing && handle('guess', GUESS, 'Your guess', 'ns-resize')}
    </g>
  );

  const ladderScene = () => {
    const [ex, ey] = [sx(x + pull), sy(y + vy)];
    // A long arrow is cut at the frame. Its head stays on the same line, so the direction can still be read.
    const cut = Math.min(1, (height - 6 - sy(y)) / Math.max(1, ey - sy(y)));
    const [cx2, cy2] = [sx(x + pull * cut), sy(y + vy * cut)];
    const turned = prompt === 1 && pull > 0 && Math.abs(x - POSE) > 0.03;
    const ghostY = sy(y + topRate(POSE, pull));
    return (
      <>
        <rect width={sx(0)} height={floor} fill="var(--bg-subtle)" />
        <rect y={floor} width={width} height={height - floor} fill="var(--bg-subtle)" />
        <path d={`M${sx(0)} 0V${floor}H${width}`} stroke="var(--math-axis)" strokeWidth={2} />
        {/* Where C can go. */}
        <path d={`M${sx(0)} ${sy(LADDER)}A${LADDER * k} ${LADDER * k} 0 0 1 ${sx(LADDER)} ${floor}`} stroke={CURVE} strokeWidth={1.6} strokeDasharray="2 5" />

        {/* The past, every half second. */}
        {marks.map((h, i) => {
          const at = pull * i * step;
          return (
            <g key={i}>
              <path d={`M${sx(0)} ${sy(h)}L${sx(at)} ${floor}`} stroke={CURVE} strokeWidth={1.5} opacity={0.18} />
              {line(sx(0) - 6, sy(h), sx(0) + 6, sy(h), RISE, 2)}
              {line(sx(at), floor - 6, sx(at), floor + 6, RUN, 2)}
            </g>
          );
        })}

        {/* Two triangles of one shape: the arrow's is the radius's, turned a quarter turn. */}
        <g fill={SLOPE} opacity={0.13}>
          <path d={`M${sx(0)} ${floor}H${sx(x)}V${sy(y)}Z`} />
          <path d={`M${sx(x)} ${sy(y)}H${ex}V${ey}Z`} />
        </g>
        {line(sx(0), floor, sx(x), sy(y), CURVE, 1.6, '7 5')}
        {line(sx(0), sy(y), sx(x), sy(y), RUN, 1.6, '4 4')}
        {line(sx(x), sy(y), sx(x), floor, RISE, 1.6, '4 4')}
        {pull > 0 && (
          <>
            {line(ex, sy(y), ex, floor, RUN, 1.2, '2 5')}
            {line(sx(0), ey, ex, ey, RISE, 1.2, '2 5')}
          </>
        )}
        <path d={`M${sx(0)} ${sy(y)}L${sx(x)} ${floor}`} stroke={CURVE} strokeWidth={phone ? 5 : 7} strokeLinecap="round" />

        {line(sx(x), sy(y), ex, sy(y), RUN, 4)}
        {line(ex, sy(y), ex, ey, RISE, 4)}
        {turned && <g opacity={0.6}>{line(sx(x), sy(y), ex, ghostY, SLOPE, 2.5, '6 4')}</g>}
        {arrow(sx(x), sy(y), cx2, cy2, SLOPE, 3)}
        {arrow(sx(x), floor, ex, floor, RUN)}
        {arrow(sx(0), sy(y), sx(0), cy2, RISE)}
        {revealed && (
          <>
            {line(sx(0) - 10, sy(STEADY_TOP), sx(1.3), sy(STEADY_TOP), GUESS, 2.5, '4 3')}
            <text x={sx(0) + 12} y={sy(STEADY_TOP) - 7} fill={GUESS} {...HALO} style={text}>
              if the top were steady{phone ? '' : `: ${num(STEADY_TOP)}`}
            </text>
          </>
        )}

        {guessDash}
        {guess !== null && line(sx(target), floor - 14, sx(target), floor + 14, GUESS, 2, '4 3')}
        <g style={text} {...HALO} stroke="var(--bg-subtle)">
          {stepSizes(sx(0))}
          <text x={x < 0.5 ? sx(x) + 14 : sx(Math.max(x / 2, 0.9))} y={floor + 21} textAnchor={x < 0.5 ? 'end' : 'middle'} fill={RUN}>
            x = {num(x)}
          </text>
          <text x={ey > floor ? sx(x + (y * y) / x) - 8 : sx(x + pull / 2)} y={floor + (phone ? 38 : 40)} textAnchor={ey > floor ? 'end' : 'middle'} fill={RUN}>
            {num(pull)} m/s
          </text>
          <text x={sx(0) - 9} y={clamp(sy(y + vy / 2), sy(y) + 14, height - 24)} textAnchor="end" fill={RISE}>
            {num(vy)}
            <tspan x={sx(0) - 9} dy={14}>m/s</tspan>
          </text>
          {ey > height && (
            <text x={sx(0) + 9} y={height - 8} fill={RISE}>
              ↓ goes on
            </text>
          )}
        </g>
        <g style={text} {...HALO}>
          <text x={sx(x) + (x < 3.5 ? 7 : -7)} y={sy(y / 2)} textAnchor={x < 3.5 ? 'start' : 'end'} fill={RISE} dominantBaseline="central">
            y = {num(y)}
          </text>
          {/* The ladder and the radius are the two diagonals of one rectangle. */}
          {x * k > 140 && y > 2.2 && (
            <g fill={CURVE}>
              <text x={sx(x * 0.25) + 9} y={sy(y * 0.75)}>5 m</text>
              <text x={sx(x * 0.78) - 9} y={sy(y * 0.78)} textAnchor="end">5 m</text>
            </g>
          )}
          {pull >= 0.5 && (
            <text x={(sx(x) + ex) / 2 + 4} y={sy(y) - 8} textAnchor="middle" fill={RUN}>
              dx/dt
            </text>
          )}
          {-vy * k > 14 && (
            <text x={ex + 8} y={sy(Math.max(y + vy / 2, y - 1))} fill={RISE} dominantBaseline="central">
              dy/dt
            </text>
          )}
          {turned && (
            <text x={ex - 7} y={x > POSE ? sy(y) + 16 : ghostY + 16} textAnchor="end" fill={SLOPE}>
              at x = 3
            </text>
          )}
          <text x={sx(x) - 12} y={Math.max(12, sy(y) - 12)} textAnchor="middle" fill={CURVE}>
            C
          </text>
        </g>
        {guessLine}
        {pull > 0 && handle('pull', RUN, 'Foot speed: drag the arrow tip', 'ew-resize', 5)}
        {handle('top', RISE, 'Top of the ladder', 'ns-resize')}
        {handle('foot', RUN, 'Foot of the ladder', 'ew-resize')}
        {handle('corner', CURVE, 'C, the fourth corner', 'grab')}
      </>
    );
  };

  const tankScene = () => {
    const levels = [...marks];
    if (depth - levels[levels.length - 1] > 1e-6) levels.push(depth);
    const thick = Math.min(vh, 1000); // Unlimited at the tip, and far outside the frame either way.
    const full = timeAt(TANK_DEPTH);
    const half = SCENES.tank.target;
    // One-second bands from the half mark to the rim, to count against those below it.
    const upper = [...marksUpTo(full / 2, step, (t) => depthOf(FULL / 2 + inflow * t)), TANK_DEPTH];
    const curve = (from: number, to: number) =>
      `M${Array.from({ length: 81 }, (_, i) => from + ((to - from) * i) / 80).map((h) => `${tx(timeAt(h))} ${sy(h)}`).join('L')}`;
    const disc = (h: number, props: React.SVGProps<SVGEllipseElement>) => <ellipse cx={cx} cy={sy(h)} rx={wall(h)} ry={wall(h) * TILT} {...props} />;
    const areaY = sy(clamp(depth, 0.4, 1.55));
    return (
      <>
        <path d={[1, 2, 3, 4, 5].map((h) => `M${axisX} ${sy(h)}H${graphEnd}`).join('')} stroke="var(--math-grid-major)" />
        {disc(TANK_DEPTH, { stroke: 'var(--math-axis)', strokeWidth: 2 })}
        {/* One slice for each second. Every slice holds the same water. */}
        {levels.slice(1).map((h, i) => (
          <path key={i} d={slice(levels[i], h)} fill={RISE} opacity={i % 2 ? 0.5 : 0.28} />
        ))}
        {!revealed && <rect x={cx - inflow} width={inflow * 2} y={0} height={Math.max(0, sy(depth + thick))} fill={RISE} opacity={0.4} />}
        {marks.slice(1).map((h, i) => (
          <g key={i}>
            {line(cx + wall(h), sy(h), tx((i + 1) * step), sy(h), RISE, 1, '2 4')}
            {line(tx((i + 1) * step), sy(h), tx((i + 1) * step), floor, TIME, 1, '2 4')}
            {line(axisX - 6, sy(h), axisX + 6, sy(h), RISE, 2)}
          </g>
        ))}
        <path d={`M${cx - wall(5)} ${sy(5)}L${cx} ${floor}L${cx + wall(5)} ${sy(5)}`} stroke="var(--math-axis)" strokeWidth={3} strokeLinejoin="round" />

        {disc(depth, { fill: RUN, fillOpacity: 0.3, stroke: RUN, strokeWidth: 2.5 })}
        {line(cx, sy(depth), cx + wall(depth), sy(depth), RUN, 2)}
        {revealed ? (
          <>
            {upper.slice(1).map((h, i) => (
              <path key={i} d={slice(upper[i], h)} fill={RISE} fillOpacity={i % 2 ? 0.18 : 0.05} stroke={RISE} strokeWidth={1} />
            ))}
            {disc(half, { stroke: RISE, strokeWidth: 2.5 })}
            <path d={curve(half, TANK_DEPTH)} stroke={CURVE} strokeWidth={2} strokeDasharray="5 4" />
            {line(cx + wall(half), sy(half), tx(full / 2), sy(half), RISE, 1.6)}
            {line(tx(full / 2), sy(half), tx(full / 2), floor, TIME, 1.6)}
            {line(tx(full), sy(TANK_DEPTH), tx(full), floor, TIME, 1.6)}
          </>
        ) : (
          <>
            {/* One second of water with straight walls, standing on the surface: its thickness is dh/dt. */}
            <path
              d={`M${cx - wall(depth)} ${sy(depth + thick)}V${sy(depth)}${front(depth)}V${sy(depth + thick)}`}
              fill={SLOPE}
              fillOpacity={0.13}
              stroke={SLOPE}
              strokeWidth={1.6}
              strokeDasharray="5 4"
            />
            <ellipse cx={cx} cy={sy(depth + thick)} rx={wall(depth)} ry={wall(depth) * TILT} fill={SLOPE} fillOpacity={0.13} stroke={SLOPE} strokeWidth={1.6} strokeDasharray="5 4" />
            {line(cx + wall(depth), sy(depth + thick), tx(time + 1), sy(depth + thick), SLOPE, 1.2, '2 5')}
            {arrow(cx, sy(depth), cx, sy(depth + thick), RISE)}
          </>
        )}

        <path d={`M${axisX} ${sy(5.2)}V${floor}H${graphEnd}`} stroke="var(--math-axis)" strokeWidth={1.6} />
        <path d={curve(0, depth)} stroke={CURVE} strokeWidth="var(--math-curve-width)" />
        {line(cx + wall(depth), sy(depth), tx(time), sy(depth), RISE, 1.6, '4 4')}
        {line(tx(time), sy(depth), tx(time), floor, TIME, 1.6)}
        {!revealed && (
          <>
            {line(tx(time), sy(depth), tx(time + 1), sy(depth), TIME, 3)}
            {line(tx(time + 1), sy(depth), tx(time + 1), sy(depth + thick), RISE, 3)}
            {line(tx(time), sy(depth), tx(time + 1), sy(depth + thick), SLOPE, 2.6)}
          </>
        )}
        {Array.from({ length: 11 }, (_, i) => (
          <g key={i}>{line(tx(i), floor, tx(i), floor + 5, TIME, 2)}</g>
        ))}

        {guessDash}
        <g style={text} {...HALO}>
          {stepSizes(axisX)}
          {[0, 2, 4, 6, 8, 10].map((t) => (
            <text key={t} x={tx(t)} y={floor + 18} textAnchor="middle" fill={MUTED}>
              {t}
            </text>
          ))}
          {[0, 1, 2, 3, 4, 5].map((h) => (
            <text key={h} x={width - 6} y={sy(h)} textAnchor="end" dominantBaseline="central" fill={MUTED}>
              {h}
            </text>
          ))}
          <text x={axisX + 10} y={sy(TANK_DEPTH) + 15} fill={MUTED}>
            full
          </text>
          <text x={graphEnd} y={floor + 34} textAnchor="end" fill={TIME}>
            t = {num(time)} s
          </text>
          <text x={axisX + 8} y={13} fill={CURVE}>
            depth h (m)
          </text>
          {depth > 0 && (
            <g fill={RUN}>
              {depth > 2.2 && line(14, areaY - 14, cx - wall(depth) + 2, sy(depth) + 3, RUN, 1.2, '2 3')}
              <text x={8} y={areaY}>
                πr² =
                <tspan x={8} dy={14}>
                  {reading.area} m²
                </tspan>
              </text>
              {wall(depth) > 34 && (
                <text x={cx + (wall(depth) + 8) / 2} y={sy(depth) - 4} textAnchor="middle">
                  r
                </text>
              )}
            </g>
          )}
          {revealed && (
            <g fill={TIME} textAnchor="middle">
              <text x={tx(full / 4)} y={floor - 8}>{num(full / 2, 1)} s</text>
              <text x={tx((full * 3) / 4)} y={floor - 8}>{num(full / 2, 1)} s</text>
            </g>
          )}
          {!revealed && depth + thick > ABOVE && (
            <text x={cx + 12} y={16} fill={RISE}>
              ↑ goes on
            </text>
          )}
          <text x={8} y={floor + 18} fill={RISE}>
            h = {num(depth)} m
          </text>
          <text x={8} y={floor + 34} fill={RISE}>
            {depth > 0 && `dh/dt = ${reading.rate} m/s`}
          </text>
        </g>
        <rect data-drag="time" x={axisX + 8} width={Math.max(0, width - axisX - 8)} y={0} height={height} fill="transparent" style={{ cursor: 'ew-resize' }} />
        {guessLine}
        <circle cx={tx(time)} cy={sy(depth)} r={phone ? 5 : 7} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2.5} pointerEvents="none" />
        <rect data-drag="water" x={cx - TANK_RADIUS * k} width={TANK_RADIUS * 2 * k} y={sy(depth) - 22} height={44} fill="transparent" style={{ cursor: 'ns-resize', touchAction: 'none' }} />
        <circle cx={cx} cy={sy(depth)} r={8} fill={RISE} stroke="var(--math-handle-ring)" strokeWidth={2.5} pointerEvents="none" />
      </>
    );
  };

  const answer = ladder ? topAt(target) : target;
  const verdict = !guessed
    ? ''
    : guess !== null && Math.abs(guess - answer) < 0.15
      ? `Your guess, ${num(guess)} m, is close.`
      : `Your guess was ${num(guess ?? 0)} m.`;
  const ladderMessage = () => {
    if (guessing && pull > 0)
      return `The marks on the floor are 0.5 s apart, and so are the marks on the wall. ${guessed ? 'Press Play to test your guess.' : 'Drag the dashed line to your guess. Then you can press Play.'}`;
    if (revealed)
      return `The top is at ${num(answer)} m when the foot is at 4.5 m. ${verdict} A steady top would still be at ${num(STEADY_TOP)} m. The steps on the floor are equal. The steps on the wall grow, because the circle gets steeper as C moves down it.`;
    if (pull === 0)
      return `The foot does not move, so y stays ${num(y)} and dy/dt is 0. A fixed x describes a ladder that is standing still. Let x and y move first, take the derivative, and then put in the numbers.`;
    if (prompt === 1) {
      const slope = (at: number) => num(topRate(at, 1));
      if (Math.abs(x - POSE) > 0.03)
        return `The arrow turned. At x = 3 its slope was ${slope(POSE)}, the faint dashed line. Here it is ${slope(x)}. The pose sets the direction. The pull sets only the length.`;
      if (pull === 1) return `The arrow at C falls ${num(-topRate(POSE, 1))} m for each meter that it goes across. Will a faster pull change that?`;
      return `Both speeds are ${pull} times as large, so the arrow at C is ${pull} times as long, but it did not turn. Its slope is still ${slope(POSE)}. Now move C.`;
    }
    if (x === 0) return 'The circle is level at its top. For this instant C moves only sideways, so the top of the ladder has no speed.';
    if (x >= FOOT_MAX)
      return `The foot has 0.2 m left and the top still has ${num(y)} m to fall. As y goes to 0, the slope −x/y has no limit, so the model asks for an unlimited speed. A real ladder would leave the wall first.`;
    const slope =
      Math.abs(x - y) < 0.05
        ? 'Here the circle falls at 45°, so both ends have the same speed. Above this place the circle is flatter and the top is slower. Below it, the top is faster.'
        : `Here the top is ${x < y ? 'slower' : 'faster'} than the foot. Drag C to the place where the two speeds are equal.`;
    return `C has the foot’s x and the top’s y, so it carries both speeds at once. It stays 5 m from the corner of the wall, so it can only move along the circle. ${slope}`;
  };
  const tankMessage = () => {
    if (guessing) return `Each full band is one second of water. ${guessed ? 'Press Play to test your guess.' : 'Drag the dashed line to your guess. Then you can press Play.'}`;
    if (revealed) {
      const seconds = num(timeAt(TANK_DEPTH) / 2, 1);
      return `Half the water is ${num(answer)} m deep, out of 5 m. ${verdict} It took ${seconds} s to reach this mark, and the outlined bands above it take ${seconds} s more. The top ${num(TANK_DEPTH - answer)} m holds as much as everything below it, because the tank is wide there.`;
    }
    if (depth < 0.05) return 'At the tip the surface has no area, so any water at all raises it. The model asks for an unlimited speed, as the ladder does at the floor.';
    if (depth >= TANK_DEPTH) return `The tank is full. Just before this, the depth rose only ${reading.rate} m each second.`;
    return `One second adds ${num(inflow, 1)} m³. The dashed cylinder holds that much. It stands on the surface, a disc of ${reading.area} m², so its height is ${num(inflow, 1)} ÷ ${reading.area} = ${reading.rate} m. That is dh/dt. The real layer is thinner, because the tank gets wider.`;
  };

  const rows = ladder
    ? [
        pull === 0 ? ['x held still', `${Number(x.toFixed(2))}^2 + y^2 = 25 \\;\\Rightarrow\\; \\tfrac{dy}{dt} = 0`] : ['In this pose', `\\tfrac{dy}{dt} = -\\tfrac{${num(x)}}{${num(y)}}\\,(${num(pull)}) = ${num(vy)}`],
      ]
    : [
        ['Always true', 'V = \\tfrac13 \\pi r^2 h,\\quad r = \\tfrac25 h'],
        ['So r grows with h', 'V = \\tfrac{4}{75} \\pi h^3'],
        ['While it fills', '\\tfrac{dV}{dt} = \\tfrac{4}{25} \\pi h^2\\,\\tfrac{dh}{dt} = \\pi r^2\\,\\tfrac{dh}{dt}'],
        ...(depth > 0 ? [['At this depth', `${num(inflow, 1)} = ${reading.area} \\cdot ${reading.rate}`]] : []),
      ];

  const slider = (label: string, value: number, unit: string, min: number, max: number, by: number, set: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">
          {num(value)} {unit}
        </span>
      </div>
      <input
        className="range-slider"
        type="range"
        min={min}
        max={max}
        step={by}
        value={value}
        aria-valuetext={`${num(value)} ${unit}`}
        onChange={(event) => {
          setPlaying(false);
          set(Number(event.target.value));
        }}
      />
    </label>
  );

  /** One square of the area trade: x² gains two strips and y² loses two. */
  const square = (name: string, side: number, change: number, color: string) => {
    const [a, d] = [side * SQUARE, change * STRIP_TIME * SQUARE];
    const [top, wide] = [SQUARE * 5.3, SQUARE * 5.7];
    const strip = (turn: number) => (d < 0 ? `url(#${lost}${turn})` : color);
    const thick = Math.abs(d);
    const left = (wide - a) / 2;
    const inside = Math.min(a, a + d);
    const fits = inside > (phone ? 70 : 60);
    return (
      <svg viewBox={`0 0 ${wide} ${top + 2}`} width="100%" style={{ display: 'block', maxWidth: 190, margin: '0 auto' }} fill="none" role="img" aria-label={`A square of side ${name} = ${num(side)}, area ${num(side * side)}`}>
        {d < 0 && (
          <defs>
            {/* The two lost strips lean opposite ways, so the corner that both take is crossed. */}
            {[45, -45].map((turn) => (
              <pattern key={turn} id={`${lost}${turn}`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform={`rotate(${turn})`}>
                <path d="M2.5 0V5" stroke={RISE} strokeWidth={1.6} />
              </pattern>
            ))}
          </defs>
        )}
        <rect x={left} y={top - a} width={a} height={a} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.6} />
        <rect x={left + inside} y={top - a} width={thick} height={a} fill={strip(45)} fillOpacity={0.75} />
        <rect x={left} y={top - inside - thick} width={a} height={thick} fill={strip(-45)} fillOpacity={0.75} />
        {d > 0 && <rect x={left + a} y={top - a - d} width={d} height={d} stroke={color} strokeWidth={1.2} strokeDasharray="2 2" />}
        <text x={fits ? left + inside / 2 : wide / 2} y={fits ? top - inside / 2 : top - Math.max(a, a + d) - 10} dominantBaseline="central" textAnchor="middle" fill={color} style={{ ...text, fontSize: phone ? 15 : 12.5 }}>
          {num(side * side)} m²
        </text>
      </svg>
    );
  };
  const trade = (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr auto', alignItems: 'end', justifyItems: 'center', gap: '0.4rem 0.3rem' }}>
      <div style={{ width: '100%' }}>{square('x', x, pull, RUN)}</div>
      <span />
      <div style={{ width: '100%' }}>{square('y', y, vy, RISE)}</div>
      <span />
      {[
        ['x^2', '+', 'y^2', '= 25'],
        ['2x\\,\\tfrac{dx}{dt}', '+', '2y\\,\\tfrac{dy}{dt}', '= 0'],
      ].flat().map((tex, i) => (
        <MathTex key={i} tex={tex} />
      ))}
      <strong className="mono-val" style={{ color: RUN }}>+{num(2 * x * pull)}</strong>
      <span />
      <strong className="mono-val" style={{ color: RISE }}>{num(2 * y * vy)}</strong>
      <span>m²/s</span>
    </div>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Scene">
            {(Object.keys(SCENES) as Scene[]).map((key) => (
              <button key={key} type="button" className={`btn btn-sm ${scene === key ? 'is-selected' : ''}`} aria-pressed={scene === key} onClick={() => show(key)}>
                {SCENES[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" disabled={blocked} style={{ opacity: blocked ? 0.5 : 1 }} onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: 'auto', height, touchAction: 'pan-y' }}
            fill="none"
            role="img"
            aria-label={
              ladder
                ? `A 5 meter ladder against a wall. Its foot is at ${num(x)} and moves at ${num(pull)} meters per second. Its top is at ${num(y)} and moves at ${num(vy)}. The point C = (x, y) moves along a circle of radius 5.`
                : `A conical tank beside its graph of depth against time. The depth is ${num(depth)} meters after ${num(time)} seconds.`
            }
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {ladder ? ladderScene() : tankScene()}
          </svg>
        </div>

        <div className="viz-legend">
          {(ladder
            ? [
                [RUN, 'foot: x and dx/dt'],
                [RISE, 'top: y and dy/dt'],
                [SLOPE, 'C’s motion: both speeds'],
              ]
            : [
                [RISE, 'water and its depth'],
                [RUN, 'surface'],
                [SLOPE, 'one second at this rate'],
              ]
          ).map(([color, name]) => (
            <span key={name} className="legend-item">
              <span className="legend-swatch" style={{ background: color }} />
              {name}
            </span>
          ))}
          <span>{ladder ? 'Marks are 0.5 s apart. An arrow shows one second at this speed.' : 'Each full band is one second of water.'}</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: phone ? '1fr' : `repeat(${guessing ? 3 : 2}, minmax(0, 1fr))` }}>
          {ladder ? (
            <>
              {slider('Foot x', x, 'm', 0, FOOT_MAX, 0.05, setX)}
              {slider('Foot speed dx/dt', pull, 'm/s', 0, PULL_MAX, PULL_STEP, setPull)}
            </>
          ) : (
            <>
              {slider('Depth h', depth, 'm', 0, TANK_DEPTH, 0.05, setDepth)}
              {slider('Water in, dV/dt', inflow, 'm³/s', 2, 4, 0.5, setInflow)}
            </>
          )}
          {guessing && slider('Your guess', guess, 'm', 0, 5, 0.05, (value) => {
            setGuess(value);
            setGuessed(true);
          })}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">{ladder ? 'Two speeds, one motion' : 'Equal water, unequal layers'}</h2>
        </div>
        <div className="insight-callout" aria-live={playing ? 'off' : 'polite'}>
          {ladder ? ladderMessage() : tankMessage()}
        </div>
        {ladder && x > 0 && pull > 0 && guess === null && (
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            The two shaded triangles have one shape. Turn the large one a quarter turn: its legs x and y trade places, and the slope is −x/y.
          </p>
        )}
        <div className="math-readout-box">
          {ladder && trade}
          {ladder && (
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              {pull === 0
                ? 'Nothing moves, so neither square changes.'
                : x === 0
                  ? 'At x = 0 the x-square has no sides, so its strips have no area. Only the dashed corner starts to grow, and the rate leaves it out.'
                  : `By Pythagoras the two areas always total 25. The x-square gains two strips, each x long. The y-square loses two, each y long (hatched). The picture shows ${STRIP_TIME} s, and the numbers are per second. The x-square also gains the dashed corner, which is left out. The lost strips overlap in the crossed corner, which is counted twice. Both corners fade faster than the strips as the time gets shorter.`}
            </p>
          )}
          {rows.map(([name, tex]) => (
            <div key={name} className="readout-row" style={{ flexWrap: 'wrap' }}>
              <span>{name}</span>
              <MathTex tex={tex.replace(/−/g, '-')} />
            </div>
          ))}
        </div>
        <div className="prompt-list">
          {PROMPTS.map((item, i) => (
            <button key={item.title} type="button" className={`prompt-card ${prompt === i ? 'is-active' : ''}`} onClick={() => start(i)}>
              <span className="prompt-title">{item.title}</span>
              <span className="prompt-desc">{item.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default RelatedRatesViz;
