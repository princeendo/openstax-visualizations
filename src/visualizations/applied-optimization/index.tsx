import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { SCENES, settle, type Scene, type SceneId } from './math';

const INPUT = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const CURVE = 'var(--math-curve)';
const SLOPE = 'var(--math-tangent)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

interface View {
  scene: SceneId;
  x: number;
  dx: number;
  /** The student's guess. The bars and the graph stay hidden until it is set. */
  flag: number | null;
}

const open = (scene: SceneId, view: Partial<View> = {}): View => ({ scene, x: SCENES[scene].start, dx: SCENES[scene].dx.start, flag: null, ...view });

const PROMPTS: { title: string; description: string; view: View }[] = [
  {
    title: 'Which pasture holds the most?',
    description: 'You have 120 m of fence, and the river side needs none. Drag P to the shape you think has the largest area. Then set your flag.',
    view: open('river'),
  },
  {
    title: 'Is a square best?',
    description: 'Here is the square. Would a slightly deeper pasture hold more, or a shallower one? Decide, then set your flag and check with the two bars. Drag P until they match, and visit both ends.',
    view: open('river', { x: 40 }),
  },
  {
    title: 'How deep should the cut be?',
    description: 'Cut a square from each corner of a 10 by 8 inch sheet and fold up the sides. Which cut gives the largest volume? Flag your guess. Then compare the floor with the four walls.',
    view: open('box'),
  },
  {
    title: 'What if 20 m is the deepest allowed?',
    description: 'Now the pasture may be at most 20 m deep. Predict the best allowed depth, and set your flag. Will the two bars match there?',
    view: open('limit'),
  },
];

const num = (value: number, digits = 1) => String(Number(formatNum(value, digits))).replace('-', '−');

function explain(scene: Scene, x: number, flag: number | null): string {
  const isBox = scene.id === 'box';
  if (flag === null) {
    return isBox
      ? 'A small cut gives a wide, shallow box. A large cut gives a tall, narrow one. Drag P to the cut you think is best, then set your flag.'
      : 'More depth uses fence at both ends, so less is left for the width. Drag P to the shape you think is best, then set your flag.';
  }
  const gain = num(scene.gain(x));
  const loss = num(scene.loss(x));
  const unit = isBox ? 'in³' : 'm²';
  const value = num(scene.value(x));
  const compare = flag === x ? '' : ` Your flag gives ${num(scene.value(flag))} ${unit}.`;
  if (x === 0) return isBox ? 'With no cut there are no walls, so the box holds nothing. The first thin layer would be as large as the whole sheet.' : 'With no depth there is no land. The first step would gain a strip 120 m long and lose almost nothing.';
  if (x === scene.xEnd) return isBox ? 'The cuts meet in the middle. The floor is gone, so the box holds nothing.' : 'The two ends use all the fence. The width is 0, so there is no land.';
  if (x === scene.best) {
    if (scene.id === 'limit') return `The gain is ${gain} and the loss is only ${loss}, so the area is still growing. The limit stops you here. The largest allowed area is ${value} m², at the end of the interval, where the slope is ${num(scene.gain(x) - scene.loss(x))} and not 0.${compare}`;
    return isBox
      ? `The floor and the four walls have the same area, ${gain} in². A small step gains as much as it loses, so the graph is level. This is the largest volume, ${value} in³.${compare}`
      : `The bars match. A small step gains as much as it loses, so the graph is level. This is the largest area, ${value} m². It is twice as wide as it is deep, so the far side takes half the fence.${compare}`;
  }
  const deeper = scene.gain(x) > scene.loss(x);
  const change = isBox
    ? `A deeper cut adds a layer as large as the floor, ${gain} in². It shaves a layer from the four walls, ${loss} in².`
    : `One step deeper gains a strip ${gain} m long. It loses a strip at each end, ${loss} m in total. All three strips are dx thick, so only their lengths matter.`;
  return `${change} The ${deeper ? 'gain is larger, so the graph rises' : 'loss is larger, so the graph falls'}.${flag === x ? ` Is your ${isBox ? 'cut' : 'pasture'} too deep, or not deep enough?` : ''}`;
}

export function AppliedOptimizationViz() {
  const [view, setView] = useState<View>(PROMPTS[0].view);
  const [active, setActive] = useState<number | null>(0);
  const [width, setWidth] = useState(680);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<string | null>(null);
  const uid = useId();
  const hatch = `url(#${uid}-loss)`;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const { x, flag } = view;
  const scene = SCENES[view.scene];
  const isBox = scene.id === 'box';
  const shown = flag !== null;
  const gain = scene.gain(x);
  const loss = scene.loss(x);
  const slope = gain - loss;
  const value = scene.value(x);
  // A step cannot go past the shape that vanishes.
  const dx = Math.min(view.dx, scene.xEnd - x);
  const balanced = x === scene.best && scene.id !== 'limit';
  const unitName = isBox ? 'in' : 'm';
  const valueUnit = isBox ? 'in³' : 'm²';

  // The shape stands over its two bars. The graph is beside them, or below them on a phone.
  const wide = width >= 560;
  const font = wide ? 13 : 11;
  const left = 16;
  const room = (wide ? width * 0.56 : width - 16) - left;
  const top = isBox ? 46 : 62;
  const unit = isBox ? Math.min(room / 13, 19) : room / 120;
  const sx = (metres: number) => left + metres * unit;
  const sy = (metres: number) => top + metres * unit;
  const foldY = sy(8) + 6.2 * unit;
  const barsTop = isBox ? foldY + 26 : sy(60) + 26;
  const barUnit = isBox ? room / 80 : unit;
  const barsEnd = barsTop + 104;

  const graphLeft = wide ? left + room + 58 : 42;
  const graphRight = width - 26;
  const graphTop = wide ? 46 : barsEnd + 52;
  const graphFloor = wide ? barsEnd - 18 : graphTop + 220;
  const height = graphFloor + 38;
  const xSpan = scene.xEnd * 1.08;
  const ySpan = isBox ? 78 : 2350;
  const gx = (t: number) => graphLeft + (t / xSpan) * (graphRight - graphLeft);
  const gy = (t: number) => graphFloor - (t / ySpan) * (graphFloor - graphTop);
  const curve = (from: number, to: number) =>
    Array.from({ length: 81 }, (_, i) => {
      const t = from + ((to - from) * i) / 80;
      return `${i ? 'L' : 'M'}${gx(t).toFixed(2)} ${gy(scene.value(t)).toFixed(2)}`;
    }).join('');
  const reach = scene.xEnd * 0.2;
  const lane = wide ? 9 : 7;
  const climb = gy(value + gain * dx);
  const landing = gy(value + slope * dx);
  const arrival = gy(scene.value(x + dx));

  const change = (next: Partial<View>) => {
    setView((prev) => ({ ...prev, ...next }));
    setActive(null);
  };
  const moveX = (next: number) => setView((prev) => ({ ...prev, x: settle(scene, next) }));

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    if (dragging.current === 'graph') return moveX(((px - graphLeft) / (graphRight - graphLeft)) * xSpan);
    const across = (px - left) / unit;
    const down = (event.clientY - rect.top - top) / unit;
    // The nearest point on the path that the corner can follow.
    moveX(isBox ? (10 - across + 8 - down) / 2 : (120 - across + down) / 2);
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const target = (event.target as Element).closest('[data-drag]')?.getAttribute('data-drag');
    if (!target) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = target;
    drag(event);
  };

  const handle = (where: string, cx: number, cy: number) => (
    <g data-drag={where} style={{ cursor: where === 'graph' ? 'ew-resize' : 'move', touchAction: 'none' }}>
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
      <circle cx={cx} cy={cy} r={10} fill={CURVE} stroke="var(--math-handle-ring)" strokeWidth={2} />
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--math-handle-label)">P</text>
    </g>
  );
  const lost = (rect: { x: number; y: number; width: number; height: number }) => (
    <rect {...rect} fill={hatch} stroke={AREA} strokeWidth={1.2} />
  );

  // Both ends move in as x grows, so the middle of the pasture stays put.
  const w = 120 - 2 * x;
  const near = sx(x);
  const far = sx(120 - x);
  const roomy = w * unit > 190;
  const inside = w * unit > 110;
  const labelX = inside ? sx(60) : far + 14;
  const labelAnchor = inside ? 'middle' : 'start';
  const pasture = (
    <>
      <rect x={left - 8} y={top - 26} width={room + 16} height={24} fill="var(--bg-accent-soft)" />
      <text x={left + room / 2} y={top - 10} textAnchor="middle" fill={LABEL}>river, no fence needed</text>
      {scene.xMax < scene.xEnd && (
        <>
          <rect x={left - 8} y={sy(scene.xMax)} width={room + 16} height={(scene.xEnd - scene.xMax) * unit} fill={GUESS} fillOpacity={0.12} />
          <line x1={left - 8} x2={sx(120) + 8} y1={sy(scene.xMax)} y2={sy(scene.xMax)} stroke={GUESS} strokeWidth={2} />
          <text x={sx(14)} y={sy(scene.xEnd) - 8} fill={LABEL}>deeper than 20 m: not allowed</text>
        </>
      )}
      <rect x={near} y={sy(0)} width={w * unit} height={x * unit} fill={AREA} fillOpacity={0.14} />
      {shown && dx > 0 && (
        <>
          <rect x={near} y={sy(x)} width={w * unit} height={dx * unit} fill={AREA} fillOpacity={0.12} stroke={AREA} strokeDasharray="3 3" />
          <rect x={sx(x + dx)} y={sy(x)} width={(w - 2 * dx) * unit} height={dx * unit} fill={AREA} fillOpacity={0.6} />
          {[x, 120 - x - dx].map((from) => <g key={from}>{lost({ x: sx(from), y: sy(0), width: dx * unit, height: x * unit })}</g>)}
        </>
      )}
      {shown && flag !== x && (
        <path d={`M${sx(flag)} ${sy(0)}V${sy(flag)}H${sx(120 - flag)}V${sy(0)}`} fill="none" stroke={GUESS} strokeWidth={1.6} strokeDasharray="5 4" />
      )}
      <path d={`M${near} ${sy(0)}V${sy(x)}H${far}V${sy(0)}`} fill="none" stroke="var(--text-primary)" strokeWidth={3} strokeLinejoin="round" />
      <g fontWeight={700} {...HALO}>
        <text x={roomy ? sx(shown ? x + dx : x) + 8 : labelX} y={sy(x / 2) + (roomy ? (x < 8 ? 2 : 5) : -5)} textAnchor={roomy ? 'start' : labelAnchor} fill={INPUT}>{x > 3 && `x = ${num(x)} m`}</text>
        <text x={roomy ? sx(60) + 18 : labelX} y={roomy ? sy(x) - 7 : sy(x / 2) + 13} textAnchor={labelAnchor} fill={AREA}>{x > 5 && `w = ${num(w)} m`}</text>
      </g>
    </>
  );

  const a = 10 - 2 * x;
  const b = 8 - 2 * x;
  const cuts = [[0, 0], [10 - x, 0], [0, 8 - x], [10 - x, 8 - x]];
  // The folded box in an oblique view: right, back and up.
  const foldX = left + 0.4 * unit;
  const slab = shown ? dx : 0;
  const corners = (points: number[][]) => points.map(([r, back, up]) => `${foldX + (r + 0.45 * back) * unit},${foldY - (up + slab + 0.3 * back) * unit}`).join(' ');
  const wallFill = shown ? hatch : 'none';
  const box = (
    <>
      <text x={left} y={top - 10} fill={LABEL}>10 × 8 in sheet</text>
      <rect x={sx(0)} y={sy(0)} width={10 * unit} height={8 * unit} fill="none" stroke={GUESS} strokeDasharray="4 3" />
      <rect x={sx(x)} y={sy(x)} width={a * unit} height={b * unit} fill={AREA} fillOpacity={shown ? 0.55 : 0.16} />
      {[[x, 0, a, x], [x, 8 - x, a, x], [0, x, x, b], [10 - x, x, x, b]].map(([r, d, across, down], i) => (
        <rect key={i} x={sx(r)} y={sy(d)} width={across * unit} height={down * unit} fill={wallFill} stroke={AREA} strokeWidth={1.2} />
      ))}
      {cuts.map(([r, d], i) => <rect key={i} x={sx(r)} y={sy(d)} width={x * unit} height={x * unit} fill={GUESS} fillOpacity={0.08} />)}
      {shown && flag !== x && <rect x={sx(flag)} y={sy(flag)} width={(10 - 2 * flag) * unit} height={(8 - 2 * flag) * unit} fill="none" stroke={GUESS} strokeWidth={1.6} strokeDasharray="5 4" />}
      <line x1={sx(10 - x)} x2={sx(10)} y1={sy(0)} y2={sy(0)} stroke={INPUT} strokeWidth={4} />
      <g fontWeight={700} {...HALO}>
        <text x={sx(10) + 8} y={sy(0) + 5} fill={INPUT}>x = {num(x, 2)}</text>
        {b * unit > 24 && a * unit > 40 && <text x={sx(5)} y={sy(4) + 5} textAnchor="middle" fill={AREA}>floor</text>}
      </g>
      {x > 0 && (
        <g stroke={AREA} strokeWidth={1.2} strokeLinejoin="round">
          <polygon points={corners([[0, b, 0], [a, b, 0], [a, b, x], [0, b, x]])} fill={wallFill} />
          <polygon points={corners([[0, 0, 0], [0, b, 0], [0, b, x], [0, 0, x]])} fill={wallFill} />
          <polygon points={corners([[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0]])} fill={AREA} fillOpacity={shown ? 0.55 : 0.16} />
          {shown && (
            <>
              <polygon points={corners([[0, 0, -dx], [a, 0, -dx], [a, 0, 0], [0, 0, 0]])} fill={AREA} fillOpacity={0.7} />
              <polygon points={corners([[a, 0, -dx], [a, b, -dx], [a, b, 0], [a, 0, 0]])} fill={AREA} fillOpacity={0.7} />
            </>
          )}
          <polygon points={corners([[0, 0, 0], [a, 0, 0], [a, 0, x], [0, 0, x]])} fill={wallFill} />
          <polygon points={corners([[a, 0, 0], [a, b, 0], [a, b, x], [a, 0, x]])} fill={wallFill} />
        </g>
      )}
    </>
  );

  const losses = isBox ? [a * x, a * x, b * x, b * x] : [x, x];
  const low = left + Math.min(gain, loss) * barUnit;
  const high = left + Math.max(gain, loss) * barUnit;
  const bars = shown ? (
    <>
      {/* The far side slides down to become the gain bar. */}
      {!isBox && <path d={`M${near} ${sy(x + dx)}L${left} ${barsTop + 18}M${far} ${sy(x + dx)}L${left + gain * barUnit} ${barsTop + 18}`} stroke={AREA} strokeDasharray="2 4" />}
      <g stroke={SLOPE} strokeDasharray="2 3">
        <line x1={left + gain * barUnit} x2={left + gain * barUnit} y1={barsTop + 32} y2={barsTop + 80} />
        <line x1={left + loss * barUnit} x2={left + loss * barUnit} y1={barsTop + 68} y2={barsTop + 80} />
      </g>
      <rect x={left} y={barsTop + 18} width={gain * barUnit} height={14} fill={AREA} fillOpacity={0.6} stroke={AREA} />
      {losses.map((length, i) => (
        <g key={i}>{lost({ x: left + losses.slice(0, i).reduce((sum, part) => sum + part, 0) * barUnit, y: barsTop + 54, width: length * barUnit, height: 14 })}</g>
      ))}
      <line x1={low} x2={high} y1={barsTop + 80} y2={barsTop + 80} stroke={SLOPE} strokeWidth={4} />
      <g fontWeight={700} {...HALO}>
        <text x={left} y={barsTop + 12} fill={AREA}>+ gain: {isBox ? `floor, ${num(gain)} in²` : `far side, w = ${num(gain)}`}</text>
        <text x={left} y={barsTop + 48} fill={AREA}>− loss: {isBox ? `four walls, ${num(loss)} in²` : `two ends, x + x = ${num(loss)}`}</text>
        <text x={left} y={barsTop + 98} fill={SLOPE}>{balanced ? 'gain − loss = 0: they match' : `gain − loss = ${num(slope)}, the slope at P`}</text>
      </g>
    </>
  ) : (
    <text x={left} y={barsTop + 48} fill={LABEL}>
      <tspan x={left}>Set your flag to compare what</tspan>
      <tspan x={left} dy={font * 1.4}>one more step gains and loses.</tspan>
    </text>
  );

  const stepText = dx > 0 ? ` On the graph, one step dx climbs by gain · dx, then drops by loss · dx, and lands on the tangent. ${isBox ? 'The pale gap to the curve comes from the edges, where the layers meet. Shrink dx to close it.' : 'The curve ends a little lower. That pale gap is the two pale corners of the pasture. Shrink dx to melt them.'}` : '';
  const xTicks = isBox ? [0, 1, 2, 3, 4] : [0, 10, 20, 30, 40, 50, 60];
  const yTicks = isBox ? [0, 20, 40, 60] : [0, 500, 1000, 1500, 2000];

  return (
    // The font draws "2x" as "2×" unless its contextual alternates are off.
    <div className="viz-workspace" style={{ fontFeatureSettings: '"calt" 0' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Problem">
            {Object.values(SCENES).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${item.id === scene.id ? 'is-selected' : ''}`}
                aria-pressed={item.id === scene.id}
                onClick={() => change(open(item.id))}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button type="button" className={`btn btn-sm ${shown ? '' : 'btn-primary'}`} onClick={() => setView((prev) => ({ ...prev, flag: shown ? null : x }))}>
            {shown ? 'Hide and guess again' : 'Set my flag here'}
          </button>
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
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
            role="img"
            aria-label={`${isBox ? `A box with a cut of ${num(x, 2)} in, a floor of ${num(a, 2)} by ${num(b, 2)} in` : `A pasture ${num(x)} m deep and ${num(w)} m wide`}. ${shown ? `The gain is ${num(gain)} and the loss is ${num(loss)}, so the ${isBox ? 'volume' : 'area'} graph has slope ${num(slope)} at height ${num(value)}.` : 'The bars and the graph are hidden until you set a flag.'}`}
          >
            <defs>
              <pattern id={`${uid}-loss`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1={0} x2={0} y1={0} y2={6} stroke={AREA} strokeWidth={2.2} />
              </pattern>
              <clipPath id={`${uid}-graph`}>
                <rect x={graphLeft} y={graphTop - 10} width={graphRight - graphLeft} height={graphFloor - graphTop + 24} />
              </clipPath>
            </defs>

            <g fontWeight={600} fill="var(--text-primary)">
              <text x={left} y={20}>{isBox ? 'The sheet, and the box it makes' : 'The pasture, seen from above'}</text>
              <text x={graphLeft - 26} y={wide ? 20 : graphTop - 24}>{isBox ? 'Volume V' : 'Area A'} = {shown ? `${num(value)} ${valueUnit}` : '?'}</text>
            </g>

            {isBox ? box : pasture}
            {bars}
            {handle('shape', isBox ? sx(10 - x) : far, isBox ? sy(8 - x) : sy(x))}

            {/* The graph */}
            {scene.xMax < scene.xEnd && <rect x={gx(scene.xMax)} y={graphTop} width={graphRight - gx(scene.xMax)} height={graphFloor - graphTop} fill={GUESS} fillOpacity={0.12} />}
            <g stroke="var(--math-grid-major)">
              {xTicks.map((t) => <line key={t} x1={gx(t)} x2={gx(t)} y1={graphTop} y2={graphFloor} stroke={t === 0 ? GUESS : undefined} />)}
              {yTicks.map((t) => <line key={t} x1={graphLeft} x2={graphRight} y1={gy(t)} y2={gy(t)} stroke={t === 0 ? GUESS : undefined} />)}
            </g>
            <g fill={LABEL} fontSize={font - 1}>
              {xTicks.map((t) => <text key={t} x={gx(t)} y={graphFloor + 17} textAnchor="middle">{t}</text>)}
              {yTicks.slice(1).map((t) => <text key={t} x={graphLeft - 5} y={gy(t) + 4} textAnchor="end">{t}</text>)}
              <text x={(graphLeft + graphRight) / 2} y={graphFloor + 33} textAnchor="middle">{isBox ? 'cut x (in)' : 'depth x (m)'}</text>
            </g>
            <line x1={gx(x)} x2={gx(x)} y1={shown ? gy(value) : graphTop} y2={graphFloor} stroke={INPUT} strokeWidth={1.6} strokeDasharray="4 4" />
            {shown ? (
              <>
                <g clipPath={`url(#${uid}-graph)`}>
                  {dx > 0 && (
                    <>
                      <line x1={gx(x)} x2={gx(x + dx)} y1={gy(value)} y2={gy(value)} stroke={INPUT} strokeWidth={3} />
                      <rect x={gx(x + dx) - lane} y={climb} width={lane} height={gy(value) - climb} fill={AREA} fillOpacity={0.6} stroke={AREA} />
                      {lost({ x: gx(x + dx), y: climb, width: lane, height: landing - climb })}
                      {/* What the tangent misses: on the pasture, the two corners. */}
                      <rect x={gx(x + dx)} y={Math.min(landing, arrival)} width={lane} height={Math.abs(landing - arrival)} fill={AREA} fillOpacity={0.12} stroke={AREA} strokeDasharray="3 3" />
                    </>
                  )}
                  <path d={curve(0, scene.xMax)} fill="none" stroke={CURVE} strokeWidth={2.8} />
                  {scene.xMax < scene.xEnd && <path d={curve(scene.xMax, scene.xEnd)} fill="none" stroke={CURVE} strokeWidth={1.6} strokeDasharray="3 4" />}
                  <line x1={gx(x - reach)} x2={gx(x + reach)} y1={gy(value - slope * reach)} y2={gy(value + slope * reach)} stroke={SLOPE} strokeWidth={2.2} />
                </g>
                <g stroke={GUESS} strokeWidth={1.8} fill={GUESS}>
                  <line x1={gx(flag)} x2={gx(flag)} y1={gy(scene.value(flag))} y2={gy(scene.value(flag)) - 34} />
                  <path d={`M${gx(flag)} ${gy(scene.value(flag)) - 34}l${flag > x ? 14 : -14} 6L${gx(flag)} ${gy(scene.value(flag)) - 22}z`} />
                </g>
              </>
            ) : (
              <text x={gx(x) + 12} y={(graphTop + graphFloor) / 2} fontSize={font * 2} fontWeight={700} fill={INPUT}>?</text>
            )}
            {shown && handle('graph', gx(x), gy(value))}
          </svg>
        </div>

        <div className="viz-legend">
          {shown
            ? `Drag P in either picture. Solid is gained and hatched is lost${isBox ? ', on the sheet, on the box and on the graph' : ''}.${stepText}`
            : 'Drag P, or use the slider. The graph appears when you set your flag.'}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>{isBox ? 'Cut x' : 'Depth x'}</span>
              <span className="mono-val">{num(x, 2)} {unitName}</span>
            </div>
            <input className="range-slider" type="range" min={0} max={scene.xMax} step={scene.step} value={x} onChange={(e) => moveX(Number(e.target.value))} />
          </label>
          {shown && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Step dx</span>
                <span className="mono-val">{num(dx, 2)} {unitName}{dx > 0 && dx < view.dx && ', all that is left'}</span>
              </div>
              <input className="range-slider" type="range" min={scene.dx.min} max={scene.dx.max} step={scene.dx.min} value={dx} disabled={dx === 0} onChange={(e) => setView((prev) => ({ ...prev, dx: clamp(Number(e.target.value), scene.dx.min, scene.dx.max) }))} />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">The Best Shape: Gain Against Loss</h2>
        </div>

        <div className="insight-callout" aria-live="polite">{explain(scene, x, flag)}</div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>{isBox ? 'Floor' : 'Fence'}</span>
            <MathTex tex={isBox ? '(10-2x)(8-2x)' : String.raw`2x + w = 120`} />
          </div>
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>{isBox ? 'Volume' : 'Area'}</span>
            <MathTex tex={isBox ? 'V = x(10-2x)(8-2x)' : String.raw`A = xw = x(120-2x)`} />
          </div>
          {shown && (
            <>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>Gain − loss</span>
                <MathTex tex={isBox ? String.raw`V' = \text{floor} - \text{walls}` : `A' = w - 2x`} />
              </div>
              <div className="readout-row" style={{ flexWrap: 'wrap' }}>
                <span>In terms of x</span>
                <MathTex tex={isBox ? `V' = 12x^2 - 72x + 80` : `A' = 120 - 4x`} />
              </div>
            </>
          )}
        </div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>Predict, then drag</h3>
          <div className="prompt-list">
            {PROMPTS.map((item, i) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${active === i ? 'is-active' : ''}`}
                style={{ fontFeatureSettings: 'inherit' }}
                onClick={() => {
                  setView(item.view);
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

export default AppliedOptimizationViz;
