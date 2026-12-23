import { Fragment, useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { formatPiUnits } from '../polar-area-wedges/math';
import { clamp, formatNum } from '../shared/plot';
import {
  INVERSE_PRESETS,
  formatOutput,
  inputsFor,
  moveAlongAxis,
  nearest,
  turnPoint,
  type InversePreset,
  type InversePresetId,
  type Point,
} from './math';

const SIZE = 480;
const R = 3.45;
const PX = SIZE / (2 * R);
const LANE = 0.13;

const INPUT = 'var(--math-secant)';
const OUTPUT = 'var(--math-area)';
const CURVE = 'var(--math-curve)';

/** out: a to b. back: b to its inputs. round: out, then back. */
type Walk = 'out' | 'back' | 'round';

interface Scene {
  a: number;
  piece: number | null;
  walk: Walk;
}

const WALKS: { id: Walk; label: string }[] = [
  { id: 'out', label: 'Out: a → b' },
  { id: 'back', label: 'Back: b → a' },
  { id: 'round', label: 'Out and back' },
];

/** Each graph asks one question. Choosing an answer runs the test on the graph. */
const QUESTIONS: Record<
  InversePresetId,
  { start: Scene; question: string; options: string[]; test: Scene; turnOver: boolean; answer: string }
> = {
  cubic: {
    start: { a: 1.2, piece: null, walk: 'out' },
    question: 'The point (1.20, 1.73) is on b = a³. Turn the whole sheet over the line y = x. Where does the point land?',
    options: ['(1.73, 1.20)', '(−1.20, 1.73)', '(1.20, 0.58)'],
    test: { a: 1.2, piece: null, walk: 'back' },
    turnOver: true,
    answer:
      'It lands at (1.73, 1.20). The two axes changed places, so the two coordinates did too. The back of the sheet is the graph of the inverse. It is not 1/f, which would give 1/1.73 = 0.58.',
  },
  quadratic: {
    start: { a: 1.5, piece: null, walk: 'out' },
    question: 'Keep all of a² − 1 and turn the sheet over. Will the back be the graph of a function?',
    options: ['Yes', 'No'],
    test: { a: 1.5, piece: null, walk: 'back' },
    turnOver: true,
    answer:
      'It is not a function. The output 1.25 came from both 1.50 and −1.50, so one vertical line now meets the graph twice. Keep a ≥ 0, then a ≤ 0. Each half has its own inverse. Then choose Out and back, and drag a to the half you dropped.',
  },
  sine: {
    start: { a: (5 * Math.PI) / 6, piece: 0, walk: 'out' },
    question: 'Start at 5π/6. Take the sine, then the arcsine. Where do you end?',
    options: ['5π/6', 'π/6', '−π/6'],
    test: { a: (5 * Math.PI) / 6, piece: 0, walk: 'round' },
    turnOver: false,
    answer:
      'You end at π/6. On the unit circle, π/6 and 5π/6 are the two points at height 1/2, but arcsine only returns angles from −π/2 to π/2. Drag a into that band and it comes home. Then turn the sheet over to see the graph of arcsine.',
  },
};

const SINE_UNIT = Math.PI / 24;
const inputUnit = (preset: InversePreset) => (preset.id === 'sine' ? SINE_UNIT : 0.05);

function formatInput(preset: InversePreset, a: number): string {
  const units = a / SINE_UNIT;
  if (preset.id === 'sine' && Math.abs(units - Math.round(units)) < 1e-6) return formatPiUnits(Math.round(units));
  return formatNum(a).replace('-', '−');
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function InverseReflectionViz() {
  const [preset, setPreset] = useState(INVERSE_PRESETS[0]);
  const [{ a, piece, walk }, setScene] = useState<Scene>(QUESTIONS.cubic.start);
  const [turn, setTurn] = useState(0);
  const [turnGoal, setTurnGoal] = useState<number | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ from: Point; value: number; axis: 'a' | 'b' } | null>(null);

  useEffect(() => {
    if (turnGoal === null) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05) * 0.45;
      last = now;
      setTurn((t) => (t < turnGoal ? Math.min(turnGoal, t + dt) : Math.max(turnGoal, t - dt)));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [turnGoal]);
  useEffect(() => {
    if (turn === turnGoal) setTurnGoal(null);
  }, [turn, turnGoal]);

  const quiz = QUESTIONS[preset.id];
  const keep = preset.keeps.find((k) => k.piece === piece);
  const inverse = keep?.inverse ?? preset.inverse;
  const b = preset.f(a);
  const hits = inputsFor(preset, b, piece);
  const returnsToA = hits.length === 1 && Math.abs(hits[0] - a) < 1e-6;
  const isBack = turn > 0.5;
  // Near edge-on the two axes lie on top of each other, so their labels would too.
  const isReadable = Math.abs(turn - 0.5) > 0.2;

  const turnTo = (goal: number) => {
    if (prefersReducedMotion()) setTurn(goal);
    else setTurnGoal(goal);
  };
  const choosePreset = (next: InversePreset) => {
    setPreset(next);
    setScene(QUESTIONS[next.id].start);
    setTurn(0);
    setTurnGoal(null);
    setGuess(null);
  };
  const answer = (i: number) => {
    setGuess(i);
    setScene(quiz.test);
    if (quiz.turnOver) {
      setTurn(0);
      turnTo(1);
    }
  };
  const chooseKeep = (next: number | null) =>
    setScene((s) => ({
      ...s,
      piece: next,
      // A walk that starts at b has to end on the kept piece.
      a: s.walk === 'back' ? nearest(inputsFor(preset, b, next), a) : s.a,
    }));

  const setA = (value: number) => {
    let next = clamp(value, -preset.aMax, preset.aMax);
    const snapped = Math.round(next / (2 * SINE_UNIT)) * 2 * SINE_UNIT;
    if (preset.id !== 'sine') next = Math.round(next * 100) / 100;
    else if (Math.abs(next - snapped) < 0.03) next = snapped;
    setScene((s) => ({ ...s, a: next, walk: s.walk === 'back' ? 'out' : s.walk }));
  };
  const setB = (value: number) => {
    const inputs = inputsFor(preset, clamp(Math.round(value * 100) / 100, preset.bMin, preset.bMax), piece);
    setScene((s) => ({ ...s, a: nearest(inputs, s.a), walk: 'back' }));
  };

  const at = (x: number, y: number): Point => {
    const p = turnPoint({ x, y }, turn);
    return { x: SIZE / 2 + p.x * PX, y: SIZE / 2 - p.y * PX };
  };
  const path = (points: Point[], place = at) =>
    points.map(({ x, y }, i) => {
      const p = place(x, y);
      return `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    }).join('');
  const curve = ([lo, hi]: [number, number]) =>
    Array.from({ length: 121 }, (_, i) => {
      const x = lo + ((hi - lo) * i) / 120;
      return { x, y: preset.f(x) };
    });
  const flat = (x: number, y: number): Point => ({ x: SIZE / 2 + x * PX, y: SIZE / 2 - y * PX });
  const box = (x0: number, y0: number, x1: number, y1: number) =>
    `${path([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }])}Z`;
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const p = at(x0, y0);
    const q = at(x1, y1);
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };

  const pointer = (event: React.PointerEvent): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    const unit = (2 * R) / rect.width;
    return { x: event.clientX * unit, y: -event.clientY * unit };
  };
  const handle = (axis: 'a' | 'b', value: number) => ({
    style: { cursor: 'grab', touchAction: 'none' },
    onPointerDown: (event: React.PointerEvent) => {
      svgRef.current!.setPointerCapture(event.pointerId);
      setTurnGoal(null);
      drag.current = { from: pointer(event), value, axis };
    },
  });

  /** One leg of the walk, with an arrowhead at its middle. */
  const leg = (x0: number, y0: number, x1: number, y1: number, color: string, dim = false) => {
    const p = at(x0, y0);
    const q = at(x1, y1);
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    return (
      <g opacity={dim ? 0.4 : 1} stroke={color}>
        <line {...line(x0, y0, x1, y1)} strokeWidth={3.2} strokeDasharray={dim ? '3 5' : undefined} />
        {length > 30 && !dim && (
          <path
            d="M-7 -7L7 0L-7 7Z"
            fill={color}
            stroke="var(--math-canvas-bg)"
            strokeWidth={1}
            transform={`translate(${(p.x + q.x) / 2} ${(p.y + q.y) / 2}) rotate(${angle})`}
          />
        )}
      </g>
    );
  };

  const text = {
    fontSize: 14,
    fontFamily: 'var(--font-mono)',
    fill: 'var(--math-axis-label)',
    textAnchor: 'middle',
    dominantBaseline: 'central',
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke',
    pointerEvents: 'none',
  } as const;

  const dot = (axis: 'a' | 'b', value: number, letter: string, hollow = false) => {
    const p = axis === 'a' ? at(value, 0) : at(0, value);
    const color = axis === 'a' ? INPUT : OUTPUT;
    return (
      <g {...handle(axis, value)}>
        <circle cx={p.x} cy={p.y} r={24} fill="transparent" />
        <circle
          cx={p.x}
          cy={p.y}
          r={11}
          fill={hollow ? 'var(--math-canvas-bg)' : color}
          stroke={hollow ? color : 'var(--math-handle-ring)'}
          strokeWidth={2.4}
        />
        <text x={p.x} y={p.y} {...text} stroke="none" fontWeight={700} fill={hollow ? color : 'var(--math-handle-label)'}>
          {letter}
        </text>
      </g>
    );
  };

  const kept = piece === null ? preset.pieces : [preset.pieces[piece]];
  const keptSpan: [number, number] = piece === null ? [-preset.aMax, preset.aMax] : preset.pieces[piece];
  const inputTicks =
    preset.id === 'sine' ? [-24, -12, 12, 24].map((n) => n * SINE_UNIT) : [-3, -2, -1, 1, 2, 3];
  const outputTickX = -kept.length * LANE - 0.2;
  // A shadow that is cut off only by the window runs to the edge of the sheet.
  const inputEdge = (x: number) => (Math.abs(x) >= preset.aMax ? Math.sign(x) * R : x);
  const outputEdge = (y: number) => (Math.abs(y) > 3.3 ? Math.sign(y) * R : y);
  const showsReturn = walk !== 'out';
  const outIsStart = walk !== 'back';
  const otherHits = hits.filter((h) => Math.abs(h - a) > 1e-6);
  // The whole wave always has more inputs with this output, even when the sheet shows one.
  const goesOn = preset.id === 'sine' && piece === null;
  const fork = showsReturn && (hits.length > 1 || goesOn);
  const isOffPiece = a < keptSpan[0] - 1e-6 || a > keptSpan[1] + 1e-6;
  const countY = b + (b < 0 ? -0.36 : 0.36);
  const point = at(a, b);
  const pointName = isBack
    ? `(${formatOutput(b)}, ${formatInput(preset, a)})`
    : `(${formatInput(preset, a)}, ${formatOutput(b)})`;
  // Outward from the axis, unless the name would run off that side of the sheet.
  const nameWidth = pointName.length * 8.6;
  const nearEdge = point.x + 14 + nameWidth > SIZE;
  const nameLeft = nearEdge || (point.x < SIZE / 2 && point.x > 14 + nameWidth);
  // Drop below the row of numbers under the level axis when the name would cover it.
  const rowY = flat(0, isBack ? outputTickX : -0.34).y;
  const beside = point.y + (isBack ? 20 : nearEdge ? -40 : -16);
  // In the top right corner the name drops inside the curve, clear of the leg down to a.
  const nameX = nearEdge ? (beside < 38 ? point.x - 20 : SIZE - 6) : point.x + (nameLeft ? -10 : 12);
  // It also has to clear "y = x", the name of the upright axis and, on the back, the mark at π.
  const top = isBack || nearEdge || nameX + (nameLeft ? 0 : nameWidth) > SIZE - 75 ? 38 : 12;
  const nameY =
    beside < top
      ? Math.max(top, point.y + 20)
      : beside > SIZE - 10
        ? point.y - 20
        : Math.abs(beside - rowY) < 17
          ? Math.max(rowY + 21, point.y + 20)
          : beside;
  const ends = hits.map((h) => formatInput(preset, h));

  const inputName = isBack ? 'a: out' : 'a: in';
  const outputName = isBack ? 'b: in' : 'b: out';
  // The axis lying flat is always the one that goes in.
  const across = flat(R - 0.45, (isBack ? outputTickX : -0.33) - 0.36);
  const upright = flat(0.6, R - 0.2);

  // The start of the walk is drawn last, so it stays visible and draggable where the axes cross.
  const bDot = <Fragment key="b">{dot('b', b, 'b')}</Fragment>;
  const returnDots = showsReturn
    ? (outIsStart ? otherHits : hits).map((h) => (
        <Fragment key={h}>{dot('a', h, fork ? '?' : outIsStart ? 'a′' : 'a', outIsStart || fork)}</Fragment>
      ))
    : [];

  const sheetName =
    turn === 0 ? (
      <>
        Front: <span style={{ color: OUTPUT }}><MathTex tex="b" /></span> <MathTex tex="=" />{' '}
        <span style={{ color: INPUT }}>
          <MathTex tex={`f(a) = ${preset.tex}${keep ? String.raw`,\;` + keep.tex : ''}`} />
        </span>
      </>
    ) : turn === 1 ? (
      <>
        Back:{' '}
        {inverse ? (
          <>
            <span style={{ color: INPUT }}><MathTex tex="a" /></span> <MathTex tex="=" />{' '}
            <span style={{ color: OUTPUT }}><MathTex tex={`f^{-1}(b) = ${inverse('b')}`} /></span>
          </>
        ) : (
          <>
            <span style={{ color: OUTPUT }}><MathTex tex="b" /></span> <MathTex tex="=" />{' '}
            <span style={{ color: INPUT }}><MathTex tex={preset.tex} /></span>, but a is not a function of b
          </>
        )}
      </>
    ) : (
      'Turning over the line y = x'
    );

  const status = fork
    ? hits.length === 1
      ? `On this sheet the ${isBack ? 'vertical' : 'level'} line at b meets the graph once, but the way back is still not settled.`
      : isBack
        ? `The vertical line at b meets the graph ${hits.length} times here. This is the vertical line test, and it is the same line that lay flat on the front.`
        : `The level line at b meets the graph ${hits.length} times here, so the way back is not settled. This is the horizontal line test. Turn the sheet over and watch that line.`
    : walk === 'round' && !returnsToA
      ? `The start is outside the kept piece. The way back can only reach a′, the kept input with the same output.`
      : showsReturn
        ? isBack
          ? 'Read the back like any graph: along to b, up or down to the curve, across to a. It is the same walk back.'
          : 'The way back uses the same graph with the arrows reversed: from b across to the curve, then to a.'
        : isOffPiece
          ? `a is off the kept piece, so this step uses the whole curve, dashed part included.${preset.id === 'sine' && guess === null ? '' : ' Only the kept piece can be walked back.'}`
          : isBack
            ? 'This is still f, from a to b, but a now stands upright. Drag b to walk back from the level axis.'
            : 'Read the graph as usual: from a to the curve, then across to b. Now drag b to walk the other way.';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose f">
            {INVERSE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item ? 'is-selected' : ''}`}
                aria-pressed={preset === item}
                onClick={() => choosePreset(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Direction of the walk">
            {WALKS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${walk === item.id ? 'is-selected' : ''}`}
                aria-pressed={walk === item.id}
                onClick={() =>
                  setScene((s) => ({ ...s, walk: item.id, a: item.id === 'back' ? nearest(hits, s.a) : s.a }))
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: '0.9rem' }}>
          <p style={{ margin: '0 0 0.6rem' }}>
            <strong>Predict:</strong> {quiz.question}
          </p>
          <div className="preset-pills" role="group" aria-label="Your prediction">
            {quiz.options.map((option, i) => (
              <button
                key={option}
                type="button"
                className={`btn btn-sm ${guess === i ? 'is-selected' : ''}`}
                aria-pressed={guess === i}
                onClick={() => answer(i)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap" style={{ maxWidth: 580, margin: '0 auto' }}>
          <div className="control-label-row" style={{ justifyContent: 'center', minHeight: '2.2rem', alignItems: 'center' }}>
            <span>{sheetName}</span>
          </div>
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            style={{ aspectRatio: '1', touchAction: 'auto' }}
            role="img"
            aria-label={`Graph of ${preset.label} on a sheet, ${isBack ? 'back' : 'front'} side showing. The walk joins a = ${formatInput(preset, a)} and b = ${formatOutput(b)}.`}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const { from, value, axis } = drag.current;
              const p = pointer(event);
              const move = { x: p.x - from.x, y: p.y - from.y };
              if (axis === 'a') setA(value + moveAlongAxis(move, { x: 1, y: 0 }, turn));
              else setB(value + moveAlongAxis(move, { x: 0, y: 1 }, turn));
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            {/* The sheet: its back is tinted */}
            <path
              d={box(-R, -R, R, R)}
              fill="var(--math-axis)"
              fillOpacity={isBack ? 0.13 : 0.03}
              stroke="var(--math-axis)"
              strokeWidth={1.5}
            />
            <g stroke="var(--math-grid-major)">
              {[-3, -2, -1, 1, 2, 3].map((v) => (
                <Fragment key={v}>
                  <line {...line(v, -R, v, R)} />
                  <line {...line(-R, v, R, v)} />
                </Fragment>
              ))}
            </g>

            {/* Every output casts a shadow on b; each layer is one piece of the curve */}
            <path d={box(inputEdge(keptSpan[0]), 0, inputEdge(keptSpan[1]), -LANE)} fill={INPUT} fillOpacity={0.4} />
            {kept.map((span, i) => {
              const heights = curve(span).map((p) => p.y);
              return (
                <path
                  key={i}
                  d={box(-i * LANE, outputEdge(Math.min(...heights)), -(i + 1) * LANE + 0.02, outputEdge(Math.max(...heights)))}
                  fill={OUTPUT}
                  fillOpacity={0.4}
                />
              );
            })}
            <line {...line(-R, 0, R, 0)} stroke={INPUT} strokeWidth={1.8} />
            <line {...line(0, -R, 0, R)} stroke={OUTPUT} strokeWidth={1.8} />

            <line x1={0} y1={SIZE} x2={SIZE} y2={0} stroke="var(--math-axis)" strokeWidth={1.6} strokeDasharray="6 5" />

            {turn > 0 && (
              <path
                d={path(curve([-preset.aMax, preset.aMax]), flat)}
                fill="none"
                stroke={CURVE}
                strokeWidth={1.8}
                strokeDasharray="2 5"
                opacity={0.5}
              />
            )}
            {piece !== null && (
              <path
                d={path(curve([-preset.aMax, preset.aMax]))}
                fill="none"
                stroke={CURVE}
                strokeWidth={2}
                strokeDasharray="6 5"
                opacity={0.45}
              />
            )}
            <path
              d={path(curve(keptSpan))}
              fill="none"
              stroke={CURVE}
              strokeWidth="var(--math-curve-width)"
              style={{ filter: 'var(--math-glow)' }}
            />

            {fork && <line {...line(-R, b, R, b)} stroke={OUTPUT} strokeWidth={1.8} strokeDasharray="7 5" />}

            {outIsStart && (
              <>
                {leg(a, 0, a, b, OUTPUT, showsReturn)}
                {leg(a, b, 0, b, INPUT, showsReturn)}
              </>
            )}
            {showsReturn &&
              hits.map((h) => (
                <Fragment key={h}>
                  {leg(0, b, h, b, INPUT)}
                  {leg(h, b, h, 0, OUTPUT)}
                  <circle cx={at(h, b).x} cy={at(h, b).y} r={5} fill={CURVE} />
                </Fragment>
              ))}

            {isReadable && (
              <>
                {inputTicks.map((v) => {
                  const p = at(v, -0.34);
                  return (
                    <text key={v} {...p} {...text}>
                      {formatInput(preset, v).replace('.00', '')}
                    </text>
                  );
                })}
                {hits.length > 1 && fork && (
                  <text {...at(outputTickX, countY)} {...text} fontWeight={700} fill={OUTPUT}>
                    ×{hits.length}
                  </text>
                )}
                {[-3, -2, -1, 1, 2, 3].filter((v) => !fork || Math.abs(v - countY) > 0.36).map((v) => {
                  const p = at(outputTickX, v);
                  return (
                    <text key={v} {...p} {...text}>
                      {formatOutput(v).replace('.00', '')}
                    </text>
                  );
                })}
                <text {...(isBack ? upright : across)} {...text} fontWeight={700} fill={INPUT}>
                  {inputName}
                </text>
                <text {...(isBack ? across : upright)} {...text} fontWeight={700} fill={OUTPUT}>
                  {outputName}
                </text>
                <text x={SIZE - 48} y={18} {...text}>
                  y = x
                </text>
                <text
                  x={nameX}
                  y={nameY}
                  {...text}
                  textAnchor={nameLeft ? 'end' : 'start'}
                  fontWeight={700}
                  fill={CURVE}
                >
                  {pointName}
                </text>
              </>
            )}

            <g {...handle('a', a)}>
              <circle cx={point.x} cy={point.y} r={22} fill="transparent" />
              <circle cx={point.x} cy={point.y} r={7} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
            </g>
            {outIsStart ? [bDot, ...returnDots, <Fragment key="a">{dot('a', a, 'a')}</Fragment>] : [...returnDots, bDot]}
          </svg>
        </div>

        <p className="mono-val" style={{ textAlign: 'center', fontSize: '1rem', margin: '0.7rem 0 0' }}>
          {outIsStart && (
            <>
              <strong style={{ color: INPUT }}>{formatInput(preset, a)}</strong> → out →{' '}
            </>
          )}
          <strong style={{ color: OUTPUT }}>{formatOutput(b)}</strong>
          {showsReturn && (
            <>
              {' '}
              → back → <strong style={{ color: INPUT }}>{ends.join(' or ')}</strong>
              {fork && goesOn && ' or …'}
            </>
          )}
        </p>

        {preset.keeps.length > 0 && (
          <div
            className="preset-pills"
            role="group"
            aria-label="Which inputs to keep"
            style={{ justifyContent: 'center', alignItems: 'center', marginTop: '0.6rem' }}
          >
            <strong>Keep</strong>
            {[{ label: 'every a', piece: null }, ...preset.keeps].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`btn btn-sm ${piece === item.piece ? 'is-selected' : ''}`}
                aria-pressed={piece === item.piece}
                onClick={() => chooseKeep(item.piece)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="viz-legend" style={{ justifyContent: 'center' }}>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: INPUT, opacity: 0.5, height: 8 }} />
            {isBack ? 'out: inputs of f' : 'in: inputs of f'}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: OUTPUT, opacity: 0.5, height: 8 }} />
            {isBack ? 'in: outputs of f' : 'out: outputs of f'}
            {kept.length > 1 && ', one layer for each piece of the curve'}
          </span>
          <span>A band that touches the edge goes on.</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <label className="control-field">
            <span className="control-label-row">
              <span>Input a (or drag it)</span>
              <span className="mono-val">{formatInput(preset, a)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={-Math.round(preset.aMax / inputUnit(preset))}
              max={Math.round(preset.aMax / inputUnit(preset))}
              step={1}
              value={a / inputUnit(preset)}
              aria-valuetext={formatInput(preset, a)}
              onChange={(e) => setA(Number(e.target.value) * inputUnit(preset))}
            />
          </label>
          <label className="control-field">
            <span className="control-label-row">
              <span>Output b (or drag it)</span>
              <span className="mono-val">{formatOutput(b)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={Math.ceil(preset.bMin * 20)}
              max={Math.floor(preset.bMax * 20)}
              step={1}
              value={b * 20}
              aria-valuetext={formatOutput(b)}
              onChange={(e) => setB(Number(e.target.value) / 20)}
            />
          </label>
          <div className="control-field">
            <div className="control-label-row">
              <span>Turn the sheet over y = x</span>
              <span className="mono-val">{Math.round(turn * 180)}°</span>
            </div>
            <input
              aria-label="Turn the sheet over y = x"
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={turn}
              aria-valuetext={`${Math.round(turn * 180)} degrees`}
              onChange={(e) => {
                setTurnGoal(null);
                setTurn(Number(e.target.value));
              }}
            />
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => (turnGoal === null ? turnTo(isBack ? 0 : 1) : setTurnGoal(null))}
            >
              {turnGoal !== null ? 'Pause' : isBack ? 'Turn to the front' : 'Turn over'}
            </button>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div className="insight-callout" aria-live="polite">
          {guess === null ? (
            'Choose an answer to test it on the graph.'
          ) : turnGoal !== null ? (
            'Watch the axes as well as the curve.'
          ) : (
            <>
              <div>You said: {quiz.options[guess]}.</div>
              {quiz.answer}
            </>
          )}
        </div>
        <div>
          <h2 className="panel-heading" style={{ marginBottom: '0.55rem' }}>
            This walk
          </h2>
          <p style={{ margin: 0 }}>{status}</p>
          {fork && goesOn && (
            <p style={{ margin: '0.75rem 0 0' }}>
              The wave goes on past this sheet, so there are more inputs than you see. Add or subtract 2π from any of them.
            </p>
          )}
          {turn === 1 && inverse && (
            <p style={{ margin: '0.75rem 0 0' }}>
              The usual form is <MathTex tex={`f^{-1}(x) = ${inverse('x')}`} />. There x names the level axis, which holds b here.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

export default InverseReflectionViz;
