import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, chooseGridStep, clamp, formatTick } from '../shared/plot';
import { CURVES, bendOf, chordAt, enclosed, marksBetween, parabolaAt, rules, sample, spread, tangentAt, trueArea, type CurveId, type Panel } from './math';

const IN = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const LINE = 'var(--math-tangent)';
const NOW = 'var(--math-parameter)';
const INK = 'var(--text-primary)';
const LABEL = 'var(--math-axis-label)';
const PAPER = 'var(--math-canvas-bg)';
const HALO = { paintOrder: 'stroke', stroke: PAPER, strokeWidth: 4, strokeLinejoin: 'round' } as const;
const DASH = '6 4';
/** What the chord misses has this shade in both graphs. */
const HILL = 0.3;
const GAP = 0.5;

type Mode = 'turn' | 'level' | 'parabola';
const MODES: { id: Mode; label: string }[] = [
  { id: 'turn', label: 'Turn the top' },
  { id: 'level', label: 'Level the hill' },
  { id: 'parabola', label: 'Fit a parabola' },
];

interface View {
  mode: Mode;
  curve: CurveId;
  a: number;
  /** The number of panels is 2 to this power. */
  doublings: number;
  /** 0 is a level top, 1 is the tangent. */
  tilt: number;
  /** The student's level, as a fraction of the way from the chord to the tangent. */
  level: number;
  /** Distance of the marked gap from the middle, as a fraction of half a panel. */
  pair: number;
  shown: boolean;
  enlarge: boolean;
}

const load = (extra: Partial<View> = {}): View => {
  const curve = extra.curve ?? 'sine';
  return { mode: 'level', curve, a: CURVES[curve].a, doublings: 0, tilt: 1, level: 0.5, pair: 0.6, shown: false, enlarge: false, ...extra };
};

const PROMPTS: { title: string; description: string; view: () => View }[] = [
  {
    title: 'Turn the top of the rectangle',
    description: 'The midpoint rectangle has a level top. Predict: if you tilt it about its middle, does the area grow or shrink? Then drag the end of the top.',
    view: () => load({ mode: 'turn', tilt: 0 }),
  },
  {
    title: 'How full is the band?',
    description: 'The curve is a hill between the chord and the tangent. Does it fill half of that band? Drag the level to your answer. Then press True area.',
    view: () => load(),
  },
  {
    title: 'Why that much of the band?',
    description: 'Put a parabola through the two ends and the middle of the curve, in a box from T to M. Predict: at half the distance from the middle, is the gap half as high? Drag the point. How much of the box is left? Then press True area.',
    view: () => load({ mode: 'parabola', pair: 1 }),
  },
  {
    title: 'Double the panels',
    description: 'Two panels, each half as wide. Will T and M be half as far from the true area, or closer? Predict a number. Then move the Panels slider to 2.',
    view: () => load({ level: 2 / 3, shown: true }),
  },
  {
    title: 'Can a parabola measure a cubic?',
    description: 'The parabola meets the cubic at only three points. Predict whether its area is too big, too small or exact. Compare the two gaps, then press True area.',
    view: () => load({ mode: 'parabola', curve: 'cubic', pair: 0.8 }),
  },
  {
    title: 'An area with no formula',
    description: 'No antiderivative of e^(−x²) is an ordinary formula. From 0 to ½, which two numbers must the area lie between? Then slide the interval to the right. When does the promise end?',
    view: () => load({ curve: 'bell', level: 2 / 3 }),
  },
];

const minus = (text: string) => text.replace('-', '−');
const fixed = (value: number, digits: number) => minus(String(Number(value.toFixed(digits)) || 0));
const percent = (value: number) => minus(`${Math.round(value * 100)}%`);
const small = (value: number) => {
  const size = Math.abs(value);
  return size < 1e-9 ? '0' : size < 1e-6 ? size.toFixed(8) : size.toPrecision(3);
};
const isMix = (level: number) => Math.abs(level - 2 / 3) < 0.004;

const digitsOf = (curve: CurveId) => (curve === 'bell' ? 5 : 3);

function explain({ mode, curve: id, a, doublings, tilt, level, pair, shown }: View): string {
  const curve = CURVES[id];
  const count = 2 ** doublings;
  const { panels, trapezoid: T, midpoint: M, simpson: S } = rules(curve, a, count);
  const area = trueArea(curve, a);
  const bend = bendOf(curve, a);
  // The areas under e^(−x²) differ only in the fifth decimal.
  const show = (value: number) => value.toFixed(digitsOf(id));
  if (mode === 'turn') {
    const each = count > 1 ? 'Each top' : 'The top';
    if (tilt === 0) return `${each} is level, at the height of the curve in the middle. The area is ${show(M)}. Tilt the top and watch this number.`;
    const same = `The + triangle and the − triangle have the same size, so the area is still ${show(M)}.`;
    if (tilt < 0) return `${same} Now tilt the other way, until the top has the same direction as the curve in the middle.`;
    if (tilt < 1) return `${same} Continue until the top has the same direction as the curve in the middle.`;
    if (tilt > 1) return `${same} ${each} has passed the tangent. Turn it back until it has the same direction as the curve in the middle.`;
    return `${same} ${each} is now the tangent. So the midpoint rule is the area under the tangent.${
      bend === 'mixed' ? '' : ` This curve bends ${bend}, so it stays ${bend === 'down' ? 'below' : 'above'} its tangent, and the area ${show(M)} is too ${bend === 'down' ? 'big' : 'small'}.`
    }`;
  }
  if (mode === 'parabola') {
    if (id === 'cubic') return shown
      ? `${count > 1 ? 'In each panel, the' : 'The'} gaps at equal distances from the middle have the same height. One is above the parabola and one is below. So each solid piece pays for a hatched piece, and the area is exact.`
      : 'One gap is above the parabola and one is below. Drag the pair. Is one gap ever taller than the other? What does this say about the two areas?';
    if (bend === 'mixed') return `The bend changes inside the interval, so the curve is no longer close to one simple hill. ${shown ? `The parabola misses the true area by ${small(S - area)}.` : 'Compare the two gaps. Do they cancel? Then press True area.'}`;
    if (!shown) return `One edge of the box is the chord. The other is the midpoint top, turned parallel to the chord, so its area is still M. At ${percent(pair)} of the way from the middle to the side, the gap from this edge to the parabola is ${percent(pair * pair)} of the height. Try half the distance. Which curve that you know grows like this?`;
    return `The gap grows like x², and the area under x² is one third of its box. So the gaps take one third, and two thirds is between the chord and the parabola. The curve is nearly this parabola, so its level is near two thirds too. The parabola gives ${show(S)}. The true area is ${show(area)}.`;
  }
  if (id === 'bell') {
    if (a === 0 && !shown) return 'Look at the two straight edges. Is the curve ever below its chord or above its tangent? Then choose your two numbers and press True area.';
    if (bend !== 'mixed') return `The curve bends ${bend} all the way, so it lies between its chord and its tangent. The area must be between ${show(Math.min(T, M))} and ${show(Math.max(T, M))}. You know this without the true area.`;
    const change = 'The bend changes at x ≈ 0.71, inside the interval.';
    if ((T - area) * (M - area) > 0) return `${change} Here T and M are both too ${T < area ? 'small' : 'big'}, so the true area is not between them.${count === 1 ? '' : ' One panel shows this more clearly.'}`;
    const here = enclosed(curve, panels)
      ? 'The curve is still between its chord and its tangent here, but this is no longer guaranteed.'
      : 'The curve now crosses its chord or its tangent. The true area is still between T and M here, but this is no longer guaranteed.';
    const steps = [count > 1 && 'go back to 1 panel', Math.abs(a - 0.465) > 0.003 && 'move the left end to 0.465'].filter(Boolean).join(' and ');
    return `${change} ${here}${steps && ` To see T and M fail, ${steps}.`}`;
  }
  if (!shown) return `The chord is now the straight edge at T. Your level counts the hatched − parts, but they are not under the curve. It leaves out the solid + parts, which are. Make − and + equal in size, and the level is right.`;
  const truth = (area - T) / (M - T);
  if (doublings > 0) return `T and M are about 4 times closer to the true area than with half as many panels, because each hill is half as wide, and the hills are on average about a quarter as high. ${id === 'cubic' ? 'The two-thirds mix is exact.' : 'The two-thirds mix is about 16 times closer.'}`;
  if (isMix(level)) return `Two thirds of the way from T to M is ${show(S)}. ${id === 'cubic' ? 'On this cubic it is exact.' : `The true area is ${show(area)}.`} This mix is Simpson’s rule. The chord misses about twice as much as the tangent, so the tangent counts twice.`;
  return `Your level is ${percent(level)} of the way from T to M. The true level is at ${percent(truth)}. ${id === 'cubic' ? 'The chord misses twice as much as the tangent.' : 'The chord misses by almost twice as much as the tangent.'} Move your level to two thirds.`;
}

function Sign({ x, y, text }: { x: number; y: number; text: string }) {
  return <text x={x} y={y + 6} textAnchor="middle" fontSize={18} fontWeight={800} fill={INK} {...HALO}>{text}</text>;
}

function BendMark({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r={5} fill={PAPER} stroke={INK} strokeWidth={2} />;
}

export function NumericalIntegrationViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const uid = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const { mode, a, doublings, tilt, pair, shown } = view;
  const turn = mode === 'turn';
  const parabola = mode === 'parabola';
  const curve = CURVES[view.curve];
  const count = 2 ** doublings;
  const now = rules(curve, a, count);
  const { panels, trapezoid: T, midpoint: M, simpson: S } = now;
  const area = trueArea(curve, a);
  const level = parabola ? 2 / 3 : view.level;
  // Where the curve bends one way, the chord and the tangent are the edges of the band.
  const bounded = bendOf(curve, a) !== 'mixed';
  /** The parabola stands in a box from the chord to the level M. */
  const box = parabola && bounded;
  const b = a + curve.width;
  const last = panels[count - 1];
  const change = (next: Partial<View>) => setView((old) => ({ ...old, ...next }));

  const wide = width >= 560;
  const font = wide ? 13 : 11.5;
  const digits = digitsOf(view.curve);
  const left = wide ? 132 : 60 + (digits - 3) * 6;
  const right = width - (wide ? 108 + (digits - 3) * 9 : 70 + (digits - 3) * 7);
  const top = 34;
  const lift = wide ? 1 : 0;
  const floor = turn ? 440 + 60 * lift : 232 + 30 * lift;
  const bandTop = floor + 66;
  const bandFloor = bandTop + 180 + 40 * lift;
  const height = turn ? floor + 34 : bandFloor + 22;

  // Both graphs use the same x-scale, so a panel stands directly above its own hill.
  const pad = curve.width * 0.05;
  const unitX = (right - left) / (curve.width + 2 * pad);
  const X = (x: number) => left + (x - a + pad) * unitX;
  // A top that is turned past the tangent needs more room.
  const yMax = curve.yMax * (turn ? 1.16 : 1);
  const unitY = (floor - top) / yMax;
  const Y = (y: number) => floor - y * unitY;

  const topAt = (p: Panel, x: number) => p.yMid + tilt * p.slope * (x - p.mid);
  /** A straight edge with area M: the turned top, the edge of the box or the tangent. */
  const edgeAt = (p: Panel, x: number) => (turn ? topAt(p, x) : box ? chordAt(p, x) + p.rise : tangentAt(p, x));
  const over = (p: Panel, x: number) => curve.f(x) - chordAt(p, x);
  // The band fits one panel. The true level stays in place, so T and M close in on it when panels are added.
  const fit = view.enlarge ? now : rules(curve, a, 1);
  // While the bell curve stays between its edges, the whole tangent is visible too. The cubic would become too flat.
  const inside = bounded || (view.curve === 'bell' && enclosed(curve, fit.panels));
  const heights = [0, ...fit.panels.flatMap((p) => [p.rise, ...sample(p).map((x) => over(p, x)), ...(inside ? [edgeAt(p, p.x0) - p.y0, edgeAt(p, p.x1) - p.y1] : [])])];
  const high = Math.max(...heights);
  const low = Math.min(...heights);
  const zoom = (bandFloor - bandTop - 24) / (high - low);
  const trueY = bandFloor - 12 - ((area - fit.trapezoid) / curve.width - low) * zoom;
  /** Screen height of an area: the level that has this area over the whole interval. */
  const levelY = (value: number) => trueY - ((value - area) / curve.width) * zoom;
  const chordY = levelY(T);
  const H = (h: number) => chordY - h * zoom;
  const mean = (M - T) / curve.width;
  const mix = T + level * (M - T);

  const path = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
  /** The region between two graphs in every panel. */
  const region = (upper: (p: Panel, x: number) => number, lower: (p: Panel, x: number) => number) =>
    panels.map((p) => {
      const xs = sample(p);
      return `${path([...xs.map((x): [number, number] => [X(x), upper(p, x)]), ...xs.reverse().map((x): [number, number] => [X(x), lower(p, x)])])}Z`;
    }).join('');
  const arch = (p: Panel, x: number) => parabolaAt(p, x) - chordAt(p, x);
  const f = (_: Panel, x: number) => curve.f(x);
  type Graph = (p: Panel, x: number) => number;
  const marks = (p: Panel, wanted: Graph, counted: Graph, unit: number) => marksBetween(p, (x) => wanted(p, x), (x) => counted(p, x), 14 / unitX, 14 / unit, 13 / unitX);
  /** Solid with + where `wanted` is above `counted`, hatched with − where it is below. */
  const compare = (wanted: Graph, counted: Graph, toY: (y: number) => number, unit: number, opacity: number) => (
    <>
      <path d={region((p, x) => toY(Math.max(wanted(p, x), counted(p, x))), (p, x) => toY(counted(p, x)))} fill={AREA} fillOpacity={opacity} />
      <path d={region((p, x) => toY(counted(p, x)), (p, x) => toY(Math.min(wanted(p, x), counted(p, x))))} fill={`url(#${uid}-hatch)`} />
      {panels.flatMap((p) => marks(p, wanted, counted, unit)).map((gap) => <Sign key={gap.x} x={X(gap.x)} y={toY(gap.y)} text={gap.sign > 0 ? '+' : '−'} />)}
    </>
  );

  // The upper graph compares the same two things as the lower one, or shows what the chord misses.
  const wanted = box ? parabolaAt : f;
  const counted = parabola && !box ? parabolaAt : chordAt;

  const half = (last.x1 - last.x0) / 2;
  const setTilt = (to: number) => change({ tilt: [0, 1].find((stop) => Math.abs(to - stop) < 0.04) ?? clamp(to, -0.5, 1.5) });
  // Before the true area is shown, the level must not stick to two thirds and give it away.
  const setLevel = (to: number) => change({ level: shown && Math.abs(to - 2 / 3) < 0.012 ? 2 / 3 : clamp(to, 0, 1) });

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (turn) setTilt(((floor - y) / unitY - last.yMid) / (last.slope * half));
    else if (!parabola) setLevel((chordY - y) / (mean * zoom));
    else change({ pair: clamp((x - X(last.mid)) / (half * unitX), 0, 1) });
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest('[data-drag]')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = true;
  };

  const pairX = last.mid + pair * half;
  const handle = turn
    ? { x: X(last.x1), y: Y(topAt(last, last.x1)), cursor: 'ns-resize' }
    : mode === 'level'
      ? { x: X(b), y: levelY(mix), cursor: 'ns-resize' }
      : { x: X(pairX), y: H(box ? arch(last, pairX) : over(last, pairX)), cursor: 'ew-resize' };

  const old = doublings > 0 ? rules(curve, a, count / 2) : null;
  // When the hills are enlarged, the old marks are outside the band.
  const before = view.enlarge ? null : old;
  const leftLabels = [
    { text: `${wide ? 'chord ' : ''}T ${T.toFixed(digits)}`, y: chordY, color: LINE },
    { text: `${wide && !parabola ? 'tangent ' : ''}M ${M.toFixed(digits)}`, y: levelY(M), color: LINE },
    ...(before ? [before.trapezoid, before.midpoint].map((value, i) => ({ text: `${'TM'[i]} before`, y: levelY(value), color: LABEL })) : []),
  ];
  const leftY = spread(leftLabels.map((l) => l.y), font + 2);
  // Two thirds is what the student has to find, so nothing names it before the true area is shown.
  const named = shown && isMix(level);
  const mixShown = !parabola || shown;
  const rightLabels = [
    ...(mixShown ? [{ text: `${parabola ? (wide ? 'parabola' : 'par.') : named ? (wide ? '⅔ mix' : '⅔') : 'level'} ${mix.toFixed(digits)}`, y: levelY(mix), color: AREA }] : []),
    ...(shown ? [{ text: `true ${area.toFixed(digits)}`, y: trueY, color: CURVE }] : []),
  ];
  const rightY = spread(rightLabels.map((l) => l.y), font + 4);

  const stepX = Math.max(0.1, chooseGridStep(curve.width * (wide ? 1 : 1.5)));
  const stepY = chooseGridStep(yMax * 1.4);
  const rows = [
    { name: 'T, the chord', value: T, old: old?.trapezoid },
    { name: 'M, the tangent', value: M, old: old?.midpoint },
    { name: 'S, two thirds from T to M', value: S, old: old?.simpson },
  ];
  const gapText = percent(pair ** 2);
  const pairValue = `${percent(pair)}${box ? `, gap ${gapText}` : ''}`;
  const pairText = `${percent(pair)} of the way to the side${box ? `, gap ${gapText} of the height` : ''}`;
  // The label for the gap must stay clear of the handle below it and of the area labels in the right margin.
  const gapFits = Math.abs(last.rise) * pair ** 2 * zoom > 32;
  const gapLeft = X(pairX) + 7 + gapText.length * font * 0.75 > right;
  const bendX = curve.bendChange !== undefined && !turn && curve.bendChange < b + pad && curve.bendChange > a - pad ? curve.bendChange : null;
  const levelText = named ? '⅔ of the way' : `${percent(level)} of the way`;
  const tiltText = tilt === 0 ? 'level' : tilt === 1 ? 'tangent' : `${percent(tilt)} of the tangent`;

  return (
    <div className="viz-workspace" style={{ fontFeatureSettings: '"calt" 0' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Step">
            {MODES.map(({ id, label }) => (
              <button key={id} type="button" className={`btn btn-sm ${mode === id ? 'is-selected' : ''}`} aria-pressed={mode === id} onClick={() => { change({ mode: id }); setActive(null); }}>
                {label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Curve">
            {Object.values(CURVES).map(({ id, label }) => (
              <button key={id} type="button" className={`btn btn-sm ${curve.id === id ? 'is-selected' : ''}`} aria-pressed={curve.id === id} onClick={() => { change({ curve: id, a: CURVES[id].a }); setActive(null); }}>
                {label}
              </button>
            ))}
          </div>
        </div>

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
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
            role="img"
            aria-label={`${curve.label} from ${fixed(a, 3)} to ${fixed(b, 3)} with ${count} ${count === 1 ? 'panel' : 'panels'}. The area under the ${turn ? 'top' : 'tangent'} is ${M.toFixed(digits)}${turn ? '' : ` and under the chord ${T.toFixed(digits)}`}.${turn || !mixShown ? '' : ` ${parabola ? 'The parabola' : 'Your level'} gives ${mix.toFixed(digits)}.`}`}
          >
            <defs>
              <pattern id={`${uid}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} x2={0} y1={0} y2={6} stroke={AREA} strokeWidth={2.2} />
              </pattern>
              <clipPath id={`${uid}-graph`}><rect x={left} y={top - 6} width={right - left} height={floor - top + 6} /></clipPath>
              <clipPath id={`${uid}-band`}><rect x={left} y={bandTop - 4} width={right - left} height={bandFloor - bandTop + 8} /></clipPath>
            </defs>

            <text x={left} y={20} fontWeight={600} fill={INK}>y = {curve.label}</text>

            {/* The graph */}
            <g stroke="var(--math-grid-major)">
              {buildTicks(a - pad, b + pad, stepX).map((x) => <line key={x} x1={X(x)} x2={X(x)} y1={top} y2={floor} />)}
              {buildTicks(stepY, yMax, stepY).map((y) => <line key={y} x1={left} x2={right} y1={Y(y)} y2={Y(y)} />)}
            </g>
            <g clipPath={`url(#${uid}-graph)`}>
              {turn ? (
                <>
                  <path d={region((p, x) => Y(topAt(p, x)), () => floor)} fill={AREA} fillOpacity={0.16} />
                  {tilt !== 0 && panels.map((p) => {
                    const lower = topAt(p, p.x0) < p.yMid ? p.x0 : p.x1;
                    const upper = lower === p.x0 ? p.x1 : p.x0;
                    const triangle = (x: number) => `M${X(p.mid)} ${Y(p.yMid)}L${X(x)} ${Y(p.yMid)}L${X(x)} ${Y(topAt(p, x))}Z`;
                    const tall = Math.abs(topAt(p, p.x0) - p.yMid) * unitY > 24 && (p.x1 - p.x0) * unitX > 90;
                    return (
                      <g key={p.x0} stroke={AREA} strokeWidth={1}>
                        <path d={triangle(upper)} fill={AREA} fillOpacity={0.45} />
                        <path d={triangle(lower)} fill={`url(#${uid}-hatch)`} />
                        {tall && [[upper, '+'], [lower, '−']].map(([x, sign]) => (
                          <Sign key={sign} x={X(p.mid + (Number(x) - p.mid) * 0.78)} y={(Y(p.yMid) + Y(topAt(p, p.mid + (Number(x) - p.mid) * 0.78))) / 2} text={`${sign}`} />
                        ))}
                      </g>
                    );
                  })}
                  {panels.map((p) => <line key={p.x0} x1={X(p.x0)} x2={X(p.x1)} y1={Y(p.yMid)} y2={Y(p.yMid)} stroke={LABEL} strokeDasharray="2 4" strokeWidth={1.6} />)}
                </>
              ) : (
                <>
                  <path d={region((p, x) => Y(Math.min(wanted(p, x), counted(p, x))), () => floor)} fill={AREA} fillOpacity={0.1} />
                  {compare(wanted, counted, Y, unitY, parabola && !box ? GAP : HILL)}
                </>
              )}
              <path d={path(Array.from({ length: 201 }, (_, i) => a - pad + ((curve.width + 2 * pad) * i) / 200).map((x) => [X(x), Y(curve.f(x))]))} fill="none" stroke={CURVE} strokeWidth={2.8} />
              {panels.map((p) => (
                <g key={p.x0} stroke={LINE} strokeWidth={count > 2 ? 1.2 : 2.2}>
                  {[p.x0, p.x1].map((x) => <line key={x} x1={X(x)} x2={X(x)} y1={Y(turn ? topAt(p, x) : chordAt(p, x))} y2={floor} stroke={AREA} strokeWidth={1.2} />)}
                  {!turn && <line x1={X(p.x0)} x2={X(p.x1)} y1={Y(p.y0)} y2={Y(p.y1)} strokeDasharray={DASH} />}
                  {(!parabola || box) && <line x1={X(p.x0)} x2={X(p.x1)} y1={Y(edgeAt(p, p.x0))} y2={Y(edgeAt(p, p.x1))} />}
                </g>
              ))}
              {parabola && <path d={panels.map((p) => path(sample(p).map((x) => [X(x), Y(parabolaAt(p, x))]))).join('')} fill="none" stroke={AREA} strokeWidth={2.2} strokeDasharray={DASH} />}
              {count <= 4 && panels.map((p) => <circle key={p.x0} cx={X(p.mid)} cy={Y(p.yMid)} r={4} fill={CURVE} />)}
              {box && <line x1={X(pairX)} x2={X(pairX)} y1={Y(edgeAt(last, pairX))} y2={Y(parabolaAt(last, pairX))} stroke={NOW} strokeWidth={4} />}
            </g>
            {bendX !== null && (
              <>
                <text x={X(bendX) + 6} y={Y(curve.f(bendX)) - 9} fontWeight={600} fill={INK} {...HALO}>bend changes</text>
                <BendMark x={X(bendX)} y={Y(curve.f(bendX))} />
              </>
            )}
            <line x1={left} x2={right} y1={floor} y2={floor} stroke="var(--math-axis)" strokeWidth={1.6} />
            <g fill={LABEL} fontSize={font - 1}>
              {buildTicks(a - pad, b + pad, stepX).map((x) => <text key={x} x={X(x)} y={floor + 16} textAnchor="middle">{minus(formatTick(x, stepX))}</text>)}
              {buildTicks(stepY, yMax, stepY).map((y) => <text key={y} x={left - 7} y={Y(y) + 4} textAnchor="end">{formatTick(y, stepY)}</text>)}
              <text x={right + 8} y={floor + 16}>x</text>
            </g>
            {turn && <text x={X((a + b) / 2)} y={floor - 14} textAnchor="middle" fontSize={font + 3} fontWeight={700} fill={AREA} {...HALO}>area {M.toFixed(digits)}</text>}

            {/* The band: the same panels after the chord is taken away */}
            {!turn && (
              <>
                <g stroke={LABEL} strokeDasharray="2 4">
                  {[...panels.map((p) => p.x0), b].map((x) => <line key={x} x1={X(x)} x2={X(x)} y1={floor + 22} y2={bandFloor} />)}
                </g>
                <text x={left} y={bandTop - 20} fontWeight={600} fill={INK} {...HALO}>{wide ? 'The chord is taken away. ' : 'Chord taken away. '}Heights ×{(zoom / unitY).toFixed(0)}</text>
                <g clipPath={`url(#${uid}-band)`}>
                  {box ? (
                    <>
                      <path d={region((p, x) => H(arch(p, x)), (p) => H(Math.min(0, p.rise)))} fill={AREA} fillOpacity={HILL} />
                      <path d={region((p) => H(Math.max(0, p.rise)), (p, x) => H(arch(p, x)))} fill={`url(#${uid}-hatch)`} />
                    </>
                  ) : (
                    <>
                      {!parabola && <path d={region((p, x) => H(Math.max(0, over(p, x))), () => H(0))} fill={AREA} fillOpacity={HILL} />}
                      {compare(over, parabola ? arch : () => level * mean, H, zoom, GAP)}
                    </>
                  )}
                  <line x1={left} x2={right} y1={levelY(M)} y2={levelY(M)} stroke={LINE} strokeDasharray="1 5" strokeWidth={1.6} />
                  {before && [before.trapezoid, before.midpoint].map((value) => <line key={value} x1={left} x2={right} y1={levelY(value)} y2={levelY(value)} stroke={LABEL} strokeDasharray="3 5" />)}
                  {panels.map((p) => (
                    <g key={p.x0}>
                      <line x1={X(p.x0)} x2={X(p.x1)} y1={H(0)} y2={H(0)} stroke={LINE} strokeWidth={2.2} strokeDasharray={DASH} />
                      {(!parabola || box) && <line x1={X(p.x0)} x2={X(p.x1)} y1={H(edgeAt(p, p.x0) - p.y0)} y2={H(edgeAt(p, p.x1) - p.y1)} stroke={LINE} strokeWidth={2.2} />}
                      <path d={path(sample(p).map((x) => [X(x), H(over(p, x))]))} fill="none" stroke={CURVE} strokeWidth={2.8} />
                      {parabola && <path d={path(sample(p).map((x) => [X(x), H(arch(p, x))]))} fill="none" stroke={AREA} strokeWidth={2.2} strokeDasharray={DASH} />}
                      {parabola && !box && [-1, 1].map((side) => {
                        const x = p.mid + side * pair * half;
                        return <line key={side} x1={X(x)} x2={X(x)} y1={H(over(p, x))} y2={H(arch(p, x))} stroke={NOW} strokeWidth={4} />;
                      })}
                      {box && Math.abs(p.rise) * zoom > 44 && (
                        <>
                          {marks(p, arch, () => p.rise, zoom).slice(0, 1)
                            .filter(({ y }) => !shown || Math.abs(H(y) - levelY(mix)) > 10)
                            .map(({ x, y, sign }) => <Sign key={x} x={X(x)} y={H(y)} text={sign > 0 ? '+' : '−'} />)}
                          <Sign x={X(p.mid)} y={H(p.rise * 0.35)} text={shown ? '⅔' : p.rise > 0 ? '+' : '−'} />
                        </>
                      )}
                      {count <= 4 && <circle cx={X(p.mid)} cy={H(p.rise)} r={4} fill={CURVE} />}
                    </g>
                  ))}
                </g>
                {box && (
                  <g strokeWidth={4} fontWeight={700}>
                    <line x1={X(last.mid)} x2={X(pairX)} y1={H(last.rise)} y2={H(last.rise)} stroke={IN} />
                    <line x1={X(pairX)} x2={X(pairX)} y1={H(last.rise)} y2={H(arch(last, pairX))} stroke={NOW} />
                    {count <= 2 && pair > 0 && (
                      <>
                        <text x={X(last.mid + (pair * half) / 2)} y={H(last.rise) + (last.rise > 0 ? -8 : 18)} textAnchor="middle" fill={IN} {...HALO}>{percent(pair)}</text>
                        {gapFits && <text x={X(pairX) + (gapLeft ? -7 : 7)} y={H(last.rise * (1 - pair ** 2 / 2)) + 5} textAnchor={gapLeft ? 'end' : 'start'} fill={NOW} {...HALO}>{gapText}</text>}
                      </>
                    )}
                  </g>
                )}
                {/* Only a ring: a label here would hide the signs and the area labels. */}
                {bendX !== null && bendX >= a && bendX <= b && <BendMark x={X(bendX)} y={H(over(panels.find((p) => bendX <= p.x1)!, bendX))} />}
                {shown && <line x1={left} x2={right} y1={trueY} y2={trueY} stroke={CURVE} strokeWidth={1.8} strokeDasharray="10 3" />}
                {mixShown && <line x1={left} x2={right} y1={levelY(mix)} y2={levelY(mix)} stroke={AREA} strokeWidth={parabola ? 1.6 : 2.6} />}
                <g fontWeight={700}>
                  {leftLabels.map(({ text, color }, i) => <text key={text} x={left - 6} y={leftY[i] + 4} textAnchor="end" fill={color} fontWeight={color === LABEL ? 500 : 700}>{text}</text>)}
                  {rightLabels.map(({ text, color }, i) => <text key={text} x={right + 4} y={rightY[i] + 4} fill={color}>{text}</text>)}
                </g>
              </>
            )}

            <g data-drag style={{ cursor: handle.cursor, touchAction: 'none' }}>
              {mode === 'level' && <line x1={left} x2={right} y1={handle.y} y2={handle.y} stroke="transparent" strokeWidth={22} />}
              <circle cx={handle.x} cy={handle.y} r={20} fill="transparent" />
              <circle cx={handle.x} cy={handle.y} r={9} fill={turn ? LINE : mode === 'level' ? AREA : NOW} stroke="var(--math-handle-ring)" strokeWidth={2} />
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><i className="legend-swatch" style={{ background: CURVE }} /> curve</span>
          <span className="legend-item"><i className="legend-swatch" style={{ background: LINE }} /> {turn ? 'top of the rectangle' : box ? 'edge of the box and chord (dashed)' : parabola ? 'chord (dashed)' : 'tangent (solid) and chord (dashed)'}</span>
          {parabola && <span className="legend-item"><i className="legend-swatch" style={{ background: AREA }} /> parabola (dashed)</span>}
          {bendX !== null && <span className="legend-item">○ bend changes</span>}
          <span>
            {turn
              ? 'Drag the end of the top.'
              : box
                ? 'Drag the point on the parabola. Solid: under the parabola. Hatched: the rest of the box.'
                : `${parabola ? 'Drag the pair of gaps.' : 'Drag the level.'} Solid +: under the curve, not counted. Hatched −: counted, not under the curve.`}
          </span>
        </div>

        <div className="viz-controls-row">
          {turn && (
            <label className="control-field">
              <div className="control-label-row"><span>Tilt</span><span className="mono-val">{tiltText}</span></div>
              <input className="range-slider" type="range" min={-0.5} max={1.5} step={0.05} value={tilt} aria-valuetext={tiltText} onChange={(e) => change({ tilt: Number(e.target.value) })} />
            </label>
          )}
          {mode === 'level' && (
            <label className="control-field">
              <div className="control-label-row"><span>Level, T to M</span><span className="mono-val">{levelText}</span></div>
              <input className="range-slider" type="range" min={0} max={1} step={0.01} value={level} aria-valuetext={levelText} onChange={(e) => change({ level: isMix(Number(e.target.value)) ? 2 / 3 : Number(e.target.value) })} />
            </label>
          )}
          {parabola && (
            <label className="control-field">
              <div className="control-label-row"><span>Distance</span><span className="mono-val">{pairValue}</span></div>
              <input className="range-slider" type="range" min={0} max={1} step={0.01} value={pair} aria-label="Distance from the middle" aria-valuetext={pairText} onChange={(e) => change({ pair: Number(e.target.value) })} />
            </label>
          )}
          <label className="control-field">
            <div className="control-label-row"><span>Panels</span><span className="mono-val">{count}</span></div>
            <input className="range-slider" type="range" min={0} max={3} step={1} value={doublings} aria-valuetext={`${count}`} onChange={(e) => change({ doublings: Number(e.target.value) })} />
          </label>
          {curve.aMax !== undefined && (
            <label className="control-field">
              <div className="control-label-row"><span>Interval</span><span className="mono-val" style={{ color: IN }}>{fixed(a, 3)} to {fixed(b, 3)}</span></div>
              <input className="range-slider" type="range" min={0} max={curve.aMax} step={0.005} value={a} aria-valuetext={`${fixed(a, 3)} to ${fixed(b, 3)}`} onChange={(e) => change({ a: Number(e.target.value) })} />
            </label>
          )}
        </div>
        {!turn && (
          <div className="preset-pills" style={{ marginTop: '0.85rem' }}>
            <button type="button" className={`btn btn-sm ${shown ? 'is-selected' : 'btn-primary'}`} aria-pressed={shown} onClick={() => change({ shown: !shown })}>True area</button>
            {count > 1 && <button type="button" className={`btn btn-sm ${view.enlarge ? 'is-selected' : ''}`} aria-pressed={view.enlarge} onClick={() => change({ enlarge: !view.enlarge })}>Enlarge the hills</button>}
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Between the Chord and the Tangent</h2>
        </div>

        <div className="insight-callout" aria-live="polite">{explain(view)}</div>

        {!turn && shown && (
          <div className="math-readout-box">
            <div className="readout-row" style={{ fontWeight: 600 }}>
              <span>Distance from the true area</span>
              {old && <span>now ← half the panels</span>}
            </div>
            {rows.map((row) => (
              <div className="readout-row" key={row.name}>
                <span>{row.name}</span>
                <span className="mono-val">{small(row.value - area)}{row.old !== undefined && ` ← ${small(row.old - area)}`}</span>
              </div>
            ))}
            <MathTex tex={String.raw`S_{${2 * count}} = \dfrac{T_{${count}} + 2M_{${count}}}{3}`} />
            <span className="prompt-desc">T uses the two ends of a panel and M uses the middle. So in each panel, S is width/6 × (left + 4 × middle + right).</span>
            <span className="prompt-desc">OpenStax counts half panels for S, so {count} {count === 1 ? 'panel here is' : 'panels here are'} n = {2 * count} there.</span>
          </div>
        )}

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then drag</h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button key={item.title} type="button" className={`prompt-card ${active === i ? 'is-active' : ''}`} onClick={() => { setView(item.view()); setActive(i); }}>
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

export default NumericalIntegrationViz;
