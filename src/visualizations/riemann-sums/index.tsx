import { useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { useRouter } from '../../lib/router';
import { buildPolylinePath, buildTicks, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  heightOf, MAX_N, PRESETS, sharedHeight, signedParts, sliceCountAt, slices, sum, towerHeight,
  type Preset, type PresetId, type Rule, type Slice,
} from './math';

const RULES: Rule[] = ['left', 'right', 'midpoint', 'trapezoid'];
const DOUBLINGS = [4, 8, 16, 32];
/** The totals share one scale on every curve, starting at 0. */
const TOTAL_MAX = 7.2;
/** From here on the picture shows the number that the totals close in on. */
const CLOSE_N = 32;

const num = (value: number, digits?: number) => formatNum(value, digits).replace('-', '−');

const PREDICT: Record<PresetId, {
  ask: string; choices: string[]; right: number;
  ready: (n: number, slide: number) => boolean;
  todo: (n: number, slide: number) => string;
  result: (n: number) => string;
}> = {
  rising: {
    ask: 'With 4 slices, the light pieces add up to about 1.37. What will they add up to with 8 slices?',
    choices: ['More: twice as many pieces', 'Still 1.37', 'Half: 0.68'], right: 2,
    ready: (n, slide) => n >= 8 && slide === 1,
    todo: (n, slide) => {
      if (n >= 8) return 'With 8 slices they add up to about 0.68. Why exactly half? Slide the light pieces until they stack.';
      if (slide < 1) return 'First slide the light pieces to the right until they stack. Then go to 8 slices.';
      return 'Now go to 8 slices. Watch the width and the height of the stack.';
    },
    result: () => 'With 8 slices it is about 0.68. There are twice as many pieces, but their stack is just as tall as the dashed 4-slice stack and half as wide.',
  },
  turning: {
    ask: 'With 4 slices, the left total and the right total are both 4.10. Is the area 4.10?',
    choices: ['Yes, they agree', 'No'], right: 1,
    ready: (n) => n >= 8,
    todo: () => 'Now add slices and watch the left total.',
    result: (n) =>
      `Left and right still agree, but on a smaller number. Two totals can agree and both be wrong.${n < CLOSE_N ? ' Go on to 32 slices to see the area.' : ''}`,
  },
  crossing: {
    ask: 'The curve falls from 2.00 to −1.15. How tall will the stack of light pieces be?',
    choices: ['0.85', '2.00', '3.15'], right: 2,
    ready: (_, slide) => slide === 1,
    todo: () => 'Now slide the pieces to the left.',
    result: () => 'It is 3.15 tall. The stack covers the whole drop, 2.00 above the axis and 1.15 below it.',
  },
};

const RULE_NOTE: Record<Rule, string | Record<PresetId, string>> = {
  left: {
    rising: 'Left heights are too low on a rising curve. This total is the solid part alone.',
    turning: 'Left heights are too high while the curve falls and too low while it rises. The errors hide each other, but they do not cancel exactly.',
    crossing: 'Left heights are too high on a falling curve. Above the axis it adds the light parts. Below the axis its rectangles stop short of the curve, so it subtracts too little.',
  },
  right: {
    rising: 'Right heights are too high on a rising curve. This total includes every light piece.',
    turning: 'Right heights are too low while the curve falls and too high while it rises. The errors hide each other, but they do not cancel exactly.',
    crossing: 'Right heights are too low on a falling curve. Above the axis it leaves out the light parts. Below the axis its rectangles reach past the curve, so it subtracts too much.',
  },
  midpoint: 'Each top cuts across the curve, so it is too high on one side and too low on the other. The two nearly cancel.',
  trapezoid: 'Each slanted top cuts a light piece from corner to corner. This total keeps exactly half of the light area.',
};

function pictureNote({ id }: Preset, n: number, slide: number, low: string, high: string): string {
  if (slide < 1) {
    const rule = 'The left total uses the curve’s height at the left edge of each slice. The right total uses the height at the right edge.';
    return {
      rising: `${rule} This curve rises, so the left rectangles (solid) fit under it, and the right ones (solid and light) cover it. The area is between ${low} and ${high}. Slide the light pieces to the right until they stack.`,
      turning: `Each slice has a left height and a right height. The lower one gives the solid rectangle, and the light piece reaches up to the other. So the area is between ${low} and ${high}. Slide the light pieces outward: falling ones go left, rising ones go right.`,
      crossing: `${rule} Below the axis, area counts as negative: the right total subtracts all the red. The net area is between ${low} and ${high}. Slide the light pieces to the left until they stack.`,
    }[id];
  }
  if (id === 'turning') {
    return 'Right minus left is the right tower minus the left tower. They match, so it is always 0. The real room for error is both towers together. Split a curve where it turns, and each part gets its own tower.';
  }
  const meet = 'One slice’s right height is the next slice’s left height, so the pieces stack with no gaps.';
  const signs = id === 'crossing'
    ? ' Above the axis, left adds these parts. Below it, right subtracts them. Either way, left minus right is the whole tower.'
    : '';
  return `${meet}${signs} ${
    n < 8
      ? 'Add slices. Does the tower get shorter, thinner or both?'
      : `The tower is as tall as the curve’s whole ${id === 'rising' ? 'climb' : 'drop'}, whatever the number of slices. More slices make it thinner, never taller.`
  }`;
}

export function RiemannSumsViz() {
  const { route } = useRouter();
  const preview = route.kind === 'section' && route.sectionSlug.startsWith('2-1-');
  const [preset, setPreset] = useState(PRESETS[0]);
  const [n, setN] = useState(4);
  // 0 leaves the light pieces in place, 1 stacks them.
  const [slide, setSlide] = useState(0);
  const [rule, setRule] = useState<Rule | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  // Sticky, so the area stays marked when the student goes back to wide slices.
  const [found, setFound] = useState(false);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ slice: Slice | null; startX: number; startSlide: number } | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it; a touch anywhere else scrolls the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-drag]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  const { a, b, bounds, minN, stepN } = preset;
  const crossing = preset.id === 'crossing';
  // The signed total needs two more lanes in the strip.
  const signedRoom = crossing ? 34 : 0;
  const plotHeight = (width * (bounds.yMax - bounds.yMin)) / (bounds.xMax - bounds.xMin);
  const plot = createPlotTransform(bounds, width, plotHeight);
  const { toScreenX: sx, toScreenY: sy } = plot;
  const height = plotHeight + (preview ? 122 : 142) + signedRoom;
  const dx = (b - a) / n;
  const all = slices(preset, n);
  const lower = sum(preset, n, 'lower');
  const upper = sum(preset, n, 'upper');
  const signed = signedParts(preset, n);
  // One slice shows where its two heights come from. Labels sit on the open side of the curve.
  const sample = all[crossing ? Math.floor(n / 2) - 1 : n - 1];
  const names = { rising: ['left', 'right'], turning: ['lower', 'upper'], crossing: ['right', 'left'] }[preset.id];
  const earlier = DOUBLINGS.filter((m) => m < n);
  const towers = preset.parts.map((part) => {
    const heights = [preset.f(part.from), preset.f(part.to)];
    return {
      ...part,
      dir: Math.sign(part.edge - (part.from + part.to) / 2),
      heights,
      top: Math.max(...heights),
      bottom: Math.min(...heights),
    };
  });

  const changeN = (next: number) => {
    const value = clamp(next, minN, MAX_N);
    setN(value);
    if (value >= CLOSE_N) setFound(true);
  };
  const choose = (next: Preset) => {
    setPreset(next);
    setN(4);
    setSlide(0);
    setGuess(null);
    setFound(false);
    setRule(next.id === 'turning' ? 'left' : null);
  };

  const worldX = (event: React.PointerEvent) =>
    plot.toWorldX(event.clientX - svgRef.current!.getBoundingClientRect().left);
  /** Where the left side of a stacked piece goes. */
  const stackedX = ({ part }: Slice) => (part.edge > part.from ? part.edge : part.edge - dx);
  const dragTo = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const { slice, startX, startSlide } = drag.current;
    if (!slice) changeN(sliceCountAt(preset, worldX(event) + startX));
    else setSlide(clamp(startSlide + (worldX(event) - startX) / (stackedX(slice) - slice.x0), 0, 1));
  };
  const grab = (event: React.PointerEvent, slice: Slice | null) => {
    svgRef.current!.setPointerCapture(event.pointerId);
    const x = worldX(event);
    drag.current = { slice, startX: slice ? x : a + dx - x, startSlide: slide };
  };

  const label = {
    fontSize: 11, fontWeight: 700, fontFamily: 'var(--font-mono)',
    stroke: 'var(--math-canvas-bg)', strokeWidth: 4, paintOrder: 'stroke',
  } as const;
  const box = (x: number, w: number, y0: number, y1: number) => ({
    x: sx(x), width: sx(x + w) - sx(x), y: sy(Math.max(y0, y1)), height: Math.abs(sy(y0) - sy(y1)),
  });
  const light = {
    fill: 'var(--math-area)', fillOpacity: 0.16, stroke: 'var(--math-area)', strokeWidth: n > 24 ? 0.7 : 1.3,
  };

  const curve = Array.from({ length: 121 }, (_, i) => {
    const x = a + (i / 120) * (b - a);
    return { x, y: preset.f(x) };
  });

  const tx = (value: number) => (value / TOTAL_MAX) * width;
  // Keeps both totals inside the stage on a phone.
  const totalSize = width < 400 ? 10 : 11;
  const barY = plotHeight + 88 + signedRoom;
  const rowY = (i: number) => barY - 12 - (earlier.length - i) * 11;
  const ruleTotal = rule && sum(preset, n, rule);
  const same = preset.id === 'turning' && (rule === 'left' || rule === 'right');
  const showRuleMark = ruleTotal !== null && (same || rule === 'midpoint' || rule === 'trapezoid');

  const ruleNote = rule && RULE_NOTE[rule];
  const areaName = crossing ? 'net area' : 'area';
  const predict = PREDICT[preset.id];
  const settled = guess !== null && predict.ready(n, slide);
  const heightsSum = preset.parts.map((part) => num(towerHeight(preset, part))).join(' + ');

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        {!preview && (
          <div className="viz-toolbar">
            <div className="preset-pills" role="group" aria-label="Choose a curve">
              {PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm ${preset === item ? 'is-selected' : ''}`}
                  aria-pressed={preset === item}
                  onClick={() => choose(item)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="preset-pills" role="group" aria-label="Outline one rule">
              {RULES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`btn btn-sm ${rule === item ? 'is-selected' : ''}`}
                  aria-pressed={rule === item}
                  onClick={() => setRule(rule === item ? null : item)}
                >
                  {item[0].toUpperCase() + item.slice(1)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginBottom: '0.75rem' }}>
          <p style={{ margin: '0 0 0.5rem' }}>
            <strong>Predict:</strong> {predict.ask}
          </p>
          <div className="preset-pills" role="group" aria-label="Your prediction">
            {predict.choices.map((choice, i) => (
              <button
                key={choice}
                type="button"
                className={`btn btn-sm ${guess === i ? 'is-selected' : ''}`}
                aria-pressed={guess === i}
                disabled={settled}
                onClick={() => setGuess(i)}
              >
                {choice}
              </button>
            ))}
          </div>
          <p aria-live="polite" style={{ margin: '0.5rem 0 0', minHeight: '3em' }}>
            {guess === null ? 'Choose one, then test it.' : settled ? `${guess === predict.right ? 'Correct.' : 'Not this time.'} ${predict.result(n)}` : predict.todo(n, slide)}
          </p>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={`${n} slices under a curve. The ${names[0]} total is ${num(lower, 3)} and the ${names[1]} total is ${num(upper, 3)}.`}
            onPointerMove={dragTo}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            {/* Own grid: the shared one writes its x labels inside the rectangles */}
            <g stroke="var(--math-grid-major)">
              {buildTicks(bounds.xMin, bounds.xMax, 0.5).map((x) => (
                <line key={x} x1={sx(x)} x2={sx(x)} y1={0} y2={plotHeight} />
              ))}
              {buildTicks(bounds.yMin, bounds.yMax, 0.5).map((y) => (
                <line key={y} x1={0} x2={width} y1={sy(y)} y2={sy(y)} />
              ))}
              <path d={`M0 ${sy(0)}H${width}M${sx(0)} 0V${plotHeight}`} stroke="var(--math-axis)" strokeWidth={1.6} />
            </g>

            {/* The part that both rectangles cover, and under it all that the lower total subtracts */}
            {all.map((slice) => {
              const shared = sharedHeight(slice);
              const low = Math.min(slice.left, slice.right);
              const color = shared < 0 ? 'var(--math-tangent)' : 'var(--math-area)';
              return (
                <g key={slice.x0}>
                  {low < 0 && <rect {...box(slice.x0, dx, 0, low)} {...light} fill="var(--math-tangent)" stroke="var(--math-tangent)" />}
                  <rect
                    {...box(slice.x0, dx, 0, shared)}
                    fill={color}
                    fillOpacity={0.42}
                    stroke={color}
                    strokeWidth={light.strokeWidth}
                  />
                </g>
              );
            })}

            {/* Towers from earlier slice counts, and the levels that every tower reaches */}
            {slide > 0 &&
              towers.map((tower) => (
                <g key={tower.edge} fill="none" stroke="var(--math-area)">
                  {earlier.map((m) => {
                    const w = (b - a) / m;
                    return (
                      <rect
                        key={m}
                        {...box(tower.dir > 0 ? tower.edge : tower.edge - w, w, tower.bottom, tower.top)}
                        strokeOpacity={0.4 * slide}
                        strokeDasharray="3 4"
                      />
                    );
                  })}
                  {[tower.from, tower.to].map((x, i) => (
                    <line
                      key={x}
                      x1={sx(x)}
                      x2={sx(tower.edge)}
                      y1={sy(tower.heights[i])}
                      y2={sy(tower.heights[i])}
                      strokeOpacity={0.8 * slide}
                      strokeWidth={1.5}
                      strokeDasharray="6 4"
                    />
                  ))}
                </g>
              ))}

            {/* The light pieces: they move sideways and keep their heights */}
            {all.map((slice) => (
              <g key={slice.x0} data-drag style={{ cursor: 'ew-resize' }} onPointerDown={(event) => grab(event, slice)}>
                {slide > 0 && (
                  <rect
                    {...box(slice.x0, dx, slice.left, slice.right)}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeOpacity={0.35}
                    strokeDasharray="2 3"
                    pointerEvents="none"
                  />
                )}
                {/* In place, the part below zero shows its red. It turns light green as it joins the stack. */}
                {[[0, 1], [-1, slide]].map(([side, opacity]) => {
                  const clip = (y: number) => (side < 0 ? Math.min(y, 0) : Math.max(y, 0));
                  const [y0, y1] = [clip(slice.left), clip(slice.right)];
                  return y0 !== y1 && (
                    <rect key={side} {...box(slice.x0 + slide * (stackedX(slice) - slice.x0), dx, y0, y1)} {...light} opacity={opacity} />
                  );
                })}
              </g>
            ))}

            <path
              d={buildPolylinePath(curve, plot)}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              pointerEvents="none"
              style={{ filter: 'var(--math-glow)' }}
            />

            {crossing && (
              <text x={sx(2.8)} y={sy(-0.25) + 7} textAnchor="middle" fontSize={22} fontWeight={700} fill="var(--text-primary)" pointerEvents="none">
                −
              </text>
            )}

            {!rule && n <= 8 && (
              <g pointerEvents="none">
                {([['left', sample.x0, sample.x1], ['right', sample.x1, sample.x0]] as const).map(([side, x, far]) => (
                  <g key={side}>
                    <path d={`M${sx(x)} ${sy(0)}V${sy(sample[side])}H${sx(far)}`} fill="none" stroke="var(--math-area)" strokeWidth={2.6} />
                    <circle cx={sx(x)} cy={sy(sample[side])} r={4.5} fill="var(--math-curve)" />
                    <text
                      x={sx(x) + (crossing ? 5 : -5)}
                      y={sy(sample[side]) - 9}
                      textAnchor={crossing ? 'start' : 'end'}
                      {...label}
                      fill="var(--math-area)"
                    >
                      {side} height
                    </text>
                  </g>
                ))}
              </g>
            )}

            {/* One rule, outlined over the pair */}
            {rule && (
              <g pointerEvents="none">
                {all.map((slice) => {
                  const h = heightOf(preset, slice, rule);
                  const [y0, y1] = rule === 'trapezoid' ? [slice.left, slice.right] : [h, h];
                  const dots = {
                    left: [slice.x0], right: [slice.x1], midpoint: [slice.x0 + dx / 2], trapezoid: [slice.x0, slice.x1],
                  }[rule];
                  return (
                    <g key={slice.x0}>
                      <path
                        d={`M${sx(slice.x0)} ${sy(0)}V${sy(y0)}L${sx(slice.x1)} ${sy(y1)}V${sy(0)}`}
                        fill="none"
                        stroke="var(--math-area)"
                        strokeWidth={n > 24 ? 1.2 : 2.6}
                      />
                      {n <= 24 && dots.map((x) => (
                        <circle key={x} cx={sx(x)} cy={sy(preset.f(x))} r={4} fill="var(--math-curve)" />
                      ))}
                    </g>
                  );
                })}
              </g>
            )}

            {slide === 1 &&
              towers.map((tower) => {
                const anchor = tower.dir > 0 ? 'start' : 'end';
                return (
                  <g key={tower.edge} pointerEvents="none">
                    <text x={sx(tower.edge)} y={sy(tower.top) - 8} textAnchor={anchor} {...label} fill="var(--math-area)">
                      {num(tower.top - tower.bottom)} tall
                    </text>
                    <line
                      x1={sx(tower.edge)}
                      x2={sx(tower.edge + tower.dir * dx)}
                      y1={sy(tower.bottom) + 5}
                      y2={sy(tower.bottom) + 5}
                      stroke="var(--math-secant)"
                      strokeWidth={4}
                    />
                    <text x={sx(tower.edge + tower.dir * dx) + 4 * tower.dir} y={sy(tower.bottom) + 9} textAnchor={anchor} {...label} fill="var(--math-secant)">
                      Δx
                    </text>
                  </g>
                );
              })}

            <g {...label} fontWeight={400} fill="var(--math-axis-label)" pointerEvents="none">
              {[...new Set([...buildTicks(a, b, 1), b])].map((x) => {
                // At the end of a red region, the label moves to the clear side.
                const beside = preset.f(x) < 0;
                return (
                  <text key={x} x={sx(x) + (beside ? 5 : 0)} y={sy(0) + 21} textAnchor={beside ? 'start' : 'middle'}>
                    {num(x, Number.isInteger(x) ? 0 : 1)}
                  </text>
                );
              })}
              {/* At the left edge and under the line, clear of the height and tower labels on a phone */}
              {buildTicks(bounds.yMin, bounds.yMax, 1).filter(Boolean).map((y) => (
                <text key={y} x={4} y={sy(y) + 12}>{num(y, 0)}</text>
              ))}
              <text x={width - 6} y={sy(0) + 16} textAnchor="end">x</text>
              <text x={sx(0) - 7} y={13} textAnchor="end">y</text>
            </g>

            {/* The first divider sets Δx, and so every slice */}
            <line x1={sx(a)} x2={sx(a + dx)} y1={sy(0)} y2={sy(0)} stroke="var(--math-secant)" strokeWidth={4} />
            <g
              data-drag
              role="slider"
              tabIndex={0}
              aria-label="First divider, sets the slice width"
              aria-valuemin={(b - a) / MAX_N}
              aria-valuemax={(b - a) / minN}
              aria-valuenow={dx}
              aria-valuetext={`Slice width ${num(dx, 3)}, ${n} slices`}
              style={{ cursor: 'ew-resize' }}
              onPointerDown={(event) => grab(event, null)}
              onKeyDown={(event) => {
                const by = { ArrowRight: -stepN, ArrowUp: -stepN, ArrowLeft: stepN, ArrowDown: stepN }[event.key];
                if (!by) return;
                event.preventDefault();
                changeN(n + by);
              }}
            >
              <circle cx={sx(a + dx)} cy={sy(0)} r={20} fill="transparent" />
              <circle
                cx={sx(a + dx)}
                cy={sy(0)}
                r={8}
                fill="var(--math-secant)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
            </g>

            {/* The same solid and light areas, laid out as lengths */}
            <g pointerEvents="none">
              <line x1={0} x2={width} y1={plotHeight} y2={plotHeight} stroke="var(--math-grid-major)" />
              {earlier.map((m, i) => {
                const [lo, hi] = [tx(sum(preset, m, 'lower')), tx(sum(preset, m, 'upper'))];
                return (
                  <g key={m}>
                    <rect x={lo} width={hi - lo} y={rowY(i)} height={7} fill="var(--math-area)" fillOpacity={0.16} />
                    <text x={hi + 6} y={rowY(i) + 7} fontSize={10} fontFamily="var(--font-mono)" fill="var(--math-axis-label)">
                      {m} slices
                    </text>
                  </g>
                );
              })}
              {crossing ? (
                <>
                  {/* Out by the area above zero, back by the area below it */}
                  <rect x={0} width={tx(signed.above)} y={plotHeight + 24} height={14} fill="var(--math-area)" fillOpacity={0.42} />
                  <rect
                    x={tx(lower)} width={tx(signed.below)} y={plotHeight + 40} height={14}
                    fill="var(--math-tangent)" fillOpacity={0.16} stroke="var(--math-tangent)" strokeWidth={1.3}
                  />
                  <rect
                    x={tx(signed.above - signed.belowShared)} width={tx(signed.belowShared)} y={plotHeight + 40} height={14}
                    fill="var(--math-tangent)" fillOpacity={0.42}
                  />
                  <line x1={tx(lower)} x2={tx(lower)} y1={plotHeight + 54} y2={barY} stroke="var(--math-tangent)" strokeDasharray="3 3" />
                </>
              ) : (
                <rect x={0} width={tx(lower)} y={barY} height={20} fill="var(--math-area)" fillOpacity={0.42} />
              )}
              <rect x={tx(lower)} width={tx(upper - lower)} y={barY} height={20} {...light} strokeWidth={1.3} />
              <text x={tx(lower) - 4} y={barY + 14} textAnchor="end" {...label} fontSize={totalSize} strokeWidth={0} fill="var(--text-primary)">
                {names[0]} {num(lower, 3)}
              </text>
              <text x={tx(upper) + 4} y={barY + 14} {...label} fontSize={totalSize} fill="var(--text-primary)">
                {names[1]} {num(upper, 3)}
              </text>
              {!found && (
                <text x={8} y={plotHeight + 18} fontSize={11} fontFamily="var(--font-mono)" fill="var(--math-axis-label)">
                  {crossing ? 'signed totals, as lengths' : 'the same areas, as lengths'}
                </text>
              )}
              {found && (
                <>
                  <line x1={tx(preset.area)} x2={tx(preset.area)} y1={plotHeight + 20} y2={barY + 26} stroke="var(--math-curve)" strokeWidth={2} />
                  <text x={tx(preset.area)} y={plotHeight + 15} textAnchor="middle" {...label} fill="var(--math-curve)">
                    {areaName} {num(preset.area, 3)}
                  </text>
                </>
              )}
              {crossing && (
                <>
                  <text x={tx(signed.above) + 5} y={plotHeight + 35} {...label} fill="var(--math-area)">
                    +{num(signed.above, 3)} above zero
                  </text>
                  <text x={tx(signed.above) + 5} y={plotHeight + 51} {...label} fill="var(--math-tangent)">
                    −{num(signed.below, 3)} below zero
                  </text>
                </>
              )}
              {showRuleMark && (
                <>
                  <path d={`M${tx(ruleTotal)} ${barY + 21}l6 11h-12z`} fill="var(--math-area)" />
                  <text x={tx(ruleTotal)} y={barY + 46} textAnchor="middle" {...label} fill="var(--math-area)">
                    {same ? 'left = right' : rule} {num(ruleTotal, 3)}
                  </text>
                </>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={preset.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ height: 10, background: 'var(--math-area)', opacity: 0.55 }} />
            in both rectangles
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ height: 10, border: '1px solid var(--math-area)' }} />
            in only one: the light pieces
          </span>
          {crossing && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 10, background: 'var(--math-tangent)', opacity: 0.55 }} />
              below zero, counts as −
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', columnGap: '2rem' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>Slices (or drag the first divider)</span>
              <span className="mono-val">{n}</span>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <input
                aria-label="Number of slices"
                className="range-slider"
                type="range"
                min={minN}
                max={MAX_N}
                step={stepN}
                value={n}
                onChange={(e) => changeN(Number(e.target.value))}
              />
              <button type="button" className="btn btn-sm" disabled={2 * n > MAX_N} onClick={() => changeN(2 * n)}>
                Double
              </button>
            </div>
          </div>
          <label className="control-field">
            <div className="control-label-row">
              <span>Slide the light pieces (or drag one)</span>
              <span className="mono-val">{slide === 1 ? 'stacked' : slide === 0 ? 'in place' : 'moving'}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={slide}
              onChange={(e) => setSlide(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Where does the error go?</h2>
        <div className="insight-callout" aria-live="polite">
          {pictureNote(preset, n, slide, num(lower, 3), num(upper, 3))}
        </div>

        {slide === 1 && (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>
                {names[1]} − {names[0]}, the light area
              </span>
              <span className="mono-val">{num(upper - lower, 3)}</span>
            </div>
            <div className="readout-row">
              <span>
                {preset.parts.length > 1 ? 'towers' : 'tower'}: <span style={{ color: 'var(--math-secant)' }}>width</span> ×{' '}
                <span style={{ color: 'var(--math-area)' }}>height</span>
              </span>
              <span className="mono-val">
                {num(dx, 3)} × {preset.parts.length > 1 ? `(${heightsSum})` : heightsSum}
              </span>
            </div>
          </div>
        )}

        {rule && ruleNote && (
          <p style={{ margin: 0 }}>
            <strong>{rule[0].toUpperCase() + rule.slice(1)}.</strong> {typeof ruleNote === 'string' ? ruleNote : ruleNote[preset.id]}
          </p>
        )}

        {found ? (
          <p style={{ margin: 0 }}>
            <strong>The number between them.</strong> The gap can be as thin as you like, so only one number stays between the
            two totals for every slice count: {num(preset.area, 3)}. That number is the {areaName}. You cannot get it by setting Δx = 0,
            because then there are no rectangles to add. It is a limit
            {preview ? ', like the slope at h = 0 in Exhibit 1' : ''}.
          </p>
        ) : (
          <p style={{ margin: 0 }}>
            <strong>Try next.</strong> Keep doubling the slices. Which number do the two totals close in on?
          </p>
        )}
      </aside>
    </div>
  );
}

export default RiemannSumsViz;
