import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { levelOfWall, nextLevel, SCENES, strips, wallPower, type Mode, type Strip } from './math';

const CURVE = 'var(--math-curve)';
const AREA = 'var(--math-area)';
const WALL = 'var(--math-secant)';
const SLOPE = 'var(--math-tangent)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 6, strokeLinejoin: 'round' } as const;

const TOP = 28;
// Holds the walls, the factors between them and the title of the lower graph.
const GAP = 88;
const BOTTOM = 22;
/** The strip that is outlined in every tile. */
const MARKED = 1;
const TILE_MS = 1500;
const TURN_MS = 900;

interface View {
  mode: Mode;
  /** Area from 1 to the wall, in tiles. */
  n: number;
  /** The level farthest from 0 so far. The lower curve is drawn up to here. */
  far: number;
  guess: number;
  /** 0: the wall runs across the lower graph. 1: the graph is flipped, so the area runs across and the wall runs up. */
  turn?: number;
}

const PROMPTS: Array<{ tab: string; title: string; description: string; view: View }> = [
  {
    tab: 'Area 1, 2',
    title: 'Pour twice as much area',
    description: 'The first tile, with area 1, puts the wall at 2.718. Where will a second tile of area 1 put it? Drag the ? to your guess. Then pour the tile.',
    view: { mode: 'one', n: 1, far: 1, guess: 3.5 },
  },
  {
    tab: 'Left of 1',
    title: 'Will the wall reach 0?',
    description: 'Area 1 to the left of 1 took the wall from 1 to 0.368. Where will a second tile put it? Set the ? first.',
    view: { mode: 'left', n: -1, far: -1, guess: 0.25 },
  },
  {
    tab: 'A little more',
    title: 'How far does 0.1 more area move the wall?',
    description: 'With the wall at 2, the next 0.1 moves it about 0.2. Will it move more, less or the same with the wall at 4? Decide, and then drag the wall to 4. After that, turn the lower graph.',
    view: { mode: 'little', n: Math.LN2, far: Math.LN2, guess: 0 },
  },
  {
    tab: 'Tiles [1, 2]',
    title: 'What does half a tile do?',
    description: 'Now a tile is the region from 1 to 2. Two tiles put the wall at 4, and three put it at 8. Where is it after 2½ tiles? Set the ?, and then pour half a tile.',
    view: { mode: 'two', n: 2, far: 2, guess: 4.7 },
  },
];

const minus = (text: string) => text.replace('-', '−');
const num = (value: number, digits = 2) => minus(formatNum(value, digits));
/** Numbers without needless zeros. e and numbers below 1 get a third digit. */
const short = (value: number) => minus(`${Number(value.toFixed(Math.abs(value) < 1 || Math.abs(value - Math.E) < 1e-9 ? 3 : 2))}`);
/** The level with enough digits to give the shown wall. */
const levelText = (n: number) => minus(wallPower(1, n).power);
const isWhole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;
const isAnswered = ({ mode, far }: View) => Math.abs(far) >= Math.abs(SCENES[mode].target) - (mode === 'little' ? 0.02 : 1e-6);
const isHit = ({ mode, guess }: View) => Math.abs(guess - SCENES[mode].base ** SCENES[mode].target) < SCENES[mode].x * 0.018;

function heading(view: View): string {
  const { mode } = view;
  if (!isAnswered(view)) return mode === 'little' ? 'How Far Does the Next 0.1 Move the Wall?' : 'You Choose the Area. Where Is the Wall?';
  if (mode === 'little') return view.turn ? 'The Slope of eᴬ Is Its Height' : "The Wall's Speed Is Its Distance from 0";
  if (mode === 'left') return 'Each Tile Divides the Wall by e';
  return mode === 'two' ? '2ⁿ Is the Wall After n Tiles' : 'Adding Area Multiplies the Wall';
}

function explain(view: View): ReactNode {
  const { mode, n, guess } = view;
  const { base, target, usual = 0 } = SCENES[mode];
  const x = base ** n;
  if (mode === 'little') {
    const next = num(x * (Math.exp(0.1) - 1), 3);
    if (!isAnswered(view)) return `The strip marked +0.1 is the next 0.1 of area. With the wall at ${short(x)} the strip is about ${num(x / 10)} wide. What happens to that width when the wall is at 4 and the curve is only 1/4 high?`;
    if (view.turn) return <>Area now runs across and the wall runs up, so the same curve is the graph of e<sup>A</sup>. It starts at height 1. The triangle has run 1 and rise {short(x)}, so the slope is {short(x)}. That is also the height of the point. Drag the point and compare them again. The slope always equals the height, so e<sup>A</sup> is its own derivative.</>;
    return (
      <>
        At {short(x)} the curve is 1/{short(x)} high, so a strip with area 0.1 must be about {short(x)} × 0.1 = {num(x / 10)} wide. That is one of ten equal parts from 0 to the wall. (The exact width is {next}, because the curve falls a little inside the strip.)
        Read the tangent below sideways, as run for each unit of rise: 1 up is {short(x)} across. So the wall moves {short(x)} for each unit of area. Turn the graph to see this rate as a slope.
      </>
    );
  }
  const verdict = isAnswered(view) ? (isHit(view) ? 'Your guess fits. ' : `The ? was at ${num(guess)}. `) : '';
  const landed = Math.abs(n) >= Math.abs(target) - 1e-6;
  const wall = short(base ** target);
  if (n === 0) return 'There is no area yet, so the wall stands at 1. Pour some, or drag the wall.';
  if (mode === 'two') {
    if (landed) return <>{verdict}After 2½ tiles the wall is at {wall}. Halfway between 4 and 8 would be {usual}. Two half tiles together must multiply the wall by 2, so each one multiplies it by √2 ≈ 1.414. So 2<sup>n</sup> has a value for every n, whole or not. Since n tiles hold area n ln 2, 2<sup>n</sup> = e<sup>n ln 2</sup>. Any other first tile [1, a] gives a<sup>n</sup> in the same way.</>;
    return isWhole(n)
      ? <>The area from 1 to x is called ln x, so each tile has area ln 2 ≈ 0.693. Each one doubles the wall. {short(n)} {n === 1 ? 'tile puts' : 'tiles put'} it at 2<sup>{short(n)}</sup> = {short(x)}.</>
      : <>{levelText(n)} tiles put the wall at {short(x)}. The level on the left moves in equal steps, but the wall does not.</>;
  }
  if (landed) {
    return mode === 'one'
      ? <>{verdict}With area 2 the wall is at {wall}. An equal step would end at {num(usual)}. The second tile starts where the curve is only 1/2.718 as high, so it needs 2.718 times the width. Compare the two outlined strips. Adding 1 to the area multiplies the wall by e, so its place for area A is called e<sup>A</sup>. Read from wall to area, this is the rule ln(ab) = ln a + ln b.</>
      : <>{verdict}With area −2 the wall is at {wall}. An equal step would have gone past 0, to {num(usual)}. The curve is 2.718 times as high there, so the second tile needs only 1/2.718 of the width. Each tile leaves the wall at 1/2.718 of its old position, so it never reaches 0. That is why e<sup>A</sup> is always positive.</>;
  }
  if (n === 1) return <>The area from 1 to a wall at x is called ln x, and going back from the area to the wall is the inverse, e<sup>A</sup>. Here the area is exactly 1 and the wall is at 2.718. This number is e. We found it without any powers.</>;
  if (n === -1) return <>Going left, area counts as minus. With area −1 the wall is at 0.368. This window is narrower and taller than the one for t {'>'} 1, but the curve looks the same.</>;
  return <>Area {levelText(n)} puts the wall at {short(x)}. On the lower graph, go right from the area to the curve, and then up to the wall.</>;
}

export function LogIntegralDefinitionViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const frame = useRef(0);
  const turnFrame = useRef(0);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    const svg = svgRef.current!;
    observer.observe(svg);
    // A touch on a handle drags it. A touch on the background can still scroll the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('g[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(turnFrame.current);
    };
  }, []);

  const { mode, n, far, guess, turn = 0 } = view;
  const turned = turn === 1;
  const turning = turn > 0 && !turned;
  const scene = SCENES[mode];
  const { base, range, levels, target, usual = 0 } = scene;
  const little = mode === 'little';
  const left = mode === 'left';
  const x = base ** n;
  const { power, wall } = wallPower(base, n);
  const answered = isAnswered(view);

  const phone = width < 480;
  const font = phone ? 11 : 13;
  const column = phone ? 13 : 18;
  const start = phone ? 46 : 62;
  const end = width - 12;
  const topEnd = TOP + (phone ? 185 : 235);
  const lowTop = topEnd + GAP;
  const lowEnd = lowTop + (phone ? 175 : 210);
  const total = lowEnd + BOTTOM + (little ? column : 0);
  const unit = (end - start) / scene.x;
  const sx = (t: number) => start + t * unit;
  const sy = (y: number) => topEnd - (y / scene.y) * (topEnd - TOP);
  const gy = (level: number) => lowEnd - ((level - levels[0]) / (levels[1] - levels[0])) * (lowEnd - lowTop);
  /** A point of the lower graph, `out` px outside the area axis. Halfway through a turn, the graph is seen edge-on. */
  const at = (wall: number, area: number, out = 0): [number, number] => {
    const across = start + ((area - levels[0]) / (levels[1] - levels[0])) * (end - start);
    const up = lowEnd - (wall / scene.x) * (lowEnd - lowTop);
    return [sx(wall) - out + turn * (across - sx(wall) + out), gy(area) + turn * (up + out - gy(area))];
  };
  const level = (t: number) => Math.log(t) / Math.log(base);

  const setN = (value: number) =>
    setView((prev) => {
      const next = clamp(value, range[0], range[1]);
      return { ...prev, n: next, far: Math.abs(next) > Math.abs(prev.far) ? next : prev.far };
    });
  const setByHand = (value: number) => {
    cancelAnimationFrame(frame.current);
    setN(value);
  };
  const setGuess = (value: number) => {
    const step = left ? 0.01 : 0.05;
    setView((prev) => ({ ...prev, guess: clamp(Math.round(value / step) * step, ...guessRange) }));
  };
  const guessRange: [number, number] = left ? [0, 1] : [1, 8.2];
  const load = (next: View) => {
    cancelAnimationFrame(frame.current);
    cancelAnimationFrame(turnFrame.current);
    setView(next);
  };
  const flip = () => {
    const goal = turn < 0.5 ? 1 : 0;
    const setTurn = (value: number) => setView((prev) => ({ ...prev, turn: value }));
    cancelAnimationFrame(turnFrame.current);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setTurn(goal);
    let began = 0;
    const tick = (now: number) => {
      began ||= now;
      const part = Math.min(1, (now - began) / TURN_MS);
      // A sheet that rotates evenly about its diagonal, seen from the front.
      setTurn(part === 1 ? goal : turn + (goal - turn) * (0.5 - Math.cos(Math.PI * part) / 2));
      if (part < 1) turnFrame.current = requestAnimationFrame(tick);
    };
    turnFrame.current = requestAnimationFrame(tick);
  };

  const goal = nextLevel(scene, n);
  const full = Math.abs(goal - n) < 1e-6;
  const pour = () => {
    if (full) return setByHand(0);
    cancelAnimationFrame(frame.current);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(goal);
    let began = 0;
    const tick = (now: number) => {
      began ||= now;
      // The level rises at a steady rate, so the wall shows its own speed.
      const moved = Math.min(Math.abs(goal - n), (now - began) / TILE_MS);
      const done = moved === Math.abs(goal - n);
      setN(done ? goal : n + Math.sign(goal - n) * moved);
      if (!done) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const t = (event.clientX - rect.left - start) / unit;
    if (dragging.current === 'wall') setByHand(levelOfWall(scene, t, little ? 0 : 6 / unit));
    else if (dragging.current === 'guess') setGuess(t);
    else if (dragging.current === 'area') {
      const part = turn > 0.5 ? (event.clientX - rect.left - start) / (end - start) : (lowEnd - (event.clientY - rect.top)) / (lowEnd - lowTop);
      const raw = levels[0] + part * (levels[1] - levels[0]);
      const near = Math.round(raw * 2) / 2;
      setByHand(!little && Math.abs(raw - near) < 0.05 ? near : Math.round(raw * 100) / 100);
    }
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const name = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!name) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = name;
    drag(event);
  };

  const line = (point: (t: number) => number[], t0: number, t1: number) =>
    Array.from({ length: 81 }, (_, i) => {
      // Equal ratios put more points where 1/t is steep.
      const t = t0 * (t1 / t0) ** (i / 80);
      return `${i ? 'L' : 'M'}${point(t).map((v) => v.toFixed(2))}`;
    }).join('');
  const hyperbola = (t: number) => [sx(t), sy(1 / t)];
  const region = (t0: number, t1: number) => `${line(hyperbola, t0, t1)}V${topEnd}H${sx(t0)}Z`;

  // A strip under the curve and its slab in the column have the same shade, and so do matching strips of different tiles.
  const list = strips(base, n);
  const shade = ({ index }: Strip) => ({
    fill: left ? `url(#${uid}-hatch)` : AREA,
    fillOpacity: little ? 0.3 : index % 2 ? (left ? 1 : 0.65) : left ? 0.5 : 0.3,
  });
  const slab = (a0: number, a1: number) => `M${at(0, a0)}L${at(0, a1)}L${at(0, a1, column)}L${at(0, a0, column)}Z`;
  const isMarked = ({ index }: Strip) => !little && index === MARKED;

  // Walls that whole tiles have reached, from 1 outward.
  const direction = left ? -1 : 1;
  const landed = little ? [] : Array.from({ length: Math.floor(Math.abs(n) + 1e-6) + 1 }, (_, i) => i * direction);
  const hops = landed.slice(1).map((k) => [k - direction, k]);
  const last = landed.at(-1) ?? 0;
  if (!little && Math.abs(Math.abs(n - last) - 0.5) < 1e-6) hops.push([last, n]);
  // Before the answer an arrow shows only its length, so that the factor stays to be found.
  const hop = (k0: number, k1: number) =>
    answered || mode === 'two' ? `${left ? '÷' : '×'} ${short(base ** Math.abs(k1 - k0))}` : `${left ? '' : '+'}${num(base ** k1 - base ** k0, 3)}`;
  const marks = [n, ...landed].reduce<number[]>((kept, k) => (kept.every((other) => Math.abs(sx(base ** other) - sx(base ** k)) > (phone ? 27 : 34)) ? [...kept, k] : kept), []);

  const [nameX, nameY] = at(base ** (far / 2), far / 2);
  const nameBelow = !turned && (little || left);
  const next = x * Math.exp(0.1);
  const ruler = topEnd + 34;
  const guessY = TOP + (topEnd - TOP) * 0.45;
  const ticks = left ? [0, 0.25, 0.5, 0.75, 1] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const heights = left ? [2, 4, 6, 8] : [0.5, 1];
  const levelTicks = [-2, -1, 0, 1, 2, 3].filter((k) => k >= levels[0] && k <= levels[1]);
  const pourText = full ? 'Start again at 1' : little ? 'Pour 0.1 more' : mode === 'two' ? 'Pour half a tile' : left ? 'Pour a tile to the left' : 'Pour the next tile';

  const handle = (cx: number, cy: number, color: string, turned = false) => (
    <>
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
      <circle cx={cx} cy={cy} r={10} fill={color} {...RING} />
      <path d="M-5 0h10m-3 -3l3 3l-3 3m-4 0l-3 -3l3 -3" transform={`translate(${cx} ${cy})${turned ? ' rotate(90)' : ''}`} fill="none" stroke="var(--math-handle-label)" strokeWidth={1.4} />
    </>
  );
  const slider = (label: string, value: number, text: string, [min, max]: readonly [number, number], step: number, onChange: (value: number) => void) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{label}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input className="range-slider" type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="What to pour">
            {PROMPTS.map((prompt) => (
              <button key={prompt.tab} type="button" className={`btn btn-sm ${prompt.view.mode === mode ? 'is-selected' : ''}`} aria-pressed={prompt.view.mode === mode} onClick={() => load(prompt.view)}>
                {prompt.tab}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm" onClick={pour}>{pourText}</button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${total}`}
            style={{ aspectRatio: `${width} / ${total}`, touchAction: 'pan-y' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={`The curve 1 over t above the graph of its area from 1, called ln x.${turned ? ' The lower graph is turned: it shows the wall, e to the A, above the area A.' : ''} The area is ${num(n * Math.log(base), 3)} and the wall is at ${short(x)}.${little ? ` The next 0.1 of area moves the wall by ${num(next - x)}.` : ''}`}
          >
            <defs>
              <clipPath id={`${uid}-top`}>
                <rect x={start} y={TOP} width={end - start} height={topEnd - TOP} />
              </clipPath>
              <pattern id={`${uid}-hatch`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={5} height={5} fill={AREA} fillOpacity={0.35} />
                <rect width={1.8} height={5} fill={AREA} />
              </pattern>
            </defs>

            <g stroke="var(--math-grid-major)">
              {ticks.map((t) => <path key={t} d={`M${sx(t)} ${TOP}V${topEnd}M${at(t, levels[0])}L${at(t, levels[1])}`} stroke={t === 0 ? 'var(--math-axis)' : undefined} />)}
              {heights.map((y) => <line key={y} x1={start} x2={end} y1={sy(y)} y2={sy(y)} />)}
              {levelTicks.map((k) => <path key={k} d={`M${at(0, k)}L${at(scene.x, k)}`} stroke={k === 0 ? 'var(--math-axis)' : undefined} />)}
              <line x1={start} x2={end} y1={topEnd} y2={topEnd} stroke="var(--math-axis)" />
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {heights.map((y) => <text key={y} x={start - 5} y={sy(y) + 4} textAnchor="end">{y}</text>)}
              {turn === 0 && levelTicks.map((k) => <text key={k} x={start - column - 8} y={gy(k) + 4} textAnchor="end">{short(k)}</text>)}
              {turned && levelTicks.map((k) => <text key={k} x={at(0, k)[0]} y={lowEnd + column + 15} textAnchor="middle">{short(k)}</text>)}
              {turn === 0 && ticks.map((t) => <text key={t} x={sx(t)} y={lowEnd + 15} textAnchor="middle">{t}</text>)}
              {turned && ticks.map((t) => <text key={t} x={start - 7} y={at(t, 0)[1] + 4} textAnchor="end">{t}</text>)}
              {turned && ticks.map((t) => Math.abs(sx(t) - sx(x)) > 27 && <text key={t} x={sx(t)} y={topEnd + 15} textAnchor="middle">{t}</text>)}
            </g>
            <text x={start} y={18} fontWeight={600} fill="var(--text-primary)">Height 1/t</text>

            <g pointerEvents="none">
              <g clipPath={`url(#${uid}-top)`}>
                {list.map((s) => <path key={`${s.tile} ${s.index}`} d={region(s.from, s.to)} {...shade(s)} />)}
                {list.filter(isMarked).map((s) => <path key={s.tile} d={region(s.from, s.to)} fill="none" stroke={AREA} strokeWidth={2.2} />)}
                {little && <path d={region(x, next)} fill={AREA} fillOpacity={0.85} />}
                {landed.map((k) => <path key={k} d={`M${sx(base ** k)} ${topEnd}V${sy(base ** -k)}`} stroke={AREA} strokeWidth={2.2} strokeDasharray="2 3" />)}
                <path d={line(hyperbola, scene.x * 0.02, scene.x)} fill="none" stroke={CURVE} strokeWidth={2.8} />
              </g>

              {/* The measuring column on the area axis */}
              <path d={slab(...levels)} fill="none" stroke="var(--math-axis)" />
              {list.map((s) => <path key={`${s.tile} ${s.index}`} d={slab(level(s.from), level(s.to))} {...shade(s)} />)}
              {list.filter(isMarked).map((s) => <path key={s.tile} d={slab(level(s.from), level(s.to))} fill="none" stroke={AREA} strokeWidth={2} />)}

              {/* From the area to the curve, and on to the wall. A turned graph has its own wall axis. */}
              <path d={`M${at(0, n)}L${at(x, n)}`} stroke={AREA} strokeWidth={1.6} strokeDasharray="5 4" />
              <path d={turn > 0 ? `M${at(x, n)}L${at(x, levels[0])}` : `M${sx(x)} ${gy(n)}V${topEnd + 30}`} stroke={WALL} strokeWidth={1.6} strokeDasharray="5 4" />
              <line x1={sx(x)} x2={sx(x)} y1={topEnd} y2={Math.max(TOP, sy(1 / x))} stroke={WALL} strokeWidth={4} />

              {hops.map(([k0, k1]) => (
                <g key={k1}>
                  <path d={`M${sx(base ** k0)} ${gy(k0)}H${sx(base ** k1)}`} stroke={WALL} strokeWidth={2} />
                  <path d={`M${sx(base ** k1)} ${gy(k0)}V${gy(k1)}`} stroke={AREA} strokeWidth={4} />
                </g>
              ))}
              {Math.abs(far) > 1e-6 && <path d={line((t) => at(t, level(t)), 1, base ** far)} fill="none" stroke={AREA} strokeWidth={2.6} />}

              {!turning && (
                <>
                  <text x={start - column} y={lowTop - 10} fontWeight={600} fill="var(--text-primary)" {...HALO}>
                    {turned ? 'Up: the wall. Across: the area' : mode === 'two' ? 'Tiles from 1 to the wall: ln x ÷ ln 2' : 'Area from 1 to the wall: ln x'}
                  </text>
                  {/* On the side of the curve that has no steps and no triangle */}
                  <text x={nameX + (nameBelow ? 8 : -8)} y={nameY + (nameBelow ? 16 : -5)} textAnchor={nameBelow ? 'start' : 'end'} fontWeight={700} fill={AREA} {...HALO}>
                    {turned ? 'eᴬ' : mode === 'two' ? 'log₂ x' : 'ln x'}
                  </text>
                </>
              )}

              {marks.map((k) => <text key={k} x={sx(base ** k)} y={topEnd + 24} textAnchor="middle" fontWeight={k === n ? 700 : 500} fill={WALL} {...HALO}>{short(base ** k)}</text>)}
              {hops.map(([k0, k1]) => {
                const [a, b] = [sx(base ** k0) + 3 * direction, sx(base ** k1) - 3 * direction];
                const y = topEnd + 37;
                return Math.abs(b - a) > 24 && (
                  <g key={k1}>
                    <path d={`M${a} ${y}H${b}m${-5 * direction} -4l${5 * direction} 4l${-5 * direction} 4`} fill="none" stroke={WALL} strokeWidth={1.5} />
                    <text x={(a + b) / 2} y={y + 16} textAnchor="middle" fontWeight={700} fill={WALL} {...HALO}>{hop(k0, k1)}</text>
                  </g>
                );
              })}
              {!little && Math.abs(n) >= 2 - 1e-6 && (
                <g fontWeight={700} textAnchor="end" {...HALO}>
                  <text x={end - 6} y={TOP + 14} fill={LABEL}>From one tile to the next</text>
                  <text x={end - 6} y={TOP + 32} fill={WALL}>width {left ? '÷' : '×'} {short(base)}</text>
                  <text x={end - 6} y={TOP + 50} fill={CURVE}>height {left ? '×' : '÷'} {short(base)}</text>
                  <text x={end - 6} y={TOP + 68} fill={AREA}>same area</text>
                </g>
              )}

              {little && (
                <>
                  {/* Ten equal parts from 0 to the wall, and one more. The new strip is as wide as one part. */}
                  {Array.from({ length: 11 }, (_, i) => (i === 10 || answered) && (
                    <rect key={i} x={sx((x * i) / 10)} y={ruler} width={(x / 10) * unit} height={9} fill={WALL} fillOpacity={i === 10 ? 0.9 : i % 2 ? 0.45 : 0.15} stroke={WALL} strokeWidth={0.8} />
                  ))}
                  <text x={Math.min(sx(x * 1.1) + 8, end)} y={ruler + (sx(x * 1.1) + 90 > end ? 25 : 9)} textAnchor={sx(x * 1.1) + 90 > end ? 'end' : 'start'} fontWeight={700} fill={WALL} {...HALO}>{answered ? `x/10 = ${num(x / 10)}` : `about ${num(x / 10)}`}</text>
                  <text x={sx((x + next) / 2)} y={sy(1 / x) - 10} fontWeight={700} fill={AREA} {...HALO}>+0.1</text>
                </>
              )}
              {/* The tangent meets the area axis exactly 1 lower */}
              {little && answered && (
                <>
                  <path d={`M${at(0, n - 1)}L${at(x, n)}`} stroke={SLOPE} strokeWidth={2.2} />
                  <path d={`M${at(0, n)}L${at(x, n)}`} stroke={WALL} strokeWidth={3} />
                  <path d={`M${at(0, n - 1)}L${at(0, n)}`} stroke={AREA} strokeWidth={4} />
                  {turn === 0 && (
                    <g fontWeight={700} {...HALO}>
                      <text x={start + 7} y={gy(n - 0.5) + 4} fill={AREA}>1</text>
                      <text x={sx(x / 2)} y={gy(n) - 8} textAnchor="middle" fill={WALL}>x = {short(x)}</text>
                    </g>
                  )}
                  {turned && (
                    <g fontWeight={700} textAnchor="end" {...HALO}>
                      <text x={at(0, n - 0.7)[0]} y={lowEnd - 6} fill={AREA}>1</text>
                      <text x={at(0, n)[0] - 7} y={at(x * 0.3, n)[1] + 4} fill={WALL}>{short(x)}</text>
                    </g>
                  )}
                </>
              )}
            </g>

            {answered && usual > 0 && (
              <g pointerEvents="none">
                <line x1={sx(usual)} x2={sx(usual)} y1={guessY + 40} y2={topEnd} stroke={GUESS} strokeWidth={1.4} strokeDasharray="2 4" />
                <text x={sx(usual)} y={guessY + 34} textAnchor="middle" fontSize={font - 1} fill={LABEL} {...HALO}>{mode === 'two' ? 'halfway' : 'equal step'}</text>
              </g>
            )}
            {!little && (
              <g data-drag="guess" style={{ cursor: 'ew-resize' }}>
                <line x1={sx(guess)} x2={sx(guess)} y1={guessY} y2={topEnd} stroke={GUESS} strokeWidth={1.8} strokeDasharray="4 4" />
                <circle cx={sx(guess)} cy={guessY} r={20} fill="transparent" />
                <path d={`M${sx(guess)} ${guessY - 12}l12 12l-12 12l-12 -12z`} fill={answered && isHit(view) ? AREA : GUESS} {...RING} />
                <text x={sx(guess)} y={guessY + (answered && !isHit(view) ? 6 : 5)} textAnchor="middle" fontSize={answered && !isHit(view) ? 18 : 13} fontWeight={700} fill="var(--math-canvas-bg)">{!answered ? '?' : isHit(view) ? '✓' : '×'}</text>
              </g>
            )}
            <g data-drag="wall" style={{ cursor: 'ew-resize' }}>{handle(sx(x), topEnd, WALL)}</g>
            <g data-drag={turn > 0.5 ? 'area' : 'wall'} style={{ cursor: 'ew-resize' }} transform={`translate(${at(x, n)})`}>
              <circle r={16} fill="transparent" />
              <circle r={6} fill={WALL} {...RING} />
            </g>
            <g data-drag="area" style={{ cursor: turn > 0.5 ? 'ew-resize' : 'ns-resize' }}>{handle(...at(0, n, column / 2), AREA, turn <= 0.5)}</g>
          </svg>
        </div>

        <div className="viz-legend">
          {little
            ? `${turn > 0.5 ? 'Drag the point on the lower curve, or the wall.' : 'Drag the wall.'} The strip marked +0.1 is the next 0.1 of area.${answered ? ' The ruler cuts the distance from 0 to the wall into ten equal parts, and adds one more.' : ''}`
            : `Drag the level in the column to choose an area, or drag the wall. A strip under the curve and its slab in the column have the same shade. The height of the slab is the area of the strip${mode === 'two' ? ', measured in tiles' : ''}.`}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: phone ? '1fr' : '1fr 1fr' }}>
          {slider(mode === 'two' ? 'Tiles to pour' : 'Area to pour', n, mode === 'two' ? `${levelText(n)} tiles` : levelText(n), range, mode === 'two' ? 0.05 : 0.01, setByHand)}
          {!little && slider(mode === 'two' ? 'Guess: wall after 2.5 tiles' : `Guess: wall for area ${short(target)}`, guess, num(guess), guessRange, left ? 0.01 : 0.05, setGuess)}
          {little && answered && <button type="button" className="btn btn-sm" onClick={flip}>{turn > 0.5 ? 'Turn it back: wall across, area up' : 'Turn the graph: area across, wall up'}</button>}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">{heading(view)}</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Area</span>
            <MathTex tex={String.raw`\ln x = \int_1^x \frac{1}{t}\,dt = ${formatNum(n * Math.log(base), 3)}`} />
          </div>
          <div className="readout-row">
            <span>{little && answered ? (turn ? 'Slope' : 'Speed of the wall') : 'Wall'}</span>
            <MathTex tex={little && answered ? String.raw`${turn ? String.raw`\frac{d}{dA}e^A = e^A` : String.raw`\frac{dx}{dA} = x`} = ${formatNum(x, 2)}` : String.raw`x = ${mode === 'two' ? 2 : 'e'}^{${power}} = ${wall}`} />
          </div>
        </div>

        <div className="insight-callout" aria-live="polite">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((prompt, i) => (
              <button key={prompt.title} type="button" className={`prompt-card ${prompt.view.mode === mode ? 'is-active' : ''}`} onClick={() => load(prompt.view)}>
                <span className="prompt-title">{i + 1}. {prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default LogIntegralDefinitionViz;
