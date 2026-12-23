import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildTicks, chooseGridStep, clamp, formatNum, formatTick } from '../shared/plot';
import { SHAPES, balancePoint, momentRate, rateRange, seat, sides, type ShapeId, type View } from './math';

const PLATE = 'var(--math-curve)';
const AREA = 'var(--math-area)';
const ARM = 'var(--math-secant)';
const RATE = 'var(--math-tangent)';
const FULCRUM = 'var(--math-parameter)';
const AXIS = 'var(--math-axis)';
const TEXT = { fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 600 };
const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4 } as const;

const TOP = 56;
const TAU = 2 * Math.PI;
/** Height of a circle seen from the side, as a share of its width. */
const SQUASH = 0.25;

const VIEWS: Array<[View, string]> = [
  ['x', 'Balance the width'],
  ['y', 'Balance the height'],
  ['spin', 'Spin it'],
];

interface Prompt {
  title: string;
  description: string;
  shape: ShapeId;
  view: View;
  p: number;
  released?: boolean;
}

const PROMPTS: Prompt[] = [
  {
    title: '1. Where does it balance?',
    description: 'The fulcrum is under the middle of the triangle. Put it where you think the plate stays level, then let go.',
    shape: 'triangle',
    view: 'x',
    p: 2,
  },
  {
    title: '2. Same weight on both sides',
    description: 'Now each side weighs 2.40. Will the plate stay level, fall left or fall right? Decide, then let go.',
    shape: 'triangle',
    view: 'x',
    p: 1.17,
  },
  {
    title: '3. Use the moment up',
    description: 'From the left edge, every arm is x. The plate weighs 4.80 and turns right with moment 6.40. How far must the fulcrum move to use the moment up? Decide, then move it.',
    shape: 'triangle',
    view: 'x',
    p: 0,
    released: true,
  },
  {
    title: '4. How high is the balance point?',
    description: 'The plate is turned over, so its height lies along the beam. The fulcrum is at half of the height. Move it or trust it, then let go.',
    shape: 'triangle',
    view: 'y',
    p: 1.2,
  },
  {
    title: '5. Under the peak?',
    description: 'The fulcrum is under the highest point of the lobe, at 1.67. Is that where it balances?',
    shape: 'lobe',
    view: 'x',
    p: 1.67,
  },
  {
    title: '6. One trip for the whole plate',
    description: 'Spin the triangle into a cone. Each strip makes its own trip. If all strips made the same trip, how far out should it be to give the same volume?',
    shape: 'triangle',
    view: 'spin',
    p: 2,
  },
];

const num = (value: number, digits = 2) => formatNum(value, digits).replace('-', '−');

export function MomentsCenterOfMassViz() {
  const uid = useId().replace(/:/g, '');
  const [id, setId] = useState<ShapeId>('triangle');
  const [view, setView] = useState<View>('x');
  const [p, setP] = useState(2);
  const [released, setReleased] = useState(false);
  const [picked, setPicked] = useState(2);
  const [spin, setSpin] = useState(360);
  /** 0 is the upright plate, 1 is the plate turned over. */
  const [turn, setTurn] = useState(0);
  /** Balance points the student has found, such as "triangle-x". Others stay hidden. */
  const [found, setFound] = useState<string[]>([]);
  const [prompt, setPrompt] = useState<Prompt | null>(PROMPTS[0]);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef<'fulcrum' | 'strip' | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svgRef.current!);
    return () => observer.disconnect();
  }, []);

  const turnTo = view === 'y' ? 1 : 0;
  useEffect(() => {
    let value = turn;
    let before = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const step = clamp((now - before) / 700, 0, 0.1);
      before = now;
      value = turnTo > value ? Math.min(turnTo, value + step) : Math.max(turnTo, value - step);
      setTurn(value);
      if (value !== turnTo) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
    // turn is only the starting value.
  }, [turnTo]);

  const shape = SHAPES[id];
  const { a, b, f } = shape;
  const axis = view === 'y' ? 'y' : 'x';
  const spinning = view === 'spin';
  const settled = turn === turnTo;
  const rail = shape.rail[axis];
  const xBar = balancePoint(shape, 'x');
  const yBar = balancePoint(shape, 'y');
  const target = axis === 'y' ? yBar : xBar;
  const middle = axis === 'y' ? shape.top / 2 : (a + b) / 2;
  const level = Math.abs(p - target) < 1e-9;
  const knowsX = found.includes(`${id}-x`);
  const knowsY = found.includes(`${id}-y`);

  const s = sides(shape, view, p);
  const weight = s.leftWeight + s.rightWeight;
  const net = s.rightMoment - s.leftMoment;
  /** The moment about 0. Moving the fulcrum to p takes p from every arm, so it takes p × weight from this. */
  const whole = weight * target;

  const learn = () => setFound((old) => (old.includes(`${id}-${axis}`) ? old : [...old, `${id}-${axis}`]));

  const open = (nextId: ShapeId, nextView: View, by: Prompt | null = null) => {
    const key = `${nextId}-${nextView === 'y' ? 'y' : 'x'}`;
    const next = SHAPES[nextId];
    const known = !by && found.includes(key);
    setId(nextId);
    setView(nextView);
    setPrompt(by);
    setReleased(known || !!by?.released);
    setPicked(2);
    setSpin(360);
    if (by) setFound((old) => old.filter((item) => item !== key));
    setP(by ? by.p : known ? balancePoint(next, nextView) : nextView === 'y' ? next.top / 2 : (next.a + next.b) / 2);
  };

  /** While the plate is held, only a value that already reads as the answer snaps, so the snap gives no hint. */
  const moveFulcrum = (value: number, reach = 0.006) => {
    const next = clamp(value, rail[0], rail[1]);
    if (Math.abs(next - target) >= (released ? reach : 0.006)) return setP(next);
    setP(target);
    if (released) learn();
  };
  const letGo = () => {
    setReleased(true);
    if (Math.abs(p - target) < 0.04) {
      setP(target);
      learn();
    }
  };

  // One scale for every length of the plate, in both positions.
  const phone = width < 480;
  const k = Math.min(118, (width - (phone ? 44 : 80)) / 4);
  const beamX = TOP + 2.4 * k;
  const graphTop = beamX + 58;
  const beamY = Math.max(TOP + 4 * k, graphTop + 110);
  const graphBottom = beamY + 48;
  const tallyTop = graphBottom + 34;
  const tallyBottom = tallyTop + (view === 'x' ? 44 : 17);
  const height = tallyBottom + (spinning ? 8 : 50);

  const samples = Array.from({ length: 121 }, (_, i) => a + ((b - a) * i) / 120);
  // Spin view: the axis is in the middle, and the plate's own place is above the graph.
  const back = Math.max(...samples.map((x) => f(x) + SQUASH * x));
  const ks = Math.min((width - 24) / (2 * b), beamX / (back + SQUASH * b));
  const spinBase = beamX + 34 - SQUASH * b * ks;

  const originX = width / 2 - (k * (b - a)) / 2;
  const standX = phone ? 22 : 40;
  const sideLeft = standX + shape.top * k + (phone ? 30 : 60);
  const beam = beamX + (beamY - beamX) * turn;
  const flip = Math.cos(Math.PI * turn);
  const left = originX + (standX - originX) * turn;
  /** The plate turns over about its diagonal, which swaps width and height. */
  const at = (x: number, y: number): [number, number] => {
    const u = x - a;
    return [left + (k * (u + y + flip * (u - y))) / 2, beam - (k * (u + y - flip * (u - y))) / 2];
  };
  const angleAt = (degrees: number) => (x: number, y: number): [number, number] => {
    const t = (degrees * Math.PI) / 180;
    return [width / 2 + x * Math.cos(t) * ks, spinBase - y * ks + x * Math.sin(t) * SQUASH * ks];
  };
  const place = spinning ? angleAt(spin) : at;

  const gx = (x: number) => (spinning ? width / 2 + x * ks : originX + (x - a) * k);
  const standTop = beamY - (b - a) * k;
  const levelY = (x: number) => beamY - (x - a) * k;
  const fulcrumX = spinning ? gx(p) : axis === 'y' ? standX + p * k : gx(p);
  const own = (x: number) => TAU * x * f(x);
  const shared = (x: number) => TAU * p * f(x);
  const [low, high] = spinning
    ? [0, 1.08 * Math.max(...samples.map(own), TAU * rail[1] * shape.top)]
    : rateRange(shape, axis);
  const rate = (x: number) => (spinning ? own(x) : momentRate(shape, view, p, x));
  /** A value on the second graph: a height in most views, a length to the side when the plate stands. */
  const gv = (value: number) =>
    axis === 'y'
      ? sideLeft + ((value - low) / (high - low)) * (width - 10 - sideLeft)
      : graphBottom - ((value - low) / (high - low)) * (graphBottom - graphTop);
  const point = (x: number, value: number): [number, number] =>
    axis === 'y' ? [gv(value), levelY(x)] : [gx(x), gv(value)];

  const line = (points: Array<[number, number]>) => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  const range = (from: number, to: number, n = 16) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  /** Points crowd near both ends, where the half disk is steep. */
  const bunched = (from: number, to: number, n: number) => range(0, Math.PI, n).map((t) => from + ((to - from) * (1 - Math.cos(t))) / 2);
  const slice = (map: (x: number, y: number) => [number, number], from: number, to: number, value = f, n = 16) =>
    `M${line([map(from, 0), ...bunched(from, to, n).map((x) => map(x, value(x))), map(to, 0)])}Z`;

  const dx = (b - a) / shape.strips;
  const strips = range(a, b, shape.strips).slice(0, -1).map((from) => ({ from, to: from + dx }));
  const strip = strips[picked];
  const mid = strip.from + dx / 2;
  const arm = seat(shape, view, mid) - p;
  /** The marked strip is drawn last, so its outline stays on top. */
  const ordered = [...strips.filter((item) => item !== strip), strip];
  const shown = released ? ordered : [strip];

  // Small enough that a strip stays close to its bar. The standing plate is taller, so it leans less.
  const maxTilt = axis === 'y' ? 3.5 : 4;
  const tilt = released && !spinning ? clamp(net * 2.5, -maxTilt, maxTilt) : 0;
  const scale = (width / 2 - (phone ? 100 : 130)) / Math.max(weight, ...rail.flatMap((end) => {
    const extreme = sides(shape, view, end);
    return [extreme.leftMoment, extreme.rightMoment];
  }));

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!settled) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (event.type === 'pointerdown') {
      const band = axis === 'y' ? y > beamY - 8 && x < sideLeft - 10 : y > beamX - 8 && y < graphTop;
      dragging.current = band && (!spinning || x > width / 2 - 14) ? 'fulcrum' : y < graphBottom ? 'strip' : null;
      if (!dragging.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (dragging.current === 'fulcrum')
      moveFulcrum(axis === 'y' ? (x - standX) / k : spinning ? (x - width / 2) / ks : a + (x - originX) / k, 0.025);
    if (dragging.current === 'strip') {
      const value = axis === 'y' ? a + (beamY - y) / k : spinning ? Math.abs(x - width / 2) / ks : a + (x - originX) / k;
      setPicked(clamp(Math.floor((value - a) / dx), 0, shape.strips - 1));
    }
  };
  const endDrag = () => {
    dragging.current = null;
  };

  const side = net < 0 ? 'left' : 'right';
  const atMiddle = Math.abs(p - middle) < 0.006;
  const evenWeight = view === 'x' && Math.abs(s.leftWeight - s.rightWeight) < 0.06;
  const crossing = `The two balance lines cross at (${num(xBar)}, ${num(yBar)}). Every line through this point balances, so the plate stays level on this one point.`;
  const volume = TAU * p * weight;
  const message = spinning
    ? !released
      ? 'The strip at x travels a circle of length 2πx and leaves a thin shell. Now choose one circle for every strip. Then compare the volumes.'
      : level
        ? `One trip at ${num(p)} gives the right total. The strips inside it get too much, the strips outside get too little, and the two amounts are equal. These are the moments that balanced the plate, times 2π. Volume = trip × area = 2π · ${num(p)} · ${num(weight)} ≈ ${num(volume, 1)}.`
        : `One trip at ${num(p)} gives ${num(volume, 1)}, which is ${num(TAU * Math.abs(net), 1)} too ${net < 0 ? 'much' : 'little'}. Move the trip until the extra and the missing parts are equal.`
    : !released
      ? axis === 'y'
        ? 'The plate is held. Its strips now lie along the beam. Each one balances at its own middle, the dot at f(x)/2, so the strip’s whole weight acts at its dot and its arm ends there.'
        : 'The plate is held. One strip is marked: its arm times its height is the height of its bar below. Move the fulcrum to your choice, then let go.'
      : level
        ? axis === 'y'
          ? `Level at height ${num(p)}, below half of the height, ${num(middle)}, because more of the plate is low. From y = 0, a strip of length f has the arm f/2, so its moment is f/2 · f. That is the ½f² in the formula.${knowsX ? ` ${crossing}` : ''}`
          : evenWeight
            ? 'Level at 0. Each strip has a mirror strip with the same weight and an equal arm. Here the middle is right, because the plate is symmetric.'
            : `Level at ${num(p)}, and the sides do not weigh the same: ${num(s.leftWeight)} and ${num(s.rightWeight)}. The lighter side has longer arms${id === 'lobe' ? ', because the tail on the left is longer' : ''}. From x = 0, one lump of weight ${num(weight)} at ${num(p)} has the same moment as the whole plate, ${num(whole)}.${knowsY ? ` ${crossing}` : ''}`
        : p === 0
          ? `From ${axis} = 0, every arm is ${axis === 'y' ? 'f(x)/2' : 'x'}, so the moment is the integral in the formula: ${num(whole)}. Move the fulcrum by 1 and every arm changes by 1, so the moment drops by the whole weight, ${num(weight)}. Where is nothing left?`
          : evenWeight
            ? `The two sides weigh about the same, but the plate falls to the ${side}. The strips on that side have longer arms, so they turn the plate more.`
            : `${atMiddle ? `This is the middle of the ${axis === 'y' ? 'height' : 'width'}. ` : ''}${s.rightWeight < 0.005 ? 'Every dot is left of the fulcrum. ' : ''}The moments are ${num(s.leftMoment)} on the left and ${num(s.rightMoment)} on the right, so the plate falls to the ${side}. Move the fulcrum until they are equal.`;

  // A strip along the beam lies on both sides of the line, so only the width view can split the weight.
  const tallies: Array<[string, number, number]> = [
    ...(view === 'x' ? [['weight', s.leftWeight, s.rightWeight] as [string, number, number]] : []),
    spinning ? ['volume', TAU * s.leftMoment, TAU * s.rightMoment] : ['moment', s.leftMoment, s.rightMoment],
  ];
  const usedUp = p * weight * scale;
  const usedFrom = 8 - Math.min(0, rail[0] * weight * scale);
  /** The y line, only as far as the plate reaches. */
  const wide = samples.filter((x) => f(x) >= yBar);

  const ticks = buildTicks(Math.ceil(a), b, 1);
  const rateStep = chooseGridStep((high - low) * (axis === 'y' ? 2 : 1.6));
  const rateTicks = buildTicks(low, high, rateStep);
  const rateLabel = (n: number) => formatTick(n, rateStep).replace('-', '−');
  const tickRow = graphTop - 9;
  const ring = (r: number) => <ellipse cx={width / 2} cy={spinBase} rx={r * ks} ry={r * ks * SQUASH} />;
  const pivot = `${fulcrumX}px ${beam}px`;
  const sentence = `${spinning ? 'Shared trip' : 'Fulcrum'} at ${num(p)}. ${!released ? 'Not compared yet.' : level ? 'Balanced.' : spinning ? 'Volumes differ.' : `Falls to the ${side}.`}`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Shape">
            {(Object.keys(SHAPES) as ShapeId[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${id === key ? 'is-selected' : ''}`}
                aria-pressed={id === key}
                onClick={() => open(key, key === 'halfDisk' && spinning ? 'x' : view)}
              >
                {SHAPES[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={released ? () => setReleased(false) : letGo}>
            {released ? (spinning ? 'Hide' : 'Hold') : spinning ? 'Compare' : 'Let go'}
          </button>
        </div>
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="What to do with the plate">
            {VIEWS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${view === key ? 'is-selected' : ''}`}
                aria-pressed={view === key}
                // The y-axis cuts through the half disk, so its two halves would cover the same solid.
                disabled={key === 'spin' && id === 'halfDisk'}
                style={{ opacity: key === 'spin' && id === 'halfDisk' ? 0.5 : 1 }}
                onClick={() => open(id, key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: 'auto', height, touchAction: 'pan-y', cursor: axis === 'y' ? 'default' : 'ew-resize' }}
            role="img"
            aria-label={`${shape.label} cut into strips, with the ${spinning ? 'shell volume' : 'moment'} of each strip on a second graph. ${sentence}`}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <pattern id={`${uid}-minus`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={3} height={6} fill={AREA} />
              </pattern>
              <clipPath id={`${uid}-low`}>
                {axis === 'y' ? <rect width={gv(0)} height={height} /> : <rect y={gv(0)} width={width} height={height} />}
              </clipPath>
              <clipPath id={`${uid}-high`}>
                {axis === 'y' ? <rect x={gv(0)} width={width} height={height} /> : <rect width={width} height={gv(0)} />}
              </clipPath>
              <clipPath id={`${uid}-graph`}>
                <rect y={graphTop - 2} width={width} height={graphBottom - graphTop + 2} />
              </clipPath>
            </defs>
            {/* A vertical drag picks a strip of the standing plate, so the page must not scroll there. */}
            {axis === 'y' && <rect width={width} y={TOP} height={beamY - TOP} fill="transparent" style={{ touchAction: 'none', cursor: 'ns-resize' }} />}

            <g pointerEvents="none" fill="none">
              {settled && (
                <g stroke="var(--math-grid-major)">
                  {ticks.map((n) => (
                    <path key={n} d={axis === 'y' ? `M${standX} ${levelY(n)}H${width - 10}` : `M${gx(n)} ${spinning ? graphTop : TOP}V${graphBottom}`} />
                  ))}
                  {rateTicks.map((n) => (
                    <path key={`r${n}`} d={axis === 'y' ? `M${gv(n)} ${standTop}V${beamY}` : `M${spinning ? width / 2 : 24} ${gv(n)}H${width - 10}`} />
                  ))}
                </g>
              )}

              {spinning && (
                <g>
                  {/* Copies of the plate along its way build the solid. */}
                  {range(0, spin, spin / 5).map((degrees) => (
                    <path key={degrees} d={slice(angleAt(degrees), a, b, f, 24)} fill={PLATE} fillOpacity={0.022} stroke={PLATE} strokeOpacity={0.07} />
                  ))}
                  <path d={`M${line(range(0, spin, 72).map((degrees) => angleAt(degrees)(b, 0)))}`} stroke={PLATE} strokeWidth={1.6} strokeOpacity={0.7} />
                  <path d={`M${width / 2} ${TOP - 26}V${spinBase}`} stroke={AXIS} strokeWidth={1.5} strokeDasharray="6 4" />
                  <g stroke={ARM} strokeWidth={2.4}>{ring(mid)}</g>
                  <g stroke={FULCRUM} strokeWidth={2.4} strokeDasharray={level && released ? undefined : '7 5'}>{ring(p)}</g>
                </g>
              )}

              {/* The plate, its strips, the beam and the lines already found all tip together. */}
              <g style={{ transform: `rotate(${tilt}deg)`, transformOrigin: pivot, transition: 'transform 350ms ease-out' }}>
                {ordered.map((item) => (
                  <path
                    key={item.from}
                    d={slice(place, item.from, item.to)}
                    fill={AREA}
                    fillOpacity={0.35}
                    stroke={AREA}
                    strokeOpacity={item === strip ? 1 : 0.35}
                    strokeWidth={item === strip ? 2.4 : 1}
                  />
                ))}
                <path d={slice(place, a, b, f, 120)} stroke={PLATE} strokeWidth="var(--math-curve-width)" strokeLinejoin="round" />
                {!spinning && settled && (
                  <path
                    d={axis === 'y' ? `M${standX - 10} ${beam}h${shape.top * k + 20}` : `M${gx(a) - 12} ${beam}H${gx(b) + 12}`}
                    stroke={AXIS}
                    strokeWidth={7}
                    strokeLinecap="round"
                  />
                )}
                {axis === 'y' && settled && strips.map((item) => {
                  const x = item.from + dx / 2;
                  const [cx, cy] = at(x, f(x) / 2);
                  return <circle key={x} cx={cx} cy={cy} r={x === mid ? 5 : 3} fill={AREA} stroke="var(--math-handle-ring)" strokeWidth={1} />;
                })}
                {!spinning && (
                  <g stroke={FULCRUM} strokeWidth={2} strokeDasharray="6 4">
                    {knowsX && <path d={`M${line([at(xBar, 0), at(xBar, f(xBar))])}`} />}
                    {knowsY && <path d={`M${line([at(wide[0], yBar), at(wide[wide.length - 1], yBar)])}`} strokeOpacity={0.8} />}
                  </g>
                )}
                {axis === 'y' && settled && <path d={`M${fulcrumX} ${standTop}V${beam}`} stroke={FULCRUM} strokeWidth={1.4} strokeOpacity={0.7} />}
                {!spinning && settled && (
                  <path
                    d={axis === 'y' ? `M${fulcrumX} ${levelY(mid)}h${arm * k}` : `M${fulcrumX} ${beam}H${gx(mid)}`}
                    stroke={ARM}
                    strokeWidth={5}
                  />
                )}
                {knowsX && (knowsY || spinning) && (
                  <circle cx={place(xBar, yBar)[0]} cy={place(xBar, yBar)[1]} r={6.5} fill={FULCRUM} stroke="var(--math-handle-ring)" strokeWidth={2} />
                )}
              </g>

              {settled && (
                <g>
                  {spinning ? (
                    <circle cx={fulcrumX} cy={graphTop - 31} r={7} fill={FULCRUM} stroke="var(--math-handle-ring)" strokeWidth={2} />
                  ) : (
                    <path d={`M${fulcrumX} ${beam + 3}l-17 29h34Z`} fill={FULCRUM} stroke="var(--math-handle-ring)" strokeWidth={2} strokeLinejoin="round" />
                  )}
                  {!released && !spinning && (
                    <g stroke={AXIS} strokeWidth={4}>
                      {(axis === 'y' ? [standX, standX + shape.top * k] : [gx(a), gx(b)]).map((x) => (
                        <path key={x} d={`M${x} ${beam + 3}v27M${x - 9} ${beam + 31}h18`} />
                      ))}
                    </g>
                  )}
                  {axis === 'x' && <path d={`M${fulcrumX} ${graphTop}V${graphBottom}`} stroke={FULCRUM} strokeWidth={1.4} strokeOpacity={0.7} />}

                  {/* One bar for each strip. */}
                  <path d={axis === 'y' ? `M${gv(0)} ${standTop}V${beamY}` : `M${spinning ? width / 2 : 24} ${gv(0)}H${width - 10}`} stroke={AXIS} strokeWidth={1.5} />
                  <g clipPath={axis === 'y' ? undefined : `url(#${uid}-graph)`}>
                    {(['low', 'high'] as const).map((half) => (
                      <g key={half} clipPath={`url(#${uid}-${half})`}>
                        {shown.map((item) => (
                          <path
                            key={item.from}
                            d={slice(point, item.from, item.to, rate)}
                            fill={half === 'low' ? `url(#${uid}-minus)` : AREA}
                            fillOpacity={half === 'low' ? 0.7 : 0.35}
                            stroke={AREA}
                            strokeOpacity={item === strip ? 1 : 0.4}
                            strokeWidth={item === strip ? 2.4 : 1}
                          />
                        ))}
                      </g>
                    ))}
                    {spinning && released && (
                      // Between the two curves: what the shared trip adds inside it and leaves out outside it.
                      [[a, p], [p, b]].map(([from, to], i) => (
                        <path
                          key={i}
                          d={`M${line(range(from, to, 60).map((x) => point(x, own(x))))}L${line(range(from, to, 60).reverse().map((x) => point(x, shared(x))))}Z`}
                          fill={i ? AREA : `url(#${uid}-minus)`}
                          fillOpacity={0.45}
                        />
                      ))
                    )}
                    {released && <path d={`M${line(bunched(a, b, 120).map((x) => point(x, rate(x))))}`} stroke={RATE} strokeWidth={2.4} />}
                    {spinning && <path d={`M${line(samples.map((x) => point(x, shared(x))))}`} stroke={FULCRUM} strokeWidth={2} strokeDasharray="7 5" />}
                  </g>
                  <circle cx={point(mid, rate(mid))[0]} cy={point(mid, rate(mid))[1]} r={4.5} fill={RATE} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
                </g>
              )}

              <g style={{ ...TEXT, ...HALO }} fill="var(--math-axis-label)">
                <text x={8} y={18}>
                  <tspan fill={ARM}>{spinning ? `trip 2π·${num(mid)}` : `arm ${num(arm)}`}</tspan>
                  {' × '}
                  <tspan fill={AREA}>{axis === 'y' ? 'length' : 'height'} {num(f(mid))}</tspan>
                  {' = '}
                  <tspan fill={RATE}>{num(rate(mid))}</tspan>
                </text>
                {settled && (
                  <g>
                    <g textAnchor="middle">
                      {ticks.map((n) =>
                        axis === 'y' ? (
                          <text key={n} x={sideLeft - (phone ? 10 : 22)} y={levelY(n) + 4}>{num(n, 0)}</text>
                        ) : (
                          Math.abs(gx(n) - fulcrumX) > 40 && <text key={n} x={gx(n)} y={tickRow}>{num(n, 0)}</text>
                        ),
                      )}
                      <text x={Math.max(fulcrumX, 34)} y={axis === 'y' ? beamY + 47 : tickRow} fill={FULCRUM}>{axis} = {num(p)}</text>
                      {rateTicks.map((n) =>
                        axis === 'y' ? (
                          <text key={`r${n}`} x={gv(n)} y={beamY + 16}>{rateLabel(n)}</text>
                        ) : (
                          <text key={`r${n}`} x={spinning ? width / 2 - 14 : 12} y={clamp(gv(n) + 4, graphTop + 10, graphBottom)}>{rateLabel(n)}</text>
                        ),
                      )}
                    </g>
                    {axis === 'y' ? (
                      <g>
                        <text x={width - 8} y={standTop - 14} textAnchor="end" fill={RATE}>arm × f(x)</text>
                        <text x={sideLeft - (phone ? 10 : 22)} y={standTop - 14} textAnchor="middle">x</text>
                      </g>
                    ) : spinning ? (
                      <g textAnchor="end">
                        <text x={width / 2 - 34} y={graphTop + 24} fill={RATE}>own trip</text>
                        <text x={width / 2 - 34} y={graphTop + 44} fill={FULCRUM}>same trip</text>
                      </g>
                    ) : (
                      <text x={width - 8} y={graphBottom - 6} textAnchor="end" fill={RATE}>arm × f(x)</text>
                    )}
                    {knowsX && knowsY && !spinning && (
                      <text x={place(xBar, yBar)[0] + 12} y={place(xBar, yBar)[1] - 10} fill={FULCRUM}>({num(xBar)}, {num(yBar)})</text>
                    )}
                  </g>
                )}
              </g>

              {/* The two sides, back to back. */}
              <g>
                {tallies.map(([name, l, r], i) => {
                  const y = tallyTop + i * 27;
                  const turning = name !== 'weight';
                  const hidden = turning && !released;
                  const unit = spinning ? scale / TAU : scale;
                  return (
                    <g key={name}>
                      {!hidden && (
                        <g stroke={AREA}>
                          <rect x={width / 2 - l * unit} y={y - 9} width={l * unit} height={18} fill={turning ? `url(#${uid}-minus)` : AREA} fillOpacity={turning ? 0.7 : 0.35} />
                          <rect x={width / 2} y={y - 9} width={r * unit} height={18} fill={AREA} fillOpacity={0.35} />
                        </g>
                      )}
                      <g style={{ ...TEXT, ...HALO }} fill={AREA} dominantBaseline="central">
                        <text x={8} y={y}>{name}</text>
                        <text x={width / 2 - (hidden ? 0 : l * unit) - 8} y={y} textAnchor="end">{hidden ? '?' : num(l, spinning ? 1 : 2)}</text>
                        <text x={width / 2 + (hidden ? 0 : r * unit) + 8} y={y}>{hidden ? '?' : num(r, spinning ? 1 : 2)}</text>
                      </g>
                    </g>
                  );
                })}
                <path d={`M${width / 2} ${tallyTop - 13}V${tallyBottom - 4}`} stroke={AXIS} strokeWidth={2} />
                <g style={{ ...TEXT, ...HALO }} fill="var(--math-axis-label)">
                  <text x={width / 2 - 8} y={tallyTop - 18} textAnchor="end">{spinning ? 'extra inside' : 'left'}</text>
                  <text x={width / 2 + 8} y={tallyTop - 18}>{spinning ? 'missing outside' : 'right'}</text>
                </g>
                {/* The moment about 0, and the part of it that moving the fulcrum has used up. */}
                {!spinning && (
                  <g>
                    <text x={8} y={tallyBottom + 15} style={{ ...TEXT, ...HALO }} fill={AREA}>
                      from {axis} = 0: {released ? `${num(whole)} − ` : '?'}
                      {released && <tspan fill={FULCRUM}>{p < 0 ? `(${num(p)})` : num(p)}</tspan>}
                      {released && ` × ${num(weight)} ${level ? '≈' : '='} ${num(net)}`}
                    </text>
                    {released && (
                      <g stroke={AREA}>
                        <rect x={usedFrom} y={tallyBottom + 23} width={whole * scale} height={18} fill={AREA} fillOpacity={0.35} />
                        <rect x={usedFrom + Math.min(0, usedUp)} y={tallyBottom + 23} width={Math.abs(usedUp)} height={18} fill={p < 0 ? AREA : `url(#${uid}-minus)`} fillOpacity={p < 0 ? 0.35 : 0.7} />
                        <path d={`M${usedFrom} ${tallyBottom + 20}v24`} stroke={AXIS} strokeWidth={2} />
                      </g>
                    )}
                  </g>
                )}
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: PLATE }} />
            <MathTex tex={shape.tex} />
          </span>
          <span>
            {spinning
              ? 'The dashed line gives every strip the same trip. Stripes: more than the strip’s own trip.'
              : `The plate is even, so area is weight. The marked strip has the marked bar. Stripes turn the plate left. The last bar is the moment from ${axis} = 0. Moving the fulcrum uses it up.`}{' '}
            Drag {spinning ? 'the round handle' : 'the fulcrum'}, or drag across the strips.
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>{spinning ? 'Same trip at' : 'Fulcrum'}</span>
              <span className="mono-val">{num(p)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={rail[0]}
              max={rail[1]}
              step={0.01}
              value={p}
              aria-valuetext={sentence}
              onChange={(e) => moveFulcrum(Number(e.target.value))}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Marked strip</span>
              <span className="mono-val">x = {num(mid)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={shape.strips - 1}
              step={1}
              value={picked}
              aria-valuetext={`x = ${num(mid)}, ${spinning ? 'volume' : 'moment'} rate ${num(rate(mid))}`}
              onChange={(e) => setPicked(Number(e.target.value))}
            />
          </label>
          {spinning && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Spin</span>
                <span className="mono-val">{spin}°</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={360}
                step={10}
                value={spin}
                aria-valuetext={`${spin} degrees`}
                onChange={(e) => setSpin(Number(e.target.value))}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">What Makes a Plate Balance?</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Across</span>
            <MathTex tex={String.raw`\bar{x} = \frac{1}{A}\int_a^b x\,f(x)\,dx = ${knowsX ? num(xBar) : '\\;?'}`} />
          </div>
          <div className="readout-row">
            <span>Up</span>
            <MathTex tex={String.raw`\bar{y} = \frac{1}{A}\int_a^b \tfrac12 f(x)^2\,dx = ${knowsY ? num(yBar) : '\\;?'}`} />
          </div>
          {!spinning && level && released && (
            <>
              <div className="readout-row">
                <span>Level</span>
                <MathTex tex={axis === 'y' ? String.raw`\int_a^b \left(\tfrac12 f(x)-\bar{y}\right)f(x)\,dx = 0` : String.raw`\int_a^b (x-\bar{x})\,f(x)\,dx = 0`} />
              </div>
              <div className="readout-row">
                <span>So</span>
                <MathTex tex={`${axis === 'y' ? String.raw`\int_a^b \tfrac12 f(x)^2\,dx = \bar{y}` : String.raw`\int_a^b x\,f(x)\,dx = \bar{x}`}\\cdot A = ${num(whole)}`} />
              </div>
            </>
          )}
          {spinning && (
            <div className="readout-row">
              <span>Volume</span>
              <MathTex tex={String.raw`\int_a^b 2\pi x\,f(x)\,dx = 2\pi\bar{x}\cdot A`} />
            </div>
          )}
        </div>

        <div className="insight-callout" aria-live="polite">{message}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Predict, then let go
          </h3>
          <div className="prompt-list">
            {PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                className={`prompt-card ${prompt === item ? 'is-active' : ''}`}
                onClick={() => open(item.shape, item.view, item)}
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

export default MomentsCenterOfMassViz;
