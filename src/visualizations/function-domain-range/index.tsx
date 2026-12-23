import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import { BOUNDS, flatten, RELATIONS, type Axis, type Point, type Relation } from './math';

const PROBE_MAX = 4;
const MARK_MAX: Record<Axis, number> = { x: 4, y: BOUNDS.yMax };
const LAYER_GAP = 4;
const AXES: Axis[] = ['x', 'y'];
const AXIS_COLOR: Record<Axis, string> = { x: 'var(--math-secant)', y: 'var(--math-area)' };
// Secondary points on the curve. A circle filled with the background would mean a missing value.
const CURVE_TINT = 'color-mix(in srgb, var(--math-curve) 60%, var(--math-canvas-bg))';
const SHADOW_NAME: Record<Axis, string> = { x: 'Domain', y: 'Range' };

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (value: number, digits?: number) => formatNum(value, digits).replace('-', '−');
const markText = (axis: Axis, value: number) =>
  value === MARK_MAX[axis] && axis === 'y' ? 'the top edge' : num(value, 1);

export function FunctionDomainRangeViz() {
  const [relation, setRelation] = useState(RELATIONS[0]);
  const [probeX, setProbeX] = useState(1);
  // −1 is flat on the x-axis, 0 is the graph, 1 is flat on the y-axis.
  const [press, setPress] = useState(0);
  const [goal, setGoal] = useState<number | null>(null);
  const [landed, setLanded] = useState<Record<Axis, boolean>>({ x: false, y: false });
  const [lastAxis, setLastAxis] = useState<Axis | null>(null);
  const [marks, setMarks] = useState(relation.predict.start);
  const [width, setWidth] = useState(700);
  const svgRef = useRef<SVGSVGElement | null>(null);
  // What is being dragged, and the distance from the finger to it.
  const drag = useRef<{ target: 'probe' | number; grip: number } | null>(null);

  // Draw at the real size, so labels stay readable on a phone.
  useLayoutEffect(() => {
    const svg = svgRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(svg);
    // A touch on a handle drags it; a touch anywhere else scrolls the page.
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
    if (goal === null) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05) * 0.6;
      last = now;
      setPress((p) => p + clamp(goal - p, -dt, dt));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [goal]);

  useEffect(() => {
    if (press === goal) setGoal(null);
    if (Math.abs(press) !== 1) return;
    const axis = press < 0 ? 'x' : 'y';
    setLanded((l) => ({ ...l, [axis]: true }));
    setLastAxis(axis);
  }, [press, goal]);

  const choose = (next: Relation) => {
    setRelation(next);
    setProbeX(1);
    setPress(0);
    setGoal(null);
    setLanded({ x: false, y: false });
    setLastAxis(null);
    setMarks(next.predict.start);
  };

  const { predict } = relation;
  // Once the shadow is seen, the marks stay as a record of the guess.
  const marksLocked = landed[predict.axis];
  const moveMark = (index: number, value: number) => {
    if (marksLocked) return;
    const max = MARK_MAX[predict.axis];
    const next = clamp(Math.round(value * 10) / 10, -max, max);
    setMarks((all) => all.map((m, i) => (i === index ? next : m)));
  };

  const height = (width * (BOUNDS.yMax - BOUNDS.yMin)) / (BOUNDS.xMax - BOUNDS.xMin);
  const plot = createPlotTransform(BOUNDS, width, height);
  const { toScreenX: sx, toScreenY: sy } = plot;
  const originX = sx(0);
  const originY = sy(0);

  const place = (p: Point, axis: Axis, amount: number): Point => {
    const f = flatten(p, relation, axis, amount);
    return {
      x: sx(f.x) + (axis === 'y' ? f.layer * LAYER_GAP : 0),
      y: sy(f.y) - (axis === 'x' ? f.layer * LAYER_GAP : 0),
    };
  };
  const pathAt = (axis: Axis, amount: number) =>
    relation.branches
      .map((branch) =>
        branch
          .map((p, i) => {
            const s = place(p, axis, amount);
            return `${i ? 'L' : 'M'}${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
          })
          .join(''),
      )
      .join('');

  const pressAxis: Axis = press < 0 ? 'x' : 'y';
  const amount = Math.abs(press);
  const outputs = relation.outputs(probeX);
  const hits = outputs.map((y) => ({ x: probeX, y }));

  // A second input at the same height, on the other layer of a doubled y-shadow.
  const showPartner = relation.doubled.y && probeX !== 0 && (press > 0 || (press === 0 && landed.y));

  const pointer = (event: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: plot.toWorldX(event.clientX - rect.left), y: plot.toWorldY(event.clientY - rect.top) };
  };
  const dragTo = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const { target, grip } = drag.current;
    const p = pointer(event);
    if (target === 'probe') {
      const x = clamp(p.x + grip, -PROBE_MAX, PROBE_MAX);
      setProbeX(relation.landmarks.find((l) => Math.abs(l - x) < 0.07) ?? x);
    } else moveMark(target, p[predict.axis] + grip);
  };

  const label = {
    fontSize: 12,
    fontWeight: 700,
    fontFamily: 'var(--font-mono)',
    stroke: 'var(--math-canvas-bg)',
    strokeWidth: 4,
    paintOrder: 'stroke',
  } as const;

  const pressText =
    press === 0
      ? 'the graph'
      : amount === 1
        ? `flat on the ${pressAxis}-axis`
        : `${Math.round(amount * 100)}% toward the ${pressAxis}-axis`;
  const flattenTo = (target: number) => {
    if (prefersReducedMotion()) setPress(target);
    else setGoal(target);
  };
  const markList = [...marks].sort((a, b) => a - b).map((m) => markText(predict.axis, m)).join(' and ');

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a curve">
            {RELATIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${relation === item ? 'is-selected' : ''}`}
                aria-pressed={relation === item}
                onClick={() => choose(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <p style={{ margin: '0 0 0.75rem' }}>
          <strong>Predict:</strong> {predict.ask}{' '}
          <span style={{ whiteSpace: 'nowrap' }}>
            Marked: <span className="mono-val">{markList}</span>
          </span>
        </p>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${width} ${height}`}
            style={{ aspectRatio: `${width} / ${height}`, cursor: 'crosshair', touchAction: 'pan-y' }}
            role="group"
            aria-label={`Graph of ${relation.label}, ${pressText}`}
            onPointerDown={(event) => {
              const handle = (event.target as Element).closest('[data-drag]');
              const touch = event.pointerType === 'touch';
              if (touch && !handle) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const id = handle?.getAttribute('data-drag') ?? 'probe';
              const target = id === 'probe' ? id : Number(id);
              const p = pointer(event);
              const from = target === 'probe' ? probeX - p.x : marks[target] - p[predict.axis];
              drag.current = { target, grip: handle ? from : 0 };
              dragTo(event);
            }}
            onPointerMove={dragTo}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <PlotGrid transform={plot} xLabel="x" yLabel="y" />

            {/* Where the curve started, and the paths its points take */}
            {amount > 0 && (
              <>
                <g stroke={AXIS_COLOR[pressAxis]} strokeWidth={1} opacity={0.4}>
                  {relation.branches.flatMap((branch, b) =>
                    branch
                      .filter((p, i) => i % 6 === 0 && p.x * p.y !== 0 && Math.max(Math.abs(p.x), Math.abs(p.y)) < 12)
                      .map((p, i) => {
                        const to = place(p, pressAxis, amount);
                        return <line key={`${b}-${i}`} x1={sx(p.x)} y1={sy(p.y)} x2={to.x} y2={to.y} />;
                      }),
                  )}
                </g>
                <path
                  d={pathAt('x', 0)}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={1.8}
                  strokeDasharray="5 5"
                  opacity={0.5}
                />
              </>
            )}

            {/* Shadows already found stay on their axes */}
            {AXES.map((axis) => {
              if (!landed[axis]) return null;
              const color = AXIS_COLOR[axis];
              const count = relation.doubled[axis] ? '×2' : '×1';
              return (
                <g key={axis}>
                  <path d={pathAt(axis, 1)} fill="none" stroke={color} strokeWidth={5} opacity={0.75} />
                  {relation.ends[axis].map((end) => {
                    const p = place(end, axis, 1);
                    return (
                      <circle
                        key={`${end.x},${end.y}`}
                        cx={p.x}
                        cy={p.y}
                        r={5}
                        fill={end.closed ? color : 'var(--math-canvas-bg)'}
                        stroke={color}
                        strokeWidth={2}
                      />
                    );
                  })}
                  {relation.continues
                    .filter((c) => c.axis === axis)
                    .map(({ sign }) => (
                      <path
                        key={sign}
                        d="M0 0L-13 -8V8Z"
                        fill={color}
                        transform={
                          axis === 'x'
                            ? `translate(${sign > 0 ? width - 1 : 1} ${originY}) rotate(${sign > 0 ? 0 : 180})`
                            : `translate(${originX} ${sign > 0 ? 1 : height - 1}) rotate(${sign > 0 ? -90 : 90})`
                        }
                      />
                    ))}
                  <text
                    x={axis === 'x' ? sx(-0.5) : originX + 10}
                    y={axis === 'x' ? originY + 22 : sy(0.5) + 6}
                    textAnchor={axis === 'x' ? 'middle' : 'start'}
                    {...label}
                    fill={color}
                  >
                    {count}
                  </text>
                </g>
              );
            })}

            {amount < 1 && (
              <path
                d={pathAt(pressAxis, amount)}
                fill="none"
                stroke={`color-mix(in srgb, ${AXIS_COLOR[pressAxis]} ${amount * 100}%, var(--math-curve))`}
                strokeWidth={3 + 2 * amount}
                strokeLinejoin="round"
              />
            )}

            {/* On the circle's edge, keep a line that does hit twice in view */}
            {relation.doubled.x && outputs.length < 2 && press === 0 && (
              <g stroke="var(--math-axis)" fill="none" opacity={0.7}>
                <line x1={sx(1)} y1={0} x2={sx(1)} y2={height} strokeDasharray="3 5" />
                {relation.outputs(1).map((y) => (
                  <circle key={y} cx={sx(1)} cy={sy(y)} r={4} fill="var(--math-axis)" />
                ))}
                <text x={sx(1)} y={height - 12} textAnchor="middle" {...label} fill="var(--math-axis-label)">
                  2 hits
                </text>
              </g>
            )}

            {/* One vertical line: the same reading, for one input. While the curve moves sideways it stops at the graph. */}
            {press > 0 ? (
              hits.map((hit) => (
                <line
                  key={hit.y}
                  x1={sx(hit.x)}
                  y1={originY}
                  x2={sx(hit.x)}
                  y2={sy(hit.y)}
                  stroke="var(--math-parameter)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                />
              ))
            ) : (
              <line
                x1={sx(probeX)}
                y1={0}
                x2={sx(probeX)}
                y2={height}
                stroke="var(--math-parameter)"
                strokeWidth={2}
                strokeDasharray={hits.length ? undefined : '6 5'}
              />
            )}
            {hits.map((hit, i) => {
              const p = place(hit, pressAxis, amount);
              const partner = showPartner ? { x: -hit.x, y: hit.y } : null;
              const q = partner && place(partner, pressAxis, amount);
              return (
                <g key={i}>
                  <line
                    x1={sx(hit.x)}
                    y1={sy(hit.y)}
                    x2={partner ? sx(partner.x) : originX}
                    y2={sy(hit.y)}
                    stroke="var(--math-area)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                  {partner && (
                    <line
                      x1={sx(partner.x)}
                      y1={originY}
                      x2={sx(partner.x)}
                      y2={sy(partner.y)}
                      stroke="var(--math-secant)"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                    />
                  )}
                  {/* Where the points were read, on the graph */}
                  {amount > 0 &&
                    [hit, ...(partner ? [partner] : [])].map(({ x, y }) => (
                      <circle
                        key={x}
                        cx={sx(x)}
                        cy={sy(y)}
                        r={4}
                        fill={CURVE_TINT}
                        stroke="var(--math-curve)"
                        strokeWidth={1.8}
                      />
                    ))}
                  {q && (
                    <circle
                      cx={q.x}
                      cy={q.y}
                      r={amount === 1 ? 4 : 5}
                      fill={CURVE_TINT}
                      stroke="var(--math-curve)"
                      strokeWidth={1.8}
                    />
                  )}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={amount === 1 ? 5 : 6.5}
                    fill="var(--math-curve)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                </g>
              );
            })}
            <g data-drag="probe" style={{ cursor: 'ew-resize' }}>
              <rect x={sx(probeX) - 22} y={height - 44} width={44} height={44} fill="transparent" />
              <path
                d="M-13 0L-5 -7V7ZM13 0L5 -7V7Z"
                transform={`translate(${sx(probeX)} ${height - 16})`}
                fill="var(--math-parameter)"
              />
            </g>

            {/* The student's guess */}
            {marks.map((mark, i) => (
              <g
                key={i}
                data-drag={i}
                role="slider"
                tabIndex={0}
                aria-label={`Guess ${i + 1} on the ${predict.axis}-axis`}
                aria-orientation={predict.axis === 'x' ? 'horizontal' : 'vertical'}
                aria-valuemin={-MARK_MAX[predict.axis]}
                aria-valuemax={MARK_MAX[predict.axis]}
                aria-valuenow={mark}
                aria-valuetext={markText(predict.axis, mark)}
                aria-disabled={marksLocked}
                transform={
                  predict.axis === 'x'
                    ? `translate(${sx(mark)} ${originY + 10})`
                    : `translate(${originX - 10} ${sy(mark)}) rotate(90)`
                }
                style={{ cursor: marksLocked ? 'default' : predict.axis === 'x' ? 'ew-resize' : 'ns-resize' }}
                onKeyDown={(event) => {
                  const by = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1 }[event.key];
                  if (!by) return;
                  event.preventDefault();
                  moveMark(i, mark + by);
                }}
              >
                <rect x={-20} y={-6} width={40} height={40} fill="transparent" />
                <path
                  d="M0 0L9 15H-9Z"
                  fill={marksLocked ? 'var(--math-canvas-bg)' : 'var(--math-axis)'}
                  stroke="var(--math-axis)"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              </g>
            ))}
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={relation.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            inputs, on the x-axis
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            outputs, on the y-axis
          </span>
          <span className="legend-item">▲ your guess</span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', columnGap: '2rem' }}>
          <div className="control-field">
            <div className="control-label-row">
              <span>Flatten the curve</span>
              <span className="mono-val">{pressText}</span>
            </div>
            <input
              aria-label="Flatten the curve"
              className="range-slider"
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={press}
              aria-valuetext={pressText}
              onChange={(e) => {
                setGoal(null);
                setPress(Number(e.target.value));
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.35rem' }}>
              <button type="button" className="btn btn-sm" onClick={() => flattenTo(-1)}>
                Onto x-axis
              </button>
              <button type="button" className="btn btn-sm" onClick={() => flattenTo(0)}>
                Graph
              </button>
              <button type="button" className="btn btn-sm" onClick={() => flattenTo(1)}>
                Onto y-axis
              </button>
            </div>
          </div>
          <div className="control-field">
            <div className="control-label-row">
              <span>Vertical line at x (or drag it)</span>
              <span className="mono-val" style={{ color: 'var(--math-parameter)' }}>
                {num(probeX)}
              </span>
            </div>
            <input
              aria-label="Vertical line at x"
              className="range-slider"
              type="range"
              min={-PROBE_MAX}
              max={PROBE_MAX}
              step={0.05}
              value={probeX}
              onChange={(e) => setProbeX(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <h2 className="panel-heading">Two shadows of one curve</h2>
        <div className="insight-callout" aria-live="polite">
          {lastAxis === predict.axis && marks !== predict.start && <div>You marked {markList}.</div>}
          {lastAxis
            ? relation.found[lastAxis]
            : 'To read one point, you drop to the x-axis for its input and go across to the y-axis for its output. Flattening does this for every point at once. Try each axis.'}
        </div>

        <div className="math-readout-box">
          {AXES.map((axis) => (
            <div className="readout-row" key={axis}>
              <span style={{ color: AXIS_COLOR[axis] }}>{SHADOW_NAME[axis]}</span>
              {landed[axis] ? <MathTex tex={relation.setTex[axis]} /> : <span>flatten onto {axis}</span>}
            </div>
          ))}
          <div className="readout-row">
            <span>Hits at this x</span>
            <span className="mono-val">
              {hits.length}
              {hits.length === 0 && landed.x && ', not in the domain'}
              {hits.length > 0 && ` (y = ${outputs.map((y) => num(y)).join(', ')})`}
            </span>
          </div>
          <div className="readout-row">
            <span>Whole curve</span>
            <span>
              {!landed.x
                ? 'flatten onto x'
                : relation.doubled.x
                  ? 'doubled, not a function'
                  : 'one layer, a function'}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}

export default FunctionDomainRangeViz;
