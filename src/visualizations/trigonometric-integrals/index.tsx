import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, formatNum } from '../shared/plot';
import { formatAngle, snapAngle } from '../unit-circle-trig/math';
import { DX, INTEGRANDS, STRIPS, carryStrip, flaps, mix, stripAt, type IntegrandId } from './math';

const CURVE = 'var(--math-curve)';
const WIDTH = 'var(--math-secant)';
const AREA = 'var(--math-area)';
const ANGLE = 'var(--math-parameter)';
const AXIS = 'var(--math-axis)';
const CANVAS = 'var(--math-canvas-bg)';
const HALO = { paintOrder: 'stroke', stroke: CANVAS, strokeWidth: 4, strokeLinejoin: 'round' } as const;
const RING = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };
const PLAIN_TYPE = { fontVariantLigatures: 'none' } as const;

// The graph starts at the point (1, 0) of the circle, with the same unit, so x has the same length on the rim and on the axis.

interface View {
  id: IntegrandId;
  move: 'circle' | 'spend';
  x: number;
  /** The largest x reached. The path of Q and the wave are drawn this far. The product starts at 0: guess before you see it. */
  seen: number;
  /** How far the crests have turned, or the strips have been carried, from 0 to 1. */
  t: number;
  guess: number | null;
}

const START: View = { id: 'sin2', move: 'circle', x: Math.PI / 6, seen: Math.PI / 6, t: 0, guess: null };

const PROMPTS: Array<{ title: string; description: string; view: Partial<View> }> = [
  {
    title: '1. What path does Q take?',
    description: 'The dashed line from the top meets the spoke at a right angle, at Q. P makes half a turn. How far around does Q go? Guess, then turn P.',
    view: {},
  },
  {
    title: '2. How high is sin²x on average?',
    description: 'Put the ? line at the level that you expect. Then turn the crests into the troughs.',
    view: { seen: Math.PI },
  },
  {
    title: '3. Multiply the two waves',
    description: 'You found the average of sin²x and of cos²x. What is the average of their product? Put the ? line there. Then turn P to π to draw the product, and turn the crests.',
    view: { id: 'product' },
  },
  {
    title: '4. Move one sine into the width',
    description: 'Each strip of sin³x gives one factor sin x to its width. What shape will the strips make under the circle? Carry them.',
    view: { id: 'sin3', move: 'spend', x: Math.PI / 3 },
  },
  {
    title: '5. Try the same with sin²x',
    description: 'Now only one sine stays in the height. What shape will the strips make? You can already see it on this page.',
    view: { move: 'spend', x: Math.PI / 3 },
  },
];

const nearly = (a: number, b: number) => Math.abs(a - b) < 1e-6;
/** Between π/2 and π, sin x · cos x = ½ sin 2x is negative and the ray at 2x points below the axis. */
const isBelow = (x: number) => Math.sin(2 * x) < -1e-9;

/** The strips from 0 to x under the half circle, as a sector and a triangle. */
function sectorText(x: number): string {
  const start = 'From 0 to x the area is x/2 − ½\u00a0sin\u00a0x\u00a0cos\u00a0x: ';
  if (nearly(x, 0)) return `${start}0 at x = 0. Turn P to see the two parts.`;
  if (nearly(x, Math.PI)) return `${start}at π the sector is the whole half circle and there is no triangle.`;
  if (nearly(x, Math.PI / 2)) return `${start}at π/2 the sector is a quarter circle and there is no triangle.`;
  return x < Math.PI / 2
    ? `${start}the sector, x/2, without the hatched triangle.`
    : `${start}the sector, x/2, together with the triangle. Here cos x is negative, so −½\u00a0sin\u00a0x\u00a0cos\u00a0x adds area.`;
}

function explain({ id, move, x, seen, t, guess }: View, active: number | null): string {
  const fn = INTEGRANDS[id];
  if (move === 'spend') {
    if (t === 0) return `Each strip is ${fn.label} high and dx wide. On the rim, the same dx has a level shadow, sin x · dx wide. Give one sine to the width, and the strip fits under that shadow.`;
    if (t < 1) return 'The width of each strip is multiplied by sin x and its height is divided by sin x, so its area does not change.';
    if (id === 'sin3') return 'The height that is left is sin²x = 1 − u². It has no root, so the power rule works: the area is 2 − ⅔ = 4⁄3. As x grows, the strips go from right to left. This is the minus sign in du = −sin x dx. When an odd power gives one sine away, an even power is left, and every sin²x in it becomes 1 − u².';
    if (id === 'sin2') return `The height that is left is sin x = √(1 − u²), so the strips build the half circle again. The power rule cannot use this root, but the circle can. ${sectorText(x)}`;
    return 'The height that is left is sin x · cos²x = u²√(1 − u²). A root is left. With two even powers there is no spare sine, so use the smaller circles.';
  }
  const { middle } = fn.wave!;
  const level = id === 'sin2' ? '½' : '⅛';
  if (t === 1) {
    const verdict = guess === null ? '' : Math.abs(guess - middle) < 0.02 ? `Yes, the level is ${level}. ` : `Your guess was ${Number(guess.toFixed(3))}, but the level is ${level}. `;
    return id === 'sin2'
      ? `${verdict}Every crest filled a trough. sin²x has the lower half of the strip and cos²x has the upper half. This is the center of Q’s circle, ½ high, with radius ½: sin²x = ½ − ½ cos 2x. From 0 to π the area is ½ · π. The formula sin³x/3 cannot be right: it is 0 at both ends, so it would give an area of 0.`
      : `${verdict}Every crest filled a trough. You cannot multiply the averages: ½ · ½ = ¼ is the highest value of this wave, because one factor is small when the other is large. From 0 to π the area is ⅛ · π.`;
  }
  if (t > 0) return `Each half crest turns about the point where the wave crosses ${level}. It keeps its size and shape.`;
  if (id === 'product') {
    if (seen === 0) return `${guess === null ? '' : `Your guess is ${Number(guess.toFixed(3))}. `}The dashed waves are sin²x and cos²x. Turn P to π to multiply their heights at every x.`;
    if (seen < Math.PI) return 'The solid wave is the product of the two dashed heights. When one is large, the other is small. Turn P to π to draw the rest.';
    if (isBelow(x)) return 'Q is on the left now, so sin x · cos x = ½\u00a0sin\u00a02x is negative, and the level bar shows its size. A square has no sign, so R makes the same crest again. The spoke at 2x now points below the axis, so its line is drawn upward, at 2x\u00a0−\u00a0π.';
    return 'The level distance from Q to the upright line is sin x · cos x. It is ½\u00a0sin\u00a02x: a sine wave of half the height that turns twice as fast. Squaring a sine is the picture you know. So repeat it at one quarter of the size, with a spoke at 2x. Turn P and follow R: its height is the product.';
  }
  if (active === 1) return `${guess === null ? '' : `Your guess is ${Number(guess.toFixed(3))}. `}sin²x and cos²x fill the strip of height 1 together. Turn the crests to find the average.`;
  if (nearly(x, 0)) return 'P has not turned yet, so Q is at the center of the large circle, at height 0.';
  if (seen < Math.PI) return 'The upright line is 1 long, so Q is sin x from the center along the spoke. Its height is then sin x · sin x = sin²x. A level line carries this height to the graph. Compare the two purple arcs.';
  return 'Q stays on a circle of half the size. The purple arcs of P and Q have equal lengths, so Q turns through 2x while P turns through x. The part of the upright line above Q is cos²x.';
}

const RESULTS: Record<string, string> = {
  'sin2 circle': String.raw`\int_0^\pi \sin^2x\,dx=\int_0^\pi\left(\tfrac12-\tfrac12\cos 2x\right)dx=\frac{\pi}{2}`,
  'product circle': String.raw`\int_0^\pi \sin^2x\cos^2x\,dx=\int_0^\pi\left(\tfrac18-\tfrac18\cos 4x\right)dx=\frac{\pi}{8}`,
  'sin3 spend': String.raw`\int_0^\pi \sin^3x\,dx=\int_{-1}^{1}(1-u^2)\,du=\frac43`,
  'sin2 spend': String.raw`\int_0^\pi \sin^2x\,dx=\int_{-1}^{1}\sqrt{1-u^2}\,du=\frac{\pi}{2}`,
  'product spend': String.raw`\int_0^\pi \sin^2x\cos^2x\,dx=\int_{-1}^{1}u^2\sqrt{1-u^2}\,du=\frac{\pi}{8}`,
};

export function TrigonometricIntegralsViz() {
  const [view, setView] = useState(START);
  const [active, setActive] = useState<number | null>(0);
  const [playing, setPlaying] = useState(false);
  const [width, setWidth] = useState(1100);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);
  const uid = useId();

  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it. A touch anywhere else can still scroll the page.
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
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      setView((v) => ({ ...v, t: Math.min(1, v.t + dt * 0.5) }));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (view.t === 1) setPlaying(false);
  }, [view.t]);

  const { id, move, x, seen, t, guess } = view;
  const fn = INTEGRANDS[id];
  const spend = move === 'spend';
  const change = (next: Partial<View>) => setView((v) => ({ ...v, ...next }));
  const open = (next: Partial<View>, prompt: number | null) => {
    setPlaying(false);
    setActive(prompt);
    const v = { ...START, ...next };
    setView({ ...v, seen: v.id === 'product' ? 0 : Math.max(v.seen, v.x) });
  };
  // A finger that stops a few pixels before π still completes the half turn.
  const turnTo = (to: number) => setView((v) => ({ ...v, x: to, seen: to > Math.PI - 0.1 ? Math.PI : Math.max(v.seen, to) }));
  const moveTo = (to: number) => {
    setPlaying(false);
    change({ t: to, seen: Math.PI });
  };
  const play = () => {
    if (t === 1) moveTo(0);
    else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) moveTo(1);
    else {
      change({ seen: Math.PI });
      setPlaying(true);
    }
  };

  const small = width < 520;
  const font = small ? 11 : 14;
  const [LEFT, RIGHT] = small ? [14, 26] : [22, 34];
  const unit = (width - LEFT - RIGHT) / (2 + Math.PI);
  // The crests of sin²x swing 0.43 above the top of the circle as they turn.
  const TOP = !spend && id === 'sin2' ? 0.45 * unit + 6 : 30;
  const cx = LEFT + unit;
  const tip = small ? 13 : 18;
  const wall = cx + unit;
  const base = TOP + unit;
  const base2 = base + unit + (small ? 40 : 52);
  const gx = (v: number) => wall + v * unit;
  const px = (v: number) => cx + v * unit;
  const py = (v: number, from = base) => from - v * unit;

  const [sin, cos] = [Math.sin(x), Math.cos(x)];
  const [qx, qy] = [px(sin * cos), py(sin * sin)];
  const k = stripAt(x);
  const { middle, turns } = fn.wave ?? { middle: 0, turns: 0 };
  const whole = seen >= Math.PI;
  const hidden = !spend && id === 'product' && seen === 0;
  // On a phone the circle of R is too small to read, so it is drawn again below the plot, with a diameter of 100 px.
  const inset = small && !spend && id === 'product' && whole;
  const zoom = 400;
  const insetBase = base + 162;
  const height = (spend ? base2 : inset ? insetBase : base) + (inset ? 14 : 30);

  const line = (points: Array<[number, number]>) => `M${points.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')}`;
  const sample = (f: (v: number) => number, from: number, to: number, toX = gx, floor = base): Array<[number, number]> =>
    Array.from({ length: 121 }, (_, i) => {
      const v = mix(from, to, i / 120);
      return [toX(v), py(f(v), floor)];
    });
  const under = (f: (v: number) => number, from: number, to: number, level = 0) => `${line(sample(f, from, to))}L${gx(to)} ${py(level)}H${gx(from)}Z`;
  /** The first part of a circle that stands on the center O, up to angle a from its lowest point. */
  const loop = (radius: number, a: number, floor = base) =>
    line(Array.from({ length: 97 }, (_, i) => [px(radius * Math.sin((a * i) / 96)), py(radius - radius * Math.cos((a * i) / 96), floor)]));
  const rim = (from: number, to: number) => line(Array.from({ length: 65 }, (_, i) => [px(Math.cos(mix(from, to, i / 64))), py(Math.sin(mix(from, to, i / 64)))]));
  /** The small square of a right angle at (x, y), with one side in the direction of the given angle. */
  const corner = (a: number, b: number, angle: number, size: number) => {
    const [c, s] = [Math.cos(angle) * size, -Math.sin(angle) * size];
    return `M${a + c} ${b + s}l${s} ${-c}l${-c} ${-s}`;
  };

  // R repeats the construction of Q at one quarter of the size, with a spoke at 2x.
  const rAngle = 2 * x;
  const [rx, ry] = [px((Math.sin(rAngle) * Math.cos(rAngle)) / 4), py(Math.sin(rAngle) ** 2 / 4)];
  const beamFrom: [number, number] = id === 'product' && whole ? [rx, ry] : [qx, qy];
  // The spoke is a whole line, so past π its upper half is drawn.
  const [way, wayText] = isBelow(x) ? [rAngle - Math.PI, '2x − π'] : [rAngle, '2x'];
  const constructR = (scale: number, floor: number) => {
    const at = (r: number, angle: number) => `${cx + r * scale * Math.cos(angle)} ${floor - r * scale * Math.sin(angle)}`;
    const reach = inset ? Math.min(0.3, 0.16 / Math.abs(Math.cos(way))) : 0.55;
    const [labelX, labelY] = at(0.6, way).split(' ').map(Number);
    const foot = at(Math.abs(Math.sin(rAngle)) / 4, way);
    return (
      <g fill="none">
        <path d={`M${at(reach, way)}L${cx} ${floor}`} stroke="var(--text-primary)" strokeWidth={inset ? 1.6 : 1.2} strokeDasharray="2 4" />
        {inset && <path d={`M${cx} ${floor}v${-scale / 4}`} stroke={AXIS} strokeWidth={1.4} />}
        <path d={`M${cx} ${floor - scale / 4}L${foot}`} stroke="var(--text-secondary)" strokeWidth={1.4} strokeDasharray="4 3" />
        <path d={loop((0.125 * scale) / unit, 2 * Math.PI, floor)} stroke={CURVE} strokeWidth={2} />
        {!inset && <text {...HALO} x={labelX} y={labelY + 4} textAnchor="middle" fill={ANGLE}>{wayText}</text>}
      </g>
    );
  };

  // The strips leave one after another, in the order of x, because they land in the opposite order.
  const ride = (n: number) => clamp(t * (1 + (STRIPS - 1) / 4) - n / 4, 0, 1);
  const place = (n: number, at: number) => {
    const s = carryStrip(fn, n, at);
    return { x: mix(gx(s.x), px(s.u), at), y: mix(base, base2, at) - s.h * unit, width: s.w * unit, height: s.h * unit };
  };
  // Later strips are stronger, so the reversed order on u is visible.
  const shade = (n: number) => 0.14 + (0.4 * n) / (STRIPS - 1);

  const moveGuess = (to: number) => change({ guess: Math.round(clamp(to, 0, 1) * 40) / 40 });
  const marked = guess ?? (id === 'sin2' ? 0.8 : 0.5);
  const canGuess = !spend && (t === 0 || guess !== null);
  const onPointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [mx, my] = [event.clientX - box.left, event.clientY - box.top];
    if (event.type === 'pointerdown') {
      event.currentTarget.setPointerCapture(event.pointerId);
      const handle = (event.target as Element).closest<SVGElement>('[data-drag]')?.dataset.drag;
      drag.current = handle ?? (my > base + 34 ? (spend ? 'shadow' : null) : mx > wall ? 'graph' : 'rim');
    }
    if (drag.current === 'guess') moveGuess((base - my) / unit);
    else if (drag.current === 'graph') turnTo(snapAngle(clamp((mx - wall) / unit, 0, Math.PI)));
    else if (drag.current === 'shadow') turnTo(snapAngle(Math.acos(clamp((mx - cx) / unit, -1, 1))));
    else if (drag.current === 'rim') turnTo(my > base ? (mx > cx ? 0 : Math.PI) : snapAngle(Math.atan2(base - my, mx - cx)));
  };
  const endDrag = () => (drag.current = null);

  const right = cos >= 0;
  const qColor = id === 'sin2' ? AREA : whole ? WIDTH : 'var(--text-muted)';
  const asked = active !== null && t === 0 && (active !== 2 || hidden) && nearly(x, PROMPTS[active].view.x ?? START.x) && guess === null;
  const sector = spend && id === 'sin2' && t === 1;
  const action = spend ? 'Carry the strips' : 'Turn the crests';

  return (
    <div className="viz-workspace" style={{ ...PLAIN_TYPE, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Integrand">
            {Object.values(INTEGRANDS).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${id === item.id ? 'is-selected' : ''}`}
                aria-pressed={id === item.id}
                onClick={() => open({ id: item.id, move: item.wave ? move : 'spend', x, seen }, null)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Method">
            <button type="button" className={`btn btn-sm ${spend ? '' : 'is-selected'}`} aria-pressed={!spend} disabled={!fn.wave} title={fn.wave ? undefined : 'An odd power does not swing evenly about a middle line.'} style={fn.wave ? undefined : { opacity: 0.45, cursor: 'not-allowed' }} onClick={() => open({ id, x, seen }, null)}>
              Follow Q
            </button>
            <button type="button" className={`btn btn-sm ${spend ? 'is-selected' : ''}`} aria-pressed={spend} onClick={() => open({ id, move: 'spend', x, seen }, null)}>
              One sine into the width
            </button>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={play}>{t === 1 ? 'Put them back' : action}</button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, touchAction: 'pan-y', scrollMarginTop: 130, cursor: 'grab' }}
            fontSize={font}
            fontFamily="var(--font-sans)"
            fontWeight={600}
            role="img"
            aria-label={`Upper half of the unit circle beside the graph of ${fn.label} from 0 to π. At x = ${formatAngle(x)} ${hidden ? 'its graph is not drawn yet' : `the graph is ${formatNum(fn.f(x))} high`}.`}
            onPointerDown={onPointer}
            onPointerMove={onPointer}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <pattern id={`${uid}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke={AREA} strokeWidth="2.4" /></pattern>
            </defs>
            <rect width={width} height={height} fill="transparent" />

            <g fill="none" pointerEvents="none">
              <path d={`M${LEFT} ${py(1)}H${gx(Math.PI)}M${gx(Math.PI / 2)} ${py(1)}V${base}M${gx(Math.PI)} ${py(1)}V${base}`} stroke="var(--math-grid-major)" />
              <path d={`M${LEFT - 8} ${base}H${gx(Math.PI) + 10}M${wall} ${py(1.04)}V${base}`} stroke={AXIS} strokeWidth={1.4} />
              <path d={rim(0, Math.PI)} stroke={CURVE} strokeWidth={2} />
            </g>

            {!spend && (
              <g pointerEvents="none">
                {/* The strip of height 1: sin² below and cos² above. */}
                {id === 'sin2' && <rect x={wall} y={py(1)} width={seen * unit} height={unit} fill={WIDTH} opacity={0.17} />}
                {id === 'product' && [Math.sin, Math.cos].map((wave, i) => (
                  <path key={i} d={line(sample((v) => wave(v) ** 2, 0, Math.PI))} fill="none" stroke="var(--text-muted)" strokeWidth={1.4} strokeDasharray={i ? '3 4' : '8 4'} />
                ))}
                {!hidden && [CANVAS, AREA].map((fill) => (
                  <g key={fill} fill={fill} fillOpacity={fill === AREA ? 0.32 : 1}>
                    {t === 0 ? <path d={under(fn.f, 0, seen)} /> : (
                      <>
                        <path d={under((v) => Math.min(middle, fn.f(v)), 0, Math.PI)} />
                        {flaps({ turns }).map((flap) => (
                          <path key={flap.pivot} d={under(fn.f, flap.from, flap.to, middle)} transform={`rotate(${flap.way * 180 * t} ${gx(flap.pivot)} ${py(middle)})`} stroke={fill === AREA && t < 1 ? AREA : undefined} />
                        ))}
                      </>
                    )}
                  </g>
                ))}
                {t > 0 && <path d={`M${wall} ${py(middle)}H${gx(Math.PI)}`} stroke={AREA} strokeWidth={2} />}
                {!hidden && <path d={line(sample(fn.f, 0, Math.max(seen, 1e-3)))} fill="none" stroke={CURVE} strokeWidth={2.6} opacity={t === 1 ? 0.45 : 1} />}

                {/* x, with one length in three places. */}
                <g fill="none" stroke={ANGLE} strokeWidth={small ? 4 : 5} strokeLinecap="round">
                  <path d={rim(0, x)} />
                  <path d={`M${wall} ${base}H${gx(x)}`} />
                </g>

                <g fill="none">
                  <path d={loop(0.5, whole ? 2 * Math.PI : 2 * seen)} stroke={CURVE} strokeWidth={2} opacity={id === 'product' ? 0.5 : 1} />
                  {id === 'sin2' && <path d={loop(0.5, 2 * x)} stroke={ANGLE} strokeWidth={small ? 4 : 5} strokeLinecap="round" />}
                  {whole && id === 'sin2' && (
                    <>
                      <path d={`M${cx} ${py(0.5)}L${line(Array.from({ length: 33 }, (_, i) => [px(0.16 * Math.sin((2 * x * i) / 32)), py(0.5 - 0.16 * Math.cos((2 * x * i) / 32))])).slice(1)}Z`} fill={ANGLE} opacity={0.25} />
                      <path d={`M${qx} ${qy}L${cx} ${py(0.5)}V${base}`} stroke={ANGLE} strokeWidth={1.4} />
                      <circle cx={cx} cy={py(0.5)} r={3} fill={ANGLE} />
                    </>
                  )}
                  <path d={`M${cx} ${py(1)}V${qy}`} stroke={id === 'sin2' ? WIDTH : AXIS} strokeWidth={id === 'product' ? 1.4 : small ? 3 : 4} />
                  <path d={`M${cx} ${qy}V${base}`} stroke={id === 'sin2' ? AREA : AXIS} strokeWidth={id === 'product' ? 1.4 : small ? 3 : 4} />
                  <path d={`M${cx} ${base}L${px(cos)} ${py(sin)}`} stroke="var(--text-primary)" strokeWidth={1.8} />
                  <path d={`M${cx} ${py(1)}L${qx} ${qy}`} stroke="var(--text-secondary)" strokeWidth={1.6} strokeDasharray="5 4" />
                  {sin > 0.3 && Math.abs(cos) > 0.2 && <path d={corner(qx, qy, right ? x + Math.PI / 2 : x + Math.PI, small ? 6 : 10)} stroke="var(--text-secondary)" strokeWidth={1.3} />}

                  {id === 'product' && whole && <path d={`M${cx} ${qy}H${qx}`} stroke={WIDTH} strokeWidth={small ? 3 : 5} />}
                  <path d={`M${beamFrom[0]} ${beamFrom[1]}H${gx(x)}`} stroke={id === 'product' && !whole ? 'var(--text-muted)' : AREA} strokeWidth={1.6} strokeDasharray="6 4" />
                  {id === 'product' && !whole && <path d={`M${gx(x)} ${base}V${py(Math.max(sin * sin, cos * cos))}`} stroke="var(--text-muted)" strokeWidth={1.4} />}
                  {!hidden && <path d={`M${gx(x)} ${base}V${py(fn.f(x))}`} stroke={AREA} strokeWidth={small ? 3 : 4} />}
                  {id === 'sin2' && <path d={`M${gx(x)} ${py(1)}V${py(fn.f(x))}`} stroke={WIDTH} strokeWidth={small ? 3 : 4} opacity={t > 0 ? 0.3 : 1} />}
                </g>
                {id === 'product' && t === 0 && [sin, cos].map((v, i) => <circle key={i} cx={gx(x)} cy={py(v * v)} r={small ? 3 : 4.5} fill="var(--text-muted)" />)}
                {id === 'product' && whole && (
                  <>
                    {inset ? (
                      <>
                        <path d={loop(0.125, 2 * Math.PI)} fill="none" stroke={CURVE} strokeWidth={1.5} />
                        <path d={`M${px(-0.125)} ${py(0.125)}L${cx - zoom / 8} ${insetBase - zoom / 8}M${px(0.125)} ${py(0.125)}L${cx + zoom / 8} ${insetBase - zoom / 8}`} stroke="var(--math-grid-major)" />
                        <path d={`M${LEFT - 8} ${insetBase}H${wall + 24}`} stroke={AXIS} strokeWidth={1.4} />
                        {constructR(zoom, insetBase)}
                        <circle cx={cx + ((rx - cx) * zoom) / unit} cy={insetBase - ((base - ry) * zoom) / unit} r={6} fill={AREA} {...RING} />
                      </>
                    ) : constructR(unit, base)}
                    <circle cx={rx} cy={ry} r={small ? 3 : 6} fill={AREA} {...RING} strokeWidth={small ? 1 : 2} />
                  </>
                )}
                <circle cx={qx} cy={qy} r={small ? 4 : 7} strokeWidth={small ? 1.5 : 2} fill={qColor} stroke={RING.stroke} />
              </g>
            )}

            {spend && (
              <g pointerEvents="none">
                <path d={`M${LEFT - 8} ${base2}H${wall + 14}M${cx} ${py(1, base2)}V${base2}`} stroke={AXIS} strokeWidth={1.4} fill="none" />
                {/* Each piece of the rim is dx long. Its shadow on u is one strip wide. */}
                {Array.from({ length: STRIPS + 1 }, (_, n) => (
                  <g key={n} stroke={WIDTH} opacity={n === k || n === k + 1 ? 1 : 0.28}>
                    <path d={`M${px(Math.cos(n * DX))} ${py(Math.sin(n * DX))}V${base2}`} strokeWidth={n === k || n === k + 1 ? 1.6 : 1} strokeDasharray="3 4" />
                    <circle cx={px(Math.cos(n * DX))} cy={py(Math.sin(n * DX))} r={2.5} fill={CURVE} stroke="none" />
                  </g>
                ))}
                {Array.from({ length: STRIPS }, (_, n) => (
                  <g key={n} fill={AREA} stroke={AREA} strokeWidth={0.8}>
                    {ride(n) > 0 && <rect {...place(n, 0)} fillOpacity={shade(n) * 0.35} strokeOpacity={0.3} />}
                    <rect {...place(n, ride(n))} fillOpacity={shade(n) * (sector ? 0.4 : 1)} strokeOpacity={sector ? 0.35 : 1} />
                  </g>
                ))}
                <path d={line(sample(fn.f, 0, Math.PI))} fill="none" stroke={CURVE} strokeWidth={2.6} />
                {t === 1 && <path d={line(sample((v) => fn.left(Math.cos(v)), 0, Math.PI, (v) => px(Math.cos(v)), base2))} fill="none" stroke={CURVE} strokeWidth={2.6} />}
                {/* The area from u = cos x to 1 is the sector, without the triangle at first and with it past the top. */}
                {sector && !nearly(x, 0) && (
                  <>
                    <path d={`${line(sample(Math.sin, 0, x, (v) => px(Math.cos(v)), base2))}V${base2}H${wall}Z`} fill={AREA} fillOpacity={0.5} />
                    {right && <path d={`M${cx} ${base2}L${px(cos)} ${py(sin, base2)}V${base2}Z`} fill={`url(#${uid}-hatch)`} />}
                    <path d={`M${px(cos)} ${base2}V${py(sin, base2)}`} stroke="var(--text-primary)" strokeWidth={1.8} />
                    <path d={`${line(sample(Math.sin, 0, x, (v) => px(Math.cos(v)), base2))}L${cx} ${base2}H${wall}`} fill="none" stroke={ANGLE} strokeWidth={small ? 2.4 : 3.2} strokeLinejoin="round" />
                  </>
                )}
                <path d={`M${cx} ${base}L${px(cos)} ${py(sin)}`} stroke="var(--text-primary)" strokeWidth={1.8} />
                <g fill="none" stroke={ANGLE} strokeWidth={small ? 4 : 5}>
                  <path d={rim(k * DX, (k + 1) * DX)} />
                  <path d={`M${gx(k * DX)} ${base}h${DX * unit}`} />
                </g>
                {/* The shadow of the picked piece, as an arrow in the direction in which P moves. */}
                {(sector ? [base] : [base, base2]).map((y) => {
                  const [from, to] = [px(Math.cos(k * DX)), px(Math.cos((k + 1) * DX))];
                  const head = Math.min(8, (from - to) * 0.8);
                  return <path key={y} d={`M${from} ${y - 2}H${to + head}v-4L${to} ${y}l${head} 6v-4H${from}Z`} fill={WIDTH} />;
                })}
                {(sector ? [0] : [0, ride(k)]).map((at, i) => <rect key={i} {...place(k, at)} fill="none" stroke={ANGLE} strokeWidth={2.4} strokeDasharray={i ? undefined : '5 3'} />)}
              </g>
            )}

            <g data-drag="graph" style={{ cursor: 'ew-resize' }}>
              <circle cx={gx(x)} cy={base} r={20} fill="transparent" />
              <circle cx={gx(x)} cy={base} r={small ? 6 : 7} fill={ANGLE} {...RING} />
              {!spend && !hidden && <circle cx={gx(x)} cy={py(fn.f(x))} r={small ? 4.5 : 6} fill={AREA} {...RING} />}
            </g>
            <g data-drag="rim">
              <circle cx={px(cos)} cy={py(sin)} r={22} fill="transparent" />
              <circle cx={px(cos)} cy={py(sin)} r={small ? 5.5 : 10} fill={CURVE} {...RING} strokeWidth={small ? 1.5 : 2} />
              <text x={small ? Math.max(8, px(cos * 1.24)) : px(cos)} y={py(small ? Math.max(0.24, sin * 1.24) : sin)} textAnchor="middle" dominantBaseline="central" fontSize={small ? font : 11} fill={small ? CURVE : 'var(--math-handle-label)'}>P</text>
            </g>

            {canGuess && (
              <g data-drag={t === 0 ? 'guess' : undefined} style={{ cursor: t === 0 ? 'ns-resize' : 'default' }}>
                {guess !== null && <path d={`M${wall} ${py(guess)}H${gx(Math.PI) + 8}`} stroke={AXIS} strokeWidth={2.4} strokeDasharray="7 5" pointerEvents="none" />}
                <rect x={gx(Math.PI) - 4} y={py(marked) - 20} width={RIGHT + 4} height={40} fill="transparent" />
                <path d={`M${gx(Math.PI) + tip} ${py(marked) - 12}l12 12l-12 12l-12 -12Z`} fill={guess === null ? CANVAS : AXIS} stroke={AXIS} strokeWidth={2} />
                <text x={gx(Math.PI) + tip} y={py(marked)} textAnchor="middle" dominantBaseline="central" fontSize={12} fill={guess === null ? AXIS : CANVAS} pointerEvents="none">?</text>
              </g>
            )}

            <g {...HALO} textAnchor="middle" fill="var(--math-axis-label)" pointerEvents="none">
              <text x={LEFT - 6} y={py(1) + 4} textAnchor="end">1</text>
              {[['0', 0], ['π/2', Math.PI / 2], ['π', Math.PI]].map(([text, v]) => (
                Math.abs(gx(Number(v)) - gx(x)) > (small ? 32 : 48) && <text key={text} x={gx(Number(v))} y={base + 21}>{text}</text>
              ))}
              <text x={clamp(gx(x), wall + (small ? 10 : 20), width - 30)} y={base + 22} fill={ANGLE}>x = {formatAngle(x)}</text>
              {!hidden && (spend || t === 0 || t === 1) && <text x={gx(Math.PI)} y={TOP - 11} textAnchor="end" fill={CURVE}>y = {fn.label}</text>}
              {!spend && whole && id === 'sin2' && t === 0 && (
                <>
                  <text x={gx(Math.PI / 2)} y={py(0.3)} fill={AREA}>sin²x</text>
                  <text x={gx(small ? 0.42 : 0.3)} y={py(0.78)} fill={WIDTH}>cos²x</text>
                  <text x={gx(Math.PI - (small ? 0.42 : 0.3))} y={py(0.78)} fill={WIDTH}>cos²x</text>
                </>
              )}
              {!spend && id === 'sin2' && t === 1 && (
                <>
                  <text x={gx(Math.PI / 2)} y={py(0.21)} fill={AREA}>sin²x: ½ · π</text>
                  <text x={gx(Math.PI / 2)} y={py(0.71)} fill={WIDTH}>cos²x: ½ · π</text>
                </>
              )}
              {!spend && whole && id === 'sin2' && !small && <text x={cx + (right ? -14 : 14)} y={py(0.5) + 5} textAnchor={right ? 'end' : 'start'} fill={ANGLE}>2x</text>}
              {!spend && (
                <text x={qx + (right ? 1 : -1) * (small ? 7 : 14)} y={qy + (small ? 4 : 5)} textAnchor={right ? 'start' : 'end'} fill={qColor}>Q</text>
              )}
              {!spend && id === 'product' && !small && (
                <>
                  <text x={gx(0.16)} y={py(0.9)} textAnchor="start" fill="var(--text-muted)">cos²x</text>
                  <text x={gx(Math.PI / 2)} y={py(0.9)} fill="var(--text-muted)">sin²x</text>
                </>
              )}
              {!spend && id === 'product' && whole && !small && <text x={cx + (right ? -1 : 1) * (0.125 * unit + 12)} y={ry + 4} textAnchor={right ? 'end' : 'start'} fill={AREA}>R</text>}
              {inset && (
                <g textAnchor="start">
                  <text x={cx + ((rx - cx) * zoom) / unit + (rx < cx ? -9 : 9)} y={insetBase - ((base - ry) * zoom) / unit + 4} textAnchor={rx < cx ? 'end' : 'start'} fill={AREA}>R</text>
                  <text x={wall + 40} y={insetBase - 62}>The small circle, enlarged</text>
                  <text x={wall + 40} y={insetBase - 44} fill={AREA}>height of R: {fn.label}</text>
                  <text x={wall + 40} y={insetBase - 26} fill={ANGLE}>dotted spoke: {wayText}</text>
                </g>
              )}
              {sector && sin > 0.3 && Math.abs(cos) > 0.2 && <text x={px(cos * 0.68)} y={py(sin * 0.26, base2) + 5} fontSize={font + 8} fill="var(--text-primary)">{right ? '−' : '+'}</text>}
              {spend && (
                <>
                  <text x={LEFT} y={base2 + 21}>−1</text>
                  <text x={cx} y={base2 + 21}>0</text>
                  <text x={wall} y={base2 + 21}>1</text>
                  <text x={wall + 20} y={base2 + 5} textAnchor="start" fill={WIDTH}>u = cos x</text>
                  <g textAnchor="start" transform={`translate(${wall + (small ? 16 : 60)} ${py(small ? 0.95 : 0.62, base2)})`}>
                    <text fill={ANGLE}>Picked strip</text>
                    <text y={font * 1.6} fill={AREA}>height: {fn.label}{t === 1 && ` → ${{ sin2: 'sin x', sin3: 'sin²x', product: small ? 'sin x cos²x' : 'sin x · cos²x' }[id]}`}</text>
                    <text y={font * 3.2} fill={WIDTH}>width: dx{t === 1 && ' → sin x · dx'}</text>
                  </g>
                </>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: ANGLE }} />{spend ? 'one step dx on the rim and on the axis' : 'x, as an arc and on the axis'}</span>
          {small && !spend && id === 'product' && [['dashed', 'sin²x'], ['dotted', 'cos²x']].map(([dash, name]) => (
            <span key={name} className="legend-item"><span className="legend-swatch" style={{ width: 24, height: 0, borderRadius: 0, borderTop: `2px ${dash} var(--text-muted)` }} />{name}</span>
          ))}
          {!hidden && <span className="legend-item"><span className="legend-swatch" style={{ background: AREA, height: 10 }} />{spend ? 'strips, in a stronger color as x grows' : `area under ${fn.label}`}</span>}
          {sector && !nearly(x, 0) && <span className="legend-item"><span className="legend-swatch" style={{ height: 10, border: `2px solid ${ANGLE}` }} />sector x/2</span>}
          {(spend || id === 'sin2' || whole) && <span className="legend-item"><span className="legend-swatch" style={{ background: WIDTH }} />{spend ? 'the shadow of dx on u' : id === 'sin2' ? 'cos²x, the rest up to 1' : 'the size of sin x · cos x, as the distance from Q to the upright line'}</span>}
          <span>Drag P or a point on the graph{canGuess && t === 0 ? ', or the ? line' : ''}.</span>
        </div>

        <div className="insight-callout" style={{ marginTop: '0.85rem', fontSize: '0.95rem' }} aria-live="polite">
          {asked && <><strong>{PROMPTS[active].title}</strong> {PROMPTS[active].description}<br /></>}
          {/* Prompts 2 and 3 ask for a number, so they open with only the question. */}
          {!(asked && (active === 1 || active === 2)) && explain(view, active)}
        </div>
        {t === 1 && <div className="math-readout-box" style={{ marginTop: '0.85rem', overflowX: 'auto' }}><MathTex tex={RESULTS[`${id} ${move}`]} /></div>}

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', columnGap: '2rem' }}>
          <label className="control-field">
            <span className="control-label-row"><span>Angle x</span><span className="mono-val">{formatAngle(x)}</span></span>
            <input className="range-slider" type="range" min={0} max={48} value={Math.round((x / Math.PI) * 48)} aria-valuetext={formatAngle(x)} onChange={(e) => turnTo((Number(e.target.value) / 48) * Math.PI)} />
          </label>
          {!spend && (
            <label className="control-field">
              <span className="control-label-row"><span>Your guess for the average height</span><span className="mono-val">{guess === null ? 'not set' : Number(guess.toFixed(3))}</span></span>
              <input className="range-slider" type="range" min={0} max={1} step={0.025} value={marked} disabled={t > 0} aria-valuetext={guess === null ? 'not set' : formatNum(guess, 3)} onChange={(e) => moveGuess(Number(e.target.value))} />
            </label>
          )}
          <label className="control-field">
            <span className="control-label-row"><span>{action}</span><span className="mono-val">{formatNum(t * 100, 0)}%</span></span>
            <input className="range-slider" type="range" min={0} max={1} step={0.05} value={t} aria-valuetext={`${formatNum(t * 100, 0)}%`} onChange={(e) => moveTo(Number(e.target.value))} />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Predict, then move</h2>
        <div className="prompt-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}>
          {PROMPTS.map((prompt, i) => (
            <button
              key={prompt.title}
              type="button"
              className={`prompt-card ${active === i ? 'is-active' : ''}`}
              style={PLAIN_TYPE}
              aria-pressed={active === i}
              onClick={() => {
                open(prompt.view, i);
                svgRef.current?.scrollIntoView({ block: 'nearest' });
              }}
            >
              <span className="prompt-title">{prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default TrigonometricIntegralsViz;
