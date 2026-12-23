import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  A,
  CASES,
  MAX_REACH,
  MIN_REACH,
  branch,
  edge,
  roundReach,
  shadow,
  twoSidedLimit,
  type Answer,
  type LimitCase,
  type Side,
} from './math';

const X_MAX = 2.06;
const Y = { yMin: -1.7, yMax: 4.6 };
const GUESS_START = 3.8;
const HEIGHT_RANGE = { min: -1, max: 4 };
const HEAD = 34;
const SIDES: Side[] = [0, 1];
const SIDE_NAME = ['left', 'right'];
const STRIPES = 'url(#limit-stripes)';

type Handle = 'left' | 'right' | 'guess' | 'dot';

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const short = (value: number) => String(Number(value.toFixed(2))).replace('-', '−');

const ASK: Record<string, string> = {
  hole: 'At x = 1 this formula gives 0/0, so it cannot tell you f(1). A card covers that one input. Use only its neighbors: narrow the window. Is there one height that both shadows close on? Put the line L there.',
  jump: 'The card covers x = 1 again. Narrow the window. Can one line L sit where both shadows close?',
  runaway: 'Put L at any height. Predict: can you narrow the window until neither shadow reaches it? Try it, then decide whether there is a limit.',
  wave: 'This wave stays between −1 and 1. Predict: does that force its shadows to close on a height? Narrow the window to check.',
};

function explain(item: LimitCase, answer: Answer, dot: number): string {
  const line = answer === 'none' ? '' : `You put L at ${short(answer)}. `;
  switch (item.id) {
    case 'hole':
      if (answer === 2) return 'Both shadows close on 2, so the limit is 2, even though the formula has no value at 1.';
      return answer === 'none'
        ? '0/0 only says that the formula has no value at 1. The neighbors still have values, and both shadows close on 2. The limit is 2.'
        : `${line}Both shadows close on 2 instead, so the limit is 2.`;
    case 'jump':
      if (answer === 'none') return 'Correct. The left shadow closes on 1.3 and the right one on 2.8. Each side has its own limit, but no height serves both.';
      if (answer === 1.3 || answer === 2.8)
        return `${line}That is the limit from the ${answer === 1.3 ? 'left' : 'right'}. The other shadow closes on ${answer === 1.3 ? 2.8 : 1.3}, so there is no two-sided limit.`;
      return `${line}Neither shadow closes there: the left closes on 1.3 and the right on 2.8.${answer > 1.3 && answer < 2.8 ? ' No neighbor of 1 has an output between those two heights.' : ''} There is no two-sided limit.${Math.abs(answer - dot) <= 0.1 ? ' Only the single value f(1) is near L, and the window leaves it out.' : ''}`;
    case 'runaway':
      return `${line}Each shadow stays endlessly long. Its near end runs past every height, so the bar left the frame but did not close. There is no limit. The symbols −∞ and ∞ say which way each side runs.`;
    default:
      return `${line}However narrow the window, 1/(x − 1) runs through endless full turns before x gets to 1, so the wave still reaches every height from −1 to 1. The shadows never shrink, so there is no limit. Staying bounded is not the same as closing in.`;
  }
}

const exact = (value: number) => Math.abs(value - Number(value.toFixed(2))) < 1e-9;
const limitTex = (value: number | undefined) =>
  value === undefined ? String.raw`\text{none}` : Number.isFinite(value) ? short(value) : value < 0 ? String.raw`-\infty` : String.raw`\infty`;

export function LimitExplorerViz() {
  const [item, setItem] = useState(CASES[0]);
  const [reach, setReach] = useState<[number, number]>([MAX_REACH, MAX_REACH]);
  const [guess, setGuess] = useState(GUESS_START);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [dot, setDot] = useState(CASES[0].dot);
  const [closing, setClosing] = useState(false);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  // What is being dragged, and the distance from the finger to it.
  const drag = useRef<{ id: Handle; grip: number } | null>(null);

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

  useEffect(() => {
    if (!closing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const shrink = Math.exp(-2.2 * clamp((now - last) / 1000, 0, 0.05));
      last = now;
      setReach(([l, r]) => [Math.min(l, Math.max(MIN_REACH, l * shrink)), Math.min(r, Math.max(MIN_REACH, r * shrink))]);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [closing]);

  useEffect(() => {
    if (Math.max(...reach) <= MIN_REACH) setClosing(false);
  }, [reach]);

  const lifted = answer !== null;
  const limit = twoSidedLimit(item);
  const solved = lifted && answer === limit;

  const cover = (next: LimitCase) => {
    setItem(next);
    setReach([MAX_REACH, MAX_REACH]);
    setGuess(GUESS_START);
    setAnswer(null);
    setDot(next.dot);
    setClosing(false);
  };
  // The answer is tested by closing the window, so a wrong line is left behind in view.
  const commit = (next: Answer) => {
    setAnswer(next);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      setReach([MIN_REACH, MIN_REACH]);
    else setClosing(true);
  };

  const move = (id: Handle, value: number) => {
    if (id === 'guess') {
      if (!lifted) setGuess(clamp(Math.round(value * 10) / 10, HEIGHT_RANGE.min, HEIGHT_RANGE.max));
    } else if (id === 'dot') {
      const snap = item.limits?.find((l) => Math.abs(l - value) < 0.07);
      setDot(snap ?? clamp(Math.round(value * 20) / 20, HEIGHT_RANGE.min, HEIGHT_RANGE.max));
    } else {
      setClosing(false);
      const next = roundReach(id === 'left' ? A - value : value - A);
      setReach(([l, r]) => (id === 'left' ? [next, r] : [l, next]));
    }
  };
  const valueOf: Record<Handle, number> = { left: edge(0, reach[0]), right: edge(1, reach[1]), guess, dot };

  // Lanes stand to the left of x = 0, so the edge they touch is the real y-axis.
  const phone = width < 500;
  const gutter = phone ? 26 : 34;
  const lane = phone ? 29 : 44;
  const wall = gutter + 3 * lane;
  const height = clamp(width * 0.68, 390, 560);
  const plot = createPlotTransform({ ...Y, xMin: (-X_MAX * wall) / (width - wall), xMax: X_MAX }, width, height);
  const { toScreenX: sx, toScreenY: sy } = plot;
  const ax = sx(A);
  const inFrame = (y: number) => clamp(sy(y), HEAD, height);
  const laneX = (side: Side) => gutter + (1 + side) * lane;
  // The card hides one input, so it stays a slip that is thinner than the window.
  const cardHalf = Math.min(5, 0.3 * (ax - sx(A - Math.min(...reach))));

  const curve = SIDES.map((side) => buildPolylinePath(branch(item, side, side ? X_MAX : 0), plot)).join('');
  // The room between the piece of graph and the y-axis: where the piece is pushed sideways.
  const beam = (side: Side) => {
    const piece = item.limits
      ? Array.from({ length: 25 }, (_, i) => {
          const x = edge(side, reach[side] * (1 - i / 24.01));
          return [x, clamp(item.f(x), -9, 9)];
        })
      : [[edge(side, reach[side]), -1], [edge(side, reach[side]), 1]];
    const all = [...piece, [0, piece[piece.length - 1][1]], [0, piece[0][1]]];
    return all.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ');
  };

  const world = (event: React.PointerEvent, id: Handle) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return id === 'left' || id === 'right'
      ? plot.toWorldX(event.clientX - rect.left)
      : plot.toWorldY(event.clientY - rect.top);
  };

  const slider = (id: Handle, name: string, min: number, max: number, step: number) => ({
    'data-drag': id,
    role: 'slider',
    tabIndex: 0,
    'aria-label': name,
    'aria-orientation': id === 'left' || id === 'right' ? ('horizontal' as const) : ('vertical' as const),
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': Number(valueOf[id].toFixed(2)),
    'aria-disabled': id === 'guess' && lifted,
    style: {
      cursor: id === 'left' || id === 'right' ? 'ew-resize' : id === 'guess' && lifted ? 'default' : 'ns-resize',
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[event.key];
      if (!by) return;
      event.preventDefault();
      move(id, valueOf[id] + by);
    },
  });

  const label = { fontSize: phone ? 10 : 12, fontWeight: 700, fontFamily: 'var(--font-mono)' } as const;
  const halo = { stroke: 'var(--math-canvas-bg)', strokeWidth: 4, paintOrder: 'stroke' } as const;
  const lineColor = solved ? 'var(--math-area)' : 'var(--math-axis)';
  // The closing animation is smooth, but the numbers always belong to an edge that can be shown exactly.
  const shown = reach.map(roundReach);
  const edgeX = SIDES.map((side) => edge(side, shown[side]));
  const reachText = shown[0] === shown[1] ? `${num(shown[0])} each side` : `${num(shown[0])} left, ${num(shown[1])} right`;
  const ruleTex = String.raw`f(x) = \begin{cases} ${[...item.rowsTex, `${lifted ? short(dot) : '?'} & x = 1`].join(String.raw` \\ `)} \end{cases}`;

  const dotText =
    dot === limit
      ? 'Now all three lanes agree: left, right and f(1). That is what continuous at 1 will mean in §2.4.'
      : dot !== item.dot
        ? 'The dot moved and the shadows did not. The window leaves out x = 1, so f(1) has no part in the limit.'
        : `The rule for the neighbors gives no value at 1, so f(1) is a separate choice. Here someone chose ${short(dot)}.${item.id === 'hole' ? ' In §2.1 it was left out, and the limit is still 2.' : ''} Drag the dot: will either shadow move?`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a function">
            {CASES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`btn btn-sm ${item === c ? 'is-selected' : ''}`}
                aria-pressed={item === c}
                onClick={() => cover(c)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <p style={{ margin: '0 0 0.75rem' }}>{ASK[item.id]}</p>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
            role="group"
            aria-label={`${item.label}: a window around x = 1 and the shadows it casts on the y-axis`}
            onPointerDown={(event) => {
              const id = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag') as Handle | undefined;
              if (!id) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { id, grip: valueOf[id] - world(event, id) };
            }}
            onPointerMove={(event) => {
              if (drag.current) move(drag.current.id, world(event, drag.current.id) + drag.current.grip);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <pattern id="limit-stripes" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="3.5" height="7" fill="var(--math-area)" />
              </pattern>
              <clipPath id="limit-window">
                <rect x={sx(valueOf.left)} y={0} width={sx(valueOf.right) - sx(valueOf.left)} height={height} />
              </clipPath>
            </defs>

            <PlotGrid transform={plot} xLabel="x" yLabel="y" />
            {/* The grid's label for 1 would touch the card, so it is drawn again below the axis. */}
            <rect x={ax + 2} y={sy(0) - 17} width={28} height={13} fill="var(--math-canvas-bg)" />

            {/* The window, and the graph pushed sideways out of it */}
            {SIDES.map((side) => {
              const from = Math.min(ax, sx(edge(side, reach[side])));
              const w = Math.abs(ax - sx(edge(side, reach[side])));
              return (
                <g key={side}>
                  <rect x={from} y={0} width={w} height={height} fill="var(--math-secant)" opacity={0.13} />
                  <polygon points={beam(side)} fill={side ? STRIPES : 'var(--math-area)'} opacity={side ? 0.26 : 0.18} />
                  <line
                    x1={sx(edge(side, reach[side])) + (side ? 1 : -1)}
                    y1={0}
                    x2={sx(edge(side, reach[side])) + (side ? 1 : -1)}
                    y2={height}
                    stroke="var(--math-secant)"
                    strokeWidth={2}
                  />
                  <rect x={from} y={sy(0) - 3} width={w} height={6} fill="var(--math-secant)" />
                </g>
              );
            })}
            <path d={curve} fill="none" stroke="var(--math-curve)" strokeWidth={2} opacity={0.35} />
            <path d={curve} fill="none" stroke="var(--math-curve)" strokeWidth={3.4} strokeLinejoin="round" clipPath="url(#limit-window)" />

            {/* Three lanes against the y-axis */}
            <rect x={0} y={0} width={wall} height={height} fill="var(--math-canvas-bg)" />
            {[0, 1, 2].map((i) => (
              <rect
                key={i}
                x={gutter + i * lane + 2}
                y={HEAD}
                width={lane - 4}
                height={height - HEAD}
                fill="var(--math-grid-major)"
                opacity={0.35}
              />
            ))}
            <line x1={wall} y1={0} x2={wall} y2={height} stroke="var(--math-axis)" strokeWidth={1.6} />
            {SIDES.map((side) => {
              const [lo, hi] = shadow(item, side, reach[side]);
              const top = inFrame(hi);
              const h = Math.max(4, inFrame(lo) - top);
              const cx = laneX(side) + lane / 2;
              const off = !Number.isFinite(hi) ? { y: HEAD, turn: 0 } : !Number.isFinite(lo) ? { y: height, turn: 180 } : null;
              return (
                <g key={side}>
                  {/* A closed shadow is thinner than a pixel: keep it visible, centered on its height. */}
                  {!(off && h === 4) && (
                    <rect
                      x={laneX(side) + 6}
                      y={h === 4 ? (inFrame(lo) + top) / 2 - 2 : top}
                      width={lane - 12}
                      height={h}
                      fill={side ? STRIPES : 'var(--math-area)'}
                      stroke="var(--math-area)"
                      strokeWidth={1.5}
                    />
                  )}
                  {off && (
                    <path
                      d="M0 1L12 17H-12Z"
                      transform={`translate(${cx} ${off.y}) rotate(${off.turn})`}
                      fill="var(--math-area)"
                      stroke="var(--math-canvas-bg)"
                      strokeWidth={2}
                    />
                  )}
                  {/* The near end keeps its height as a label, so a bar beyond the frame is not read as closed. */}
                  {off &&
                    [short(item.f(edgeX[side])), 'and', side ? 'up' : 'down'].map((word, i) => (
                      <text
                        key={i}
                        x={cx}
                        y={side ? Math.max(sy(lo), HEAD + 20) + 14 + 13 * i : Math.min(sy(hi), height - 20) - 33 + 13 * i}
                        textAnchor="middle"
                        {...label}
                        {...halo}
                        fill="var(--math-area)"
                      >
                        {word}
                      </text>
                    ))}
                  <text x={cx} y={13} textAnchor="middle" {...label} fill="var(--math-area)">
                    from
                  </text>
                  <text x={cx} y={27} textAnchor="middle" {...label} fontSize={phone ? 9 : 12} fill="var(--math-area)">
                    {SIDE_NAME[side]}
                  </text>
                </g>
              );
            })}
            <text x={gutter + lane / 2} y={27} textAnchor="middle" {...label} fill="var(--math-curve)">
              f(1)
            </text>

            {lifted ? (
              <>
                <circle cx={ax} cy={sy(0)} r={5} fill="var(--math-canvas-bg)" stroke="var(--math-secant)" strokeWidth={2} />
                {[...new Set(item.limits ?? [])].filter(Number.isFinite).map((y) => (
                  <circle key={y} cx={ax} cy={sy(y)} r={6} fill="var(--math-canvas-bg)" stroke="var(--math-curve)" strokeWidth={2.4} />
                ))}
                {!(answer !== 'none' && Math.abs(dot - guess) < 0.15) && (
                  <line
                    x1={gutter + lane / 2}
                    y1={sy(dot)}
                    x2={ax}
                    y2={sy(dot)}
                    stroke="var(--math-curve)"
                    strokeWidth={1.5}
                    strokeDasharray="3 5"
                  />
                )}
                <circle cx={gutter + lane / 2} cy={sy(dot)} r={6} fill="var(--math-curve)" />
              </>
            ) : (
              <g fill="var(--bg-subtle)" stroke="var(--border-strong)" strokeWidth={1.5}>
                <rect x={ax - cardHalf} y={3} width={2 * cardHalf} height={height - 6} rx={Math.min(5, cardHalf)} />
                <circle cx={ax} cy={17} r={13} />
                <rect x={gutter + 3} y={HEAD + 2} width={lane - 6} height={height - HEAD - 5} rx={5} />
                {[[ax, 24], [gutter + lane / 2, height / 2]].map(([x, y]) => (
                  <text key={x} x={x} y={y} textAnchor="middle" {...label} fontSize={20} stroke="none" fill="var(--text-muted)">
                    ?
                  </text>
                ))}
              </g>
            )}

            <text x={ax} y={sy(0) + 20} textAnchor="middle" {...label} {...halo} fill="var(--math-axis-label)">
              1
            </text>

            {/* The proposed limit */}
            {answer !== 'none' && (
              <>
                <line
                  x1={gutter - 4}
                  y1={sy(guess)}
                  x2={lifted ? ax : ax - cardHalf}
                  y2={sy(guess)}
                  stroke={lineColor}
                  strokeWidth={2}
                  strokeDasharray={solved ? undefined : '7 4'}
                />
                <g {...slider('guess', 'Line L, your limit', HEIGHT_RANGE.min, HEIGHT_RANGE.max, 0.1)}>
                  <rect x={0} y={sy(guess) - 20} width={gutter + 10} height={40} fill="transparent" />
                  <path d={`M2 ${sy(guess) - 11}H${gutter - 10}L${gutter - 1} ${sy(guess)}L${gutter - 10} ${sy(guess) + 11}H2Z`} fill={lineColor} />
                  <text x={(gutter - 8) / 2 + 1} y={sy(guess) + 4} textAnchor="middle" {...label} fontSize={12} fill="var(--math-canvas-bg)">
                    L
                  </text>
                </g>
              </>
            )}

            {lifted && (
              <g {...slider('dot', 'Height of the dot f(1)', HEIGHT_RANGE.min, HEIGHT_RANGE.max, 0.1)}>
                <circle cx={ax} cy={sy(dot)} r={22} fill="transparent" />
                <circle cx={ax} cy={sy(dot)} r={8} fill="var(--math-curve)" stroke="var(--math-handle-ring)" strokeWidth={2.5} />
                <text x={ax + 20} y={sy(dot) + (Math.abs(dot) < 0.3 ? 20 : -9)} {...label} {...halo} fill="var(--math-curve)">
                  f(1) = {short(dot)}
                </text>
              </g>
            )}

            {/* Window edges. The grips sit outside the window, so they never meet. */}
            {SIDES.map((side) => {
              const x = sx(edge(side, reach[side]));
              const out = side ? 1 : -1;
              return (
                <g
                  key={side}
                  {...slider(
                    side ? 'right' : 'left',
                    `${side ? 'Right' : 'Left'} edge of the window`,
                    Number(edge(side, side ? MIN_REACH : MAX_REACH).toFixed(2)),
                    Number(edge(side, side ? MAX_REACH : MIN_REACH).toFixed(2)),
                    0.02,
                  )}
                >
                  <rect x={side ? x - 2 : x - 42} y={height - 46} width={44} height={46} fill="transparent" />
                  <rect x={side ? x : x - 26} y={height - 32} width={26} height={24} rx={4} fill="var(--math-secant)" />
                  <path
                    d="M-7 0L-2 -5V5ZM7 0L2 -5V5Z"
                    transform={`translate(${x + 13 * out} ${height - 20})`}
                    fill="var(--math-canvas-bg)"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={ruleTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            window of inputs, without x = 1
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            shadow of outputs: solid from the left, striped from the right
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', columnGap: '2rem' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Narrow both sides</span>
              <span className="mono-val" style={{ color: 'var(--math-secant)' }}>{reachText}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              aria-label="Narrow both sides of the window"
              aria-valuetext={reachText}
              min={-MAX_REACH}
              max={-MIN_REACH}
              step={0.01}
              value={-Math.max(...shown)}
              onChange={(e) => {
                setClosing(false);
                const next = roundReach(-Number(e.target.value));
                setReach([next, next]);
              }}
            />
          </label>
          <div className="control-field">
            {/* The result appears where the student answered, so it is in view on a phone. */}
            <div aria-live="polite" style={{ marginBottom: '0.3rem' }}>
              {lifted ? `${explain(item, answer, dot)} Now drag the dot f(1).` : 'Your answer lifts the card'}
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              {lifted ? (
                <button type="button" className="btn btn-sm" autoFocus onClick={() => cover(item)}>
                  Cover x = 1 again
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => commit(guess)}>
                    The limit is {num(guess, 1)}
                  </button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => commit('none')}>
                    There is no limit
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">What do the neighbors close in on?</h2>
        <div className="insight-callout" aria-live="polite">
          {lifted
            ? dotText
            : 'The window picks some inputs near 1. Push the graph above it sideways onto the y-axis, as in §1.1, and it leaves a shadow: every output those inputs give. Each side of 1 has its own lane.'}
        </div>
        {item.id === 'hole' && (
          <p style={{ margin: 0 }}>
            You have met this function. In §2.1, the secant slope on <MathTex tex="y = x^2" /> from (1, 1) to (x, x²) is
            rise over run, <MathTex tex={String.raw`\frac{x^2 - 1}{x - 1}`} />, with h = x − 1.
          </p>
        )}

        <div className="math-readout-box">
          {SIDES.map((side) => (
            <div className="readout-row" key={side}>
              <span>{side ? 'Right' : 'Left'} edge</span>
              <MathTex tex={`f(${formatNum(edgeX[side])}) ${exact(item.f(edgeX[side])) ? '=' : String.raw`\approx`} ${formatNum(item.f(edgeX[side]))}`} />
            </div>
          ))}
          {lifted && (
            <>
              {SIDES.map((side) => (
                <div className="readout-row" key={side}>
                  <span>From the {SIDE_NAME[side]}</span>
                  <MathTex tex={String.raw`\lim_{x\to 1^${side ? '+' : '-'}} f(x)${item.limits ? '=' : String.raw`:\ `}${limitTex(item.limits?.[side])}`} />
                </div>
              ))}
              <div className="readout-row">
                <span>Both sides</span>
                <MathTex tex={String.raw`\lim_{x\to 1} f(x)${limit === null ? String.raw`:\ \text{none}` : `=${limit}`}`} />
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

export default LimitExplorerViz;
