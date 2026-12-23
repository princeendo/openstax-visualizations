import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, buildTicks, chooseGridStep, clamp, createPlotTransform, formatNum } from '../shared/plot';
import { clusterRoots, evaluateCubic, HOME, intervalSigns, powerTex, ROOT_LIMIT, samplePath, stripReach, trim, zoomView, type Roots } from './math';

const PHONE = '(max-width: 640px)';
const STEP = 0.05;
const TOP = 32;

/** `left` holds the factor names and `right` their values at x; everything between shares one x-axis. */
const WIDE = { w: 760, left: 84, right: 76, graph: 262, strip: 46, font: 14 };
const TALL = { w: 360, left: 68, right: 66, graph: 210, strip: 40, font: 12 };

interface Scene { roots: Roots; c: number; x: number; zoom: number; about: number; guess: number[] | null }

const PROMPTS: Array<Scene & { title: string; text: string }> = [
  {
    title: '1. Walk x past each root',
    text: 'Drag x from left to right. Each time p changes sign, what changed in the strips?',
    roots: [-2, 0, 1.5], c: 0.4, x: -2.5, zoom: 0, about: -2, guess: null,
  },
  {
    title: '2. Slide two roots together',
    text: 'Predict first: if the root at 0 joins the one at −2, will the curve still cross there? Then bring the third root to the same place.',
    roots: [-2, 0, 1.5], c: 0.4, x: -1, zoom: 0, about: -2, guess: null,
  },
  {
    title: '3. Predict the signs',
    text: 'Two factors are zero at −1 and one is zero at 1.8. The curve is hidden. Mark + or − in the last row, then show it.',
    roots: [-1, -1, 1.8], c: 0.35, x: 0.5, zoom: 0, about: -1, guess: [0, 0, 0],
  },
  {
    title: '4. Zoom in on a root',
    text: 'Move Zoom to the right. Which strip becomes nearly level? What shape is left at −1? Try 1.8 as well.',
    roots: [-1, -1, 1.8], c: 0.35, x: -2, zoom: 0, about: -1, guess: null,
  },
  {
    title: '5. Zoom out until the roots meet',
    text: 'Predict what the curve looks like from far away. Then move Zoom to the left and compare the three strips.',
    roots: [-2, 0, 1.5], c: 0.4, x: 2, zoom: 0, about: 0, guess: null,
  },
];

const SHAPES = ['', 'line', 'parabola', 'cubic'];
const tidy = (value: number, digits = 2) => String(Number(formatNum(value, digits))).replace('-', '−');
const glyph = (sign: number) => (sign > 0 ? '+' : sign < 0 ? '−' : '?');
const signColor = (sign: number) => (sign > 0 ? 'var(--math-area)' : sign < 0 ? 'var(--math-tangent)' : 'var(--math-axis-label)');
const factorName = (r: number) => (r === 0 ? 'x' : `x ${r > 0 ? '−' : '+'} ${tidy(Math.abs(r))}`);

export function FunctionFamiliesViz() {
  const [scene, setScene] = useState<Scene>(PROMPTS[0]);
  const [prompt, setPrompt] = useState(PROMPTS[0].title);
  const [revealed, setRevealed] = useState(false);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  const svgRef = useRef<SVGSVGElement>(null);
  /** The root being dragged, or 'x'. */
  const drag = useRef<number | 'x' | null>(null);

  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const { roots, c, zoom, guess } = scene;
  const predicting = guess !== null && !revealed;
  const canMoveRoots = zoom === 0 && !predicting;
  const clusters = clusterRoots(roots);
  const focus = clusters.reduce((a, b) => (Math.abs(b.x - scene.about) < Math.abs(a.x - scene.about) ? b : a));
  const { match, half, center, close, bounds } = zoomView(roots, c, focus, zoom);
  const far = zoom <= -0.7;

  const L = phone ? TALL : WIDE;
  const plotW = L.w - L.left - L.right;
  const plot = createPlotTransform(bounds, plotW, L.graph);
  const px = plot.toScreenX;
  const axisY = TOP + L.graph / 2;
  const stripsY = TOP + L.graph + 26;
  const pitch = L.strip + 5;
  const scaleY = stripsY + 3 * pitch;
  const productY = scaleY + 30;
  const flipsY = productY + 34 + 18;
  const height = flipsY + 10;

  // x is kept as a place in the view, so zooming carries it along with the picture.
  const x = center + scene.x * (half / HOME.x);
  const p = evaluateCubic(roots, c, x);
  const atRoot = roots.some((r) => Math.abs(x - r) < half * 1e-6);
  const digits = half > 20 ? 1 : Math.max(2, Math.ceil(-Math.log10(half / 76)));
  const value = (v: number) => {
    const size = Math.abs(v);
    if (size < 1e-9) return '0';
    if (size < 1e-4) return '≈ 0';
    return (size < 0.1 ? String(Number(v.toPrecision(2))) : formatNum(v, size >= 1000 ? 0 : size >= 100 ? 1 : size >= 1 ? Math.min(digits, 4) : digits)).replace('-', '−');
  };

  const stripMid = (i: number) => stripsY + i * pitch + L.strip / 2;
  const stripLineY = (i: number, v: number) =>
    stripMid(i) - ((v - roots[i]) / stripReach(roots[i], half, center, zoom)) * (L.strip / 2 - 3);

  const edges = [bounds.xMin, ...clusters.map((r) => r.x).filter((r) => r > bounds.xMin && r < bounds.xMax), bounds.xMax];
  const columns = edges.slice(1).map((end, i) => {
    const mid = (edges[i] + end) / 2;
    return { start: px(edges[i]), end: px(end), mid, at: px(mid), sign: Math.sign(evaluateCubic(roots, c, mid)) };
  });

  /** Centre of a sign in its column, moved aside when the x line would cover it. */
  const beside = (at: number, room = 15) => {
    const d = at - px(x);
    return Math.abs(d) < room ? px(x) + (d < 0 ? -room : room) : at;
  };

  const change = (next: Partial<Scene>) => {
    setScene((s) => ({ ...s, guess: null, ...next }));
    setRevealed(false);
  };
  const load = (next: Scene, title: string) => {
    setScene(next);
    setPrompt(title);
    setRevealed(false);
  };
  const moveRoot = (i: number, raw: number) => {
    const next = clamp(Math.round(raw / STEP) / 20, -ROOT_LIMIT, ROOT_LIMIT);
    change({ roots: roots.map((r, j) => (j === i ? next + 0 : r)) as Roots, about: next });
  };
  const moveX = (raw: number) => setScene((s) => ({ ...s, x: clamp(raw, -HOME.x, HOME.x) }));

  const toPlot = (event: PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return ((event.clientX - rect.left) / rect.width) * L.w - L.left;
  };
  const follow = (event: PointerEvent) => {
    const at = toPlot(event);
    if (drag.current === 'x') {
      // Stop exactly on a root, where one factor is zero.
      const root = clusters.find((r) => Math.abs(px(r.x) - at) < 5);
      const place = (at / plotW) * 2 * HOME.x - HOME.x;
      moveX(root ? ((root.x - center) / half) * HOME.x : Math.round(place / STEP) / 20);
    } else if (drag.current !== null) {
      const i = drag.current;
      const other = roots.find((r, j) => j !== i && Math.abs(px(r) - at) < 9);
      moveRoot(i, other ?? plot.toWorldX(at));
    }
  };
  const grab = (event: PointerEvent, what: number | 'x') => {
    event.stopPropagation();
    svgRef.current!.setPointerCapture(event.pointerId);
    drag.current = what;
    if (what === 'x') follow(event);
  };
  const release = () => { drag.current = null; };

  const onArrows = (event: KeyboardEvent, now: number, limit: number, move: (v: number) => void) => {
    const next: Record<string, number> = {
      ArrowRight: now + STEP, ArrowUp: now + STEP, ArrowLeft: now - STEP, ArrowDown: now - STEP,
      PageUp: now + 0.5, PageDown: now - 0.5, Home: -limit, End: limit,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    move(clamp(Math.round(next[event.key] / STEP) / 20, -limit, limit));
  };

  const mark = (i: number) => setScene((s) => ({ ...s, guess: s.guess!.map((g, j) => (j === i ? (g === 1 ? -1 : 1) : g)) }));

  const curve = buildPolylinePath(samplePath((v) => evaluateCubic(roots, c, v), plot), plot);
  const guide = buildPolylinePath(samplePath((v) => match.k * (v - match.at) ** match.power, plot), plot);
  const factorTex = `p(x) = ${powerTex(c, clusters.map((r) => ({ at: r.x, power: r.multiplicity })))}`;

  const matchTex = powerTex(match.k, [match]);

  const ticks = (min: number, max: number, minPx: number, size: number) => {
    const step = chooseGridStep(max - min);
    const every = Math.ceil(minPx / ((step / (max - min)) * size));
    return buildTicks(min, max, step).map((v) => ({
      v, label: Math.round(v / step) % every === 0 ? String(Number(v.toPrecision(6))).replace('-', '−').replace(/^−?\d*\.?\d*e.*$/, '0') : '',
    }));
  };

  // What the student should be able to say about the current state.
  const minuses = roots.filter((r) => x < r).length + (c < 0 ? 1 : 0);
  const count = atRoot
    ? `At x = ${tidy(x, digits)} a factor is 0, so the product is 0.`
    : `At x = ${tidy(x, digits)} there ${minuses === 1 ? 'is 1 minus sign' : `are ${minuses === 0 ? 'no' : minuses} minus signs`}${c < 0 ? ', counting c' : ''}. ${minuses === 0 ? 'So' : `${minuses % 2 ? 'An odd' : 'An even'} number, so`} p(x) is ${p > 0 ? 'positive' : 'negative'}.`;
  const multiple = clusters.find((r) => r.multiplicity > 1);
  const together = multiple?.multiplicity === 2
    ? `At ${tidy(multiple.x)} two factors change sign together. The changes cancel, so the curve touches the axis and turns back. `
    : multiple
      ? `At ${tidy(multiple.x)} all three factors change sign. Two changes cancel and one is left, so the curve crosses. It is flat there because all three factors are near 0. `
      : '';
  const others = roots.filter((r) => Math.abs(r - focus.x) > 1e-6);
  const endBehavior = () => {
    const ratio = p / (c * x ** 3);
    if (Math.abs(ratio - 1) <= 0.1) return `So p(x) is close to c · x · x · x. At x = ${tidy(x, 1)}, p(x) is ${formatNum(ratio)} times cx³.`;
    return `${Math.abs(x) > 1 ? `But at x = ${tidy(x, 1)}, p(x) is ${tidy(ratio)} times cx³, so they are not close yet.` : 'But x is still near the roots.'} Move x farther out${zoom > -1 ? ', or zoom out,' : ''} and p(x) ÷ cx³ approaches 1.`;
  };
  const note = () => {
    if (predicting) return 'Click each ? in the last row. Click again to change your mark.';
    if (guess) {
      const right = intervalSigns(roots, c).every((s, i) => s === guess[i]);
      return `${right ? 'Your signs are right.' : `You marked ${guess.map(glyph).join(', ')}. The signs are ${intervalSigns(roots, c).map(glyph).join(', ')}.`} Two strips change sign at −1, so the product does not. Only one changes at 1.8, so the product does too.`;
    }
    if (zoom > 0 && others.length === 0) return 'All three factors are the same here, so p is a shifted cubic power. Closer in, it is still a cubic.';
    if (zoom > 0) {
      return close
        ? `This close to ${tidy(focus.x)}, ${others.map((r) => `${factorName(r)} stays near ${tidy(focus.x - r)}`).join(' and ')}. ${others.length === 1 ? 'It acts' : 'They act'} like ${others.length === 1 ? 'a constant' : 'constants'}. Only the ${focus.multiplicity === 1 ? 'factor that is' : 'two factors that are'} 0 here ${focus.multiplicity === 1 ? 'shapes' : 'shape'} the curve, so it looks like a ${SHAPES[focus.multiplicity]}.`
        : `Keep going. The strips that are not 0 at ${tidy(focus.x)} are getting level.`;
    }
    if (zoom < 0) {
      return far
        ? `From here the roots are almost at one place, and the three strips are almost the same line, y = x. ${endBehavior()}`
        : 'Keep going. The three strips are getting more alike.';
    }
    return together + count;
  };

  const text = { fontFamily: 'var(--font-mono)', fontSize: L.font, fill: 'var(--math-axis-label)' };
  const halo = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 5, strokeLinejoin: 'round' as const };
  const knob = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };

  /** Shared handle for a root, on the graph and on its strip. */
  const rootHandle = (i: number, y: number, where: 'graph' | 'strip') => (
    <g
      key={i}
      style={{ cursor: canMoveRoots ? 'ew-resize' : undefined }}
      onPointerDown={canMoveRoots ? (e) => grab(e, i) : undefined}
      {...(where === 'strip' && canMoveRoots && {
        role: 'slider', tabIndex: 0, 'aria-label': `Root ${i + 1}, where its factor changes sign`,
        'aria-valuemin': -ROOT_LIMIT, 'aria-valuemax': ROOT_LIMIT, 'aria-valuenow': roots[i],
        onKeyDown: (e: KeyboardEvent) => onArrows(e, roots[i], ROOT_LIMIT, (v) => moveRoot(i, v)),
      })}
    >
      {canMoveRoots && <circle cx={px(roots[i])} cy={y} r={where === 'graph' ? 20 : L.strip / 2} fill="transparent" />}
      <circle cx={px(roots[i])} cy={y} r={canMoveRoots ? 7.5 : 4} fill="var(--math-secant)" {...knob} />
    </g>
  );

  const flipLabels: Array<{ x: number; n: number }> = [];
  for (const r of clusters) {
    if (r.x <= bounds.xMin || r.x >= bounds.xMax) continue;
    flipLabels.push({ x: Math.max(px(r.x), (flipLabels.at(-1)?.x ?? -99) + 13), n: r.multiplicity });
  }

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          {predicting ? (
            <>
              <span>Mark each ? in the last row.</span>
              <button type="button" className="btn btn-sm btn-primary" disabled={guess.includes(0)} style={{ opacity: guess.includes(0) ? 0.45 : 1 }} onClick={() => setRevealed(true)}>
                Show the curve
              </button>
            </>
          ) : (
            <div className="preset-pills" role="group" aria-label="View">
              <button type="button" className={`btn btn-sm ${zoom < 0 ? 'is-selected' : ''}`} aria-pressed={zoom < 0} onClick={() => change({ zoom: -1 })}>Far out</button>
              <button type="button" className={`btn btn-sm ${zoom === 0 ? 'is-selected' : ''}`} aria-pressed={zoom === 0} onClick={() => change({ zoom: 0 })}>All roots</button>
              {clusters.map((r) => {
                const on = zoom > 0 && r === focus;
                return (
                  <button key={r.x} type="button" className={`btn btn-sm ${on ? 'is-selected' : ''}`} aria-pressed={on} onClick={() => change({ zoom: 1, about: r.x })}>
                    Close to {tidy(r.x)}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${L.w} ${height}`}
            style={{ aspectRatio: `${L.w} / ${height}`, touchAction: 'pan-y', cursor: 'ew-resize' }}
            onPointerDown={(e) => grab(e, 'x')}
            onPointerMove={follow}
            onPointerUp={release}
            onPointerCancel={release}
            role="group"
            aria-label="A cubic, and below it on the same x-axis the sign of each factor and of their product"
          >
            <defs>
              <clipPath id="families-plot"><rect y={TOP} width={plotW} height={L.graph} /></clipPath>
              <clipPath id="families-above"><rect y={TOP} width={plotW} height={L.graph / 2} /></clipPath>
              <clipPath id="families-below"><rect y={axisY} width={plotW} height={L.graph / 2} /></clipPath>
              <clipPath id="families-column"><rect width={plotW} height={height} /></clipPath>
            </defs>

            <g transform={`translate(${L.left} 0)`}>
              {/* Grid */}
              {ticks(bounds.xMin, bounds.xMax, phone ? 48 : 40, plotW).map(({ v }) => (
                <line key={v} x1={px(v)} x2={px(v)} y1={TOP} y2={TOP + L.graph} stroke="var(--math-grid-major)" />
              ))}
              {ticks(bounds.yMin, bounds.yMax, 18, L.graph).map(({ v, label }) => (
                <g key={v}>
                  <line x2={plotW} y1={TOP + plot.toScreenY(v)} y2={TOP + plot.toScreenY(v)} stroke="var(--math-grid-major)" />
                  <text x={-7} y={TOP + plot.toScreenY(v) + 4} textAnchor="end" {...text}>{label}</text>
                </g>
              ))}
              <line x2={plotW} y1={axisY} y2={axisY} stroke="var(--math-axis)" strokeWidth={1.6} />

              {/* The cubic, shaded by the sign of its height */}
              {!predicting && (
                <>
                  {[1, -1].map((s) => (
                    <g key={s} clipPath={`url(#families-${s > 0 ? 'above' : 'below'})`}>
                      <path transform={`translate(0 ${TOP})`} d={`${curve} L ${plotW} ${L.graph / 2} L 0 ${L.graph / 2} Z`} fill={signColor(s)} fillOpacity={0.2} />
                    </g>
                  ))}
                  <g clipPath="url(#families-plot)">
                    <g transform={`translate(0 ${TOP})`} fill="none" stroke="var(--math-curve)">
                      {zoom !== 0 && <path d={guide} strokeWidth={8} strokeOpacity={0.38} strokeDasharray="12 7" />}
                      <path d={curve} strokeWidth="var(--math-curve-width)" strokeLinejoin="round" />
                    </g>
                  </g>
                </>
              )}

              {/* One strip per factor: the line y = x − r, below zero and then above it */}
              {roots.map((r, i) => {
                const y = stripsY + i * pitch;
                const mid = stripMid(i);
                const cut = clamp(px(r), 0, plotW);
                return (
                  <g key={i}>
                    <text x={-8} y={mid + 4} textAnchor="end" {...text}>{factorName(r)}</text>
                    {[-1, 1].map((s) => {
                      const [a, b] = s < 0 ? [0, cut] : [cut, plotW];
                      const [ya, yb] = [stripLineY(i, plot.toWorldX(a)), stripLineY(i, plot.toWorldX(b))];
                      return b > a && (
                        <g key={s} fill={signColor(s)}>
                          <rect x={a} y={y} width={b - a} height={L.strip} fillOpacity={0.09} />
                          <path d={`M${a} ${mid} L${a} ${ya} L${b} ${yb} L${b} ${mid} Z`} fillOpacity={0.27} />
                          <path d={`M${a} ${ya} L${b} ${yb}`} stroke={signColor(s)} strokeWidth={2} />
                        </g>
                      );
                    })}
                    <line x2={plotW} y1={mid} y2={mid} stroke="var(--math-axis)" strokeOpacity={0.6} />
                    {/* The line is below zero where the factor is negative, so its sign goes above, and the reverse */}
                    {columns.map((col) => col.end - col.start > 22 && (
                      <text key={col.at} x={beside(col.at, close && r !== focus.x ? L.font * 2.5 : 15)} y={mid + 6 + Math.sign(col.mid - r) * L.strip * 0.26} textAnchor="middle" {...text} {...halo} fontSize={L.font + (close && r !== focus.x ? 2 : 6)} fontWeight={700} fill={signColor(col.mid - r)}>
                        {close && r !== focus.x ? `≈ ${tidy(focus.x - r)}` : glyph(col.mid - r)}
                      </text>
                    ))}
                    <text x={plotW + 6} y={mid + 5} {...text} fontWeight={700} fill={signColor(value(x - r) === '0' ? 0 : x - r)}>{value(x - r)}</text>
                  </g>
                );
              })}

              {/* c is a factor too, but it never changes sign */}
              <rect y={scaleY} width={plotW} height={22} fill={signColor(c)} fillOpacity={0.16} />
              {columns.map((col) => col.end - col.start > 22 && (
                <text key={col.at} x={beside(col.at)} y={scaleY + 17} textAnchor="middle" {...text} {...halo} fontSize={L.font + 6} fontWeight={700} fill={signColor(c)}>{glyph(c)}</text>
              ))}
              <text x={-8} y={scaleY + 16} textAnchor="end" {...text}>c</text>
              <text x={plotW + 6} y={scaleY + 16} {...text} fontWeight={700} fill={signColor(c)}>{tidy(c)}</text>

              {/* The product, read down each column like a multiplication */}
              <line x1={-L.left + 8} x2={plotW + L.right - 8} y1={productY - 4} y2={productY - 4} stroke="var(--math-axis)" strokeWidth={1.4} />
              <text x={-8} y={productY + 22} textAnchor="end" {...text} fontWeight={700} fill="var(--text-primary)">p(x)</text>
              {!predicting && (
                <text x={plotW + 6} y={productY + 22} {...text} fontWeight={700} fill={signColor(atRoot ? 0 : p)}>{atRoot ? '0' : value(p)}</text>
              )}
              {!predicting && columns.map((col) => (
                <g key={col.at} fill={signColor(col.sign)}>
                  <rect x={col.start} y={productY} width={col.end - col.start} height={34} fillOpacity={0.34} />
                  {col.end - col.start > 22 && (
                    <text x={beside(col.at)} y={productY + 25} textAnchor="middle" {...text} {...halo} fontSize={L.font + 10} fontWeight={700} fill={signColor(col.sign)}>{glyph(col.sign)}</text>
                  )}
                </g>
              ))}

              {/* Plumb lines from each root down to the product */}
              <g clipPath="url(#families-column)" pointerEvents="none">
                {clusters.map((r) => (
                  <line key={r.x} x1={px(r.x)} x2={px(r.x)} y1={predicting ? TOP : axisY} y2={productY + 34} stroke="var(--math-secant)" strokeWidth={1.2 + r.multiplicity * 0.6} strokeDasharray="5 4" />
                ))}
              </g>
              {/* x numbers sit between the graph and the strips because both use them */}
              {ticks(bounds.xMin, bounds.xMax, phone ? 48 : 40, plotW).map(({ v, label }) => px(v) > 6 && px(v) < plotW - 6 && (
                <text key={v} x={px(v)} y={TOP + L.graph + 17} textAnchor="middle" {...text} {...halo}>{label}</text>
              ))}
              {!predicting && (
                <>
                  <text x={-8} y={flipsY} textAnchor="end" {...text}>changes</text>
                  {flipLabels.map((f) => (
                    <text key={f.x} x={f.x} y={flipsY} textAnchor="middle" {...text} fontWeight={700} fill="var(--math-secant)">{f.n}</text>
                  ))}
                </>
              )}
              {guess && revealed && columns.map((col, i) => guess[i] !== col.sign && (
                <text key={col.at} x={col.at} y={flipsY} textAnchor="middle" {...text} fill="var(--math-axis)">you: {glyph(guess[i])}</text>
              ))}

              {/* x, and what each factor gives there */}
              <g pointerEvents="none" stroke="var(--math-parameter)">
                <line x1={px(x)} x2={px(x)} y1={16} y2={productY + 34} strokeWidth={1.6} />
                <g fill="var(--math-parameter)" {...knob}>
                  {roots.map((_, i) => <circle key={i} cx={px(x)} cy={stripLineY(i, x)} r={4.5} />)}
                </g>
                {!predicting && (
                  <g clipPath="url(#families-plot)">
                    <line x1={px(x)} x2={px(x)} y1={axisY} y2={TOP + clamp(plot.toScreenY(p), -20, L.graph + 20)} stroke={signColor(p)} strokeWidth={5} />
                    <circle cx={px(x)} cy={TOP + clamp(plot.toScreenY(p), -20, L.graph + 20)} r={5.5} fill="var(--math-curve)" {...knob} />
                  </g>
                )}
              </g>

              {predicting && columns.map((col, i) => (
                <g
                  key={col.at} role="button" tabIndex={0} style={{ cursor: 'pointer' }}
                  aria-label={`Sign of p from ${tidy(edges[i], 1)} to ${tidy(edges[i + 1], 1)}: ${guess[i] === 0 ? 'not marked' : guess[i] > 0 ? 'plus' : 'minus'}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => mark(i)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    mark(i);
                  }}
                >
                  <rect x={col.start + 3} y={productY + 1} width={col.end - col.start - 6} height={32} rx={5} fill="var(--math-canvas-bg)" stroke="var(--math-axis)" strokeDasharray="4 3" />
                  <text x={col.at} y={productY + 25} textAnchor="middle" {...text} fontSize={L.font + 10} fontWeight={700} fill={signColor(guess[i])}>{glyph(guess[i])}</text>
                </g>
              ))}

              {/* Root handles */}
              <g clipPath="url(#families-column)">
                {roots.map((_, i) => rootHandle(i, axisY, 'graph'))}
                {roots.map((_, i) => rootHandle(i, stripMid(i), 'strip'))}
              </g>
              {zoom >= 0 && clusters.map((r, i) => {
                if (r.x <= bounds.xMin || r.x >= bounds.xMax) return null;
                const near = (other?: { x: number }) => other !== undefined && Math.abs(px(other.x) - px(r.x)) < L.font * 6;
                const [left, right] = [near(clusters[i - 1]), near(clusters[i + 1])];
                // Put the number on the side the curve leaves empty, or away from a close neighbour.
                // While the curve is hidden, use one side for all: the empty side would give it away.
                const k = zoomView(roots, c, r, 1).match.k;
                const side = predicting ? 1 : left || right ? Number(left) - Number(right) : r.multiplicity === 2 ? 0 : k > 0 ? 1 : -1;
                const above = !predicting && (side === 0 ? left || k < 0 : r.multiplicity === 2 ? k < 0 : side * k < 0);
                return (
                  <text
                    key={r.x} x={px(r.x) + side * 9} y={axisY + (above ? -15 : 24)} pointerEvents="none"
                    textAnchor={side === 0 ? 'middle' : side > 0 ? 'start' : 'end'} {...text} {...halo} fontWeight={700} fill="var(--math-secant)"
                  >
                    {tidy(r.x)}{r.multiplicity > 1 && ` (×${r.multiplicity})`}
                  </text>
                );
              })}

              <g
                role="slider" tabIndex={0} aria-label="Input x" aria-valuemin={bounds.xMin} aria-valuemax={bounds.xMax} aria-valuenow={Number(x.toFixed(4))}
                aria-valuetext={predicting ? `x = ${tidy(x, digits)}` : `x = ${tidy(x, digits)}, p(x) = ${atRoot ? '0' : value(p)}`}
                onPointerDown={(e) => grab(e, 'x')}
                onKeyDown={(e) => onArrows(e, scene.x, HOME.x, moveX)}
              >
                <circle cx={px(x)} cy={16} r={20} fill="transparent" />
                <circle cx={px(x)} cy={16} r={8} fill="var(--math-parameter)" {...knob} />
                <text x={px(x) + (scene.x > 2.2 ? -14 : 14)} y={21} textAnchor={scene.x > 2.2 ? 'end' : 'start'} {...text} fontWeight={700} fill="var(--math-parameter)">x = {tidy(x, digits)}</text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ background: 'var(--math-curve)' }} /><MathTex tex={factorTex} /></span>
          {zoom !== 0 && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ height: 7, opacity: 0.45, background: 'var(--math-curve)' }} />
              {zoom > 0 && others.length > 0 ? (
                <span>
                  <MathTex tex={`y = ${trim(c)} \\cdot {}`} />
                  {/* The constants keep the look they have in their strips */}
                  {others.map((r, i) => (
                    <span key={i} style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: signColor(focus.x - r) }}>({tidy(focus.x - r)})</span>
                  ))}
                  <MathTex tex={`{} \\cdot ${powerTex(1, [match])}`} />{' '}
                  <MathTex tex={`${Math.abs(Number(trim(match.k)) - match.k) < 1e-9 ? '=' : '\\approx'} ${matchTex}`} />
                </span>
              ) : <MathTex tex={`y = ${matchTex}`} />}
            </span>
          )}
          <span>Numbers on the right are values at x. “Changes” counts the factors that change sign at a root. {zoom > 0 ? 'Zooming in stretches each strip to fit.' : 'All three strips use the same vertical scale.'}</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: phone ? '1fr' : '2fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row"><span>Zoom</span><span>far out ← all roots → close to {tidy(focus.x)}</span></div>
            <input
              className="range-slider" type="range" min={-1} max={1} step={0.02} value={zoom} disabled={predicting} aria-label="Zoom"
              onChange={(e) => change({ zoom: Number(e.target.value), about: focus.x })}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row"><span>Scale c</span><span className="mono-val">{tidy(c)}</span></div>
            <input
              className="range-slider" type="range" min={-1} max={1} step={0.05} value={c} disabled={predicting} aria-label="Scale c"
              // c = 0 would not be a cubic, so step over it.
              onChange={(e) => change({ c: Number(e.target.value) || (c > 0 ? -0.05 : 0.05) })}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Every factor changes sign once</h2>
        <div className="insight-callout" aria-live="polite">{note()}</div>
        <div className="prompt-list">
          {PROMPTS.map((item) => (
            <button key={item.title} type="button" className={`prompt-card ${prompt === item.title ? 'is-active' : ''}`} onClick={() => load(item, item.title)}>
              <span className="prompt-title">{item.title}</span>
              <span className="prompt-desc">{item.text}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default FunctionFamiliesViz;
