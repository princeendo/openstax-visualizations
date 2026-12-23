import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, buildTicks, clamp, createPlotTransform } from '../shared/plot';
import {
  describeStretch,
  equalsValue,
  evaluateTransformed,
  formatValue,
  formulaTex,
  IDENTITY,
  linearTex,
  nearestScale,
  PARENTS,
  placementTex,
  type ParentFunctionId,
  sameGraph,
  sampleSheetCurve,
  SCALES,
  type TransformParams,
} from './math';

// The plane has equal scales. Beside it and below it, the paper's ruler comes first and the sheet's ruler second.
const X_MAX = 5;
const Y_MIN = -4.5;
const Y_MAX = 5;
const UNIT = 54;
const W = 2 * X_MAX * UNIT;
const H = (Y_MAX - Y_MIN) * UNIT;
const SIDE = 66;
const FOOT = 36;
// Room for the names of the side rulers, and for the whole dot at the right edge.
const HEAD = 52;
const PAD = 12;
const VIEW_W = 2 * SIDE + W + PAD;
const VIEW_H = HEAD + H + 2 * FOOT;
const plane = createPlotTransform({ xMin: -X_MAX, xMax: X_MAX, yMin: Y_MIN, yMax: Y_MAX }, W, H);
const { toScreenX: sx, toScreenY: sy } = plane;

const onResize = (notify: () => void) => {
  window.addEventListener('resize', notify);
  return () => window.removeEventListener('resize', notify);
};

// The body font turns 2x into 2× unless its ligatures are off. Buttons do not inherit this.
const PLAIN_TYPE = { fontVariantLigatures: 'none' } as const;

const X = 'var(--math-secant)';
const Y = 'var(--math-area)';
const U = 'var(--math-parameter)';
const CURVE = 'var(--math-curve)';

// The same factors, ordered by the width they give the sheet.
const BY_WIDTH = [...SCALES].sort((p, q) => 1 / p - 1 / q);

const V_EDGES = [-1.2, 4];
const K_RANGE = [-2, 3];

interface Prompt {
  title: string;
  description: string;
  why: string;
  parent: ParentFunctionId;
  target: TransformParams;
  mark: number;
  outside?: boolean;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Which way does (x − 2)² go?',
    description: 'The dot marks the lowest point. Drag the sheet to where you think the graph belongs, then check.',
    why: 'f receives 0 when x − 2 = 0, and that is at x = 2. So the 0 on the sheet’s ruler belongs under x = 2, to the right.',
    parent: 'parabola',
    target: { a: 1, b: 1, h: 2, k: 0 },
    mark: 0,
  },
  {
    title: '2. Where does sin 2x first peak?',
    description: 'The dot marks the peak of sin x. Pull the right edge of the sheet until the dot is where you expect it.',
    why: 'The peak still needs f to receive π/2. Now u = 2x, so x only has to reach π/4. The peak moves to half the distance.',
    parent: 'sine',
    target: { a: 1, b: 2, h: 0, k: 0 },
    mark: Math.PI / 2,
  },
  {
    title: '3. How far does (2x − 2)² move?',
    description: 'The dot marks the lowest point. Place the sheet so that the dot lands where you expect it.',
    why: 'A shift of 2 is tempting, but 2x − 2 = 0 at x = 1. The 0 on the sheet’s ruler belongs under x = 1. Factoring shows it too: 2x\u00a0−\u00a02 = 2(x\u00a0−\u00a01). The 2 in front of x also makes the graph half as wide.',
    parent: 'parabola',
    target: { a: 1, b: 2, h: 1, k: 0 },
    mark: 0,
  },
  {
    title: '4. Where is √(2 − x)?',
    description: 'You can turn the sheet over by pulling an edge past its 0. Which side of x = 2 is the graph on?',
    why: 'f receives 2 − x, which is 0 at x = 2 and grows as x moves left. The sheet is turned over, with its 0 under x = 2. To the right of 2, f would receive a negative number.',
    parent: 'sqrt',
    target: { a: 1, b: -1, h: 2, k: 0 },
    mark: 0,
  },
  {
    title: '5. What about 2 − |x|?',
    description: 'This change is outside f. Does it also act backwards? Place the sheet and check.',
    why: 'No. y = 2 − v already says where each height goes: v = 0 goes to y = 2, and v = 1 goes down to y = 1. There is nothing to solve.',
    parent: 'abs',
    target: { a: -1, b: 1, h: 0, k: 2 },
    mark: 1,
    outside: true,
  },
];

function explain({ a, b, h, k }: TransformParams, pi: boolean): string {
  const at = formatValue(h, pi);
  const parts: string[] = [];
  if (h !== 0) parts.push(`At x = ${at}, f receives 0. That is why the sheet’s 0 is under x = ${at}${b > 0 ? `, although the formula ${h > 0 ? 'subtracts' : 'adds'}` : ''}.`);
  if (Math.abs(b) !== 1) {
    const size = Math.abs(b);
    parts.push(
      `u changes ${formatValue(size)} times as fast as x, so its marks are ${size > 1 ? 'closer together' : 'farther apart'}. An inside factor ${size > 1 ? 'larger' : 'smaller'} in size than 1 makes the graph ${size > 1 ? 'narrower' : 'wider'}.`,
    );
  }
  if (b < 0) parts.push('u falls as x rises, so the sheet is turned over left to right.');
  if (a !== 1 || k !== 0) {
    parts.push(
      parts.length
        ? `Outside, y = ${linearTex(a, 'v', k)} already says where each height goes.`
        : 'Only the outside changed. The formula gives y from v directly, so the sheet does what the formula says. Now slide it sideways and compare.',
    );
  }
  return parts.join(' ') || 'The two rulers agree, so f receives x itself. Drag the sheet to the right and watch the formula. Which sign appears?';
}

type Drag = { kind: 'mark' } | { kind: 'shift'; dx: number; dy: number } | { kind: 'u' | 'v'; at: number; off: number };

export function FunctionTransformationsViz() {
  const [id, setId] = useState<ParentFunctionId>('parabola');
  const [params, setParams] = useState(IDENTITY);
  const [mark, setMark] = useState(1);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [guess, setGuess] = useState<TransformParams | null>(null);
  const drag = useRef<Drag | null>(null);
  const clip = useId();
  // User units shrink with the drawing, so the type grows as the screen narrows.
  const font = Math.max(13, 28 - 0.022 * useSyncExternalStore(onResize, () => window.innerWidth));
  const TEXT = { fontSize: font, fontFamily: 'var(--font-mono)', fontWeight: 600 };

  const { a, b, h, k } = params;
  const pi = id === 'sine';
  const f = PARENTS[id].at;
  // Until the guess is checked, the sheet's rulers and the formula stay hidden.
  const guessing = prompt !== null && guess === null;
  const hStep = pi ? Math.PI / 4 : 0.5;
  const hMax = pi ? Math.PI : 3;
  const markStep = pi ? Math.PI / 12 : 0.25;
  const uEdge = pi ? Math.PI : 2;

  const toX = (u: number) => u / b + h;
  const toY = (v: number) => a * v + k;
  // The mark is printed on the sheet, but it stays within reach when the sheet carries it out of view.
  const x = clamp(toX(mark), -X_MAX, X_MAX);
  const u = b * (x - h);
  const v = f(u);
  const y = toY(v);
  const inView = y >= Y_MIN && y <= Y_MAX;
  const [px, py] = [sx(x), sy(y)];
  const moved = a !== 1 || b !== 1 || h !== 0 || k !== 0;

  const change = (next: Partial<TransformParams>) => {
    if ((Object.keys(next) as (keyof TransformParams)[]).every((key) => next[key] === params[key])) return;
    setParams((prev) => ({ ...prev, ...next }));
    if (guess) {
      setPrompt(null);
      setGuess(null);
    }
  };
  const start = (nextId: ParentFunctionId, nextMark: number, nextPrompt: Prompt | null) => {
    setId(nextId);
    setParams(IDENTITY);
    setMark(nextMark);
    setPrompt(nextPrompt);
    setGuess(null);
  };
  const check = () => {
    if (!prompt) return;
    setGuess(params);
    setParams(prompt.target);
  };
  const moveMark = (next: number) => setMark(Math.round(next / markStep) * markStep);
  const snapH = (value: number) => clamp(Math.round(value / hStep) * hStep, -hMax, hMax);
  const snapK = (value: number) => clamp(Math.round(value * 2) / 2, K_RANGE[0], K_RANGE[1]);

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const qx = ((event.clientX - rect.left) / rect.width) * VIEW_W - 2 * SIDE;
    const qy = ((event.clientY - rect.top) / rect.height) * VIEW_H - HEAD;
    const wx = plane.toWorldX(qx);
    const wy = plane.toWorldY(qy);
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      const near = (values: number[], place: (value: number) => number, at: number) =>
        values.find((value) => Math.abs(place(value) - at) * UNIT < 22);
      const [atU, atV] = [b * (wx - h), (wy - k) / a];
      const inU = Math.abs(atU) <= uEdge + 0.4 * Math.abs(b);
      const inV = atV >= V_EDGES[0] - 0.4 / Math.abs(a) && atV <= V_EDGES[1] + 0.4 / Math.abs(a);
      const edgeU = inV ? near([-uEdge, uEdge], toX, wx) : undefined;
      const edgeV = inU ? near(V_EDGES, toY, wy) : undefined;
      if (qx < 0 && qy > H) drag.current = null;
      else if (qx < 0) drag.current = { kind: 'v', at: atV, off: 0 };
      else if (qy > H + FOOT) drag.current = { kind: 'u', at: atU, off: 0 };
      // A prompt's dot is printed on the sheet, so grabbing it moves the sheet.
      else if (!guessing && (qy > H || Math.hypot(qx - px, qy - py) < 24)) drag.current = { kind: 'mark' };
      else if (edgeU !== undefined) drag.current = { kind: 'u', at: edgeU, off: toX(edgeU) - wx };
      else if (edgeV !== undefined) drag.current = { kind: 'v', at: edgeV, off: toY(edgeV) - wy };
      else if (inU && inV) drag.current = { kind: 'shift', dx: wx - h, dy: wy - k };
      else drag.current = guessing ? null : { kind: 'mark' };
    }
    const now = drag.current;
    if (!now) return;
    if (now.kind === 'mark') moveMark(b * (clamp(wx, -X_MAX, X_MAX) - h));
    else if (event.type === 'pointerdown') return;
    else if (now.kind === 'shift') change({ h: snapH(wx - now.dx), k: snapK(wy - now.dy) });
    // Pulling a mark away from 0 stretches its ruler; pulling the 0 slides it.
    else if (now.kind === 'u') change(Math.abs(now.at) < 0.3 ? { h: snapH(wx) } : wx + now.off === h ? {} : { b: nearestScale(now.at / (wx + now.off - h)) });
    else change(Math.abs(now.at) < 0.3 ? { k: snapK(wy) } : { a: nearestScale((wy + now.off - k) / now.at) });
  };
  const endDrag = () => {
    drag.current = null;
  };

  const curvePath = (p: TransformParams) => buildPolylinePath(sampleSheetCurve(id, p, -X_MAX, X_MAX), plane, Infinity);
  const sheetX = [sx(toX(-uEdge)), sx(toX(uEdge))].sort((p, q) => p - q);
  const sheetY = [sy(toY(V_EDGES[0])), sy(toY(V_EDGES[1]))].sort((p, q) => p - q);
  const sheet = { x: sheetX[0], y: sheetY[0], width: sheetX[1] - sheetX[0], height: sheetY[1] - sheetY[0] };
  // Each grip sits in the middle of the part of its edge that shows.
  const gripX = (clamp(sheetX[0], 0, W) + clamp(sheetX[1], 0, W)) / 2;
  const gripY = (clamp(sheetY[0], 0, H) + clamp(sheetY[1], 0, H)) / 2;

  const tick = pi ? Math.PI / 2 : 1;
  const xTicks = buildTicks(-X_MAX, X_MAX, tick);
  const yTicks = buildTicks(Y_MIN, Y_MAX, 1);
  const uEnds = [b * (-X_MAX - h), b * (X_MAX - h)].sort((p, q) => p - q);
  const vEnds = [(Y_MIN - k) / a, (Y_MAX - k) / a].sort((p, q) => p - q);
  const uTicks = buildTicks(uEnds[0], uEnds[1], tick);
  const vTicks = buildTicks(vEnds[0], vEnds[1], 1);
  const crowded = Math.abs((tick * UNIT) / b) < (pi ? 60 : 34);
  // Labels closer than this to the edge would be cut off.
  const labelMax = pi ? 4.5 : 4.8;
  const label = (value: number, inPi = false) => formatValue(value, inPi, 2);

  const zero = (t: number) => (Math.abs(t) < 1e-9 ? { fill: CURVE, fontWeight: 800 } : {});

  // Pills stay whole inside their strips, and a ruler number that a pill would touch is left out.
  const halfPill = (text: string) => (0.32 * text.length + 0.3) * font;
  const pillX = (text: string) => clamp(px, halfPill(text), W + PAD - halfPill(text));
  const pillY = clamp(py, 0.75 * font, H - 0.75 * font);
  const clearX = (at: number, text: string, pillText: string) =>
    guessing || Math.abs(at - pillX(pillText)) > halfPill(pillText) + (0.32 * text.length + 0.25) * font;
  const clearY = (at: number) => guessing || !inView || Math.abs(at - pillY) > 1.25 * font;
  const [xText, uText] = [label(x, pi), label(u, pi)];

  const wrong = prompt && guess && !sameGraph(id, guess, params) ? guess : null;
  const slide = (value: number, up: string, down: string, inPi = false) =>
    value === 0 ? 'not moved' : `${formatValue(Math.abs(value), inPi)} ${value > 0 ? up : down}`;
  const hText = guessing ? slide(h, 'right', 'left', pi) : formatValue(h, pi);
  const kText = guessing ? slide(k, 'up', 'down') : formatValue(k);

  const step = (tex: string, color: string, meaning: string) => (
    <div className="readout-row" style={{ flexWrap: 'wrap', rowGap: 0 }}>
      <span style={{ color, whiteSpace: 'nowrap' }}>
        <MathTex tex={tex} />
      </span>
      <span style={{ fontSize: '0.82rem', marginLeft: 'auto' }}>{meaning}</span>
    </div>
  );

  const pill = (cx: number, cy: number, text: string, color: string, room = Infinity) => (
    <g transform={`translate(${cx} ${cy})`} style={TEXT}>
      <rect x={-Math.min(halfPill(text), room / 2)} y="-0.75em" width={Math.min(2 * halfPill(text), room)} height="1.5em" rx={5} fill={color} />
      <text fill="var(--math-canvas-bg)" textAnchor="middle" dominantBaseline="central">{text}</text>
    </g>
  );

  const scaleSlider = (name: string, key: 'a' | 'b', scales: number[], text: string) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{name}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input
        className="range-slider"
        type="range"
        min={0}
        max={scales.length - 1}
        value={scales.indexOf(params[key])}
        aria-valuetext={text}
        onChange={(e) => change({ [key]: scales[Number(e.target.value)] })}
      />
    </label>
  );

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Function printed on the sheet">
            {(Object.keys(PARENTS) as ParentFunctionId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => start(key, key === 'sine' ? Math.PI / 2 : 1, null)}
              >
                {PARENTS[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm" onClick={() => start(id, mark, guessing ? prompt : null)}>
            Reset sheet
          </button>
        </div>

        <div className="viz-toolbar" style={{ minHeight: '2.2rem' }}>
          <span>
            {guessing && 'Place the sheet for '}
            <MathTex tex={`g(x) = ${formulaTex(id, guessing ? prompt.target : params)}`} />
          </span>
          {guessing && (
            <button type="button" className="btn btn-sm btn-primary" disabled={!moved} onClick={check}>
              Check my guess
            </button>
          )}
          {prompt && guess && (
            <strong role="status">
              {wrong ? (
                <>
                  Your dashed gray graph is <MathTex tex={formulaTex(id, wrong)} />:{' '}
                  {prompt.outside
                    ? `there v\u00a0=\u00a00 goes to y\u00a0=\u00a0${formatValue(wrong.k)}, and v\u00a0=\u00a01 goes to y\u00a0=\u00a0${formatValue(wrong.a + wrong.k)}.`
                    : `there f receives ${label(prompt.mark, pi)} at x ${equalsValue(prompt.mark / wrong.b + wrong.h, pi)}.`}
                </>
              ) : (
                'Your graph was right.'
              )}
            </strong>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
            viewBox={`${-2 * SIDE} ${-HEAD} ${VIEW_W} ${VIEW_H}`}
            role="img"
            aria-label={
              guessing
                ? `A sheet with the graph of ${PARENTS[id].label}. Its 0 is at x = ${label(h, pi)}, y = ${label(k)}. Its rulers are hidden until you check.`
                : `A sheet with the graph of ${PARENTS[id].label}, lying on paper. At x = ${label(x, pi)}, the sheet reads u = ${label(u, pi)}. ${Number.isNaN(v) ? 'f has no output there.' : `The graph is at v = ${label(v)} on the sheet and y = ${label(y)} on the paper.`}`
            }
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <clipPath id={`${clip}plane`}>
                <rect width={W} height={H} />
              </clipPath>
              <clipPath id={`${clip}sheet`}>
                <rect {...sheet} />
              </clipPath>
              {/* The sheet's rulers are cut from the sheet, so they share its color and its width. */}
              <clipPath id={`${clip}rulers`}>
                <rect y={H} width={W} height={2 * FOOT} />
                <rect x={-2 * SIDE} width={2 * SIDE} height={H} />
              </clipPath>
            </defs>

            <g fill="none">
              <path
                d={`${xTicks.map((t) => `M${sx(t)} 0V${H}`).join('')}${yTicks.map((t) => `M0 ${sy(t)}H${W}`).join('')}`}
                stroke="var(--math-grid-major)"
              />
              <path d={`M${sx(0)} 0V${H}M0 ${sy(0)}H${W}`} stroke="var(--math-axis)" strokeWidth={1.5} />

              <g clipPath={`url(#${clip}rulers)`} fill={CURVE} fillOpacity={0.13}>
                <rect x={sheet.x} y={H + FOOT} width={sheet.width} height={FOOT} />
                <rect x={-2 * SIDE} y={sheet.y} width={SIDE} height={sheet.height} />
              </g>
              <path
                d={`M${-2 * SIDE} 0H${W}M${-2 * SIDE} ${H}H${W}M${-2 * SIDE} ${H + FOOT}H${W}M0 ${-HEAD}V${H}M${-SIDE} ${-HEAD}V${H}M${W} 0V${H}`}
                stroke="var(--border-strong)"
              />

              <g clipPath={`url(#${clip}plane)`}>
                <path d={curvePath(IDENTITY)} stroke={CURVE} strokeWidth={1.8} strokeDasharray="5 5" opacity={0.55} />
                <rect {...sheet} fill={CURVE} fillOpacity={0.09} stroke={CURVE} strokeWidth={1.4} style={{ cursor: 'move' }} />
                {/* The sheet's own axes. */}
                <path
                  d={`M${sx(h)} ${sheet.y}v${sheet.height}M${sheet.x} ${sy(k)}h${sheet.width}`}
                  stroke={CURVE}
                  strokeWidth={1.4}
                  opacity={0.6}
                />
                {wrong && (
                  <g stroke="var(--math-axis)" strokeWidth={2.4}>
                    <path d={curvePath(wrong)} strokeDasharray="7 6" />
                    <circle
                      cx={sx(prompt!.mark / wrong.b + wrong.h)}
                      cy={sy(evaluateTransformed(id, wrong, prompt!.mark / wrong.b + wrong.h))}
                      r={7}
                      fill="var(--math-canvas-bg)"
                    />
                  </g>
                )}
                <path d={curvePath(params)} stroke={CURVE} strokeWidth={1.8} opacity={0.5} />
                <path d={curvePath(params)} stroke={CURVE} strokeWidth="var(--math-curve-width)" clipPath={`url(#${clip}sheet)`} />
                <g fill="var(--math-canvas-bg)" stroke={CURVE} strokeWidth={2}>
                  {sheetX.map((edge) => (
                    <rect key={edge} x={edge - 5} y={gripY - 16} width={10} height={32} rx={4} style={{ cursor: 'ew-resize' }} />
                  ))}
                  {sheetY.map((edge) => (
                    <rect key={edge} x={gripX - 16} y={edge - 5} width={32} height={10} rx={4} style={{ cursor: 'ns-resize' }} />
                  ))}
                </g>
              </g>

              {/* The 0 of the sheet, carried to its rulers, with gaps for the numbers. */}
              {!guessing && (
                <path
                  d={`M${sx(h)} ${H + 6}V${sy(k)}H-6M${sx(h)} ${H + FOOT - 5}v12M${-SIDE + 7} ${sy(k)}h-14`}
                  stroke={CURVE}
                  strokeWidth={1.4}
                  strokeDasharray="2 5"
                  pointerEvents="none"
                />
              )}
            </g>

            <g pointerEvents="none">
              <g stroke="var(--math-axis)">
                <path d={xTicks.map((t) => `M${sx(t)} ${H}v6`).join('')} />
                <path d={yTicks.map((t) => `M0 ${sy(t)}h-6`).join('')} />
                {!guessing && (
                  <g stroke={CURVE}>
                    <path d={uTicks.map((t) => `M${sx(toX(t))} ${H + FOOT}v6`).join('')} />
                    <path d={vTicks.map((t) => `M${-SIDE} ${sy(toY(t))}h-6`).join('')} />
                  </g>
                )}
              </g>
              <g style={TEXT} fill="var(--math-axis-label)" textAnchor="middle" dominantBaseline="central">
                {xTicks.filter((t) => Math.abs(t) < labelMax && clearX(sx(t), label(t, pi), xText)).map((t) => (
                  <text key={`x${t}`} x={sx(t)} y={H + FOOT / 2 + 3}>{label(t, pi)}</text>
                ))}
                {yTicks.filter((t) => t < 4.8 && clearY(sy(t))).map((t) => (
                  <text key={`y${t}`} x={-SIDE / 2} y={sy(t)}>{label(t)}</text>
                ))}
                {!guessing &&
                  uTicks
                    .filter((t) => Math.abs(toX(t)) < labelMax && !(crowded && Math.round(t / tick) % 2) && clearX(sx(toX(t)), label(t, pi), uText))
                    .map((t) => (
                      <text key={`u${t}`} {...zero(t)} x={sx(toX(t))} y={H + 1.5 * FOOT + 3}>{label(t, pi)}</text>
                    ))}
                {!guessing &&
                  vTicks
                    .filter((t) => toY(t) < 4.8 && toY(t) > Y_MIN + 0.2 && clearY(sy(toY(t))))
                    .map((t) => (
                      <text key={`v${t}`} {...zero(t)} x={-1.5 * SIDE} y={sy(toY(t))}>{label(t)}</text>
                    ))}
              </g>
              <g style={{ ...TEXT, fontWeight: 700 }} dominantBaseline="central">
                <g textAnchor="middle" fill="var(--math-axis-label)">
                  <text x={-SIDE / 2} y={-0.76 * HEAD}>paper</text>
                  <text x={-SIDE / 2} y={-0.34 * HEAD} fill={Y}>y</text>
                  <text x={-SIDE} y={H + FOOT / 2 + 2}>paper <tspan fill={X}>x</tspan></text>
                </g>
                <g textAnchor="middle" fill={CURVE}>
                  <text x={-1.5 * SIDE} y={-0.76 * HEAD}>sheet</text>
                  <text x={-1.5 * SIDE} y={-0.34 * HEAD} fill={Y}>v</text>
                  <text x={-SIDE} y={H + 1.5 * FOOT + 2}>sheet <tspan fill={U}>u</tspan></text>
                </g>
                {/* A key for the dashed graphs. */}
                {moved && (
                  <g fill={CURVE}>
                    <path d={`M10 ${-HEAD / 2}h28`} stroke={CURVE} strokeWidth={1.8} strokeDasharray="5 5" opacity={0.7} />
                    <text x={46} y={-HEAD / 2}>starting graph</text>
                  </g>
                )}
                {wrong && (
                  <g fill="var(--math-axis-label)">
                    <path d={`M${W / 2 + 40} ${-HEAD / 2}h32`} stroke="var(--math-axis)" strokeWidth={2.4} strokeDasharray="7 6" />
                    <text x={W / 2 + 80} y={-HEAD / 2}>your guess</text>
                  </g>
                )}
              </g>

              {!guessing && (
                <g fill="none" strokeWidth={2}>
                  {/* One plumb line crosses both input rulers; one level line crosses both output rulers. */}
                  <path d={`M${px} ${Number.isNaN(v) ? 0 : clamp(py, 0, H)}V${H + FOOT}`} stroke={X} strokeDasharray="6 4" />
                  {inView && <path d={`M${px} ${py}H${-SIDE}`} stroke={Y} strokeDasharray="6 4" />}
                  {moved && !Number.isNaN(v) && (
                    <g clipPath={`url(#${clip}plane)`} strokeWidth={4} opacity={0.75}>
                      <path d={`M${sx(u)} ${sy(v)}H${px}`} stroke={X} />
                      <path d={`M${px} ${sy(v)}V${py}`} stroke={Y} />
                      <circle cx={sx(u)} cy={sy(v)} r={6} fill="var(--math-canvas-bg)" stroke={CURVE} strokeWidth={2} />
                    </g>
                  )}
                </g>
              )}
              {inView && <circle cx={px} cy={py} r={9} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2.5} />}
              {!guessing && (
                <>
                  {pill(pillX(xText), H + FOOT / 2 + 1, xText, X)}
                  {pill(pillX(uText), H + 1.5 * FOOT + 1, uText, U)}
                  {inView && pill(-SIDE / 2, pillY, label(y), Y, SIDE - 4)}
                  {inView && pill(-1.5 * SIDE, pillY, label(v), Y, SIDE - 4)}
                </>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          {guessing
            ? 'Drag the sheet to slide it. Pull an edge to stretch it, or past the sheet’s own axis to turn it over.'
            : 'Drag the sheet to slide it. Pull an edge, or a number on the sheet’s rulers, to stretch it. Drag the dot to read another point.'}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${guessing ? 'min(100%, 270px)' : '150px'}, 1fr))` }}>
          {guessing
            ? scaleSlider('Sheet width', 'b', BY_WIDTH, describeStretch(1 / b, 'wide'))
            : scaleSlider('Inside factor b', 'b', SCALES, formatValue(b))}
          <label className="control-field">
            <div className="control-label-row">
              <span>{guessing ? 'Sheet left or right' : 'Sideways shift h'}</span>
              <span className="mono-val">{hText}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-hMax / hStep}
              max={hMax / hStep}
              value={Math.round(h / hStep)}
              aria-valuetext={hText}
              onChange={(e) => change({ h: Number(e.target.value) * hStep })}
            />
          </label>
          {guessing
            ? scaleSlider('Sheet height', 'a', SCALES, describeStretch(a, 'tall'))
            : scaleSlider('Outside factor a', 'a', SCALES, formatValue(a))}
          <label className="control-field">
            <div className="control-label-row">
              <span>{guessing ? 'Sheet up or down' : 'Up or down shift k'}</span>
              <span className="mono-val">{kText}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={K_RANGE[0]}
              max={K_RANGE[1]}
              step={0.5}
              value={k}
              aria-valuetext={kText}
              onChange={(e) => change({ k: Number(e.target.value) })}
            />
          </label>
          {!guessing && (
            <label className="control-field" style={{ gridColumn: '1 / -1' }}>
              <div className="control-label-row">
                <span>Dot at u</span>
                <span className="mono-val">{label(u, pi)}</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={Math.ceil(uEnds[0] / markStep - 1e-9)}
                max={Math.floor(uEnds[1] / markStep + 1e-9)}
                value={Math.round(u / markStep)}
                aria-valuetext={label(u, pi)}
                onChange={(e) => setMark(Number(e.target.value) * markStep)}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel" style={PLAIN_TYPE}>
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why Inside Changes Look Backwards</h2>
        </div>

        {!guessing && (
          <div className="math-readout-box">
            <div className="readout-row">
              <strong>From x to y at the dot</strong>
            </div>
            {step(`x ${equalsValue(x, pi)}`, X, 'read on the paper')}
            {step(`→ u = ${linearTex(b, 'x', -b * h, pi)} ${equalsValue(u, pi)}`, U, 'what f receives')}
            {step(
              `→ v = f(u) = ${PARENTS[id].tex('u')}${Number.isNaN(v) ? '' : ` ${equalsValue(v)}`}`,
              Y,
              Number.isNaN(v) ? 'f gives nothing back' : 'what f gives back',
            )}
            {step(`→ y = ${linearTex(a, 'v', k)}${Number.isNaN(v) ? '' : ` ${equalsValue(y)}`}`, Y, Number.isNaN(v) ? 'no point' : 'height on the paper')}
            <div className="readout-row" style={{ borderTop: '1px solid var(--border-strong)', paddingTop: '0.55rem' }}>
              <strong>Where the sheet goes</strong>
            </div>
            {step(`x = ${placementTex(b, h, pi)}`, 'inherit', 'inside: u solved for x')}
            {step(`y = ${linearTex(a, 'v', k)}`, 'inherit', 'outside: already solved')}
          </div>
        )}

        <div className="insight-callout">
          {guessing
            ? 'The sheet’s rulers are hidden for now. Place the sheet, then check.'
            : prompt
              ? prompt.why
              : Number.isNaN(v)
                ? `At x = ${label(x, pi)}, f receives ${label(u, pi)}. A negative number has no real square root, so there is no point here.`
                : inView
                  ? explain(params, pi)
                  : `The dot is off the page: v = ${label(v)} on the sheet lands at y = ${label(y)} on the paper.`}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, Then Check
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item ? 'is-active' : ''}`}
                style={PLAIN_TYPE}
                onClick={() => start(item.parent, item.mark, item)}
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

export default FunctionTransformationsViz;
