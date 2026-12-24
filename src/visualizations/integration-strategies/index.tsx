import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { carry, integrate, looksEqual, PROBLEMS, STRIPS, type Block, type MoveId, type Problem, type ProblemId } from './math';

const STEP = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const TANGENT = 'var(--math-tangent)';
const PICKED = 'var(--math-parameter)';
const GREY = 'var(--math-axis)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
const PLAIN_TYPE = { fontVariantLigatures: 'none' } as const;

/** The part of the plane that each column shows, in units. Both graphs use the same unit and the same zero. */
const SPAN = 2.5;
/** With walls, the column reaches from x = −1 to t = 3/2, and its neighbor uses the same unit. */
const WALL_SPAN = 2.85;
const WALL_LEFT = 1.12;
const RIGHT = 2.3;
const UP = 1.5;
const DOWN_UP = 1.85;

const MOVES: { id: MoveId; name: string; about: string }[] = [
  { id: 'stretch', name: 'Stretch', about: 'New axis u. The strips get wider or narrower. (V1 §5.5)' },
  { id: 'angle', name: 'Angle', about: 'x becomes a side of a triangle. (§3.3)' },
  { id: 'split', name: 'Split', about: 'One fraction becomes two. (§3.4)' },
  { id: 'parts', name: 'Parts', about: 'A box exchanges this area for another one. (§3.1)' },
];

interface Work {
  move: MoveId | null;
  /** The proposed answer under test. */
  test: 'wrong' | 'right' | null;
  /** 0: on the x-axis. 1: on the new axis. */
  t: number;
  /** For each move, the student's answer to "do you know this shape?" */
  replies: Partial<Record<MoveId, boolean>>;
}
const FRESH: Work = { move: null, test: null, t: 0, replies: {} };

interface Prompt {
  pill: string;
  title: string;
  description: string;
  ids: ProblemId[];
  start?: Partial<Record<ProblemId, Partial<Work>>>;
  lesson?: string;
}

const PROMPTS: Prompt[] = [
  {
    pill: 'One x more',
    title: '1. One x more. Is it the same move?',
    description: 'Choose one move for each integral before you send anything. Then send both areas. Which one arrives at a shape that you know?',
    ids: ['plain', 'withX'],
    lesson: 'The x on top decides. It pays for the stretch, and 1/u is left. Without it a root is left, and the angle is the move that works.',
  },
  {
    pill: 'Test ln(1 + x²)',
    title: '2. Is ln(1 + x²) the answer?',
    description: 'The bottom is 1 + x² in both, so many students write ln(1 + x²). The slope of an answer must be the height of f. Move the picked strip. Can a constant repair it?',
    ids: ['plain', 'withX'],
    start: { plain: { test: 'wrong' }, withX: { test: 'wrong' } },
  },
  {
    pill: 'One sign changed',
    title: '3. One sign changed. Does the angle still win?',
    description: 'The angle turned 1/(1 + x²) into a rectangle. Now the sign is minus. What is new in the graph? Choose a move that uses it.',
    ids: ['plain', 'minus'],
    start: { plain: { move: 'angle', t: 1, replies: { angle: true } } },
    lesson: '1 + x² is never 0 and gave one angle. 1 − x² has two factors and two walls. Split gives each wall its own block, and both blocks fit under half of 1/t. Look at the form first, then choose.',
  },
  {
    pill: 'Three relatives',
    title: '4. Which one has no ordinary formula?',
    description: 'Decide first. Then look for a move for each one. Try all four moves on the one that you suspect.',
    ids: ['stretchExp', 'partsExp', 'bell'],
    lesson: 'The shortest one has no ordinary formula. No move here reaches a known shape, and it is proved that no other move can. But the area is a real number, about 0.747. §3.6 shows how to find it.',
  },
];

const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');
const start = (prompt: Prompt) => Object.fromEntries(prompt.ids.map((id) => [id, { ...FRESH, ...prompt.start?.[id] }])) as Partial<Record<ProblemId, Work>>;

/** What the move gave: true if the shape is known, undefined if the student has not found out yet. */
function outcome(problem: Problem, work: Work, id: MoveId): boolean | undefined {
  const move = problem.moves[id];
  if (work.replies[id] === undefined) return undefined;
  return typeof move !== 'string' && move.known;
}
const solved = (problem: Problem, work: Work) => MOVES.some(({ id }) => outcome(problem, work, id));
const finished = (problem: Problem, work: Work) => solved(problem, work) || MOVES.every(({ id }) => outcome(problem, work, id) === false);

const TICKS: Record<string, [number, string][]> = {
  u: [[1, '1'], [2, '2']],
  θ: [[Math.PI / 6, 'π/6'], [Math.PI / 4, 'π/4']],
  t: [[0.5, '½'], [1, '1'], [1.5, '3/2']],
  v: [[1, '1']],
};

interface CaseProps {
  problem: Problem;
  work: Work;
  k: number;
  span: number;
  onWork: (update: (work: Work) => Work) => void;
  onPick: (k: number) => void;
}

function Case({ problem, work, k, span, onWork, onPick }: CaseProps) {
  const [width, setWidth] = useState(320);
  const [playing, setPlaying] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ y: number; t: number; x: number; /** Where the strip was held: 0 on the pale copy. */ at: number; axis?: 'x' | 'y' } | null>(null);

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(120, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on the picked strip drags it. A touch anywhere else scrolls the page.
    const hold = (event: TouchEvent) => {
      if ((event.target as Element).closest('[data-hold]')) event.preventDefault();
    };
    svg.addEventListener('touchstart', hold, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('touchstart', hold);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      onWork((w) => ({ ...w, t: Math.min(1, w.t + dt * 0.5) }));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (work.t === 1) setPlaying(false);
  }, [work.t]);

  const { f, b, wall } = problem;
  const { t, test } = work;
  const chosen = work.move && problem.moves[work.move];
  const move = typeof chosen === 'string' ? null : chosen;
  const reply = work.move ? work.replies[work.move] : undefined;
  const parts = work.move === 'parts';
  const landed = move !== null && t === 1;

  const send = (id: MoveId) => {
    const blocked = typeof problem.moves[id] === 'string';
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    onWork((w) => ({ ...w, move: id, test: null, t: still && !blocked ? 1 : 0, replies: blocked ? { ...w.replies, [id]: false } : w.replies }));
    setPlaying(!blocked && !still);
  };
  const rideTo = (to: number) => {
    setPlaying(false);
    onWork((w) => ({ ...w, t: clamp(to, 0, 1) }));
  };
  const answer = (yes: boolean) => onWork((w) => ({ ...w, replies: { ...w.replies, [w.move!]: yes } }));
  const tryAnswer = (which: 'wrong' | 'right') => {
    setPlaying(false);
    onWork((w) => ({ ...w, test: which, move: null, t: 0 }));
  };

  const small = width < 260;
  const font = small ? 10.5 : 13;
  const unit = width / span;
  const zero = (wall ? WALL_LEFT : span - RIGHT) * unit;
  const px = (v: number) => zero + v * unit;
  const top = 10 + UP * unit;
  const low = top + (small ? 34 : 42) + DOWN_UP * unit;
  const height = low + 2 * font + 15;
  const base = mix(top, low, t);
  const dx = b / STRIPS;
  const strips = Array.from({ length: STRIPS }, (_, i) => i);
  const edges = [...strips, STRIPS].map((n) => n * dx);
  const pieces = move ? move.pieces : [{ part: f, to: (x: number) => x }];
  const mid = (k + 0.5) * dx;

  const line = (fn: (v: number) => number, from: number, to: number, axis: number, cap: number) => {
    let down = false;
    return Array.from({ length: 301 }, (_, i) => {
      const v = mix(from, to, i / 300);
      const y = fn(v);
      if (!(y >= 0 && y <= cap)) {
        down = false;
        return '';
      }
      const part = `${down ? 'L' : 'M'}${px(v).toFixed(1)} ${(axis - y * unit).toFixed(1)}`;
      down = true;
      return part;
    }).join('');
  };
  /** A strip that is too tall for the picture has no top edge. */
  const outline = ({ x, y, w, h }: Block, axis: number, cap: number) => {
    const topEdge = Math.min(h, cap - y);
    return `M${px(x)} ${axis - y * unit}v${-topEdge * unit}${topEdge < h ? 'm' : 'l'}${w * unit} 0v${topEdge * unit}Z`;
  };

  const proposal = test && (test === 'wrong' ? { ...problem.wrong, ok: false } : { ...problem.right, G: (x: number) => integrate(f, 0, x), slope: f, ok: true });
  const agree = proposal && looksEqual(proposal.slope(mid), f(mid));
  // The run of the slope triangle is named below it, or below the axis if there is no room above the axis.
  const runY = proposal ? low - proposal.G(mid) * unit : low;
  // Split: the distance from the picked strip to the wall of each block. Each length moves down to become t.
  const split = move && work.move === 'split';
  const distances = split ? [
    { from: -1, length: 1 + mid, name: '1 + x', nameAt: -0.5, high: 0.2, low: 0.12 },
    { from: mid, length: 1 - mid, name: '1 − x', nameAt: 0.76, high: 0.8, low: 0.4 },
  ] : [];
  const ghost = t > 0;
  const trade = ghost && move?.trade;
  const [strip] = carry(problem, pieces, k, t);
  const factor = trade && num(trade.op === '×' ? strip.w / dx : dx / strip.w);
  const nameWidth = font * 6.8;
  const nameX = Math.min(px(strip.x), width - nameWidth - 4);
  // The height label stands above every strip that it crosses.
  const tallest = Math.max(...strips.map((n) => carry(problem, pieces, n, t)[0]).filter((r) => px(r.x + r.w) > nameX + 1 && px(r.x) < nameX + nameWidth).map((r) => r.h));
  const axisName = proposal ? 'x' : (move?.axis ?? '');
  // Parts: the level strips between the upright axis and the path, one for each step of the height.
  const heightOf = move?.shape ?? f;
  const widthOf = pieces[0].to;
  const boxW = widthOf(b);
  const boxH = heightOf(boxW);
  const falls = heightOf(widthOf(0)) > boxH;
  const pile = parts && move ? edges.map((x) => [widthOf(x), heightOf(widthOf(x))]) : [];

  return (
    <section aria-label={`Integral of ${problem.name}`} style={{ minWidth: 0 }}>
      <div style={{ minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><MathTex tex={problem.tex} /></div>
      <div className="preset-pills" role="group" aria-label={`Move for ${problem.name}`} style={{ margin: '0.4rem 0 0.5rem', display: 'grid', gridTemplateColumns: `repeat(${width < 300 ? 2 : 4}, minmax(0, 1fr))` }}>
        {MOVES.map(({ id, name }) => {
          const result = outcome(problem, work, id);
          return (
            <button key={id} type="button" className={`btn btn-sm ${work.move === id ? 'is-selected' : ''}`} style={{ padding: '0.4rem 0.2rem', justifyContent: 'center' }} aria-pressed={work.move === id} onClick={() => send(id)}>
              {name}{result !== undefined && <span role="img" aria-label={result ? 'works' : 'does not help'}>{result ? ' ✓' : ' ✗'}</span>}
            </button>
          );
        })}
      </div>

      <div className="svg-stage-wrap">
        <svg
          ref={svgRef}
          className="viz-svg"
          viewBox={`0 0 ${width} ${height}`}
          style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y' }}
          fontSize={font}
          fontFamily="var(--font-sans)"
          role="img"
          aria-label={`Area under ${problem.name} from 0 to ${b}, in ten strips. ${proposal ? `Below it, the graph of the proposed answer ${proposal.name}.` : move ? `The strips are ${t === 0 ? 'on the x-axis' : landed ? `on the ${axisName}-axis` : 'on the way down'}.` : 'No move is shown below it.'}`}
          onPointerDown={(event) => {
            const el = (event.target as Element).closest<SVGElement>('[data-k]');
            if (!el) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, t, at: 'ghost' in el.dataset ? 0 : t };
            onPick(Number(el.dataset.k));
          }}
          onPointerMove={(event) => {
            const d = drag.current;
            if (!d) return;
            const across = Math.abs(event.clientX - d.x);
            const down = Math.abs(event.clientY - d.y);
            if (!d.axis && Math.max(across, down) > 5) d.axis = across > down ? 'x' : 'y';
            if (d.axis === 'y' && move) rideTo(d.t + (event.clientY - d.y) / (low - top));
            if (d.axis === 'x') {
              const at = (event.clientX - svgRef.current!.getBoundingClientRect().left - zero) / unit;
              const miss = (n: number) => Math.min(...carry(problem, pieces, n, d.at).map((r) => Math.abs(r.x + r.w / 2 - at)));
              onPick(strips.reduce((best, n) => (miss(n) < miss(best) ? n : best)));
            }
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {[[top, UP], [low, DOWN_UP]].map(([axis, up]) => (
            <g key={axis} stroke={GREY}>
              <line x1={4} x2={width - 4} y1={axis - unit} y2={axis - unit} stroke="var(--math-grid-major)" />
              <line x1={zero} x2={zero} y1={axis - up * unit} y2={axis} />
              <line x1={4} x2={width - 4} y1={axis} y2={axis} strokeWidth={1.6} />
            </g>
          ))}
          {wall && [-wall, wall].map((x) => <line key={x} x1={px(x)} x2={px(x)} y1={10} y2={top} stroke={GREY} strokeWidth={1.6} />)}

          {/* The strips where they started stay as a pale copy. */}
          {ghost && strips.map((n) => carry(problem, pieces, n, 0).map((r, j) => (
            <path key={`${n} ${j}`} data-k={n} data-ghost d={outline(r, top, UP)} fill={AREA} fillOpacity={split && !j ? 0.24 : 0.1} stroke={AREA} strokeWidth={0.6} />
          )))}
          <path d={line(f, wall ? 0.001 - wall : 0, wall ? wall - 0.001 : RIGHT, top, UP)} fill="none" stroke={CURVE} strokeWidth={2.4} pointerEvents="none" />
          {move && <path d={line(move.shape, move.from, parts ? boxW : move.axis === 'θ' ? 1.5 : RIGHT, low, DOWN_UP)} fill="none" stroke={CURVE} strokeWidth={2.4} pointerEvents="none" />}

          {ghost && (
            <g stroke={STEP} pointerEvents="none">
              {pieces.map(({ to }, j) => edges.map((x, n) => (!split || n % STRIPS === 0 || n === k || n === k + 1) && (
                <line key={`${j} ${n}`} x1={px(x)} y1={top} x2={px(mix(x, to(x), t))} y2={base} strokeWidth={n % STRIPS ? 0.8 : 1.8} opacity={n % STRIPS ? 0.4 : 0.9} />
              )))}
            </g>
          )}
          {strips.map((n) => carry(problem, pieces, n, t).map((r, j) => (
            <path key={`${n} ${j}`} data-k={n} data-hold={n === k || undefined} d={outline(r, base, t > 0 ? DOWN_UP : UP)} fill={AREA} fillOpacity={j ? 0.2 : 0.42} stroke={AREA} style={{ cursor: 'grab' }} />
          )))}

          {/* Parts: the box, and the level strips that remain to be found. */}
          {landed && parts && (
            <g pointerEvents="none">
              {pile.slice(1).map(([w, h], n) => {
                const [w0, h0] = pile[n];
                return <path key={n} d={`M${zero} ${low - h0 * unit}H${px(w0)}L${px(w)} ${low - h * unit}H${zero}Z`} fill={STEP} fillOpacity={0.24} stroke={STEP} strokeWidth={0.9} />;
              })}
              <rect x={zero} y={low - boxH * unit} width={boxW * unit} height={boxH * unit} fill="none" stroke={GREY} strokeWidth={2} />
              <text x={zero + font} y={low - ((heightOf(widthOf(0)) + boxH) / 2) * unit + font * 0.5} textAnchor="middle" fontSize={font * 1.5} fontWeight={700} fill={STEP} {...HALO}>{falls ? '+' : '−'}</text>
            </g>
          )}

          {(ghost ? [0, t] : [0]).map((at) => carry(problem, pieces, k, at).map((r, j) => (
            <path key={`${at} ${j}`} d={outline(r, mix(top, low, at), at ? DOWN_UP : UP)} fill="none" stroke={PICKED} strokeWidth={2.4} pointerEvents="none" />
          )))}

          {ghost && distances.map((d) => (
            <g key={d.name} fill={STEP} stroke={STEP} strokeWidth={2.4} fontWeight={700} pointerEvents="none">
              <line x1={px(d.from)} x2={px(d.from + d.length)} y1={top - d.high * unit} y2={top - d.high * unit} />
              <line x1={px(mix(d.from, 0, t))} x2={px(mix(d.from, 0, t) + d.length)} y1={base - mix(d.high, d.low, t) * unit} y2={base - mix(d.high, d.low, t) * unit} />
              <text x={px(d.nameAt)} y={top - d.high * unit - 5} textAnchor="middle" {...HALO}>{d.name}</text>
              {landed && <text x={zero - 6} y={low - d.low * unit + font * 0.35} textAnchor="end" {...HALO}>{d.name}</text>}
            </g>
          ))}

          {/* Stretch and angle: what the axis does to the width, the height must undo. */}
          {trade && (
            <g fontWeight={700} pointerEvents="none" {...HALO}>
              <line x1={px(strip.x + strip.w / 2)} x2={px(strip.x + strip.w / 2)} y1={base - Math.min(strip.h, DOWN_UP) * unit} y2={base - Math.min(tallest, DOWN_UP - 0.05) * unit - 4} stroke={AREA} strokeWidth={1.2} />
              <text x={Math.min(nameX, width - nameWidth - 20)} y={base + 2 * font + 9} fill={STEP}>width {trade.op} {factor}</text>
              <text x={nameX} y={base - Math.min(tallest, DOWN_UP - 0.05) * unit - 6} fill={AREA}>height {trade.op === '×' ? '÷' : '×'} {factor}</text>
            </g>
          )}

          {/* Test: the rise of the tangent over a run of 1 is the slope. The same length stands on x above. */}
          {proposal && (
            <g pointerEvents="none" fill="none">
              <path d={line(proposal.G, 0, b, low, DOWN_UP)} stroke={proposal.ok ? CURVE : GREY} strokeWidth={2.6} strokeDasharray={proposal.ok ? undefined : '6 4'} />
              <path d={line(proposal.slope, 0, b, top, UP)} stroke={TANGENT} strokeWidth={2} strokeDasharray="2 4" />
              <line x1={px(mid)} x2={px(mid)} y1={top} y2={runY} stroke={PICKED} strokeDasharray="3 3" opacity={0.6} />
              <path d={`M${px(mid)} ${runY}h${unit}`} stroke={STEP} strokeWidth={2} />
              <path d={`M${px(mid)} ${runY}l${unit} ${-proposal.slope(mid) * unit}`} stroke={TANGENT} strokeWidth={2} />
              <path d={`M${px(mid + 1)} ${runY}v${-proposal.slope(mid) * unit}`} stroke={TANGENT} strokeWidth={4} />
              <path d={`M${px(mid)} ${top}v${-proposal.slope(mid) * unit}`} stroke={TANGENT} strokeWidth={4} />
              <circle cx={px(mid)} cy={runY} r={4} fill={PICKED} />
              <text x={px(mid + 0.5)} y={low - runY < font + 6 ? low + font + 5 : runY + font + 2} textAnchor="middle" fill={STEP} fontWeight={700} {...HALO}>run 1</text>
            </g>
          )}

          <g fill="var(--math-axis-label)" textAnchor="middle" pointerEvents="none" {...HALO}>
            <text x={zero} y={top + font + 5} fill={STEP} fontWeight={700}>0</text>
            <text x={px(b)} y={top + font + 5} fill={STEP} fontWeight={700}>{b === 1 ? 1 : '½'}</text>
            {wall && [-wall, wall].map((x) => (
              <g key={x}>
                <text x={px(x)} y={top + font + 5}>{num(x, 0)}</text>
                <text x={px(x) + 5} y={top - 0.6 * unit} textAnchor="start">wall</text>
              </g>
            ))}
            <text x={zero} y={low + font + 5}>0</text>
            {!proposal && t === 0 && !move && <text x={px(1)} y={low - unit / 2}>{chosen ? 'no place to land' : 'choose a move first'}</text>}
            {(TICKS[axisName] ?? []).filter(([v]) => px(v) < width - 4 && (axisName !== 'θ' || (v > 0.7) === (b === 1))).map(([v, text]) => <text key={text} x={px(v)} y={low + font + 5}>{text}</text>)}
            {[top, low].map((axis) => <text key={axis} x={zero - 8} y={axis - unit + (wall ? font + 3 : 4)}>1</text>)}
            <text x={width - 8} y={top + font + 5} fontWeight={600}>x</text>
            <text x={width - 6} y={low + 2 * font + 9} textAnchor="end" fontWeight={600}>{split ? 'distance to the wall, t' : axisName}</text>
          </g>
        </svg>
      </div>

      <label className="control-field" style={{ marginTop: '0.5rem' }}>
        <span className="control-label-row"><span>Carry the strips</span></span>
        <input className="range-slider" type="range" min={0} max={1} step={0.05} value={t} disabled={!move} aria-label={`Carry the strips of ${problem.name}`} aria-valuetext={t === 0 ? 'on x' : landed ? `on ${axisName}` : 'on the way'} onChange={(e) => rideTo(Number(e.target.value))} />
      </label>

      <div aria-live="polite" style={{ fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.5rem' }}>
        {typeof chosen === 'string' && <p style={{ margin: 0 }}>{chosen}</p>}
        {move && <MathTex tex={move.ruleTex} />}
        {move?.trade && (
          <>
            <span style={{ color: STEP }}><strong>width</strong> <MathTex tex={`${move.trade.op === '×' ? '\\times' : '\\div'} ${move.trade.by}`} /></span>
            <span style={{ color: AREA }}><strong>height</strong> <MathTex tex={move.trade.height[0]} /> <MathTex tex={`=${move.trade.height[1]}`} /></span>
          </>
        )}
        {landed && (
          <>
            <span>{!parts ? 'The strips arrive under ' : falls ? 'u goes down, so ∫ v du is negative. The level strips above the box are added: ' : 'The level strips are the new area. Take them from the box: '}<MathTex tex={move.shapeTex} /></span>
            {reply === undefined ? (
              <>
                <strong>{parts ? 'Do you know the area of the level strips?' : 'Do you know the area of this shape?'}</strong>
                <span className="preset-pills">
                  <button type="button" className="btn btn-sm" onClick={() => answer(true)}>Yes</button>
                  <button type="button" className="btn btn-sm" onClick={() => answer(false)}>No</button>
                </span>
              </>
            ) : (
              <p style={{ margin: 0 }}><strong>{move.known ? (reply ? 'Yes.' : 'You can know this one.') : reply ? 'Look again.' : 'Right, not yet.'}</strong> {move.why}</p>
            )}
          </>
        )}
        {proposal && (
          <p style={{ margin: 0 }}>
            <strong>{proposal.ok ? 'It passes.' : agree ? 'Here they agree.' : 'It fails here.'}</strong> At x = {Number(mid.toFixed(3))}, its slope is <span className="mono-val" style={{ color: TANGENT }}>{num(proposal.slope(mid))}</span> and the height of f is <span className="mono-val" style={{ color: PICKED }}>{num(f(mid))}</span>. {proposal.ok ? proposal.note : agree && 'Try another strip. The test must pass at every x.'}
          </p>
        )}
        {proposal && !proposal.ok && <details><summary>Can a constant repair it?</summary>{proposal.note}</details>}
      </div>
      <div className="preset-pills" role="group" aria-label={`Test an answer for ${problem.name}`} style={{ marginTop: '0.6rem', alignItems: 'center', fontSize: '0.8rem' }}>
        <span>Test an answer:</span>
        {(finished(problem, work) ? (['wrong', 'right'] as const) : (['wrong'] as const)).map((which) => (
          <button key={which} type="button" className={`btn btn-sm ${test === which ? 'is-selected' : ''}`} aria-pressed={test === which} onClick={() => tryAnswer(which)}>{problem[which].name}</button>
        ))}
      </div>
    </section>
  );
}

export function IntegrationStrategiesViz() {
  const [prompt, setPrompt] = useState(PROMPTS[0]);
  const [works, setWorks] = useState(() => start(PROMPTS[0]));
  const [k, setK] = useState(3);
  const [run, setRun] = useState(0);

  const open = (next: Prompt) => {
    setPrompt(next);
    setWorks(start(next));
    setRun(run + 1);
  };
  const shown = prompt.ids.map((id) => works[id]!);
  const testing = shown.every((w) => w.test);
  const span = prompt.ids.some((id) => PROBLEMS[id].wall) ? WALL_SPAN : SPAN;
  const done = prompt.lesson && prompt.ids.every((id) => finished(PROBLEMS[id], works[id]!));

  return (
    <div className="viz-workspace" style={PLAIN_TYPE}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Integrals to compare">
            {PROMPTS.map((item) => (
              <button key={item.pill} type="button" className={`btn btn-sm ${item === prompt ? 'is-selected' : ''}`} aria-pressed={item === prompt} onClick={() => open(item)}>{item.pill}</button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '1rem 0.6rem' }}>
          {prompt.ids.map((id) => (
            <Case key={`${run} ${id}`} problem={PROBLEMS[id]} work={works[id]!} k={k} span={span} onPick={setK} onWork={(update) => setWorks((all) => ({ ...all, [id]: update(all[id]!) }))} />
          ))}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <label className="control-field">
            <span className="control-label-row"><span>Picked strip, the same one in each graph</span><span className="mono-val" style={{ color: PICKED }}>{k + 1} of {STRIPS}</span></span>
            <input className="range-slider" type="range" min={0} max={STRIPS - 1} value={k} aria-valuetext={`strip ${k + 1} of ${STRIPS}`} onChange={(e) => setK(Number(e.target.value))} />
          </label>
        </div>
        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: AREA, height: 10 }} />the area you want</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: STEP }} />bounds and steps</span>
          <span className="legend-item"><span className="legend-swatch" style={{ background: PICKED }} />picked strip</span>
          {shown.some((w) => w.move === 'parts') && <span className="legend-item"><span className="legend-swatch" style={{ height: 10, background: `repeating-linear-gradient(${STEP} 0 1px, transparent 1px 4px)` }} />level strips, the new area</span>}
          {shown.some((w) => w.test) && <span className="legend-item"><span className="legend-swatch" style={{ background: TANGENT }} />slope of the answer</span>}
          <span>Drag a strip down to carry them all, or sideways to pick another. A strip with no top edge is too tall for the picture.</span>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Send the area to a shape you know</h2>
        <div className="insight-callout" aria-live="polite">
          {testing ? 'An answer is right only if its slope equals the height of f at every x. One strip that fails is enough to reject it.' : done ? prompt.lesson : 'Each move carries the strips to a new place. Stretch, angle and split keep the area. Parts exchanges it for another one. When the strips land, ask one question: do I know the area of this shape?'}
        </div>
        <div className="math-readout-box">
          {MOVES.map(({ id, name, about }) => <div key={id} style={{ fontSize: '0.86rem' }}><strong>{name}.</strong> {about}</div>)}
        </div>
        <h3 className="panel-heading">Choose, then send</h3>
        <div className="prompt-list">
          {PROMPTS.map((item) => (
            <button key={item.title} type="button" className={`prompt-card ${item === prompt ? 'is-active' : ''}`} style={PLAIN_TYPE} aria-pressed={item === prompt} onClick={() => open(item)}>
              <span className="prompt-title">{item.title}</span>
              <span className="prompt-desc">{item.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default IntegrationStrategiesViz;
