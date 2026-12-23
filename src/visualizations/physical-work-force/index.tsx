import { useEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { GATE_WIDTH, RADIUS, REACH, SPRING_K, WATER, amount, asOne, cut, halfWidth, rateAt, sizeAt, total, type Job } from './math';

const BODY = 'var(--math-curve)';
const DISTANCE = 'var(--math-secant)';
const RATE = 'var(--math-tangent)';
const TOTAL = 'var(--math-area)';
const NOW = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';
const LABEL = 'var(--math-axis-label)';
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

/** Thickness of a piece, from one piece for the whole job to thin slices. */
const CUTS = [REACH, 2, 1.5, 1, 0.5, 0.25, 0.1];
const METERS = [0, 1, 2, 3, 4];

const short = (value: number, digits = 1) => String(Number(value.toFixed(digits)));
const shade = (k: number) => (k % 2 ? 0.55 : 0.3);

interface View {
  job: Job;
  /** How far the block is pulled, or how deep the work has reached. */
  s: number;
  thickness: number;
}

const START: View = { job: 'spring', s: 1.5, thickness: 1.5 };
const TANK: View = { job: 'cylinder', s: 2, thickness: 2 };
const GATE: View = { job: 'gateDown', s: 2, thickness: 0.5 };

/** The shape that the finished answer is compared with, and where its label stands on the graph. */
const REFERENCE: Partial<Record<Job, { job: Job; name: string; depth: number; before?: boolean }>> = {
  coneDown: { job: 'cylinder', name: 'cylinder', depth: 3.2, before: true },
  coneUp: { job: 'coneDown', name: 'point down', depth: 0.6 },
  gateUp: { job: 'gateDown', name: 'point down', depth: 0.6 },
};

const JOBS: Array<{ name: string; view: View; shapes: Array<[Job, string]> }> = [
  { name: 'Stretch a spring', view: START, shapes: [] },
  { name: 'Empty a tank', view: TANK, shapes: [['cylinder', 'Cylinder'], ['coneDown', 'Cone, point down'], ['coneUp', 'Cone, point up']] },
  { name: 'Hold back water', view: GATE, shapes: [['gateDown', 'Point down'], ['gateUp', 'Point up']] },
];

const PROMPTS: Array<{ title: string; description: string; view: View }> = [
  {
    title: '1. The next 1.5 meters',
    description: 'The first 1.5 m of stretch costs 6.75 J. How much does the next 1.5 m cost? Guess, then drag the block to x = 3.',
    view: START,
  },
  {
    title: '2. Last pull times distance',
    description: 'At x = 3 the pull is 18 N, and 18 × 3 = 54. Is the work 54 J? Look at the dashed box, then cut the trip into thinner pieces.',
    view: { ...START, s: 3, thickness: REACH },
  },
  {
    title: '3. A third of the water',
    description: 'A cone, point down, holds one third of the water in the cylinder. Does it take one third of the work to empty it? Decide, then drag the level down to 4 m.',
    view: { ...GATE, job: 'coneDown', s: 0 },
  },
  {
    title: '4. Turn the cone over',
    description: 'The water is the same, and it still leaves at the top, at depth 0. Is the work the same? Decide, then drag the level down to 4 m.',
    view: { ...GATE, job: 'coneUp', s: 0 },
  },
  {
    title: '5. Turn the gate over',
    description: 'With the point down, the water pushes on the gate with 78.4 kN. With the point up, the area is the same. Is the force the same? Decide, then drag the level down to 4 m.',
    view: { ...GATE, job: 'gateUp', s: 0 },
  },
];

function explain({ job, s, thickness }: View): string {
  const spring = job === 'spring';
  const gate = job.startsWith('gate');
  const at = short(s, 2);
  const unit = spring ? 'J' : gate ? 'kN' : 'kJ';
  const num = (value: number) => short(value, spring ? 2 : 1);
  const work = total(job, 0, s);
  const boxSum = cut(s, thickness).reduce((sum, p) => sum + asOne(job, p.from, p.to), 0);
  const exact = num(work);
  const boxes = num(boxSum);

  if (s === 0) {
    switch (job) {
      case 'spring':
        return 'The spring is at rest, so no work is done yet. Pull the block.';
      case 'cylinder':
        return 'Nothing is counted yet. Drag the level down.';
      case 'coneDown':
        return 'Both tanks are 4 m deep and 3 m wide at the top. The water leaves over the rim. Emptying the cylinder takes 554.2 kJ. Where is most of the water in the cone, and how far must it rise? Decide, then drag the level down.';
      case 'coneUp':
        return 'The same 92.4 kN of water leaves through the point, at depth 0. Emptying the cone with its point down took 92.4 kJ. Where is most of the water now? Decide, then drag the level down.';
      default:
        return 'The arrows show the pressure. It depends only on depth: 9.8 kPa for each meter. Where is most of the gate? Decide where the force is large, then drag the level down.';
    }
  }
  if (thickness === REACH) {
    if (spring) return `This is one piece. The dashed box uses the last pull, ${num(rateAt(job, s))} N, for the whole trip and gives ${boxes} J. But the pull was smaller on the way. The box is twice the work. Cut the trip into thinner pieces.`;
    if (gate) return `This is one piece. The dashed box uses the pressure at depth ${at} m for the whole area and gives ${boxes} kN. But the pressure is smaller higher up. The true force is ${exact} kN. Cut the gate into thinner strips.`;
    return `This is one piece. The dashed box gives all the water the lift of the lowest layer, ${at} m. That would cost ${boxes} kJ. But the water near the top has almost no lift. The true work is ${exact} kJ. Cut the water into thinner layers.`;
  }
  if (thickness <= 0.25) {
    if (boxSum > 1.15 * work) {
      return `There are only a few pieces so far, and the dashed boxes are still clearly too large.${boxes === exact ? '' : ` They add up to ${boxes} ${unit}, and the area is ${exact} ${unit}.`} ${spring ? 'Pull the block further' : 'Drag the level further down'}, or cut thinner.`;
    }
    return `${spring ? 'Inside a short piece the pull hardly changes, so force times distance' : gate ? 'Inside a thin level strip the pressure hardly changes, so pressure times area' : 'All of a thin layer has nearly the same lift, so weight times lift'} gives a sum that is almost right. The dashed boxes add up to ${boxes} ${unit}, and the area is ${exact} ${unit}. Cut thinner without end, and the sum becomes the integral.${spring ? ' The mass of a rod is found with the same cut, with its density in place of the pull.' : ''}`;
  }
  if (spring) {
    if (s < thickness) return `Drag the block to ${short(thickness)} m to finish the first piece.`;
    if (s === thickness) return `This stretch costs ${exact} J. Guess the cost of the next ${short(thickness)} m, then drag the block.`;
    if (s < 2 * thickness) return 'The new piece grows faster than the first one did, because the pull is already large when it starts.';
    return `The second piece is as long as the first, but it costs three times as much. The pull keeps growing${s >= 3 * thickness ? ', so equal steps cost 1, 3, 5, … parts' : ''}.`;
  }
  if (job === 'cylinder') {
    if (s < thickness) return `Drag the level to ${short(thickness)} m to finish the first layer.`;
    if (s === thickness) return `The top ${at} m of water costs ${exact} kJ. Guess the cost of the next ${short(thickness)} m, then drag the level down.`;
    if (s < 2 * thickness) return 'The new layer weighs as much per meter as the first one, but every part of it has a longer lift.';
    return 'The second layer weighs as much as the first, but it costs three times as much, because its lift is longer. This is the triangle of the spring, turned on its side: here the lift grows instead of the pull.';
  }
  if (s < REACH) {
    switch (job) {
      case 'coneDown':
        return `Go down, and the lift grows, but each layer is lighter. ${s <= REACH / 3 ? 'So far the longer lift wins, and the curve moves out.' : 'Below about 1.33 m the lost weight wins, and the curve comes back.'} Drag to 4 m to see the whole work.`;
      case 'coneUp':
        return 'Go down, and the lift grows and each layer is heavier too. Both factors grow, so the deep layers cost by far the most. Drag to 4 m to see the whole work.';
      case 'gateDown':
        return `Go down, and the pressure grows, but the strips get shorter. ${s <= REACH / 2 ? 'Near the surface even a wide strip adds little, because the pressure there is small.' : 'Below 2 m the lost width wins, and the curve comes back.'} The pressure is the same along a strip, because the strip is level.`;
      default:
        return 'Go down, and the pressure grows and the strips get wider too. Both factors grow, so the deep strips carry most of the force. Drag to 4 m to see the whole force.';
    }
  }
  switch (job) {
    case 'coneDown':
      return 'The work is one sixth of the cylinder’s 554.2 kJ, not one third. The cone has a third of the water, and most of it is near the top. Its average lift is 1 m, and in the cylinder it is 2 m. A third of the weight and half of the lift give one sixth.';
    case 'coneUp':
      return 'The water is the same, but most of it is now near the bottom. The average lift is 3 m, and it was 1 m with the point down. So the work is three times as much.';
    case 'gateDown':
      return 'The widest strips are near the surface, where the pressure is small. The average depth is 1.33 m. The usual mistake is the pressure at the lowest point times the whole area, 39.2 × 6 = 235.2 kN, three times too much. Move the cut to “one piece” to see it.';
    default:
      return 'The area is the same, but the widest strips are now deep, where the pressure is large. The average depth is 2.67 m, and it was 1.33 m. So the force is twice as large.';
  }
}

export function PhysicalWorkForceViz() {
  const [view, setView] = useState(START);
  const [prompt, setPrompt] = useState('');
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  const { job, s, thickness } = view;
  const spring = job === 'spring';
  const gate = job.startsWith('gate');
  const group = JOBS[spring ? 0 : gate ? 2 : 1];
  const narrow = width < 480;
  const unit = spring ? 'J' : gate ? 'kN' : 'kJ';
  const num = (value: number) => short(value, spring ? 2 : 1);
  const change = (next: Partial<View>) => setView((prev) => ({ ...prev, ...next }));

  const pieces = cut(s, thickness);
  const exact = total(job, 0, s);
  const boxes = pieces.reduce((sum, p) => sum + asOne(job, p.from, p.to), 0);
  const rate = rateAt(job, s);
  const tops = pieces.map(({ from, to }) => asOne(job, from, to) / (to - from));

  // Moving the level draws the curve, and the comparison waits for the bottom.
  const drawn = spring ? REACH : s;
  const reference = s === REACH ? REFERENCE[job] : undefined;

  // Spring: distance goes across and the graph stands below. Water: depth goes down and the graph lies beside it.
  const start = spring ? (narrow ? 62 : 104) : 62;
  const scale = spring ? (width - start - (narrow ? 74 : 150)) / REACH : narrow ? Math.min(48, width * 0.135) : Math.min(86, width * 0.115);
  const along = (v: number) => start + v * scale;
  const most = spring ? SPRING_K * REACH : gate ? 122 : 285;
  const tankLeft = narrow ? 20 : 34;
  const middle = tankLeft + RADIUS * scale;
  const tankRight = tankLeft + 2 * RADIUS * scale;
  const zero = spring ? (narrow ? 320 : 370) : tankRight + (narrow ? (gate ? 54 : 42) : 92);
  const rateScale = spring ? (narrow ? 185 : 220) / most : (width - zero - 14) / most;
  const out = (v: number) => (spring ? zero - v * rateScale : zero + v * rateScale);
  const height = spring ? zero + 34 : along(REACH) + 40;
  /** A point of the graph, from distance and rate. */
  const at = (v: number, r: number) => (spring ? `${along(v).toFixed(2)} ${out(r).toFixed(2)}` : `${out(r).toFixed(2)} ${along(v).toFixed(2)}`);
  const curve = (which: Job, from: number, to: number) =>
    Array.from({ length: 33 }, (_, i) => from + ((to - from) * i) / 32).map((v) => at(v, rateAt(which, v))).join('L');
  const slab = (from: number, to: number, which = job) => {
    const [a, b] = [halfWidth(which, from) * scale, halfWidth(which, to) * scale];
    return `M${middle - a} ${along(from)}H${middle + a}L${middle + b} ${along(to)}H${middle - b}Z`;
  };

  const drag = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const place = spring ? ((event.clientX - rect.left) / rect.width) * width : ((event.clientY - rect.top) / rect.height) * height;
    change({ s: Math.round(clamp((place - start) / scale, 0, REACH) * 20) / 20 });
  };
  const endDrag = () => {
    dragging.current = false;
  };

  const now = along(s);
  const floor = 92;
  const block = narrow ? 17 : 22;
  const wall = narrow ? 8 : 14;
  const coilEnd = now - block;
  const arrow = SPRING_K * s * (narrow ? 1.9 : 4.6);
  const coil = Array.from({ length: 20 }, (_, i) => `${wall + 8 + ((coilEnd - wall - 16) * (i + 0.5)) / 20} ${floor - block + (i % 2 ? 11 : -11)}`).join('L');
  const ellipse = (depth: number) => ({ cx: middle, cy: along(depth), rx: halfWidth(job, depth) * scale, ry: halfWidth(job, depth) * scale * 0.13 });
  /** Pressure 9.8 · depth, as a level push. The longest one fills the space beside the gate. */
  const push = (v: number) => `M${tankRight + 5} ${along(v)}h${((zero - tankRight - 12) * v) / REACH}m-5 -4l5 4l-5 4`;
  const average = !spring && s === REACH ? exact / amount(job, 0, s) : null;
  const ticks = spring ? [6, 12, 18, 24] : gate ? [50, 100] : [100, 200];
  const integrand = spring ? '6x' : gate ? String.raw`9.8\,x\,w(x)` : String.raw`9.8\,A(x)\,x`;
  const per = narrow ? '/m' : ' per m';
  const cutName = thickness === REACH ? 'one piece' : `${short(thickness, 2)} m`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a job">
            {JOBS.map((item) => (
              <button
                key={item.name}
                type="button"
                className={`btn btn-sm ${item === group ? 'is-selected' : ''}`}
                aria-pressed={item === group}
                onClick={() => {
                  setView(item.view);
                  setPrompt('');
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
          {group.shapes.length > 0 && (
            <div className="preset-pills" role="group" aria-label={gate ? 'Turn the gate' : 'Choose a tank'}>
              {group.shapes.map(([shape, name]) => (
                <button
                  key={shape}
                  type="button"
                  className={`btn btn-sm ${job === shape ? 'is-selected' : ''}`}
                  aria-pressed={job === shape}
                  onClick={() => {
                    setView(shape === 'cylinder' ? TANK : { ...GATE, job: shape, s: shape === 'gateDown' ? GATE.s : 0 });
                    setPrompt('');
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: spring ? 'pan-y' : 'none', cursor: spring ? 'ew-resize' : 'ns-resize' }}
            fontSize={narrow ? 11 : 13}
            fontWeight={600}
            fontFamily="var(--font-sans)"
            role="img"
            aria-label={`${
              spring
                ? `A spring stretched ${short(s, 2)} m, above the graph of its pull 6x on the same distance axis.`
                : `${gate ? `Pressure arrows that grow with depth. A triangular gate under water, ${job === 'gateDown' ? 'point down' : 'point up'}` : `A tank: ${group.shapes.find(([shape]) => shape === job)?.[1]}`}, beside a graph on the same depths. Depth reached: ${short(s, 2)} m.`
            } The ${gate ? 'force' : 'work'} ${s < REACH ? 'so far ' : ''}is ${num(exact)} ${unit}. The dashed boxes add up to ${num(boxes)} ${unit}.${reference ? ` For comparison, ${reference.name}: ${num(total(reference.job, 0, REACH))} ${unit}.` : ''}`}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              dragging.current = true;
              drag(event);
            }}
            onPointerMove={drag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <rect width={width} height={height} fill="transparent" />
            <g pointerEvents="none" fill="none">
              {/* One distance axis runs through the object and the graph. */}
              <g stroke="var(--math-grid-major)">
                {METERS.map((v) => <path key={v} d={spring ? `M${along(v)} ${floor}V${zero}` : `M${tankLeft} ${along(v)}H${width}`} />)}
                {ticks.map((r) => <path key={r} d={spring ? `M${along(0)} ${out(r)}H${along(REACH)}` : `M${out(r)} ${along(0)}V${along(REACH)}`} />)}
              </g>
              <path d={spring ? `M${along(0)} ${out(most)}V${zero}H${along(REACH)}` : `M${out(most)} ${along(0)}H${zero}V${along(REACH)}`} stroke="var(--math-axis)" strokeWidth={1.4} />
              <g fill={LABEL} textAnchor="middle">
                {METERS.map((v) => <text key={v} x={spring ? along(v) : tankLeft - 11} y={spring ? zero + 17 : along(v) + 4}>{v}</text>)}
                {ticks.map((r) => <text key={r} x={spring ? along(0) - 14 : out(r)} y={spring ? out(r) + 4 : along(0) - 7}>{r}</text>)}
                <text x={spring ? along(REACH) + 14 : zero} y={spring ? zero + 17 : along(0) - 7} textAnchor={spring ? 'start' : 'middle'}>{spring ? 'x (m)' : '0'}</text>
                <text x={spring ? along(0) - 8 : width - 8} y={spring ? out(most) - 14 : along(REACH) + 32} textAnchor="end" fill={RATE}>
                  {spring ? 'pull (N)' : gate ? 'kN per meter of height' : 'kJ per meter of water'}
                </text>
              </g>

              {spring ? (
                <>
                  <path d={`M${wall} ${floor}H${along(REACH) + block + 8}`} stroke="var(--math-axis)" strokeWidth={1.4} />
                  <path d={`M${wall} ${floor}V${floor - 60}`} stroke="var(--math-axis)" strokeWidth={6} />
                  <path d={`M${wall} ${floor - block}h8L${coil}L${coilEnd - 8} ${floor - block}h8`} stroke={BODY} strokeWidth={2.4} strokeLinejoin="round" />
                  {pieces.map(({ from, to }, k) => <path key={k} d={`M${along(from)} ${floor + 9}H${along(to)}`} stroke={DISTANCE} strokeWidth={6} opacity={k % 2 ? 1 : 0.55} />)}
                </>
              ) : (
                <>
                  {/* The water is darker where its pressure is larger. */}
                  {gate && (
                    <>
                      <linearGradient id="gate-water" gradientUnits="userSpaceOnUse" x1={0} y1={along(0)} x2={0} y2={along(REACH)}>
                        <stop offset="0" stopColor={BODY} stopOpacity={0.02} />
                        <stop offset="1" stopColor={BODY} stopOpacity={0.5} />
                      </linearGradient>
                      <path d={`M${tankLeft - 2} ${along(0)}H${tankRight + 2}V${along(REACH) + 6}H${tankLeft - 2}Z`} fill="url(#gate-water)" />
                      <path d={slab(0, s)} fill="var(--math-canvas-bg)" />
                      <path d={cut(REACH, 0.5).map(({ to }) => push(to)).join('')} stroke={BODY} strokeWidth={1.6} opacity={0.55} />
                    </>
                  )}
                  {gate && <path d={`M${tankLeft - 2} ${along(0)}H${tankRight + 2}`} stroke={BODY} strokeWidth={2} />}
                  {!gate && s < REACH && <path d={slab(s, REACH)} fill={BODY} opacity={0.3} />}
                  {pieces.map(({ from, to }, k) => <path key={k} d={slab(from, to)} fill={TOTAL} opacity={shade(k)} />)}
                  {reference && <path d={slab(0, REACH, reference.job)} stroke="var(--text-muted)" strokeWidth={1.4} />}
                  <path d={slab(0, REACH)} stroke={BODY} strokeWidth={2.4} strokeLinejoin="round" />
                  {!gate && <ellipse {...ellipse(0)} stroke={BODY} strokeWidth={1.6} />}
                  {!gate && s < REACH && s > 0 && <ellipse {...ellipse(s)} fill={BODY} fillOpacity={0.35} stroke={BODY} />}
                </>
              )}

              {/* Each piece of the object has one piece of the area, in the same shade. */}
              {pieces.map(({ from, to }, k) => <path key={k} d={`M${at(from, 0)}L${curve(job, from, to)}L${at(to, 0)}Z`} fill={TOTAL} opacity={shade(k)} />)}
              {s > 0 && <path d={`M${at(0, 0)}${pieces.map(({ from, to }, k) => `L${at(from, tops[k])}L${at(to, tops[k])}`).join('')}L${at(s, 0)}`} stroke={GUESS} strokeWidth={1.7} strokeDasharray="5 4" />}
              {reference && <path d={`M${curve(reference.job, 0, REACH)}`} stroke="var(--text-muted)" strokeWidth={1.4} />}
              <path d={`M${curve(job, 0, drawn)}`} stroke={RATE} strokeWidth={2.6} />

              {/* The current place, carried from the object to the graph. */}
              <path d={spring ? `M${now} ${floor}V${zero}` : `M${middle} ${now}H${out(rate)}`} stroke={NOW} strokeWidth={1.6} />
              {!spring && !gate && s > 0 && (
                <path d={`M${tankRight + (zero - tankRight) / 2} ${now}V${along(0) + 1}m-5 8l5 -8l5 8`} stroke={DISTANCE} strokeWidth={3} strokeLinejoin="round" />
              )}
              {gate && s > 0 && <path d={push(s)} stroke={BODY} strokeWidth={3} />}
              {average !== null && (
                <path d={`M${middle - halfWidth(job, average) * scale} ${along(average)}h${2 * halfWidth(job, average) * scale}`} stroke={DISTANCE} strokeWidth={3} />
              )}
              {spring ? (
                <>
                  {s > 0 && <path d={`M${now + block} ${floor - block}h${arrow}m-7 -5l7 5l-7 5`} stroke={RATE} strokeWidth={3} strokeLinejoin="round" />}
                  <rect x={now - block} y={floor - 2 * block} width={2 * block} height={2 * block} rx={4} fill={NOW} stroke="var(--math-handle-ring)" strokeWidth={2} />
                </>
              ) : (
                <circle cx={middle} cy={now} r={8} fill={NOW} stroke="var(--math-handle-ring)" strokeWidth={2} />
              )}
              <circle cx={spring ? now : out(rate)} cy={spring ? out(rate) : now} r={6} fill={NOW} stroke="var(--math-handle-ring)" strokeWidth={2} />

              <g style={HALO}>
                {pieces.map(({ from, to }, k) => {
                  if ((to - from) * scale < (spring ? 30 : 17)) return null;
                  const mid = (from + to) / 2;
                  const low = from + (to - from) * 0.8;
                  const place = !spring && (to - from) * scale > 44 && rateAt(job, low) > rateAt(job, mid) ? low : mid;
                  // A number that does not fit in a short bar stands after it.
                  const fits = rateAt(job, place) * rateScale > 48;
                  const end = out(Math.max(tops[k], rateAt(job, from), rateAt(job, to)));
                  return (
                    <text key={k} x={spring ? along(mid) : fits ? zero + 7 : end + 6} y={spring ? zero - 8 : along(place) + 4} textAnchor={spring ? 'middle' : 'start'} fill={TOTAL}>
                      {num(total(job, from, to))}
                    </text>
                  );
                })}
                {spring && s > 0 && <text x={now + block + 4} y={floor - 2 * block - 7} fill={RATE}>pull {num(rate)} N</text>}
                {!spring && !gate && s * scale > 26 && (
                  <text x={tankRight + (zero - tankRight) / 2} y={along(s / 2) + 4} textAnchor="middle" fill={DISTANCE}>
                    {narrow ? '' : average !== null ? 'longest ' : 'lift '}{short(s, 2)} m
                  </text>
                )}
                {average !== null && <text x={middle} y={along(average) - 7} textAnchor="middle" fill={DISTANCE}>average {short(average, 2)} m</text>}
                <text x={spring ? width - (narrow ? 135 : 170) : width - 8} y={spring ? 18 : along(0) - 42} textAnchor="end" fill={TOTAL}>
                  {gate ? 'force' : 'work'} = {num(exact)} {unit}
                </text>
                {s > 0 && (
                  <text x={width - 8} y={spring ? 18 : along(0) - 26} textAnchor="end" fill={LABEL}>
                    dashed boxes = {num(boxes)} {unit}
                  </text>
                )}
                {gate && <text x={(tankRight + zero) / 2 - 4} y={along(0) - 7} textAnchor="middle" fill={BODY}>pressure</text>}
                {gate && (s > 0 ? [s] : METERS.slice(1)).map((v) => (
                  <text key={v} x={(tankRight + zero) / 2} y={along(v) - 7} textAnchor="middle" fill={BODY}>{short(WATER * v)} kPa</text>
                ))}
                {/* The two factors of the bar at the level. The graph below the level is still empty. */}
                {!spring && s > 0 && s < REACH && (
                  <text x={narrow ? width - 6 : zero + 8} y={now + 19} textAnchor={narrow ? 'end' : 'start'} fill={BODY}>
                    {gate ? `${short(WATER * s)} kPa × ` : `${short(sizeAt(job, s))} kN${per} × `}
                    <tspan fill={gate ? BODY : DISTANCE}>{short(gate ? 2 * halfWidth(job, s) : s, 2)} m</tspan>
                    <tspan fill={RATE}> = {short(rate)} {unit}{per}</tspan>
                  </text>
                )}
                {reference && (
                  <text y={along(reference.depth)} textAnchor={reference.before ? 'end' : 'start'} fill="var(--text-muted)">
                    {[reference.name, `${num(total(reference.job, 0, REACH))} ${unit}`].map((line, i) => (
                      <tspan key={line} x={out(rateAt(reference.job, reference.depth)) + (reference.before ? -9 : 20)} dy={i * 15}>{line}</tspan>
                    ))}
                  </text>
                )}
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span>{spring ? 'Drag the block or the point below it.' : 'Drag the level down or up.'}</span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: TOTAL, opacity: 0.55, height: 10 }} />
            {spring ? 'work done' : gate ? 'force on the part above the level' : 'water lifted, and its work'}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ borderTop: `2px dashed ${GUESS}`, height: 0, borderRadius: 0 }} />
            {spring ? 'each piece at its last pull' : gate ? 'each strip at its greatest pressure' : 'each layer at its longest lift'}
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>{spring ? 'Stretch x' : 'Depth reached'}</span>
              <span className="mono-val">{short(s, 2)} m</span>
            </div>
            <input className="range-slider" type="range" min={0} max={REACH} step={0.05} value={s} aria-valuetext={`${short(s, 2)} meters`} onChange={(event) => change({ s: Number(event.target.value) })} />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Cut into pieces of</span>
              <span className="mono-val">{cutName}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={CUTS.length - 1}
              value={CUTS.indexOf(thickness)}
              aria-valuetext={cutName}
              onChange={(event) => change({ thickness: CUTS[Number(event.target.value)] })}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Cut Until Nothing Changes Inside a Piece</h2>
        </div>

        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          {spring
            ? 'Work is force times distance when the force is constant. Here the pull changes during the trip, so cut the trip.'
            : gate
              ? 'Force is pressure times area when the pressure is constant. Here the pressure changes with depth, so cut the gate into level strips.'
              : 'Work is weight times lift when everything rises the same distance. Here each layer has its own lift, so cut the water.'}
        </p>

        <div className="math-readout-box">
          <MathTex tex={String.raw`\int_0^{${short(s, 2)}}\! ${integrand}\,dx = ${num(exact)}\text{ ${unit}}`} />
          {!spring && <span style={{ fontSize: '0.85rem' }}>x is the depth, and {gate ? 'w(x) is the width of the strip' : 'A(x) is the area of the layer'} there.</span>}
          {average !== null && (
            <span style={{ fontSize: '0.85rem' }}>
              {gate
                ? `${short((GATE_WIDTH * REACH) / 2)} m² × 9.8 × average depth ${short(average, 2)} m`
                : `${short(amount(job, 0, s))} kN of water × average lift ${short(average, 2)} m`}
            </span>
          )}
        </div>

        <div className="insight-callout">{explain(view)}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then check
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item.title ? 'is-active' : ''}`}
                onClick={() => {
                  setView(item.view);
                  setPrompt(item.title);
                }}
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

export default PhysicalWorkForceViz;
