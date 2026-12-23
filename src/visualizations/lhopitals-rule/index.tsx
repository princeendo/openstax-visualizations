import { useId, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp } from '../shared/plot';
import { PAIRS, limitAtZero, nearestInput, ratioText, type PairId } from './math';

const WIDE = { w: 720, h: 400, gap: 36, font: 14, bar: 9 };
const NARROW = { w: 360, h: 212, gap: 12, font: 11, bar: 6 };

const narrowQuery = window.matchMedia('(max-width: 640px)');
function subscribeNarrow(onChange: () => void) {
  narrowQuery.addEventListener('change', onChange);
  return () => narrowQuery.removeEventListener('change', onChange);
}

const F = 'var(--math-area)';
const G = 'var(--math-secant)';
const SLOPE = 'var(--math-tangent)';
const PATH = 'var(--math-curve)';
const INPUT = 'var(--math-parameter)';
const GUESS = 'var(--math-axis)';

const TEX: Record<PairId, { ratio: string; f: string; g: string; rule: string }> = {
  sine: {
    ratio: String.raw`\frac{\sin x}{x/2}`,
    f: String.raw`f = \sin x`,
    g: 'g = x/2',
    rule: String.raw`\lim_{x\to0}\frac{\sin x}{x/2} = \frac{f'(0)}{g'(0)} = \frac{1}{1/2} = 2`,
  },
  filled: {
    ratio: String.raw`\frac{1+x}{2+x}`,
    f: 'f = 1 + x',
    g: 'g = 2 + x',
    rule: String.raw`\lim_{x\to0}\frac{1+x}{2+x} = \frac{f(0)}{g(0)} = \frac{1}{2}`,
  },
  flat: {
    ratio: String.raw`\frac{1-\cos x}{x^2/4}`,
    f: String.raw`f = 1 - \cos x`,
    g: 'g = x^2/4',
    rule: String.raw`\lim_{x\to0}\frac{1-\cos x}{x^2/4} = \lim_{x\to0}\frac{\sin x}{x/2}`,
  },
  again: {
    ratio: String.raw`\frac{\sin x}{x/2}`,
    f: String.raw`f' = \sin x`,
    g: "g' = x/2",
    rule: String.raw`\lim_{x\to0}\frac{\sin x}{x/2} = \frac{f''(0)}{g''(0)} = \frac{1}{1/2} = 2`,
  },
};

interface Setup {
  pair: PairId;
  /** Where x stands in the picture. The input itself is place / zoom. */
  place: number;
  zoom: number;
  /** True once the student has taken x to 0 or past it. */
  arrived: boolean;
  guess: number | null;
  /** For the second use of the rule: how far the slope triangle has gone from P (0) to the origin (1). */
  moved: number;
}

const START: Setup = { pair: 'sine', place: 1.5, zoom: 1, arrived: false, guess: 1, moved: 0 };
const OPENING: Record<PairId, Setup> = {
  sine: START,
  filled: { ...START, pair: 'filled', place: 0.6 },
  flat: { ...START, pair: 'flat', place: 1.8 },
  again: { ...START, pair: 'again', place: 1.8, guess: null },
};

const PROMPTS: Array<{ title: string; description: string; setup: Setup }> = [
  {
    title: '1. Guess where the line ends up',
    description: 'At x = 0 both bars are 0. Is 0/0 equal to 1? Set your guess on the wall, then drag x to 0.',
    setup: OPENING.sine,
  },
  {
    title: '2. Come 5 times closer',
    description: 'x is 5 times smaller and the picture is 5 times larger. Will the path look more curved, or less?',
    setup: { ...START, zoom: 5, arrived: true, guess: null },
  },
  {
    title: '3. Use the rule without a check',
    description: 'For (1 + x)/(2 + x), the slopes give 1/1 = 1. Is that where the line stops? Drag x to 0.',
    setup: OPENING.filled,
  },
  {
    title: '4. Arrive with both slopes 0',
    description: 'Both graphs are level at x = 0. Can the line still settle on one direction? Guess, then drag x to 0.',
    setup: OPENING.flat,
  },
  {
    title: '5. Use the rule again',
    description: 'The slopes of the two graphs at x are the legs of the tangent at P. Drag that arrow to the origin. Does its slope change?',
    setup: OPENING.again,
  },
];

const LONGEST_CAPTION =
  'The dashed line has slope f/g ≈ 1.9988. The slopes of the two graphs at x, f′ ≈ 0.81 and g′ = 0.62, are the legs of the arrow at P. The arrow is the tangent, with slope f′/g′ ≈ 1.9988. Both turn toward 2 as x goes to 0. The inputs x and −x give the same P.';

/** At most two decimals, without trailing zeros. */
const num = (v: number) => String(Number(v.toFixed(2)) || 0).replace('-', '−');
/** Small inputs need more decimals when the picture is enlarged. */
const numX = (v: number) => String(Number(v.toFixed(4)) || 0).replace('-', '−');
const eq = (v: number, digits = 2) => (Math.abs(v - Number(v.toFixed(digits))) > 1e-12 ? '≈' : '=');

const Tint = ({ color, children }: { color: string; children: ReactNode }) => (
  <strong style={{ color }}>{children}</strong>
);

export function LhopitalsRuleViz() {
  const uid = useId().replace(/:/g, '');
  const [state, setState] = useState<Setup>(START);
  const [activePrompt, setActivePrompt] = useState(0);
  const [dragging, setDragging] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const narrow = useSyncExternalStore(subscribeNarrow, () => narrowQuery.matches);
  const L = narrow ? NARROW : WIDE;

  const { pair: id, place, zoom, arrived, guess, moved } = state;
  /** While the slope triangle travels, the picture is still the one of the old pair. */
  const moving = id === 'again' && moved < 1;
  const settled = id === 'again' && !moving;
  const pair = moving ? PAIRS.flat : PAIRS[id];
  const win = pair.window;
  const unit = (L.w - L.gap) / (win.xMax - win.xMin + win.gMax - win.gMin);
  /** Left picture: x across. Right picture: g across. Both: heights up, with the same unit. */
  const X = (x: number) => (x - win.xMin) * unit;
  const planeLeft = X(win.xMax) + L.gap;
  const U = (g: number) => planeLeft + (g - win.gMin) * unit;
  const Y = (y: number) => L.h - (y - win.yMin) * unit;
  const yMax = win.yMin + L.h / unit;

  const input = place / zoom;
  /** Heights as they appear in the enlarged picture. */
  const f = (at: number) => pair.f(at / zoom) * zoom;
  const g = (at: number) => pair.g(at / zoom) * zoom;
  const fx = f(place);
  const gx = g(place);
  const [f0, g0] = [pair.f(0), pair.g(0)];
  const [df, dg] = [pair.df(0), pair.dg(0)];
  const isZeroOverZero = g0 === 0;
  const hasArrow = dg !== 0;
  const here = place === 0;
  const limit = limitAtZero(pair);
  const ratio = here ? limit : fx / gx;
  /** The slopes of the two graphs at x, and the slope of the path they make. */
  const [dfx, dgx] = [pair.df(input), pair.dg(input)];
  const pathSlope = here ? limit : dfx / dgx;
  /** The second use of the rule treats slopes as heights, so every name gets one more prime. */
  const [mark, slopeMark] = settled ? ['′', '″'] : ['', '′'];

  const change = (next: Partial<Setup>) => {
    setState((old) => ({ ...old, ...next }));
    setActivePrompt(-1);
  };
  const setPlace = (raw: number) => {
    const next = Math.abs(raw) < 0.05 && dragging ? 0 : clamp(Math.round(raw * 50) / 50, pair.lo, pair.hi);
    change({ place: next || 0, arrived: arrived || next * place <= 0 });
  };
  const setGuess = (raw: number) => change({ guess: clamp(Math.round(raw * 20) / 20, 0, 2.2) });

  const setMoved = (raw: number) => change({ moved: dragging && raw > 0.9 ? 1 : clamp(raw, 0, 1) });
  const old = PAIRS.flat;
  const oldP = { g: old.g(input), f: old.f(input) };

  const drag = (event: PointerEvent<SVGSVGElement>, target: string) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * L.w;
    const y = win.yMin + (L.h - ((event.clientY - rect.top) / rect.height) * L.h) / unit;
    if (target === 'x') setPlace(win.xMin + sx / unit);
    else if (target === 'guess') setGuess(y);
    else if (target === 'arrow') {
      // The arrow tip is held. Without its legs, the pointer is a place on the way from P to the origin.
      const along = (win.gMin + (sx - planeLeft) / unit - old.dg(input)) * oldP.g + (y - old.df(input)) * oldP.f;
      setMoved(1 - along / (oldP.g ** 2 + oldP.f ** 2));
    } else setPlace(nearestInput({ ...pair, f, g }, { x: win.gMin + (sx - planeLeft) / unit, y }, place, pair.lo, pair.hi));
  };
  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest('[data-drag]')) return;
    // On a phone the touch circles overlap, so the nearest center wins, not the handle drawn last.
    const away = (el: Element) => {
      const box = el.getBoundingClientRect();
      return Math.hypot(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2);
    };
    const target = [...event.currentTarget.querySelectorAll('[data-drag]')]
      .reverse()
      .reduce((best, el) => (away(el) < away(best) ? el : best))
      .getAttribute('data-drag');
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
  };

  const trace = (from: number, to: number, px: (at: number) => number, py: (at: number) => number) =>
    Array.from({ length: 121 }, (_, i) => {
      const at = from + ((to - from) * i) / 120;
      return `${i ? 'L' : 'M'} ${px(at).toFixed(2)} ${py(at).toFixed(2)}`;
    }).join(' ');

  const label = (x: number, y: number, text: ReactNode, fill: string, anchor: 'start' | 'middle' | 'end' = 'start') => (
    <text
      x={x}
      y={y + L.font * 0.35}
      textAnchor={anchor}
      fill={fill}
      stroke="var(--math-canvas-bg)"
      strokeWidth={4}
      paintOrder="stroke"
      fontSize={L.font}
      fontWeight={700}
      pointerEvents="none"
    >
      {text}
    </text>
  );

  const handle = (target: string, name: string, cx: number, cy: number, fill: string) => (
    <g data-drag={target} style={{ cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }}>
      <title>{name}</title>
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
      <circle cx={cx} cy={cy} r={narrow ? 6 : 8} fill={fill} stroke="var(--math-handle-ring)" strokeWidth={2.5} />
    </g>
  );

  /** An upright length from one height to another. Below zero it is hatched. A length made by a tangent has a red edge. */
  const bar = (cx: number, from: number, to: number, color: string, isSlope = false) => (
    <rect
      x={cx - L.bar / 2}
      width={L.bar}
      y={Y(Math.max(from, to))}
      height={Math.abs(to - from) * unit}
      fill={to < from ? `url(#${uid}-${color === F ? 'f' : 'g'})` : color}
      fillOpacity={isSlope ? 0.45 : 0.85}
      stroke={isSlope ? SLOPE : color}
      strokeWidth={1.6}
    />
  );

  /**
   * Two bars on the left become two legs on the right. The f bar crosses at its own height.
   * The g bar crosses to the upright axis and turns a quarter turn about the origin, if it stands on the axis.
   */
  const carry = (at: number, top: number, tipG: number, turns = true) => (
    <g fill="none" strokeWidth={1.6} strokeDasharray="3 4">
      <path d={`M ${X(at)} ${Y(top)} H ${U(tipG)}`} stroke={F} />
      {turns && (
        <path
          d={`M ${X(at)} ${Y(tipG)} H ${U(0)} A ${Math.abs(tipG) * unit} ${Math.abs(tipG) * unit} 0 0 1 ${U(tipG)} ${Y(0)}`}
          stroke={G}
        />
      )}
    </g>
  );

  const off = L.bar / 2 + 1;
  const lineGap = L.font * 1.2;
  /** Near 0 and left of it the slope bars crowd the heights, so the names of the heights go above both graphs. */
  const above = id === 'flat' && arrived && place < 0.8;
  /** On the other 0/0 pairs they go to the right, below the bars and the axis numbers, where no graph runs. */
  const under = isZeroOverZero && !above && place < 0.3;
  /** Otherwise the names stand left of the bars, or right of them near the edge, at least one line apart. */
  const nameLeft = above ? place > 0 : !under && X(place) > L.font * 5;
  const underY = Math.min(Math.max(Y(fx), Y(0) + L.font * 1.1) + lineGap, L.h - L.font * 0.6 - lineGap);
  const fNameY = above
    ? Y(Math.max(fx, 0.35)) - lineGap * 1.7
    : under
      ? underY + (gx > fx ? lineGap : 0)
      : clamp(Y(fx) - lineGap * 0.7, L.font, L.h - L.font);
  const gNameRaw = Y(gx) - (nameLeft ? 0 : lineGap * 0.7);
  const gNameY =
    above || under || Math.abs(gNameRaw - fNameY) < lineGap ? fNameY + (gx > fx ? -lineGap : lineGap) : gNameRaw;
  const heightText = (name: string, v: number) =>
    zoom > 1 ? `${name} ${eq(v, 4)} ${numX(v)}` : `${name}${mark} ${eq(v)} ${num(v)}`;
  const barName = (y: number, text: string, color: string) =>
    label(X(place) + (nameLeft ? -1 : 1) * (L.bar + 6), y, text, color, nameLeft ? 'end' : 'start');

  /** Where the path runs past the wall, names on the wall stand on the side of the origin, above their lines. */
  const pastWall = pair.window.gMax > 2.5;
  const wallGap = narrow ? 9 : 13;
  const wallName = (inside: boolean, height: number, text: string, color: string, shift = 0) =>
    label(U(1) + (inside ? -10 : wallGap), Y(height) - (inside ? L.font : 0) + shift, text, color, inside ? 'end' : 'start');

  /**
   * The two slopes as rises over a run of 1 from `at`, and the arrow they make from the point (gBase, fBase).
   * With `moved`, the whole triangle travels to the origin while the left bars travel to x.
   */
  const slopes = (at: number, fBase: number, gBase: number, df: number, dg: number) => {
    const end = at + 1;
    /** Near the right edge the names stand above and below the bars. If g starts above f, its name goes left as well. */
    const crowded = at > 0 && end > win.xMax - 0.65;
    const gLeft = at === 0 && gBase > fBase;
    const [fTop, gTop] = [fBase + df, gBase + dg];
    const [fText, gText] = [`f${slopeMark} ${eq(df)} ${num(df)}`, `g${slopeMark} ${eq(dg)} ${num(dg)}`];
    /** Bars that go down have their names side by side below them, below the numbers on the axis too. */
    const middle = Math.max(X(end), L.font * 6.2);
    const below = clamp(Y(fTop) + L.font * 0.95, Y(0) + L.font * 2.3, L.h - L.font * 0.6);
    return (
      <>
        <g stroke={SLOPE} strokeWidth={2.6} opacity={1 - moved}>
          <line x1={X(at)} y1={Y(fBase)} x2={X(end)} y2={Y(fTop)} />
          <line x1={X(at)} y1={Y(gBase)} x2={X(end)} y2={Y(gTop)} />
        </g>
        {carry(end, fTop, gTop, gBase === 0)}
        {bar(X(end) - off, fBase, fTop, F, true)}
        {bar(X(end) + off, gBase, gTop, G, true)}
        {arrow(gBase, fBase, dg, df)}
        {df < 0 ? (
          <>
            {label(middle - 4, below, fText, F, 'end')}
            {label(middle + 4, below, gText, G)}
          </>
        ) : (
          <>
            {label(X(end) + (crowded ? L.bar : -L.bar - 6), Y(fTop) - (crowded ? L.font : 0), fText, F, 'end')}
            {label(
              X(end) + (gLeft ? -L.bar - 6 : crowded ? L.bar : L.bar + 6),
              crowded ? Y(gBase) + L.font : Y(gTop) + (gLeft ? 0 : L.font * 0.8),
              gText,
              G,
              crowded || gLeft ? 'end' : 'start',
            )}
          </>
        )}
      </>
    );
  };
  /** Slopes as the legs of the direction of a path at (g, f). */
  const arrow = (gBase: number, fBase: number, dg: number, df: number, opacity = 1) => (
    <g opacity={opacity}>
      {bar(U(gBase + dg), fBase, fBase + df, F, true)}
      <line x1={U(gBase)} x2={U(gBase + dg)} y1={Y(fBase)} y2={Y(fBase)} stroke={G} strokeWidth={L.bar * 0.7} strokeOpacity={0.6} />
      <line
        x1={U(gBase)}
        y1={Y(fBase)}
        x2={U(gBase + dg)}
        y2={Y(fBase + df)}
        stroke={SLOPE}
        strokeWidth={3.4}
        markerEnd={`url(#${uid}-tip)`}
      />
    </g>
  );

  const guessed = guess !== null && arrived && ` You guessed ${num(guess)}.`;
  const ratioLabel = ratioText(ratio, limit);
  const pathSlopeText = (
    <Tint color={SLOPE}>
      slope f′/g′ {eq(pathSlope)} {ratioText(pathSlope, limit)}
    </Tint>
  );
  const legs = (
    <>
      <Tint color={F}>
        f′ {eq(dfx)} {num(dfx)}
      </Tint>{' '}
      and{' '}
      <Tint color={G}>
        g′ {eq(dgx)} {num(dgx)}
      </Tint>
    </>
  );
  const slopeText = (
    <Tint color={SLOPE}>
      slope f{mark}/g{mark} {eq(ratio)} {ratioLabel}
    </Tint>
  );

  const caption = () => {
    if (id === 'filled') {
      return here ? (
        <>
          Nothing is 0 here. The heights <Tint color={F}>1</Tint> and <Tint color={G}>2</Tint> give 1/2. The slopes 1 and 1 give the
          arrow, the direction of the path, but the path misses the origin. So the arrow says nothing about the dashed line.{guessed}
        </>
      ) : (
        <>
          The dashed line runs from the origin to P and has {slopeText}. The rule, used without a check, predicts 1.
          Drag x to 0 and see where the line stops.
        </>
      );
    }
    if (here) {
      if (moving) return <>Both slopes are 0 here, so there is no arrow to drag. Move x away from 0 first.</>;
      if (!hasArrow) {
        return (
          <>
            Both heights are 0, and both slopes are 0 too, so they make no arrow: 0/0 again. Yet the path arrives in a clear
            direction, with slope 2. To find that number, use the rule again on the two slopes.{guessed}
          </>
        );
      }
      if (settled) {
        return (
          <>
            Now f′ and g′ are 0 too, but they have slopes of their own, <Tint color={F}>f″ = 1</Tint> and{' '}
            <Tint color={G}>g″ = 0.5</Tint>. So the path of Q arrives with slope 1/0.5 = 2. The tangent at P turned with it, so f/g
            also goes to 2.
          </>
        );
      }
      return (
        <>
          Both heights are 0, so there is no ratio here, only an open ring. But the graphs still have slopes,{' '}
          <Tint color={F}>{num(df)}</Tint> and <Tint color={G}>{num(dg)}</Tint>. Carried across like the heights, they make the arrow
          along which the path arrives. Its line meets the wall at {num(df)}/{num(dg)} = {num(limit)}.{guessed}
        </>
      );
    }
    if (moving) {
      return (
        <>
          The slopes of the two graphs at x, {legs}, are the legs of the arrow at P. The arrow is the tangent of the path, with{' '}
          {pathSlopeText}. Drag its tip until it starts at the origin, and watch the two bars on the left.
        </>
      );
    }
    if (settled) {
      return (
        <>
          The slopes now stand at x as heights, and the arrow is the dashed line from the origin to Q. It is parallel to the tangent
          at P: both have {slopeText}. So the limit of f/g is now the limit of f′/g′, a new 0/0. {arrived ? 'Both lines settle on 2.' : 'Drag x to 0.'}
        </>
      );
    }
    if (!arrived) {
      return (
        <>
          The <Tint color={F}>f bar</Tint> crosses at its own height. The <Tint color={G}>g bar</Tint> turns flat. Together they
          place P, and the dashed line has {slopeText}. Set your guess for x = 0 on the wall, then drag x there.
        </>
      );
    }
    if (id === 'flat') {
      return (
        <>
          The dashed line has {slopeText}. The slopes of the two graphs at x, {legs}, are the legs of the arrow at P. The arrow is the
          tangent, with {pathSlopeText}. Both turn toward 2 as x goes to 0. The inputs x and −x give the same P.
        </>
      );
    }
    return zoom > 1 ? (
      <>
        x = {numX(input)}, enlarged {zoom} times. The path is almost straight, so its chord from the origin, with {slopeText}, almost
        lies on its tangent, with slope {num(limit)}. The wall is still one step away in this picture, so its height is still the slope.
      </>
    ) : (
      <>
        The path goes through the origin, so the dashed line is a chord of it, with {slopeText}. The solid line is the tangent at
        the origin. As x goes to 0, the chord turns into the tangent, as a secant does.
      </>
    );
  };

  const slider = (
    name: string,
    value: number,
    text: string,
    min: number,
    max: number,
    step: number,
    onChange: (value: number) => void,
  ) => (
    <label className="control-field">
      <div className="control-label-row">
        <span>{name}</span>
        <span className="mono-val">{text}</span>
      </div>
      <input
        className="range-slider"
        type="range"
        aria-label={name}
        aria-valuetext={text}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );

  const wholes = (min: number, max: number) =>
    Array.from({ length: Math.floor(max) - Math.ceil(min) + 1 }, (_, i) => Math.ceil(min) + i);
  const pane = (px: (v: number) => number, min: number, max: number) => (
    <>
      <rect x={px(min)} y={0} width={(max - min) * unit} height={L.h} fill="transparent" stroke="var(--math-grid-major)" />
      {wholes(min, max).map((n) => (
        <line key={`v${n}`} x1={px(n)} x2={px(n)} y1={0} y2={L.h} stroke="var(--math-grid-major)" strokeOpacity={0.6} />
      ))}
      {wholes(win.yMin, yMax).map((n) => (
        <line key={`h${n}`} x1={px(min)} x2={px(max)} y1={Y(n)} y2={Y(n)} stroke="var(--math-grid-major)" strokeOpacity={0.6} />
      ))}
      <path d={`M ${px(min)} ${Y(0)} H ${px(max)} M ${px(0)} 0 V ${L.h}`} stroke="var(--math-axis)" strokeWidth={1.5} />
      {wholes(min, max - 0.35)
        .filter((n) => n > 0)
        .map((n) => (
          <g key={`t${n}`}>{label(px(n), Y(0) + L.font * 1.1, num(n / zoom), 'var(--math-axis-label)', 'middle')}</g>
        ))}
    </>
  );

  /** The second use of the rule still belongs to the third ratio. */
  const shown = id === 'again' ? 'flat' : id;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Ratio">
            {(['sine', 'filled', 'flat'] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${shown === key ? 'is-selected' : ''}`}
                aria-pressed={shown === key}
                onClick={() => change(OPENING[key])}
              >
                <MathTex tex={TEX[key].ratio} />
              </button>
            ))}
          </div>
        </div>

        <div className="insight-callout" aria-live="polite" style={{ marginBottom: '0.75rem', display: 'grid' }}>
          <div style={{ gridArea: '1 / 1' }}>{caption()}</div>
          <div aria-hidden="true" style={{ gridArea: '1 / 1', visibility: 'hidden' }}>
            {LONGEST_CAPTION}
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${L.w} ${L.h}`}
            style={{ aspectRatio: `${L.w} / ${L.h}`, touchAction: 'pan-y' }}
            onPointerDown={handlePointerDown}
            onPointerMove={(event) => dragging && drag(event, dragging)}
            onPointerUp={() => setDragging(null)}
            onPointerCancel={() => setDragging(null)}
            role="img"
            aria-label="Left: the graphs of f and g with a bar for each height at x. Right: the point P with coordinates g and f, and the line from the origin to P, whose slope is f over g."
          >
            <defs>
              {[
                ['f', F],
                ['g', G],
              ].map(([name, color]) => (
                <pattern key={name} id={`${uid}-${name}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="5" stroke={color} strokeWidth={3} />
                </pattern>
              ))}
              <clipPath id={`${uid}-left`}>
                <rect x={0} y={0} width={X(win.xMax)} height={L.h} />
              </clipPath>
              <clipPath id={`${uid}-right`}>
                <rect x={planeLeft} y={0} width={L.w - planeLeft} height={L.h} />
              </clipPath>
              <marker id={`${uid}-tip`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 Z" fill={SLOPE} />
              </marker>
            </defs>

            {pane(X, win.xMin, win.xMax)}
            {pane(U, win.gMin, win.gMax)}
            {label(X(win.xMax) - 6, Y(0) + L.font * 1.1, 'x', INPUT, 'end')}
            {label(L.w - 6, Y(0) + L.font * 1.1, `g${mark}`, G, 'end')}
            {label(U(0) - 8, L.font, `f${mark}`, F, 'end')}

            {/* The wall, one step from the origin */}
            <line x1={U(1)} x2={U(1)} y1={0} y2={Y(0)} stroke="var(--math-axis)" strokeWidth={3} strokeOpacity={0.45} />
            {label(U(1), Y(0) + L.font * 2.3, 'wall', 'var(--math-axis-label)', 'middle')}

            {/* Left: two graphs over x */}
            <g clipPath={`url(#${uid}-left)`} fill="none" strokeWidth={2.6}>
              <g opacity={moving ? Math.max(0, 1 - 1.5 * moved) : 1}>
                <path d={trace(win.xMin, win.xMax, X, (at) => Y(g(at)))} stroke={G} />
                <path d={trace(win.xMin, win.xMax, X, (at) => Y(f(at)))} stroke={F} />
              </g>
              {moving && (
                <g opacity={Math.max(0, 1.5 * moved - 0.5)}>
                  <path d={trace(win.xMin, win.xMax, X, (at) => Y(old.dg(at)))} stroke={G} />
                  <path d={trace(win.xMin, win.xMax, X, (at) => Y(old.df(at)))} stroke={F} />
                </g>
              )}
            </g>

            {/* Right: the path of P */}
            <g clipPath={`url(#${uid}-right)`} fill="none">
              {settled && (
                <path d={trace(0, old.hi, (at) => U(old.g(at)), (at) => Y(old.f(at)))} stroke={PATH} strokeOpacity={0.35} strokeWidth={2.6} />
              )}
              <path d={trace(pair.lo, pair.hi, (at) => U(g(at)), (at) => Y(f(at)))} stroke={PATH} strokeWidth={3} />
              {arrived && isZeroOverZero && (
                <line x1={U(-1)} y1={Y(-limit)} x2={U(1)} y2={Y(limit)} stroke={SLOPE} strokeWidth={2.2} strokeOpacity={0.65} />
              )}
            </g>

            {guess !== null && (
              <g>
                <line x1={U(0)} y1={Y(0)} x2={U(1)} y2={Y(guess)} stroke={GUESS} strokeWidth={2} strokeDasharray="2 5" />
                {wallName(
                  pastWall,
                  guess,
                  `guess ${num(guess)}`,
                  'var(--math-axis-label)',
                  Math.abs(guess - ratio) * unit < lineGap ? (guess < ratio ? 1 : -1) * lineGap : 0,
                )}
              </g>
            )}

            {/* The heights at x, carried across */}
            {!moving && !(here && isZeroOverZero) && (
              <>
                {carry(place, fx, gx)}
                {bar(X(place) - off, 0, fx, F)}
                {bar(X(place) + off, 0, gx, G)}
                {bar(U(gx), 0, fx, F)}
                <line x1={U(0)} x2={U(gx)} y1={Y(0)} y2={Y(0)} stroke={G} strokeWidth={L.bar * 0.8} strokeDasharray={gx < 0 ? '5 3' : undefined} />
                <line
                  x1={U(Math.min(gx, 0))}
                  y1={Y(Math.min(fx, 0))}
                  x2={U(Math.max(gx, 1))}
                  y2={Y(Math.max(gx, 1) * ratio)}
                  stroke={SLOPE}
                  strokeWidth={2.6}
                  strokeDasharray="8 5"
                />
                {barName(fNameY, heightText('f', fx / zoom), F)}
                {barName(gNameY, heightText('g', gx / zoom), G)}
              </>
            )}
            {settled && !here && (
              <>
                {arrow(oldP.g, oldP.f, gx, fx, 0.45)}
                <circle cx={U(oldP.g)} cy={Y(oldP.f)} r={5} fill={PATH} fillOpacity={0.6} />
                {label(U(oldP.g) - 10, Y(oldP.f) - L.font * 0.6, 'P', PATH, 'end')}
              </>
            )}

            {/* The slopes at 0, or at x when they are 0 at 0, carried across by the same steps */}
            {here && arrived && hasArrow && slopes(0, f0, g0, df, dg)}
            {here && arrived && !hasArrow && label(X(0.5), Y(0) + L.font * 2.4, 'f′ = 0, g′ = 0', SLOPE, 'middle')}
            {!here && (moving || (id === 'flat' && arrived)) && (
              <>
                {moved > 0 && arrow(gx, fx, dgx, dfx, 0.45)}
                {slopes(place - moved, fx * (1 - moved), gx * (1 - moved), dfx, dgx)}
              </>
            )}

            {/* What the wall reads */}
            {moving ? null : here && isZeroOverZero ? (
              <circle cx={U(1)} cy={Y(limit)} r={narrow ? 5 : 7} fill="var(--math-canvas-bg)" stroke={SLOPE} strokeWidth={2.6} />
            ) : (
              <circle cx={U(1)} cy={Y(ratio)} r={narrow ? 4.5 : 6} fill={SLOPE} stroke="var(--math-handle-ring)" strokeWidth={1.5} />
            )}
            {!moving && wallName(pastWall, ratio, here && isZeroOverZero ? `→ ${num(limit)}` : `${narrow ? '' : 'slope '}${ratioLabel}`, SLOPE, id === 'flat' && arrived && !here ? -L.font * 0.9 : 0)}
            {guess !== null && !arrived && handle('guess', 'Your guess on the wall', U(1), Y(guess), GUESS)}
            {handle('p', settled ? 'Q, the point (g′, f′)' : 'P, the point (g, f)', U(gx), Y(fx), PATH)}
            {/* Near the wall, P is named on its free side, away from the guess. Q has P's old arrow there. */}
            {!settled && !pastWall && gx > 0.6 && gx <= 1
              ? label(U(gx) - 10, Y(fx) - L.font * 0.8, 'P', PATH, 'end')
              : label(U(gx) + (gx < 0 ? -12 : 12), Math.min(Y(fx) + L.font, L.h - L.font * 0.6), settled ? 'Q' : 'P', PATH, gx < 0 ? 'end' : 'start')}
            {moving && !here && handle('arrow', 'The arrow made by the two slopes', U(gx * (1 - moved) + dgx), Y(fx * (1 - moved) + dfx), SLOPE)}
            {handle('x', 'The input x', X(place), Y(0), INPUT)}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: F }} />
            <MathTex tex={TEX[moving ? 'flat' : id].f} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: G }} />
            <MathTex tex={TEX[moving ? 'flat' : id].g} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: PATH }} />
            {settled ? 'path of Q = (g′, f′); pale: path of P' : 'path of P = (g, f)'}
          </span>
        </div>

        <div className="viz-controls-row">
          {slider('Move x', place, `x = ${numX(input)}`, pair.lo, pair.hi, 0.02, setPlace)}
          {guess !== null && !arrived && slider('Your guess at x = 0', guess, num(guess), 0, 2.2, 0.05, setGuess)}
          {id === 'again' &&
            slider(
              'Slide the arrow',
              moved,
              moved === 0 ? 'at P' : moved === 1 ? 'at the origin' : `${Math.round(moved * 100)}%`,
              0,
              1,
              0.05,
              setMoved,
            )}
          {arrived && id === 'sine' && (
            <div className="control-field">
              <div className="control-label-row">
                <span>Come closer and enlarge</span>
              </div>
              <div className="zoom-presets" role="group" aria-label="Come closer and enlarge">
                {[1, 5, 20].map((z) => (
                  <button
                    key={z}
                    type="button"
                    className={`btn btn-sm ${zoom === z ? 'is-selected' : ''}`}
                    aria-pressed={zoom === z}
                    // The point keeps its place in the picture, so x becomes smaller by the same factor.
                    onClick={() => change({ zoom: z, place: place || START.place })}
                  >
                    {z}×
                  </button>
                ))}
              </div>
            </div>
          )}
          {arrived && id === 'flat' && (
            <div className="control-field">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => change(OPENING.again)}>
                Use the rule again
              </button>
            </div>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">A ratio is the slope of a line to P</h2>
        </div>

        <div className="prompt-list">
          {PROMPTS.map((prompt, i) => (
            <button
              key={prompt.title}
              type="button"
              className={`prompt-card ${activePrompt === i ? 'is-active' : ''}`}
              onClick={() => {
                setState(prompt.setup);
                setActivePrompt(i);
              }}
            >
              <span className="prompt-title">{prompt.title}</span>
              <span className="prompt-desc">{prompt.description}</span>
            </button>
          ))}
        </div>

        {/* The answer would give away the prediction. */}
        {arrived && (
          <div className="math-readout-box">
            <MathTex tex={TEX[moving ? 'flat' : id].rule} />
            <span>
              {isZeroOverZero
                ? 'This is not the quotient rule. The rule takes the slope of f and the slope of g separately. It does not take the slope of f/g.'
                : 'Check for 0/0 first. Here the heights already give the answer, so the slopes may not replace them.'}{' '}
              The rule also works when both heights grow without bound, ∞/∞, and as x → ∞. It works on no other
              quotient. A form such as 0·∞ must first be rewritten as 0/0 or ∞/∞: x ln x = ln x/(1/x).
            </span>
          </div>
        )}
      </aside>
    </div>
  );
}

export default LhopitalsRuleViz;
