import { Fragment, useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { turnPoint, type Point } from '../inverse-reflection/math';
import { formatPiUnits } from '../polar-area-wedges/math';
import { clamp, formatNum } from '../shared/plot';
import { PRESETS, SPAN, clipToSheet, closestInput, readTangent, unitSteps, type Preset, type PresetId } from './math';

const SIZE = 480;
const PX = SIZE / SPAN;
const BAR = 0.13;
const PI_UNIT = Math.PI / 24;

const INPUT = 'var(--math-secant)';
const OUTPUT = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const SLOPE = 'var(--math-tangent)';

interface Quiz {
  a: number;
  question: string;
  options: string[];
  /** Where P goes for the test, if it moves. */
  testA?: number;
  answer: string;
  /** The question asks for the ceiling reading, so its number stays off the page until there is an answer. */
  asksReading?: boolean;
  /** The usual mistake, drawn on the back: a line at (x, y) with this slope, labeled at `at`. The note shows only with it. */
  mistake?: { x: number; y: number; slope: number; label: string; at: [number, number]; note: string };
}

/** Each curve asks one question. Choosing an answer turns the sheet over. */
const QUIZZES: Record<PresetId, Quiz> = {
  square: {
    a: 1.5,
    question: 'The slope of a² at a = 1.5 is 3. The back of the sheet is the graph of √b. At which input is its slope 1/3?',
    options: ['At 1.5', 'At 2.25'],
    answer:
      'At 2.25. P was above 1.5 on the front, and it is above 2.25 on the back, because the axes changed places. At the input 1.5, √b has a different slope, 0.41.',
    mistake: { x: 1.5, y: Math.sqrt(1.5), slope: 1 / (2 * Math.sqrt(1.5)), label: '0.41', at: [1.87, 0.6], note: 'That slope is the dashed line.' },
  },
  cubic: {
    a: 0,
    question:
      'At a = 0 the cubic passes through (0, 0), a point that stays in place when the sheet turns over. The slope there is 0.5. What is the slope on the back at that point?',
    asksReading: true,
    options: ['0.5', '2', '−0.5'],
    answer:
      'At (0, 0) it is 2. The point stays, but the line does not. On the front, 1 across gave 0.5 up. Turned over, 0.5 across gives 1 up, so 1 across gives 2 up.',
  },
  sine: {
    a: 0,
    testA: 9 * PI_UNIT,
    question: 'On this piece, sine is steepest at a = 0, where its slope is 1. Where is arcsine, on the back, steepest?',
    options: ['At b = 0', 'Near b = ±1'],
    answer:
      'Near b = ±1. Sine is nearly level there, so 1 up takes a long way across. At b = 0 the slope of arcsine is 1, the smallest it ever has. Drag P to check.',
  },
  cosine: {
    a: 20 * PI_UNIT,
    question: 'At a = 5π/6 the cosine curve falls, and its slope is −0.5. What is the slope on the back at that point?',
    asksReading: true,
    options: ['−2', '2'],
    answer:
      'At a = 5π/6 it is −2. On the front, 1 up is 2 to the left, so the reading was already negative.',
    mistake: {
      x: Math.cos(20 * PI_UNIT),
      y: 20 * PI_UNIT,
      slope: 2,
      label: '2',
      at: [-1.45, 1.75],
      note: 'The dashed line has slope 2. It is at a right angle to the front tangent, so it comes from a quarter turn, not from turning the sheet over.',
    },
  },
};

const isTrig = (preset: Preset) => preset.circleX !== undefined;
const num = (value: number) => formatNum(value).replace('-', '−');
const short = (value: number) => num(value).replace('.00', '');
const equals = (value: number) => (Math.abs(value * 100 - Math.round(value * 100)) < 1e-6 ? '=' : '≈');
const HATCH: Record<string, string> = { [INPUT]: 'idr-hatch-input', [OUTPUT]: 'idr-hatch-output' };

function formatInput(preset: Preset, a: number): string {
  const units = a / PI_UNIT;
  return isTrig(preset) && Math.abs(units - Math.round(units)) < 1e-6 ? formatPiUnits(Math.round(units)) : num(a);
}

type Handle = 'P' | 'a' | 'b';

export function InverseDerivativeReciprocalViz() {
  const [preset, setPreset] = useState(PRESETS[0]);
  const [a, setA] = useState(QUIZZES.square.a);
  const [turn, setTurn] = useState(0);
  const [turnGoal, setTurnGoal] = useState<number | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ handle: Handle; offset: Point } | null>(null);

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

  const quiz = QUIZZES[preset.id];
  const { lo, circleX } = preset;
  const hi = lo + SPAN;
  const { b, rise, across } = readTangent(preset, a);
  const down = rise < 0;
  const isBack = turn > 0.5;
  // Near edge-on the two axes lie on top of each other, so their labels would too.
  const isReadable = Math.abs(turn - 0.5) > 0.2;
  // Until the student answers or turns the sheet, the number that the question asks for reads "?".
  const isHidden = quiz.asksReading && guess === null && turn === 0 && a === quiz.a;
  const inputUnit = isTrig(preset) ? PI_UNIT : 0.05;

  const turnTo = (goal: number) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setTurn(goal);
    else setTurnGoal(goal);
  };
  const choosePreset = (next: Preset) => {
    setPreset(next);
    setA(QUIZZES[next.id].a);
    setTurn(0);
    setTurnGoal(null);
    setGuess(null);
  };
  const testA = quiz.testA ?? quiz.a;
  const answer = (i: number) => {
    setGuess(i);
    setA(testA);
    setTurn(0);
    turnTo(1);
  };

  const flat = (x: number, y: number): Point => ({ x: (x - lo) * PX, y: SIZE - (y - lo) * PX });
  const at = (x: number, y: number): Point => {
    const p = turnPoint({ x, y }, turn);
    return flat(p.x, p.y);
  };
  const path = (points: Point[], place = at) =>
    points
      .map(({ x, y }, i) => {
        const p = place(x, y);
        return `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      })
      .join('');
  const box = (x0: number, y0: number, x1: number, y1: number) =>
    `${path([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }])}Z`;
  const line = (x0: number, y0: number, x1: number, y1: number, place = at) => {
    const p = place(x0, y0);
    const q = place(x1, y1);
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };

  const curve = Array.from({ length: 401 }, (_, i) => {
    const x = preset.drawn[0] + ((preset.drawn[1] - preset.drawn[0]) * i) / 400;
    return { x, y: preset.f(x) };
  }).filter((p) => p.y >= lo && p.y <= hi);
  const tangent = clipToSheet({ x: a, y: b }, { x: 1, y: rise }, lo, hi);

  const place = (handle: Handle, input: number) =>
    handle === 'a' ? at(input, 0) : handle === 'b' ? at(0, preset.f(input)) : at(input, preset.f(input));
  const pointer = (event: React.PointerEvent): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    const unit = SIZE / rect.width;
    return { x: (event.clientX - rect.left) * unit, y: (event.clientY - rect.top) * unit };
  };
  const handleProps = (handle: Handle) => ({
    style: { cursor: 'grab', touchAction: 'none' },
    onPointerDown: (event: React.PointerEvent) => {
      svgRef.current!.setPointerCapture(event.pointerId);
      setTurnGoal(null);
      const p = pointer(event);
      const mark = place(handle, a);
      drag.current = { handle, offset: { x: mark.x - p.x, y: mark.y - p.y } };
    },
  });
  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const { handle, offset } = drag.current;
    const p = pointer(event);
    const next = closestInput(preset, (input) => place(handle, input), { x: p.x + offset.x, y: p.y + offset.y });
    const snapped = Math.round(next / (2 * PI_UNIT)) * 2 * PI_UNIT;
    setA(!isTrig(preset) ? Math.round(next * 100) / 100 : Math.abs(next - snapped) < 0.04 ? snapped : next);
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

  /** A label beside (x, y), pushed off in a direction that turns with the sheet. */
  const label = (x: number, y: number, dx: number, dy: number, words: string, color: string) => {
    const p = at(x, y);
    const d = turnPoint({ x: dx, y: dy }, turn);
    const half = words.length * 4.2;
    return {
      x: clamp(p.x + d.x * (12 + half), half + 4, SIZE - half - 4),
      y: clamp(p.y - d.y * 17, 12, SIZE - 12),
      half,
      words,
      color,
    };
  };
  const axisDot = (handle: 'a' | 'b') => {
    const p = place(handle, a);
    return (
      <g {...handleProps(handle)}>
        <circle cx={p.x} cy={p.y} r={20} fill="transparent" />
        <circle cx={p.x} cy={p.y} r={10} fill={handle === 'a' ? INPUT : OUTPUT} stroke="var(--math-handle-ring)" strokeWidth={2} />
        <text x={p.x} y={p.y} {...text} stroke="none" fontWeight={700} fill="var(--math-handle-label)">
          {handle}
        </text>
      </g>
    );
  };

  const leg = Math.abs(rise);
  const steps = unitSteps(a, b, rise);

  // The ceiling reading can run past the sheet. Then the bar stops at the edge and its label says so.
  const reach = across === null ? hi : clamp(a + across, lo, hi);
  const isOff = across !== null && reach !== a + across;
  const wallSide = down ? -1 : 1;
  const ticks = Array.from({ length: 9 }, (_, i) => i - 2).filter((v) => v !== 0 && v > lo && v < hi);
  const point = at(a, b);
  const barFill = (color: string) => (down ? { fill: `url(#${HATCH[color]})` } : { fill: color, fillOpacity: 0.55 });
  const reading = across === null ? '' : isHidden ? '?' : isOff ? `${num(across)}, off the sheet` : num(across);
  const angle = Math.min(0.4, leg);
  const labels = [
    label(a + 0.5, b, 0, -wallSide, '1', INPUT),
    label(a, b + 0.5, -wallSide, 0, '1', OUTPUT),
    // A short bar lies along the tangent, so its label goes to the side.
    ...(rise === 0 && isBack
      ? []
      : [down ? label(a + 1, b + rise, 0, -1, num(rise), SLOPE) : label(a + 1 + BAR, b + rise / 2, 1, leg < 0.3 ? -1 : 0, num(rise), SLOPE)]),
    ...(across === null
      ? []
      : [
          steps.length && !isBack
            ? label(a, b + 1 + BAR / 2, -1, 0, reading, SLOPE)
            : label((a + reach) / 2, b + 1 + BAR, 0, 1, reading, SLOPE),
        ]),
    ...(circleX === undefined ? [] : [isBack ? label(circleX - 0.71, -0.71, -1, -1, 'unit circle', CURVE) : label(circleX, -1, 0, -1, 'unit circle', CURVE)]),
    ...(circleX !== undefined && leg > 0.3 && Math.abs(b) > 0.3
      ? [
          label(circleX + leg / 2, b > 0 ? -BAR : BAR, 0, b > 0 ? -1 : 1, `${preset.id === 'sine' ? 'cos' : 'sin'} a = √(1−b²)`, SLOPE),
          label(circleX + leg / 2, b / 2, -0.7, b > 0 ? 0.7 : -0.7, '1', CURVE),
        ]
      : []),
  ];
  const hasAxisDot = { a: Math.abs(b) * PX > 20, b: Math.abs(a) * PX > 20 };
  const taken = [
    ...labels,
    ...(['a', 'b'] as const).filter((handle) => hasAxisDot[handle]).map((handle) => ({ ...place(handle, a), half: 10 })),
  ];
  /** An axis number, unless it would touch a label or a handle. */
  const tick = (x: number, y: number, v: number) => {
    const p = at(x, y);
    const words = short(v);
    const isClear = taken.every((l) => Math.abs(l.x - p.x) > l.half + words.length * 4.2 + 7 || Math.abs(l.y - p.y) > 19);
    return isClear && <text key={`${x},${y}`} {...p} {...text}>{words}</text>;
  };
  const mistake = guess !== null && turn === 1 && a === testA ? quiz.mistake : undefined;
  const mistakeRun = mistake ? 1 / Math.hypot(1, mistake.slope) : 0;
  // On cosine the upper end stops short of the step label.
  const upper = mistakeRun * (down ? 0.3 : 1);
  // The name goes on the free end of whichever axis lies flat.
  const levelName = flat(preset.id === 'sine' ? lo + 0.5 : hi - 0.5, -0.62);
  const uprightName = flat(circleX === undefined ? 0.65 : 1.6, hi - 0.2);

  const aText = formatInput(preset, a);
  const backSlope = across === null ? 'vertical one-sided tangent, no slope' : num(across);

  const count = steps.length / 2;
  const front = down
    ? `The tangent falls ${short(leg)} for each 1 right. So it rises ${short(leg)} for each 1 left, and 1 up takes ${short(1 / leg)} left.`
    : count
      ? `The tangent rises ${count} for each 1 right, so 1 up takes only 1/${count} right (${num(1 / count)}). The steps show it: ${count} of them go ${count} up and 1 right.`
      : `The tangent rises ${short(leg)} for each 1 right, so 1 up takes ${leg > 1 ? 'only ' : ''}${short(1 / leg)} right.`;

  const status =
    across === null
      ? isBack
        ? `The tangent is vertical, and the curve has only one side here: a vertical one-sided tangent, no slope. ${
            preset.id === 'square'
              ? 'From 0, a step h to the right rises √h, so the slope of that step is √h/h = 1/√h. For h = 0.01 it is 10. For h = 0.0001 it is 100.'
              : 'The slopes nearby get steeper without limit.'
          }`
        : 'The tangent is level, so 1 up never happens. The dashed ceiling runs beside it and they do not meet. Turn the sheet over to see what this does to the inverse.'
      : isBack
        ? `The same line and the same two triangles. The step of 1 that went up now goes right, so the bar of ${num(Math.abs(across))} is ${down ? 'a fall, so it is hatched' : 'a rise'}. It is the slope of the inverse.`
        : isHidden
          ? `From P, the tangent ${down ? 'falls' : 'rises'} ${short(leg)} for 1 right. Now go 1 up instead. How far to the side is the tangent? Count along the bar marked “?”.`
          : `${front} The two triangles have the same shape. ${
              Math.abs(leg - 1) < 1e-9
                ? 'Here they are also the same size.'
                : `${leg > 1 ? 'Shrink' : 'Stretch'} the one at the wall until its height is 1, and it is the one at the ceiling.`
            }`;

  // The circle turns with the sheet, so its level side and its upright side change places.
  const circleText =
    preset.id === 'sine'
      ? `${
          isBack
            ? 'The unit circle turned with the sheet. Its side b = sin a now lies level, and its side cos a stands upright. By Pythagoras the upright side is √(1 − b²).'
            : 'On the unit circle at angle a, the height is b = sin a and the level side is cos a. By Pythagoras the level side is √(1 − b²).'
        } It is also the slope of sine at a (§3.5), so arcsine has slope 1 over it, unless it is 0.`
      : `${
          isBack
            ? 'The unit circle turned with the sheet, and it shares the level distance b = cos a with P. By Pythagoras its upright side is √(1 − b²), and that side is sin a.'
            : 'The unit circle shares the height b = cos a with P. By Pythagoras its level side is √(1 − b²), and that side is sin a.'
        } The slope of cosine is −sin a (§3.5), so the bar of f′(a) has the same length${down ? ' but is negative, so it is hatched' : ''}.${
          isHidden ? '' : ' Arccosine has slope −1 over that side, unless it is 0.'
        }`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose f">
            {PRESETS.map((item) => (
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
            <span>
              {turn === 0 ? (
                <>
                  Front: <span style={{ color: OUTPUT }}><MathTex tex="b" /></span> <MathTex tex="=" />{' '}
                  <span style={{ color: INPUT }}><MathTex tex={`f(a) = ${preset.tex}`} /></span>
                </>
              ) : turn === 1 ? (
                <>
                  Back: <span style={{ color: INPUT }}><MathTex tex="a" /></span> <MathTex tex="=" />{' '}
                  <span style={{ color: OUTPUT }}>
                    <MathTex tex={preset.id === 'cubic' ? preset.inverseTex : `f^{-1}(b) = ${preset.inverseTex}`} />
                  </span>
                </>
              ) : (
                'Turning over the line y = x'
              )}
            </span>
          </div>
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            style={{ aspectRatio: '1', touchAction: 'auto' }}
            role="img"
            aria-label={`${isBack ? 'Back' : 'Front'} of a sheet with the graph of ${preset.label} and its tangent at a = ${aText}, b = ${num(b)}. Slope on the front ${num(rise)}; on the back ${isHidden ? 'not shown until you answer' : backSlope}.`}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              {Object.entries(HATCH).map(([color, id]) => (
                <pattern key={id} id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={5} height={5} fill="var(--math-canvas-bg)" />
                  <rect width={2.4} height={5} fill={color} />
                </pattern>
              ))}
            </defs>

            {/* The sheet: its back is tinted */}
            <path d={box(lo, lo, hi, hi)} fill="var(--math-axis)" fillOpacity={isBack ? 0.13 : 0.03} stroke="var(--math-axis)" strokeWidth={1.5} />
            <g stroke="var(--math-grid-major)">
              {ticks.map((v) => (
                <Fragment key={v}>
                  <line {...line(v, lo, v, hi)} />
                  <line {...line(lo, v, hi, v)} />
                </Fragment>
              ))}
            </g>
            <line {...line(lo, 0, hi, 0)} stroke={INPUT} strokeWidth={1.8} />
            <line {...line(0, lo, 0, hi)} stroke={OUTPUT} strokeWidth={1.8} />
            <line x1={0} y1={SIZE} x2={SIZE} y2={0} stroke="var(--math-axis)" strokeWidth={1.4} strokeDasharray="6 5" opacity={0.7} />

            {/* The front as it was */}
            {turn > 0 && (
              <g fill="none" opacity={0.45} strokeWidth={1.8} strokeDasharray="2 5">
                <path d={path(curve, flat)} stroke={CURVE} />
                <line {...line(tangent[0].x, tangent[0].y, tangent[1].x, tangent[1].y, flat)} stroke={SLOPE} />
              </g>
            )}

            {/* The unit circle at the same height: radius 1, height b, and a side as long as the slope */}
            {circleX !== undefined && (
              <g>
                <path
                  d={`${path(Array.from({ length: 73 }, (_, i) => ({ x: circleX + Math.cos((i * Math.PI) / 36), y: Math.sin((i * Math.PI) / 36) })))}Z`}
                  fill={CURVE}
                  fillOpacity={0.05}
                  stroke={CURVE}
                  strokeWidth={1.6}
                />
                <line {...line(a, b, circleX + leg, b)} stroke={OUTPUT} strokeWidth={1.4} strokeDasharray="3 4" />
                <line {...line(circleX, 0, circleX + leg, b)} stroke={CURVE} strokeWidth={2} />
                <line {...line(circleX + leg, 0, circleX + leg, b)} stroke={OUTPUT} strokeWidth={2.6} />
                <path d={box(circleX, 0, circleX + leg, b > 0 ? -BAR : BAR)} fill={OUTPUT} fillOpacity={0.55} stroke={SLOPE} strokeWidth={1.8} />
                {preset.id === 'sine' && (
                  <path
                    d={path(Array.from({ length: 13 }, (_, i) => ({ x: circleX + angle * Math.cos((a * i) / 12), y: angle * Math.sin((a * i) / 12) })))}
                    fill="none"
                    stroke={INPUT}
                    strokeWidth={2}
                  />
                )}
                {preset.id === 'sine' && isReadable && leg > 0.3 && Math.abs(b) > 0.5 && (
                  <text {...at(circleX + 0.65 * angle * Math.cos(a / 2), 0.65 * angle * Math.sin(a / 2))} {...text} stroke="none" fontWeight={700} fill={INPUT}>
                    a
                  </text>
                )}
                <circle cx={at(circleX + leg, b).x} cy={at(circleX + leg, b).y} r={4} fill={CURVE} />
              </g>
            )}

            {/* The route from the input to P to the output */}
            <g strokeWidth={1.6} strokeDasharray="3 4">
              <line {...line(a, 0, a, b)} stroke={OUTPUT} />
              <line {...line(0, b, a, b)} stroke={INPUT} />
            </g>

            {/* Wall and ceiling, one unit from P */}
            <g stroke="var(--math-axis)" strokeWidth={1.2} strokeDasharray="7 5" opacity={0.6}>
              <line {...line(a + 1, lo, a + 1, hi)} />
              <line {...line(lo, b + 1, hi, b + 1)} />
            </g>
            <path d={`${path([{ x: a, y: b }, { x: a + 1, y: b }, { x: a + 1, y: b + rise }])}Z`} fill={OUTPUT} fillOpacity={0.17} />
            {across !== null && (
              <path
                d={`${path([{ x: a, y: b }, { x: a, y: b + 1 }, { x: reach, y: b + 1 }, { x: reach, y: b + rise * (reach - a) }])}Z`}
                fill={INPUT}
                fillOpacity={0.17}
              />
            )}

            {/* A whole-number slope: that many steps of 1 up fit into 1 right */}
            {steps.map((step, i) => (
              <line key={i} {...line(...step)} stroke={i % 2 ? INPUT : OUTPUT} strokeWidth={1.6} />
            ))}

            <path d={path(curve)} fill="none" stroke={CURVE} strokeWidth="var(--math-curve-width)" style={{ filter: 'var(--math-glow)' }} />
            <line {...line(tangent[0].x, tangent[0].y, tangent[1].x, tangent[1].y)} stroke={SLOPE} strokeWidth={2.2} />

            <line {...line(a, b, a + 1, b)} stroke={INPUT} strokeWidth={3} />
            <line {...line(a, b, a, b + 1)} stroke={OUTPUT} strokeWidth={3} />
            <path d={box(a + 1, b, a + 1 + BAR, b + rise)} {...barFill(OUTPUT)} stroke={SLOPE} strokeWidth={1.8} />
            {across !== null && (
              <path d={box(a, b + 1, reach, b + 1 + BAR)} {...(isHidden ? { fill: 'none' } : barFill(INPUT))} stroke={SLOPE} strokeWidth={1.8} />
            )}

            {mistake && (
              <g>
                <line
                  {...line(
                    mistake.x - mistakeRun,
                    mistake.y - mistakeRun * mistake.slope,
                    mistake.x + upper,
                    mistake.y + upper * mistake.slope,
                    flat,
                  )}
                  stroke="var(--math-axis)"
                  strokeWidth={2.4}
                  strokeDasharray="6 4"
                />
                {mistake.x !== b && (
                  <>
                    <line {...line(mistake.x, 0, mistake.x, mistake.y, flat)} stroke="var(--math-axis)" strokeWidth={2} strokeDasharray="6 4" />
                    <circle cx={flat(mistake.x, 0).x} cy={flat(0, mistake.y).y} r={5} fill="var(--math-axis)" />
                  </>
                )}
                <text {...flat(...mistake.at)} {...text} fontWeight={700}>
                  {mistake.label}
                </text>
              </g>
            )}

            {isReadable && (
              <>
                {ticks.filter((v) => circleX === undefined || Math.abs(v - circleX) > 1.1).map((v) => tick(v, -0.3, v))}
                {ticks.map((v) => tick(-0.3, v, v))}
                <text {...(isBack ? uprightName : levelName)} {...text} fontWeight={700} fill={INPUT}>
                  {isBack ? 'a: out' : 'a: in'}
                </text>
                <text {...(isBack ? levelName : uprightName)} {...text} fontWeight={700} fill={OUTPUT}>
                  {isBack ? 'b: in' : 'b: out'}
                </text>
                {labels.map(({ x, y, words, color }, i) => (
                  <text key={i} x={x} y={y} {...text} fontSize={words === '?' ? 20 : 14} fontWeight={700} fill={color}>
                    {words}
                  </text>
                ))}
              </>
            )}

            {hasAxisDot.a && axisDot('a')}
            {hasAxisDot.b && axisDot('b')}
            <g {...handleProps('P')}>
              <circle cx={point.x} cy={point.y} r={22} fill="transparent" />
              <circle cx={point.x} cy={point.y} r={8} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
            </g>
          </svg>
        </div>

        <p className="mono-val" style={{ textAlign: 'center', fontSize: '1rem', margin: '0.7rem 0 0' }}>
          slope of f at <span style={{ color: INPUT }}>{aText}</span>:{' '}
          <strong style={{ color: SLOPE }}>f′(a) {equals(rise)} {num(rise)}</strong>
          {(guess !== null || isBack) && (
            <>
              <br />
              slope of f⁻¹ at <span style={{ color: OUTPUT }}>{num(b)}</span>:{' '}
              <strong style={{ color: SLOPE }}>{across === null ? backSlope : `1 ÷ f′(a) ${equals(across)} ${backSlope}`}</strong>
            </>
          )}
        </p>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <div className="control-field">
            <label className="control-field">
              <span className="control-label-row">
                <span>Input a (or drag P, a or b)</span>
                <span className="mono-val">{aText}</span>
              </span>
              <input
                className="range-slider"
                type="range"
                min={Math.round(preset.aMin / inputUnit)}
                max={Math.round(preset.aMax / inputUnit)}
                step={1}
                value={a / inputUnit}
                aria-valuetext={aText}
                onChange={(e) => setA(Number(e.target.value) * inputUnit)}
              />
            </label>
            {preset.level !== undefined && (
              <button type="button" className="btn btn-sm" onClick={() => setA(preset.level!)}>
                Go to a level tangent
              </button>
            )}
          </div>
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
            'Choose an answer to test it on the sheet.'
          ) : turnGoal !== null ? (
            'Watch the two steps of 1 as the sheet turns.'
          ) : (
            <>
              <div>You said: {quiz.options[guess]}.</div>
              {quiz.answer} {mistake?.note}
            </>
          )}
        </div>
        <div>
          <h2 className="panel-heading" style={{ marginBottom: '0.55rem' }}>
            This tangent
          </h2>
          <p style={{ margin: 0 }}>{status}</p>
          {circleX !== undefined && (
            <p style={{ margin: '0.75rem 0 0' }}>
              {circleText}
            </p>
          )}
        </div>
        {(guess !== null || isBack) && turnGoal === null && (
          <div>
            <h2 className="panel-heading" style={{ marginBottom: '0.55rem' }}>
              At every b
            </h2>
            <MathTex tex={String.raw`(f^{-1})'(b) = \frac{1}{f'(a)} = ${preset.ruleTex}`} />
            <p style={{ margin: '0.75rem 0 0' }}>
              Here a is the input of f that gives b{preset.level !== undefined && ', and f′(a) must not be 0'}.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}

export default InverseDerivativeReciprocalViz;
