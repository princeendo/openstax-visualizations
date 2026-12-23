import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, clamp, formatNum } from '../shared/plot';
import { DX, cutOf, piecesOf, stripsOf, type Cut, type RegionId, type Strip } from './math';

const AREA = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const FLOOR = 'var(--math-axis)';
/** Text about the floor. The line color is too dim for text in the dark theme. */
const FLOOR_TEXT = 'var(--math-axis-label)';
const EDGE = 'var(--math-tangent)';
const HERE = 'var(--math-parameter)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 6, strokeLinejoin: 'round' } as const;
const HATCH = `repeating-linear-gradient(135deg, ${AREA} 0 1.6px, transparent 1.6px 5px)`;

const num = (value: number) => formatNum(value, 2).replace(/\.?0+$/, '').replace('-', '−');
const minus = (value: number) => (value < 0 ? `(${num(value)})` : num(value));

interface View {
  region: RegionId;
  /** The level cut of the third region. */
  level: boolean;
  /** Which strip is marked. */
  pick: number;
  /** Strips hang between the curves (0) or stand on the floor (1). */
  fall: number;
  /** The strips of the other cut already stand on their floor. */
  other: boolean;
  /** How far both curves have moved up. */
  shift: number;
  /** The part below the floor hangs (0) or is turned up (1). */
  fold: number;
  question: number | null;
  answer: string | null;
  goal: { key: 'fall' | 'shift' | 'fold'; to: number } | null;
}

const START: View = { region: 'lens', level: false, pick: 4, fall: 0, other: false, shift: 0, fold: 0, question: null, answer: null, goal: null };

const REGIONS: Record<RegionId, {
  label: string;
  pick: number;
  /** The part of the plane that is drawn, and the largest bars up and down. */
  x: [number, number];
  y: [number, number];
  bars: [number, number];
  /** Places of the names f and g. The third region writes equations instead. */
  names: Array<[number, number]>;
}> = {
  lens: { label: 'Curve over a line', pick: 4, x: [-2.6, 2], y: [-5.2, 3.4], bars: [2.5, 0], names: [[1.72, 0.55], [1.72, 2.35]] },
  cross: { label: 'Curves that cross', pick: 15, x: [-2.15, 2.15], y: [-1.15, 1.15], bars: [1.05, 1.1], names: [[-0.8, 0.8], [-2, -0.75]] },
  corner: { label: 'Two ways to cut', pick: 6, x: [0, 4.1], y: [0, 2.2], bars: [1.65, 0], names: [] },
};

const QUESTIONS: Array<{ title: string; description: string; ask: string; options: string[]; right: string; lesson: (marked: Strip) => string; view: Partial<View>; play: Partial<View> }> = [
  {
    title: '1. Below the axis',
    description: 'Move both curves down by 4, so that the whole region is below the x-axis. What happens to its area?',
    ask: 'The area is 4.5. Both curves will move down by 4. What will the area be?',
    options: ['−7.5', '−4.5', '4.5'],
    right: '4.5',
    lesson: ({ t, low, size }) =>
      `At x = ${num(t)}, the height was ${num(low + size)} − ${minus(low)} = ${num(size)}. Both ends moved down by 4, and now it is ${num(low + size - 4)} − ${minus(low - 4)} = ${num(size)}. So the strips on the floor did not change. The sign of f − g depends on which curve is on top, not on the x-axis.`,
    view: { region: 'lens', fall: 1 },
    play: { goal: { key: 'shift', to: -4 } },
  },
  {
    title: '2. After the crossing',
    description: 'The curves change places at x = 0. Add up f − g across both parts. What is the total?',
    ask: 'Each part has area 1.056. What is the integral of f − g across both parts?',
    options: ['2.11', '0'],
    right: '0',
    lesson: () => 'After x = 0, f is the lower curve. There f − g is negative, so the strips hang below the floor and cancel the others. To get the area, turn the hatched part up.',
    view: { region: 'cross', pick: 15 },
    play: { goal: { key: 'fall', to: 1 } },
  },
  {
    title: '3. Turn the knife',
    description: 'Upright strips need two integrals here, because their floor changes at x = 2. How many do level strips need?',
    ask: 'The floor of the upright strips changes at x = 2, so they need two integrals. How many do level strips need?',
    options: ['One', 'Two'],
    right: 'One',
    lesson: () => 'The curves have not moved, but each is now read as x for a given y. From y = 0 to y = 2, every strip starts on the left curve, x = y², and ends on the line, x = y + 2. One formula gives every length. Both graphs have area 10/3.',
    view: { region: 'corner', pick: 6, fall: 1 },
    play: { level: true, pick: 7, fall: 0, other: true, goal: { key: 'fall', to: 1 } },
  },
];

function explain({ region, level, fall, shift, fold }: View, { t, low, size }: Strip): string {
  const [from, to] = [low + shift, low + shift + size];
  if (fall > 0 && fall < 1) return 'Each strip keeps its width, its height and its shade. Only its place changes.';
  if (region === 'lens') {
    return fall === 0
      ? 'The strips hang between the curve f and the sloping line g. Let them fall to the level floor. What shape will they make?'
      : `The marked strip runs from ${num(from)} up to ${num(to)}, so its height is ${num(to)} − ${minus(from)} = ${num(size)}. On the floor, the tops draw one graph: f − g. The area between two curves is the area under that graph.`;
  }
  if (region === 'cross') {
    if (fall === 0) return 'The line g is the floor of each strip. But f and g change places at x = 0. Where will the strips on the right go when g becomes level?';
    if (fold > 0 && fold < 1) return 'The hatched part turns about the floor. It only looks shorter while it turns.';
    if (fold === 1) return 'Now every strip counts as plus. This is |f − g|, the upper curve minus the lower one. On the left that is f − g, and on the right it is g − f, so the area needs one integral for each side.';
    return `At x = ${num(t)}, f − g = ${num(to)} − ${minus(from)} = ${num(size)}. ${size < 0 ? 'f is the lower curve here, so the strip hangs below the floor and counts as minus.' : 'f is the upper curve here, so the strip stands on the floor and counts as plus.'} The total is 0, but the region is not empty.`;
  }
  if (level) {
    return fall === 0
      ? 'The curves have not moved. Each is now read as x for a given y. Strips start on the left curve, x = y², so it is the thick gray one now. They end on the line, x = y + 2. Slide them until they all start at the same wall.'
      : `At y = ${num(t)}, the strip runs from ${num(from)} to ${num(to)}, so its length is ${num(size)}. The same formula, y + 2 − y², gives every length, so one integral is enough.`;
  }
  return fall === 0
    ? 'The strips end on y = √x. Up to x = 2 they stand on the x-axis, and after that on the line y = x − 2. Let them fall to one level floor.'
    : `At x = ${num(t)}, the height is ${num(to)} − ${num(from)} = ${num(size)}. The floor changed at x = 2, so the formula for the height changes there too, and the graph has a corner. This cut needs two integrals.`;
}

function integral({ region, level, shift, fold }: View): string {
  const move = shift ? `${shift < 0 ? '-' : '+'}${Math.abs(shift)}` : '';
  if (region === 'lens') return String.raw`\int_{-2}^{1}\big[(3-x^2${move})-(x+1${move})\big]dx=4.5`;
  if (region === 'cross') {
    return fold === 1
      ? String.raw`\int_{-1.8}^{1.8}|f-g|\,dx\approx 1.056+1.056\approx 2.11`
      : String.raw`\int_{-1.8}^{1.8}(f-g)\,dx\approx 1.056-1.056=0`;
  }
  return level
    ? String.raw`\int_0^2(y+2-y^2)\,dy=\tfrac{10}{3}`
    : String.raw`\begin{aligned}&\int_0^2\!\sqrt{x}\,dx+\int_2^4\!\big(\sqrt{x}-(x-2)\big)dx\\&\approx 1.89+1.45\approx\tfrac{10}{3}\end{aligned}`;
}

export function AreasBetweenCurvesViz() {
  const uid = useId().replace(/:/g, '');
  const [view, setView] = useState(START);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; fall: number; mode: 'fall' | 'strip' | null } | null>(null);

  const { region, level, pick, fall, other, shift, fold, question, answer, goal } = view;
  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, goal: null, ...next }));
  /** A change by hand also ends the last question. */
  const free = (next: Partial<View>) => change({ question: null, answer: null, ...next });
  const play = (next: Partial<View>) => {
    // The floor must be on screen before anything lands on it.
    const stage = stageRef.current;
    if (stage && stage.getBoundingClientRect().bottom > window.innerHeight) stage.scrollIntoView({ block: 'end' });
    change(next.goal && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? { ...next, [next.goal.key]: next.goal.to, goal: null } : next);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!goal) return;
    const { key, to } = goal;
    const speed = key === 'shift' ? 2 : 0.6;
    // After an answer the page may have scrolled, so the picture waits for the eye.
    const start = performance.now() + (answer === null ? 0 : 500);
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now) {
      const step = last === null || now < start ? 0 : Math.min(0.05, (now - last) / 1000) * speed;
      last = now;
      setView((prev) => {
        if (prev.goal !== goal) return prev;
        const left = to - prev[key];
        return Math.abs(left) <= step ? { ...prev, [key]: to, goal: null } : { ...prev, [key]: prev[key] + Math.sign(left) * step };
      });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [goal]);

  const asked = question === null ? null : QUESTIONS[question];
  const open = asked !== null && answer === null;
  const { x: spanX, y: spanY, bars, names } = REGIONS[region];
  const cut = cutOf(region, level);
  const strips = stripsOf(cut);
  const marked = strips[pick];

  // The region and both second graphs share one unit, so a strip can move without changing size.
  const narrow = width < 480;
  const corner = region === 'corner';
  const font = narrow ? 11 : 13;
  const left = corner ? (narrow ? 34 : 46) : 0;
  const top = 14;
  const gap = corner ? 48 : narrow ? 30 : 40;
  const wallGap = narrow ? 26 : 56;
  const unit = Math.min(
    (width - left - (corner ? wallGap + 18 : 0)) / (spanX[1] - spanX[0] + (corner ? 2.6 : 0)),
    (600 - gap) / (spanY[1] - spanY[0] + bars[0] + bars[1]),
  );
  const x0 = corner ? left : width / 2 - ((spanX[0] + spanX[1]) / 2) * unit;
  const sx = (v: number) => x0 + v * unit;
  const sy = (v: number) => top + (spanY[1] - v) * unit;
  const base = sy(spanY[0]);
  const floorY = base + gap + bars[0] * unit;
  const wallX = sx(spanX[1]) + wallGap;
  const bottom = floorY + bars[1] * unit;
  const svgHeight = bottom + 24;

  /** Screen positions along a strip: in the region, and on the second graph. */
  const inRegion = (isLevel: boolean, v: number) => (isLevel ? sx(v) : sy(v + shift));
  const onFloor = (isLevel: boolean, v: number) => (isLevel ? wallX + v * unit : floorY - v * unit);
  /** Where a strip's floor end is after falling part of the way. */
  const foot = (isLevel: boolean, low: number, part: number) => (1 - part) * inRegion(isLevel, low) + part * onFloor(isLevel, 0);
  const turned = (size: number) => (size < 0 ? size * Math.cos(Math.PI * fold) : size);
  const tip = (isLevel: boolean, low: number, size: number, part: number) => foot(isLevel, low, part) + (isLevel ? 1 : -1) * size * unit;
  const isMinus = (size: number) => size < 0 && fall > 0 && fold <= 0.5;

  const box = (isLevel: boolean, t: number, a: number, b: number) => {
    const [start, length] = [Math.min(a, b), Math.abs(a - b)];
    return isLevel
      ? { x: start, y: sy(t + DX / 2), width: length, height: DX * unit }
      : { x: sx(t - DX / 2), y: start, width: DX * unit, height: length };
  };
  /** The same strip has the same shade everywhere. Hatching means that it counts as minus. */
  const paint = (size: number, k: number, count: number) => ({
    fill: isMinus(size) ? `url(#${uid}-minus)` : AREA,
    fillOpacity: 0.22 + (0.45 * k) / (count - 1) + (isMinus(size) ? 0.2 : 0),
    stroke: AREA,
    strokeWidth: 0.8,
  });
  const curve = (isLevel: boolean, from: number, to: number, along: (t: number) => number) =>
    `M${Array.from({ length: 121 }, (_, i) => {
      const t = from + ((to - from) * i) / 120;
      const [px, py] = isLevel ? [along(t), sy(t)] : [sx(t), along(t)];
      return `${px.toFixed(2)} ${py.toFixed(2)}`;
    }).join('L')}`;

  const pileOf = (isLevel: boolean, which: Cut, part: number) => {
    const all = stripsOf(which);
    const size = (t: number) => turned(which.high(t) - which.low(t));
    return (
      <>
        {all.map((s, k) => (
          <rect key={s.t} {...box(isLevel, s.t, foot(isLevel, s.low, part), tip(isLevel, s.low, turned(s.size), part))} {...paint(s.size, k, all.length)} />
        ))}
        <path d={curve(isLevel, which.from, which.to, (t) => foot(isLevel, which.low(t), part))} stroke={FLOOR} strokeWidth={3.5} />
        <path d={curve(isLevel, which.from, which.to, (t) => tip(isLevel, which.low(t), size(t), part))} stroke={EDGE} strokeWidth={2.2} />
      </>
    );
  };
  const areaNames = (isLevel: boolean, which: Cut) =>
    piecesOf(which).map(({ from, to, area }) => {
      const mid = (from + to) / 2;
      const middle = onFloor(isLevel, turned(which.high(mid) - which.low(mid)) / 2);
      const value = region === 'cross' ? `${isMinus(area) ? '−' : '+'}${formatNum(Math.abs(area), 3)}` : isLevel ? '10/3' : num(area);
      return <text key={mid} x={isLevel ? middle : sx(mid)} y={isLevel ? sy(mid) : middle} fontSize={font + 2} fill="var(--text-primary)">{value}</text>;
    });

  const turnKnife: Partial<View> = { level: !level, pick: level ? 6 : 7, fall: other ? 1 : 0, other: fall === 1 };
  const act = () => {
    if (fall < 1) play({ question: null, answer: null, fold: 0, goal: { key: 'fall', to: 1 } });
    else if (region === 'cross' && fold < 1) play({ question: null, answer: null, goal: { key: 'fold', to: 1 } });
    else free({ fall: 0, fold: 0 });
  };

  const ask = (index: number) => {
    setView({ ...START, ...QUESTIONS[index].view, question: index });
    // In one column the prompts are far below the picture that they change.
    if (window.matchMedia('(max-width: 960px)').matches) cardRef.current?.scrollIntoView();
  };

  const handlePointer = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * width;
    const my = ((event.clientY - rect.top) / rect.height) * svgHeight;
    const t = level ? spanY[1] - (my - top) / unit : (mx - x0) / unit;
    if (event.type === 'pointerdown') {
      if (t < cut.from - 0.4 || t > cut.to + 0.4) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: mx, y: my, fall, mode: null };
    }
    const from = drag.current;
    if (!from) return;
    const [along, across] = level ? [mx - from.x, my - from.y] : [my - from.y, mx - from.x];
    // A finger that moves down an upright picture scrolls the page.
    const canPull = !open && (level || event.pointerType !== 'touch');
    if (!from.mode && Math.hypot(along, across) > 6) from.mode = canPull && Math.abs(along) > 1.3 * Math.abs(across) ? 'fall' : 'strip';
    if (from.mode === 'fall') {
      const way = onFloor(level, 0) - inRegion(level, marked.low);
      const next = clamp(from.fall + along / way, 0, 1);
      if (next !== fall) free({ fall: next > 0.97 ? 1 : next, fold: 0 });
    } else setView((prev) => ({ ...prev, pick: clamp(Math.floor((t - cut.from) / DX), 0, strips.length - 1) }));
  };
  const endDrag = () => {
    drag.current = null;
  };

  const across = level ? sy(marked.t) : sx(marked.t);
  const signed = fall > 0 && fold <= 0.5;
  const shownSize = (withSign: boolean) => num(withSign ? marked.size : Math.abs(marked.size));
  const barTip = tip(level, marked.low, turned(marked.size), fall);
  const barOut = turned(marked.size) < 0 ? 12 : -12;
  /** The value at each end of the marked strip, on the side where its curve leaves room. */
  const endLabels = [
    { along: cut.low, fill: FLOOR_TEXT, first: marked.size < 0 },
    { along: cut.high, fill: CURVE, first: marked.size >= 0 },
  ].map(({ along, fill, first }) => {
    const value = along(marked.t);
    const at = inRegion(level, value);
    const text = num(level ? value : value + shift);
    if (level) {
      const under = first || at - left < 28;
      return { text, fill, x: at + (first ? 9 : 2), y: across + (under ? 1 : -1) * ((DX / 2) * unit + 10), anchor: under ? 'start' : 'end' } as const;
    }
    const rising = along(marked.t + DX) >= along(marked.t - DX);
    const anchor = rising === first ? 'end' : 'start';
    const x = across + (rising ? 7 : -7);
    return { text, fill, x: anchor === 'end' ? Math.max(left + 28, x) : x, y: at + (first ? -12 : 12), anchor } as const;
  });
  const center = inRegion(level, marked.low + marked.size / 2);
  // In a level strip, the length may share a line with the value at the left end.
  const middle = level && endLabels[0].anchor === 'start' ? Math.max(center, endLabels[0].x + 44) : center;
  const piece = piecesOf(cut).find(({ to }) => marked.t < to)!;
  const inward = marked.t < (piece.from + piece.to) / 2 ? 1 : -1;
  const nameLabels = corner
    ? ([
        { text: !level ? 'y = √x' : narrow ? 'x = y²' : 'y = √x, so x = y²', x: left + 10, y: sy(2.1), anchor: 'start' },
        // Below the axis, because strips, lengths and connectors cross every place beside this line.
        { text: !level ? 'y = x − 2' : narrow ? 'x = y + 2' : 'y = x − 2, so x = y + 2', x: sx(spanX[1]) + 10, y: base + (level ? 32 : 13), anchor: 'end' },
      ] as const)
    : names.map(([x, y], i) => ({ text: 'fg'[i], x: sx(x), y: sy(y + shift), anchor: 'middle' }) as const);
  const letter = level ? 'y' : 'x';
  const ends = corner ? [cut.from, cut.to] : [-x0 / unit, (width - x0) / unit];
  const splitLabel = region === 'cross' ? 'f = g at x = 0' : 'the floor changes at x = 2';
  const [lowTex, highTex] = {
    lens: [String.raw`g(x)=x+1`, String.raw`f(x)=3-x^2`],
    cross: [String.raw`g(x)=0.5x`, String.raw`f(x)=0.4x^3-0.8x`],
    corner: level ? [String.raw`y=\sqrt{x},\text{ so }x=y^2`, String.raw`y=x-2,\text{ so }x=y+2`] : [String.raw`y=0,\;\,y=x-2`, String.raw`y=\sqrt{x}`],
  }[region];
  const move = shift ? ` ${shift < 0 ? '-' : '+'} ${num(Math.abs(shift))}` : '';

  const hint = level
    ? 'Drag up or down to choose a strip. Pull right to move them all.'
    : `Drag left or right to choose a strip. ${window.matchMedia('(pointer: coarse)').matches ? 'Use the button or the slider to move them all.' : 'Pull down to move them all.'}`;

  return (
    <div className="viz-workspace">
      <div ref={cardRef} className="surface-card viz-stage-card" style={{ scrollMarginTop: 110 }}>
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a region">
            {(Object.keys(REGIONS) as RegionId[]).map((id) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${region === id ? 'is-selected' : ''}`}
                aria-pressed={region === id}
                onClick={() => setView({ ...START, region: id, pick: REGIONS[id].pick })}
              >
                {REGIONS[id].label}
              </button>
            ))}
          </div>
          <div className="preset-pills">
            {corner && (
              <button type="button" className="btn btn-sm" disabled={open} onClick={() => free(turnKnife)}>
                {level ? 'Cut upright strips' : 'Cut level strips'}
              </button>
            )}
            <button type="button" className="btn btn-sm btn-primary" disabled={open || goal !== null} onClick={act}>
              {fall < 1 ? (level ? 'Slide the strips to the wall' : 'Let the strips fall') : region === 'cross' && fold < 1 ? 'Turn the hatched part up' : 'Put the strips back'}
            </button>
          </div>
        </div>

        {asked && (
          <div className="insight-callout" style={{ marginBottom: '0.75rem' }}>
            <div>{asked.ask}</div>
            <div className="preset-pills" style={{ marginTop: '0.5rem', alignItems: 'center' }}>
              {asked.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`btn btn-sm ${answer === option ? 'is-selected' : ''}`}
                  aria-pressed={answer === option}
                  onClick={() => open && play({ answer: option, ...asked.play })}
                >
                  {option}
                </button>
              ))}
              {/* Its line is always there, so the verdict does not push the picture down. */}
              <strong role="status" style={{ flexBasis: '100%', minHeight: '1.5em' }}>{!open && !goal && (answer === asked.right ? 'Yes.' : `No, the answer is ${asked.right.toLowerCase()}.`)}</strong>
            </div>
          </div>
        )}

        <div ref={stageRef} className="svg-stage-wrap" style={{ scrollMarginBottom: 8 }}>
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: `${width} / ${svgHeight}`, fontFamily: 'var(--font-sans)', fontSize: font, fontWeight: 600, cursor: 'grab', touchAction: level ? 'none' : 'pan-y' }}
            viewBox={`0 0 ${width} ${svgHeight}`}
            role="img"
            aria-label={`A region cut into ${level ? 'level' : 'upright'} strips, ${level ? 'beside an upright wall' : 'above a level floor'}. The strips ${fall === 0 ? 'are between the curves' : fall === 1 ? `are on the ${level ? 'wall' : 'floor'}` : 'are moving'}. The marked strip at ${letter} = ${num(marked.t)} runs from ${endLabels[0].text} to ${endLabels[1].text} and has ${level ? 'length' : 'height'} ${num(Math.abs(marked.size))}.`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <pattern id={`${uid}-minus`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={2.8} height={6} fill={AREA} />
              </pattern>
              <clipPath id={`${uid}-region`}>
                <rect width={width} height={base + 2} />
              </clipPath>
            </defs>
            <rect width={width} height={svgHeight} fill="transparent" />

            <g pointerEvents="none" fill="none">
              {/* One set of upright lines through both pictures: they share the x-axis. */}
              <g stroke="var(--math-grid-major)">
                {buildTicks(Math.ceil(corner ? 0 : ends[0]), corner ? 4 : ends[1], 1).map((v) => <path key={v} d={`M${sx(v)} 0V${bottom}`} />)}
                {buildTicks(Math.ceil(spanY[0]), spanY[1], 1).map((v) => <path key={v} d={`M${sx(corner ? 0 : ends[0])} ${sy(v)}H${width}`} />)}
                {buildTicks(-Math.floor(bars[1]), bars[0], 1).map((v) => <path key={v} d={`M${sx(corner ? 0 : ends[0])} ${onFloor(false, v)}H${corner ? sx(spanX[1]) : width}`} />)}
                {corner && [1, 2].map((v) => <path key={v} d={`M${onFloor(true, v)} 0V${base}`} />)}
              </g>
              <path d={`M${corner ? sx(0) : 0} ${sy(0)}H${corner ? sx(spanX[1]) : width}${corner ? `M${sx(0)} ${sy(0)}V0` : ''}`} stroke={FLOOR} strokeWidth={1.3} />

              {cut.split !== undefined && <path d={`M${sx(cut.split)} ${sy(cut.low(cut.split))}V${floorY}`} stroke={FLOOR} strokeWidth={1.4} strokeDasharray="2 4" />}

              {/* The region. Its strips stay as a pale copy when they leave. */}
              <g opacity={fall > 0 ? 0.5 : 1}>
                {strips.map((s, k) => (
                  <rect key={s.t} {...box(level, s.t, inRegion(level, s.low), inRegion(level, s.low + s.size))} {...paint(s.size, k, strips.length)} />
                ))}
              </g>
              <g clipPath={`url(#${uid}-region)`}>
                <path d={curve(level, ends[0], ends[1], (t) => inRegion(level, cut.low(t)))} stroke={FLOOR} strokeWidth={4} />
                <path d={curve(level, ends[0], ends[1], (t) => inRegion(level, cut.high(t)))} stroke={CURVE} strokeWidth={2.8} />
              </g>

              {/* The floors, then the strips on their way. */}
              <path d={`M${corner ? sx(0) : 0} ${floorY}H${corner ? sx(spanX[1]) : width}${corner ? `M${wallX} ${base}V${sy(2.1)}` : ''}`} stroke={FLOOR} strokeWidth={3.5} />
              {corner && other && <g opacity={0.55}>{pileOf(!level, cutOf(region, !level), 1)}</g>}
              {fall > 0 && pileOf(level, cut, fall)}

              {/* The marked strip in both places. */}
              <g stroke={HERE}>
                <path
                  d={level ? `M${inRegion(true, marked.low + marked.size)} ${across}H${wallX}` : `M${across} ${inRegion(false, marked.low + Math.min(0, marked.size))}V${floorY}`}
                  strokeWidth={1.4}
                  strokeDasharray="5 4"
                />
                <rect {...box(level, marked.t, inRegion(level, marked.low), inRegion(level, marked.low + marked.size))} strokeWidth={2.4} />
                {fall > 0 && <rect {...box(level, marked.t, foot(level, marked.low, fall), barTip)} strokeWidth={2.4} />}
              </g>
              <circle cx={level ? wallX : across} cy={level ? across : floorY} r={7} fill={HERE} stroke="var(--math-handle-ring)" strokeWidth={2} />
              {region === 'cross' && [sy(0), floorY].map((y) => <circle key={y} cx={sx(0)} cy={y} r={5} fill="var(--math-canvas-bg)" stroke={FLOOR} strokeWidth={2.2} />)}

              <g style={HALO} textAnchor="middle" dominantBaseline="central">
                <g fill="var(--math-axis-label)" fontWeight={500}>
                  {buildTicks(Math.ceil(spanX[0]), spanX[1], 1).filter((v) => level || Math.abs(v - marked.t) * unit > 34).map((v) => <text key={v} x={sx(v)} y={svgHeight - 11}>{num(v)}</text>)}
                  {buildTicks(Math.ceil(spanY[0]), spanY[1], 1).filter((v) => !level || Math.abs(v - marked.t) * unit > 14).map((v) => <text key={v} x={corner ? left - 14 : 14} y={sy(v)}>{num(v)}</text>)}
                  {buildTicks(-Math.floor(bars[1]), bars[0], 1).map((v) => <text key={v} x={corner ? left - 14 : 14} y={onFloor(false, v)}>{num(v)}</text>)}
                  {corner && [1, 2].map((v) => <text key={v} x={onFloor(true, v)} y={base + 13}>{v}</text>)}
                  {!corner && <text x={region === 'cross' ? 26 : width - 6} y={sy(0) - 11} textAnchor={region === 'cross' ? 'start' : 'end'}>x-axis</text>}
                  <text x={corner ? sx(spanX[1]) + 6 : region === 'cross' ? 26 : width - 6} y={corner ? floorY : region === 'cross' ? floorY + 14 : floorY - 13} textAnchor={region === 'lens' ? 'end' : 'start'}>level floor</text>
                  {corner && <text x={wallX} y={base + 13}>wall</text>}
                  {region !== 'lens' && !level && <text x={sx(cut.split!)} y={base + (corner ? 32 : gap / 2)}>{splitLabel}</text>}
                </g>
                {nameLabels.map(({ text, x, y, anchor }, i) => <text key={i} x={x} y={y} textAnchor={anchor} fontSize={font + 2} fill={(i === 0) !== level ? CURVE : FLOOR_TEXT}>{text}</text>)}
                {fall === 1 && (fold === 0 || fold === 1) && areaNames(level, cut)}
                {corner && other && areaNames(!level, cutOf(region, !level))}
                <g fill={AREA}>
                  <text
                    x={level ? middle : across + inward * ((DX / 2) * unit + 5)}
                    y={level ? across + (DX / 2) * unit + 10 : middle}
                    textAnchor={level ? 'middle' : inward > 0 ? 'start' : 'end'}
                  >
                    {shownSize(false)}
                  </text>
                  {fall > 0 && (fold === 0 || fold === 1) && <text x={level ? barTip + 17 : across} y={level ? across : barTip + barOut}>{shownSize(signed)}</text>}
                </g>
                {endLabels.map(({ text, x, y, anchor, fill }, i) => <text key={i} x={x} y={y} textAnchor={anchor} fill={fill}>{text}</text>)}
                <text x={level ? left - 17 : across} y={level ? across : svgHeight - 11} fill={HERE}>{level && narrow ? num(marked.t) : `${letter} = ${num(marked.t)}`}</text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: CURVE }} />
            <MathTex tex={highTex + move} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: FLOOR, height: 5 }} />
            <MathTex tex={lowTex + move} /> {level ? 'where strips start' : 'the strips’ floor'}
          </span>
          {fall > 0 && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: EDGE }} />
              {level ? 'length' : region === 'cross' && fold > 0.5 ? '|f − g|' : corner ? 'height' : 'f − g'}
            </span>
          )}
          {region === 'cross' && signed && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 12, background: HATCH, border: `1px solid ${AREA}` }} />
              counts as minus
            </span>
          )}
          <span>{open ? 'Answer the question above first.' : hint}</span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Marked strip</span>
              <span className="mono-val">{letter} = {num(marked.t)}</span>
            </div>
            <input className="range-slider" type="range" min={0} max={strips.length - 1} value={pick} aria-valuetext={`${letter} = ${num(marked.t)}`} onChange={(e) => setView({ ...view, pick: Number(e.target.value) })} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>{level ? 'Slide to the wall' : 'Fall to the floor'}</span>
              <span className="mono-val">{formatNum(fall * 100, 0)}%</span>
            </div>
            <input className="range-slider" type="range" min={0} max={100} step={5} disabled={open} value={Math.round(fall * 100)} onChange={(e) => free({ fall: Number(e.target.value) / 100, fold: 0 })} />
          </label>
          {region === 'lens' && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Move both curves</span>
                <span className="mono-val">{num(shift)}</span>
              </div>
              <input className="range-slider" type="range" min={-4} max={0} step={0.5} disabled={open} value={shift} onChange={(e) => free({ shift: Number(e.target.value) })} />
            </label>
          )}
          {region === 'cross' && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Turn hatched part up</span>
                <span className="mono-val">{formatNum(fold * 100, 0)}%</span>
              </div>
              <input className="range-slider" type="range" min={0} max={100} step={5} disabled={open || fall < 1} value={Math.round(fold * 100)} onChange={(e) => free({ fold: Number(e.target.value) / 100 })} />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Two Curves, One Floor</h2>
        </div>

        <div className="insight-callout" aria-live="polite">
          {open ? 'Answer the question above the picture. Then the strips will show who is right.' : asked && !goal ? asked.lesson(marked) : explain(view, marked)}
        </div>

        {!open && !goal && fall === 1 && (fold === 0 || fold === 1) && (
          <div className="math-readout-box">
            <MathTex tex={integral(view)} />
          </div>
        )}

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {QUESTIONS.map((item, i) => (
              <button key={item.title} type="button" className={`prompt-card ${question === i ? 'is-active' : ''}`} onClick={() => ask(i)}>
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

export default AreasBetweenCurvesViz;
