import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { BOXES, DX_MAX, DX_MIN, areaAt, areaRate, growBox, type Box, type BoxId } from './math';

const SIDE = 'var(--math-secant)';
const TOP = 'var(--math-area)';
const BASE = 'var(--math-curve)';
const SLOPE = 'var(--math-tangent)';
const STEP = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

interface View {
  box: BoxId;
  x: number;
  dx: number;
  /** 0 is true size, 1 is divided by Δx. */
  lens: number;
  guess: boolean;
  /** When set, the area graph is drawn only up to here: the farthest x that P has reached. */
  reach?: number;
}

const START: View = { box: 'square', x: 1, dx: 0.5, lens: 0, guess: false };

const PROMPTS: { title: string; description: string; view: Partial<View> }[] = [
  {
    title: 'Which pieces survive?',
    description: 'A step Δx adds two strips and a corner to the square x². All three vanish with Δx. Predict which ones still count after you divide by Δx. Then slide Divide to the end and shrink Δx.',
    view: {},
  },
  {
    title: 'Is the rate u′ · v′?',
    description: 'This box is always 2 wide, so u′ = 0. Its height grows at v′ = 1. Predict the rate at which its area grows. Slide Divide to the end. Then press Test the guess, and try it on x · x too.',
    view: { box: 'constant' },
  },
  {
    title: 'Build x³ from x² and x',
    description: 'The width x² has slope 2x, and the height x has slope 1. At x = 1, predict the area of each strip after dividing. Then divide and shrink Δx to check. Try x = 0.5 too.',
    view: { box: 'cube' },
  },
  {
    title: 'The width shrinks. Does the box?',
    description: 'Past x = 1.57 the width falls while the height still grows. Predict where the area starts to fall. Then drag P to the right and compare the two strips. The graph is drawn as you go.',
    view: { box: 'wave', x: 1.4, dx: 0.02, lens: 1, reach: 1.4 },
  },
  {
    title: 'Keep the area at 1',
    description: 'The height is x, so the width q must be 1/x. The top gains a strip. Predict what the side must lose, and how fast q must fall. Divide, then shrink Δx.',
    view: { box: 'reciprocal', x: 1.25 },
  },
];

const num = (value: number) => formatNum(value).replace('-', '−');
const SMALL = 0.05;

function explain({ x, dx, lens, guess }: View, box: Box): string {
  const { top, side, areas } = growBox(box, x, dx, 1);
  const rate = areas.top + areas.side + areas.corner;
  if (lens < 1) {
    if (side === 0) {
      if (guess) return 'This box gains only a top strip. The width does not change, so the guess adds nothing. Slide Divide to the end to compare it with the real rate.';
      if (lens > 0) return 'This box gains only a top strip. Dividing by Δx makes the strip thicker, and the run on the graph longer.';
      if (dx <= SMALL) return 'The top strip is almost gone. But the run on the graph is almost gone too. Divide by Δx to see what the strip adds per unit of x.';
      return 'This box gains only a top strip. On the graph, the same area is a height. It lifts P to the level of Q.';
    }
    if (guess) {
      return lens === 0
        ? 'At true size, the dotted guess is exactly the corner. Slide Divide to the end to compare it with the real rate.'
        : 'The guess divides both sides of the corner by Δx, so it grows taller than the real corner. The real corner only gets wider, because its area must be divided only once.';
    }
    if (lens > 0) return 'Dividing by Δx makes each strip thicker, and the run on the graph longer. The corner gets wider but not taller, because its area must be divided only once.';
    if (dx <= SMALL) return 'All three pieces are almost gone. But the run on the graph is almost gone too. Divide by Δx to see what each piece adds per unit of x.';
    if (box.id === 'reciprocal') return 'The top strip is added. The hatched strip is removed, and so is the hatched corner. The area is still 1, so the graph is level.';
    if (side < 0) return 'The width falls during this step, so the side strip is removed. The top strip is added. The colored bars on the graph go up, then down.';
    return 'The area grows by two strips and a corner. On the graph, the same areas are stacked as heights. Together they lift P to the level of Q.';
  }
  if (guess) {
    if (side === 0) return `The width never changes, so the guess is 0. But the top strip still adds area at a rate of ${num(rate)}. The dotted line is level while the graph climbs.`;
    return `The guess is the dotted box, with area ${num(side * top)}. ${side > 0 ? 'Both strips lie outside it' : 'It leaves out both strips'}. The real corner fills only ${num(dx)} of it, and that part goes to 0 with Δx.`;
  }
  if (box.id === 'reciprocal') {
    return dx <= SMALL
      ? `The strip lost at the side now matches the strip gained on top: x · q′ = −q. So q′ = −q/x = −1/x², about ${num(box.du(x))} here.`
      : 'The side strip and the corner together lose what the top gains. Shrink Δx until the corner is gone, and compare the two strips.';
  }
  if (box.id === 'wave' && dx <= SMALL) {
    if (Math.abs(rate) < 0.03) return 'The two strips cancel. The area has stopped growing, and the graph is level here, even though the width has been falling since x = 1.57.';
    if (side > 0) return 'Both strips are added. As P moves toward x = 1.57, the side strip gets thinner because the width is leveling off.';
    return rate > 0
      ? `The width is falling, but the top strip adds more than the side strip removes. The area still grows, at ${num(rate)}.`
      : `The side strip now removes more than the top strip adds. The area falls at ${num(-rate)} per unit of x.`;
  }
  if (dx <= SMALL) {
    if (box.id === 'square') return `The corner has drained away. Two strips are left, each ${num(x)} long and 1 thick, so the slope of x² is 2x. The extra h in the slope ${num(2 * x)} + h was the corner.`;
    if (box.id === 'cube') return `The strips are x · 2x at the side and x² · 1 on top. Together they make 3x², which is ${num(areaRate(box, x))} here. The square gave 2x. What would the box x³ · x give?`;
    return 'Only the top strip is left. It is 2 wide and 1 thick, so the slope of 2x is 2. A constant width only multiplies the rate of the height.';
  }
  if (box.id === 'constant') return 'The width does not change, so there is no side strip and no corner. Shrink Δx: the top strip stays the same.';
  return `Each strip is now as thick as the average slope of its side. The corner is wide too, but only Δv = ${num(box.dv * dx)} tall. Shrink Δx and watch its height.`;
}

export function ProductRuleGeometryViz() {
  const [view, setView] = useState<View>(START);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const { x, dx, lens, guess } = view;
  const box = BOXES[view.box];
  const { u, v, scale, side, top, cornerHeight, areas } = growBox(box, x, dx, lens);
  const divided = lens === 1;
  const removed = side < 0;
  const rates = growBox(box, x, dx, 1);
  const rate = rates.areas.top + rates.areas.side + rates.areas.corner;
  // The numbers stay undivided until the student has divided the picture.
  const shown = divided ? rates.areas : growBox(box, x, dx, 0).areas;
  const total = shown.top + shown.side + shown.corner;
  const guessRate = rates.side * rates.top;
  const w = box.width;

  // The box, with one scale for both sides. The graph stands beside it, or below it on a phone.
  const wide = width >= 560;
  const font = wide ? 13 : 11;
  const left = wide ? 62 : 50;
  const boxRight = wide ? width * 0.6 : width - 10;
  const unit = Math.min((boxRight - left) / box.max.u, (wide ? 350 : 265) / box.max.v);
  const floor = wide ? 412 : 320;
  const bx = (value: number) => left + value * unit;
  const by = (value: number) => floor - value * unit;

  const graphLeft = wide ? boxRight + 38 : 28;
  const graphRight = width - 50;
  const graphTop = wide ? 42 : floor + 80;
  const graphFloor = wide ? floor : graphTop + 190;
  const height = graphFloor + (wide ? 46 : 24);
  const xEnd = box.xMax + 1;
  const gx = (value: number) => graphLeft + (value / xEnd) * (graphRight - graphLeft);
  const gy = (area: number) => graphFloor - (area / box.max.area) * (graphFloor - graphTop);
  const area = u * v;
  const wall = gx(x + 1);
  const runEnd = gx(x + dx * scale);
  const curve = Array.from({ length: 81 }, (_, i) => {
    const t = ((view.reach ?? xEnd) * i) / 80;
    // 1/x · x has no value at 0, and its area is 1 everywhere else.
    return `${i ? 'L' : 'M'}${gx(t).toFixed(2)} ${gy(box.id === 'reciprocal' ? 1 : areaAt(box, t)).toFixed(2)}`;
  }).join('');

  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, ...next }));
  const moveX = (next: number) => setView((prev) => {
    const to = clamp(Math.round(next * 100) / 100, box.xMin, box.xMax);
    return { ...prev, x: to, reach: prev.reach && Math.max(prev.reach, to) };
  });
  const moveDx = (next: number) => change({ dx: clamp(Math.round(next * 100) / 100, DX_MIN, DX_MAX) });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const [where, point] = dragging.current!.split('-');
    const target =
      where === 'box'
        ? ((floor - (event.clientY - rect.top)) / unit - box.v0) / box.dv
        : ((event.clientX - rect.left - graphLeft) / (graphRight - graphLeft)) * xEnd;
    if (point === 'p') moveX(target);
    else moveDx(target - x);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const piece = (x0: number, y0: number, wide: number, tall: number) => ({
    x: bx(Math.min(x0, x0 + wide)), y: by(y0 + tall), width: Math.abs(wide) * unit, height: tall * unit,
  });
  const topRect = piece(0, v, u, top);
  const sideRect = piece(u, 0, side, v);
  const cornerRect = piece(u, v, side, cornerHeight);
  const guessRect = piece(u, v, side, top);
  // A removed corner lies inside the top strip, so the top strip's label goes beside it, or above it and clear of Q in a narrow box.
  const beside = topRect.width - cornerRect.width;
  const topLabel = !removed ? topRect : beside > 75 ? { ...topRect, width: beside } : { ...topRect, height: topRect.height - cornerRect.height - 10 };
  const baseLabel = { x: bx(0), y: by(v), width: (u + Math.min(0, side)) * unit, height: v * unit };
  // Partway, the pieces are neither areas nor rates, so they get a name and no number.
  const partway = lens > 0 && !divided;
  const over = divided ? '/Δx' : '';
  const textWidth = (text: string) => text.length * font * 0.56;
  const label = (rect: { x: number; y: number; width: number; height: number }, name: string, value: string, color: string) => {
    const lines = partway ? [name] : rect.height > font * 2.8 ? [name, value] : [value];
    if (rect.height <= font * 1.3) return null;
    const fitting = lines.filter((line) => textWidth(line) + 8 <= rect.width);
    return fitting.map((line, i) => (
      <text key={line} x={rect.x + rect.width / 2} y={rect.y + rect.height / 2 + font * (0.35 + 1.25 * (i - (fitting.length - 1) / 2))} textAnchor="middle" fontWeight={700} fill={color} {...HALO}>
        {line}
      </text>
    ));
  };

  const tag = `border enlarged ×${Number(scale.toFixed(2))}`;
  const guessLabel = `guess ${num(guessRate)}`;
  const guessX = Math.min(bx(u) + 6, width - 4 - textWidth(guessLabel));
  const tagLift = guess && divided && bx(0) + textWidth(tag) + 6 > guessX ? font * 1.3 : 0;
  // The run's label goes above the run when the axis numbers are just below it, or when the divided secant is level or falls.
  const run = runEnd - gx(x);
  const lane = Math.min(wide ? 9 : 8, run / 3);
  const low = gy(area) + 24 > graphFloor;
  const falls = divided && rate < 0.01;
  const runLabel = low ? { x: gx(x) + run * 0.66, y: gy(area) - 8 } : falls ? { x: gx(x) + (run + 11 - 3 * lane) / 2, y: gy(area) - 14 } : { x: gx(x) + run / 2, y: gy(area) + 21 };
  // The label of the width's change drops to a second row when it would run into the label of the width.
  const widthLabel = `${w} = ${num(u)}`;
  const changeLabel = divided ? `Δ${w}/Δx = ${num(side)}` : lens === 0 && (removed || side * unit > 22) ? `Δ${w}` : '';
  const crowded = ((u + side) / 2) * unit < (textWidth(widthLabel) + textWidth(changeLabel)) / 2 + 8;

  // The same three areas as heights: each bar starts where the one before it ends.
  const steps = [
    { name: 'top', from: 0, change: areas.top, colors: [TOP] },
    { name: 'side', from: areas.top, change: areas.side, colors: [SIDE] },
    { name: 'corner', from: areas.top + areas.side, change: areas.corner, colors: [TOP, SIDE] },
  ];
  // With a tiny Δx, Q covers P on the graph. P goes on top, because Q can still be reached on the enlarged box.
  const pOnTop = divided && dx <= SMALL;
  const end = gy(area + rate * dx * scale);
  const integers = (to: number) => Array.from({ length: Math.floor(to) + 1 }, (_, i) => i);
  const sumParts = [shown.top, shown.side, shown.corner].map((value) => Number(formatNum(value)));
  const equals = Math.abs(sumParts[0] + sumParts[1] + sumParts[2] - Number(formatNum(total))) < 1e-6 ? '=' : '≈';
  const signed = (value: number) => (num(value).startsWith('−') ? num(value).replace('−', '− ') : `+ ${num(value)}`);

  return (
    // The font draws "2x" as "2×" unless its contextual alternates are off.
    <div className="viz-workspace" style={{ fontFeatureSettings: '"calt" 0' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Width times height">
            {Object.values(BOXES).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item.id === box.id ? 'is-selected' : ''}`}
                aria-pressed={item.id === box.id}
                onClick={() => {
                  change({ box: item.id, x: item.start, reach: undefined });
                  setActive(null);
                }}
              >
                {item.id === 'wave' ? 'wave · line' : item.label}
              </button>
            ))}
          </div>
          <button type="button" className={`btn btn-sm ${guess ? 'is-selected' : ''}`} aria-pressed={guess} onClick={() => change({ guess: !guess })}>
            Test the guess {w}′ · v′
          </button>
        </div>

        {box.id === 'square' && (
          <div className="insight-callout">
            <strong>Which piece vanishes fastest?</strong> Halve Step Δx with Divide at the left.
            Compare the two strips and the corner. Then slide Divide all the way right and try again.
            <details style={{ marginTop: '0.5rem' }}>
              <summary style={{ cursor: 'pointer' }}>Reveal explanation</summary>
              Each strip has area x · Δx. Halving Δx halves each strip, but the corner
              shrinks in both directions. Its area (Δx)² falls to a quarter.
              After dividing by Δx, each strip contributes x and the corner contributes Δx.
              As Δx approaches zero, the two strips leave a slope of 2x.
            </details>
          </div>
        )}
        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging.current && drag(event)}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={`A box ${num(u)} wide and ${num(v)} tall at x = ${num(x)}. A step of ${num(dx)} changes its area ${divided ? 'at a rate of' : 'by'} ${num(shown.top)} from the top strip, ${num(shown.side)} from the side strip and ${num(shown.corner)} from the corner. The total is ${num(total)}${divided ? ', the slope of line PQ on the graph of area against x' : ''}.`}
          >
            <defs>
              {[SIDE, TOP].map((color, i) => (
                <pattern key={color} id={`${uid}-${i}`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform={`rotate(${i ? -45 : 45})`}>
                  <line x1={0} x2={0} y1={0} y2={7} stroke={color} strokeWidth={2.4} />
                </pattern>
              ))}
              <clipPath id={`${uid}-graph`}>
                <rect x={graphLeft} y={graphTop - 8} width={graphRight - graphLeft + 1} height={graphFloor - graphTop + 8} />
              </clipPath>
            </defs>

            <g fontWeight={600} fill="var(--text-primary)">
              <text x={14} y={20}>{w} · v = {box.label}</text>
              <text x={graphLeft - 14} y={wide ? 20 : graphTop - 22}>area = {box.areaLabel}</text>
            </g>

            {/* The box */}
            <rect x={bx(0)} y={by(v)} width={u * unit} height={v * unit} fill={BASE} fillOpacity={0.12} stroke={BASE} strokeWidth={2} />
            <rect {...topRect} fill={TOP} fillOpacity={0.26} stroke={TOP} strokeWidth={1.6} />
            <rect {...sideRect} fill={SIDE} fillOpacity={0.26} stroke={SIDE} strokeWidth={1.6} />
            {removed && <rect {...sideRect} fill={`url(#${uid}-0)`} fillOpacity={0.5} />}
            {!removed && <rect {...cornerRect} fill={TOP} fillOpacity={0.3} />}
            <rect {...cornerRect} fill={SIDE} fillOpacity={0.4} stroke="var(--text-primary)" strokeWidth={1.4} strokeDasharray="4 3" />
            {removed && <rect {...cornerRect} fill={`url(#${uid}-0)`} fillOpacity={0.8} />}
            {lens > 0 && (
              <>
                <rect x={bx(0)} y={by(v + cornerHeight)} width={box.u(x + dx) * unit} height={(v + cornerHeight) * unit} fill="none" stroke={STEP} strokeWidth={1.4} />
                <text x={bx(0)} y={by(v + top) - 12 - tagLift} fontWeight={700} fill={LABEL} {...HALO}>{tag}</text>
              </>
            )}
            {guess && <rect {...guessRect} fill="none" stroke={GUESS} strokeWidth={2.4} strokeDasharray="3 5" />}

            {label(baseLabel, 'area', num(area), BASE)}
            {label(topLabel, partway ? 'top strip' : `${w} · Δv${over}`, num(areas.top), TOP)}
            {label(sideRect, partway ? 'side strip' : `v · Δ${w}${over}`, num(areas.side), SIDE)}
            {label(cornerRect, 'corner', num(areas.corner), 'var(--text-primary)')}
            {guess && divided && (
              <text x={guessX} y={guessRect.y - 7} fontWeight={700} fill={LABEL} {...HALO}>
                {guessLabel}
              </text>
            )}

            {/* Side lengths. A thickness divided by Δx is a slope. */}
            <g fontWeight={700} strokeWidth={2.5}>
              <line x1={bx(0)} x2={bx(u)} y1={floor + 9} y2={floor + 9} stroke={SIDE} />
              <text x={bx(u / 2)} y={floor + 25} textAnchor="middle" fill={SIDE}>{widthLabel}</text>
              <line x1={left - 9} x2={left - 9} y1={by(0)} y2={by(v)} stroke={TOP} />
              <text x={left - 15} y={by(v / 2)} textAnchor="end" fill={TOP}>v =</text>
              <text x={left - 15} y={by(v / 2) + font * 1.2} textAnchor="end" fill={TOP}>{num(v)}</text>
              {side !== 0 && (
                <>
                  <line x1={bx(u)} x2={bx(u + side)} y1={floor + (removed ? 32 : 9)} y2={floor + (removed ? 32 : 9)} stroke={divided ? SLOPE : SIDE} />
                  <text x={removed ? bx(u) + 6 : bx(u + side / 2)} y={floor + (removed ? 36 : crowded ? 41 : 25)} textAnchor={removed ? 'start' : 'middle'} fill={divided ? SLOPE : SIDE}>
                    {changeLabel}
                  </text>
                </>
              )}
              <line x1={left - 9} x2={left - 9} y1={by(v)} y2={by(v + top)} stroke={divided ? SLOPE : TOP} />
              {divided ? (
                <g textAnchor="end" fill={SLOPE}>
                  <text x={left - 15} y={by(v + top / 2)}>Δv/Δx</text>
                  <text x={left - 15} y={by(v + top / 2) + font * 1.2}>{num(top)}</text>
                </g>
              ) : (
                lens === 0 && top * unit > 12 && <text x={left - 15} y={by(v + top / 2) + 4} textAnchor="end" fill={TOP}>Δv</text>
              )}
            </g>

            {/* The area graph */}
            <g stroke="var(--math-grid-major)">
              {integers(xEnd).map((t) => (
                <line key={t} x1={gx(t)} x2={gx(t)} y1={graphTop} y2={graphFloor} stroke={t === 0 ? 'var(--math-axis)' : undefined} />
              ))}
              {integers(box.max.area).map((t) => (
                <line key={t} x1={graphLeft} x2={graphRight} y1={gy(t)} y2={gy(t)} stroke={t === 0 ? 'var(--math-axis)' : undefined} />
              ))}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {integers(xEnd).map((t) => (
                <text key={t} x={gx(t)} y={graphFloor + 16} textAnchor="middle">{t}</text>
              ))}
              {integers(box.max.area).slice(1).map((t) => (
                <text key={t} x={graphLeft - 6} y={gy(t) + 4} textAnchor="end">{t}</text>
              ))}
              <text x={graphRight + 8} y={graphFloor + 16}>x</text>
              <text x={wall} y={graphTop - 11} textAnchor="middle">wall</text>
            </g>
            <g clipPath={`url(#${uid}-graph)`}>
              <line x1={wall} x2={wall} y1={graphTop} y2={graphFloor} stroke={LABEL} strokeWidth={2} />
              <polygon points={`${gx(x)},${gy(area)} ${runEnd},${gy(area)} ${runEnd},${end}`} fill={SLOPE} fillOpacity={0.12} />
              <path d={curve} fill="none" stroke={BASE} strokeWidth={2.8} />
              {guess && divided && <line x1={gx(x - 3)} x2={wall} y1={gy(area - 3 * guessRate)} y2={gy(area + guessRate)} stroke={GUESS} strokeWidth={2.4} strokeDasharray="3 5" />}
              <line x1={gx(x - 3)} x2={wall} y1={gy(area - 3 * rate)} y2={gy(area + rate)} stroke={SLOPE} strokeWidth={2} strokeDasharray={dx <= SMALL ? undefined : '8 5'} />
              <line x1={gx(x)} x2={runEnd} y1={gy(area)} y2={gy(area)} stroke={SIDE} strokeWidth={3} />
              {steps.map(({ name, from, change: by, colors }, i) => {
                const rect = { x: runEnd - lane * (3 - i), y: Math.min(gy(area + from), gy(area + from + by)), width: lane, height: Math.abs(gy(by) - gy(0)) };
                return (
                  <g key={name}>
                    <rect {...rect} fill="var(--math-canvas-bg)" />
                    {colors.map((color) => <rect key={color} {...rect} fill={by < 0 ? `url(#${uid}-0)` : color} fillOpacity={colors.length > 1 ? 0.55 : 0.8} />)}
                    <rect {...rect} fill="none" stroke={colors.length > 1 ? 'var(--text-primary)' : colors[0]} strokeDasharray={colors.length > 1 ? '3 2' : undefined} />
                  </g>
                );
              })}
            </g>
            <g fontWeight={700} {...HALO}>
              <text {...runLabel} textAnchor="middle" fill={SIDE}>
                {divided ? '1' : lens === 0 && run > (low ? 60 : 16) ? 'Δx' : ''}
              </text>
              {divided && <text x={wall + 6} y={end + (Math.abs(rate) < 0.3 ? -7 : 4)} fill={SLOPE}>{num(rate)}</text>}
            </g>

            {/* P is the box now. Q is the box after the step. */}
            {([
              ['box-p', bx(u), by(v), BASE, 11],
              ['graph-p', gx(x), gy(area), BASE, 11],
              ['box-q', bx(u + side), by(v + cornerHeight), STEP, 9],
              ['graph-q', gx(x + dx), gy(areaAt(box, x + dx)), STEP, 9],
            ] as const).slice().sort(([a], [b]) => (pOnTop ? b.localeCompare(a) : 0)).map(([name, cx, cy, color, r]) => (
              <g key={name} data-drag={name} style={{ cursor: name.startsWith('box') ? 'ns-resize' : 'ew-resize', touchAction: 'none' }}>
                <circle cx={cx} cy={cy} r={18} fill="transparent" />
                <circle cx={cx} cy={cy} r={r} fill={color} {...RING} />
                <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">
                  {name.slice(-1).toUpperCase()}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="viz-legend">
          {lens === 0
            ? 'P is the box at x, and Q is the box at x + Δx.'
            : 'P is the box at x. The thin outline is the real box at x + Δx. On the box, Q marks the enlarged corner.'}{' '}
          Drag P or Q in either picture. Each strip of the box is a bar of the same color on the graph. {removed && 'Hatching means removed. '}The wall is 1 unit to the right of P.
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Divide by Δx</span>
              <span className="mono-val">{divided ? `÷ ${num(dx)}` : `×${num(scale)}`}</span>
            </div>
            <input className="range-slider" type="range" min={0} max={1} step={0.02} value={lens} aria-valuetext={`Border enlarged ${num(scale)} times`} onChange={(e) => change({ lens: Number(e.target.value) })} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Step Δx</span>
              <span className="mono-val">{num(dx)}</span>
            </div>
            <input className="range-slider" type="range" min={DX_MIN} max={DX_MAX} step={0.01} value={dx} onChange={(e) => moveDx(Number(e.target.value))} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Position x</span>
              <span className="mono-val">{num(x)}</span>
            </div>
            <input className="range-slider" type="range" min={box.xMin} max={box.xMax} step={0.01} value={x} onChange={(e) => moveX(Number(e.target.value))} />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">What a Step Adds to a Box</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Change in area{divided && ' ÷ Δx'}</span>
            <span>
              <b style={{ color: TOP }}>{num(shown.top)}</b> <b style={{ color: SIDE }}>{signed(shown.side)}</b> {signed(shown.corner)} {equals}{' '}
              <b style={{ color: divided ? SLOPE : undefined }}>{num(total)}</b>
            </span>
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>As Δx → 0</span>
            {divided && dx <= SMALL ? (
              <MathTex tex={box.id === 'reciprocal' ? String.raw`q\,v' + v\,q' = 0` : String.raw`(uv)' = u\,v' + v\,u' ${Math.abs(areaRate(box, x) * 100 - Math.round(areaRate(box, x) * 100)) < 1e-6 ? '=' : String.raw`\approx`} ${formatNum(areaRate(box, x))}`} />
            ) : (
              <span>divide, then shrink Δx</span>
            )}
          </div>
          {box.id === 'reciprocal' && divided && dx <= SMALL && (
            <>
              <p style={{ margin: 0 }}>If the area A changes too, the side strip is the total change A′ minus the top strip. Here A′ = 0.</p>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>Side strip</span>
                <span><b style={{ color: SIDE }}>v · q′</b> = A′ − <b style={{ color: TOP }}>q · v′</b></span>
              </div>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>Divide by its length v</span>
                <span><b style={{ color: SLOPE }}>q′</b> = (A′ − <b style={{ color: TOP }}>q · v′</b>) / v</span>
              </div>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>Put q = A/v</span>
                <MathTex tex={String.raw`\left(\frac{A}{v}\right)' = \frac{A'v - A\,v'}{v^2}`} />
              </div>
            </>
          )}
        </div>

        <div className="insight-callout" aria-live="polite">
          {explain(view, box)}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then drag
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${active === i ? 'is-active' : ''}`}
                style={{ fontFeatureSettings: 'inherit' }}
                onClick={() => {
                  setView({ ...START, ...item.view });
                  setActive(i);
                }}
              >
                <span className="prompt-title">{i + 1}. {item.title}</span>
                <span className="prompt-desc">{item.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default ProductRuleGeometryViz;
