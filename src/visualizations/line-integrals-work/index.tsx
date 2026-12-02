import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  WORK_FIELD_PRESETS,
  WORK_VIEWPORT_BOUNDS,
  clampHandlePoint,
  computeWorkIntegralSummary,
  evalOrientedBezier,
  evalWorkField,
  getWorkFieldPreset,
  type Vec2,
  type WorkFieldPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

type DragTarget = 'A' | 'M' | 'B' | null;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: WorkFieldPresetId;
  a: Vec2;
  m: Vec2;
  b: Vec2;
  reversed: boolean;
  tParticle: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'perpendicular-zero-work',
    title: '1. Riding perpendicular to arrows gives 0 work',
    description:
      'Along this line in Constant Wind ⟨1.2, 0.5⟩, displacement Δr = ⟨1.0, −2.4⟩ is orthogonal to F everywhere, so F · T = 0 and total work vanishes!',
    preset: 'constant',
    a: { x: -1.0, y: 1.8 },
    m: { x: -0.5, y: 0.6 },
    b: { x: 0.0, y: -0.6 },
    reversed: false,
    tParticle: 0.5,
  },
  {
    id: 'reverse-negates-work',
    title: '2. Reversing orientation negates work',
    description:
      'Flipping orientation from A → B to B → A reverses every unit tangent T → −T. Every tailwind segment turns into a headwind, flipping W to −W.',
    preset: 'vortex',
    a: { x: 2.1, y: -0.4 },
    m: { x: 1.4, y: 1.5 },
    b: { x: -0.3, y: 2.1 },
    reversed: true,
    tParticle: 0.45,
  },
  {
    id: 'vortex-ccw-vs-cw',
    title: '3. Vortex favors counterclockwise arcs over clockwise ones',
    description:
      'In ⟨−y, x⟩, curving counterclockwise around the origin keeps F · T > 0 (teal tailwind). Drag M below the origin to bend clockwise and watch W turn negative!',
    preset: 'vortex',
    a: { x: 2.2, y: 0.0 },
    m: { x: 0.0, y: 2.2 },
    b: { x: -2.2, y: 0.0 },
    reversed: false,
    tParticle: 0.5,
  },
];

export function LineIntegralsWorkViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `liw-clip-${uid}`;

  const [presetId, setPresetId] = useState<WorkFieldPresetId>('vortex');
  const [pointA, setPointA] = useState<Vec2>({ x: 2.2, y: 0.0 });
  const [pointM, setPointM] = useState<Vec2>({ x: 0.0, y: 2.2 });
  const [pointB, setPointB] = useState<Vec2>({ x: -2.2, y: 0.0 });
  const [reversed, setReversed] = useState(false);
  const [tParticle, setTParticle] = useState(0.45);
  const [isAnimating, setIsAnimating] = useState(false);
  const [arrowScale, setArrowScale] = useState(1.0);
  const [dragging, setDragging] = useState<DragTarget>(null);
  const [activePromptId, setActivePromptId] = useState<string>('vortex-ccw-vs-cw');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(WORK_VIEWPORT_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const meta = getWorkFieldPreset(presetId);

  const summary = useMemo(
    () =>
      computeWorkIntegralSummary(
        presetId,
        pointA,
        pointM,
        pointB,
        tParticle,
        reversed,
        36,
      ),
    [presetId, pointA, pointM, pointB, tParticle, reversed],
  );

  useEffect(() => {
    if (!isAnimating) return undefined;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setTParticle((prev) => {
        const next = prev + dt * 0.28;
        return next > 1 ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isAnimating]);

  // Background vector field grid (11 x 9)
  const fieldArrows = useMemo(() => {
    const cols = 11;
    const rows = 9;
    const xSpan = WORK_VIEWPORT_BOUNDS.xMax - WORK_VIEWPORT_BOUNDS.xMin;
    const ySpan = WORK_VIEWPORT_BOUNDS.yMax - WORK_VIEWPORT_BOUNDS.yMin;
    const dx = xSpan / cols;
    const dy = ySpan / rows;
    const baseStep = Math.min(dx, dy);
    const items: Array<{ x: number; y: number; endX: number; endY: number; norm: number }> = [];

    for (let i = 0; i < cols; i += 1) {
      const x = WORK_VIEWPORT_BOUNDS.xMin + (i + 0.5) * dx;
      for (let j = 0; j < rows; j += 1) {
        const y = WORK_VIEWPORT_BOUNDS.yMin + (j + 0.5) * dy;
        const f = evalWorkField(presetId, x, y);
        const mag = Math.hypot(f.x, f.y);
        if (mag < 1e-6) continue;
        const norm = Math.tanh(mag / 2.2);
        const len = baseStep * (0.28 + 0.42 * norm) * arrowScale;
        items.push({
          x,
          y,
          endX: x + (f.x / mag) * len,
          endY: y + (f.y / mag) * len,
          norm,
        });
      }
    }
    return items;
  }, [presetId, arrowScale]);

  const clientToWorld = (clientX: number, clientY: number): Vec2 => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return clampHandlePoint(
      { x: transform.toWorldX(sx), y: transform.toWorldY(sy) },
      WORK_VIEWPORT_BOUNDS,
    );
  };

  const beginDrag = (target: DragTarget) => (event: PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
    setActivePromptId('');
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const pt = clientToWorld(event.clientX, event.clientY);
    if (dragging === 'A') setPointA(pt);
    else if (dragging === 'M') setPointM(pt);
    else if (dragging === 'B') setPointB(pt);
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setPointA(prompt.a);
    setPointM(prompt.m);
    setPointB(prompt.b);
    setReversed(prompt.reversed);
    setTParticle(prompt.tParticle);
    setIsAnimating(false);
    setActivePromptId(prompt.id);
  };

  const handleSelectPreset = (nextId: WorkFieldPresetId) => {
    setPresetId(nextId);
    setActivePromptId('');
  };

  const handleResetPath = () => {
    setPointA({ x: -2.0, y: -1.1 });
    setPointM({ x: 0.1, y: 1.4 });
    setPointB({ x: 2.1, y: 0.7 });
    setReversed(false);
    setTParticle(0.45);
    setIsAnimating(false);
    setActivePromptId('');
  };

  // Particle vectors in world space
  const p = summary.particle;
  const tangentLenWorld = 0.78;
  const forceMag = Math.hypot(p.force.x, p.force.y);
  const forceDisplayScale =
    forceMag > 1e-6 ? Math.min(0.55, 1.55 / forceMag) : 0.55;

  const pPosScreen = {
    x: transform.toScreenX(p.pos.x),
    y: transform.toScreenY(p.pos.y),
  };
  const tangentTipWorld = {
    x: p.pos.x + p.tangent.x * tangentLenWorld,
    y: p.pos.y + p.tangent.y * tangentLenWorld,
  };
  const tangentTipScreen = {
    x: transform.toScreenX(tangentTipWorld.x),
    y: transform.toScreenY(tangentTipWorld.y),
  };

  const forceTipWorld = {
    x: p.pos.x + p.force.x * forceDisplayScale,
    y: p.pos.y + p.force.y * forceDisplayScale,
  };
  const forceTipScreen = {
    x: transform.toScreenX(forceTipWorld.x),
    y: transform.toScreenY(forceTipWorld.y),
  };

  const projTipWorld = {
    x: p.pos.x + p.projForce.x * forceDisplayScale,
    y: p.pos.y + p.projForce.y * forceDisplayScale,
  };
  const projTipScreen = {
    x: transform.toScreenX(projTipWorld.x),
    y: transform.toScreenY(projTipWorld.y),
  };

  // Tangent axis guide line passing through particle
  const tAxisNeg = {
    x: transform.toScreenX(p.pos.x - p.tangent.x * 1.4),
    y: transform.toScreenY(p.pos.y - p.tangent.y * 1.4),
  };
  const tAxisPos = {
    x: transform.toScreenX(p.pos.x + p.tangent.x * 1.4),
    y: transform.toScreenY(p.pos.y + p.tangent.y * 1.4),
  };

  // Orientation arrow markers at t = 0.22 and t = 0.78
  const orientationChevrons = useMemo(() => {
    return [0.22, 0.78].map((u) => {
      const sample = evalOrientedBezier(pointA, pointM, pointB, u, reversed);
      const sp = Math.hypot(sample.deriv.x, sample.deriv.y);
      const tx = sp > 1e-6 ? sample.deriv.x / sp : 1;
      const ty = sp > 1e-6 ? sample.deriv.y / sp : 0;
      const p1 = {
        x: transform.toScreenX(sample.pos.x - tx * 0.14),
        y: transform.toScreenY(sample.pos.y - ty * 0.14),
      };
      const p2 = {
        x: transform.toScreenX(sample.pos.x + tx * 0.14),
        y: transform.toScreenY(sample.pos.y + ty * 0.14),
      };
      return { u, pts: arrowHead2D(p1, p2, 10.5) };
    });
  }, [pointA, pointM, pointB, reversed, transform]);

  const insightMessage = useMemo(() => {
    if (Math.abs(summary.totalWork) < 0.08) {
      return 'Total work is nearly zero: either F stays perpendicular to the path (F · T ≈ 0), or tailwind and headwind sections cancel out.';
    }
    if (summary.totalWork > 0) {
      return `Net tailwind! The field helps motion along the curve, delivering +${formatNum(summary.totalWork, 3)} total work (${reversed ? 'B → A' : 'A → B'}).`;
    }
    return `Net headwind! Moving against the field arrows costs work, yielding ${formatNum(summary.totalWork, 3)} total work (${reversed ? 'B → A' : 'A → B'}).`;
  }, [summary.totalWork, reversed]);

  const topPillText = `${reversed ? '−C (B → A)' : 'C (A → B)'}   W = ${formatNum(summary.totalWork, 3)}`;
  const topPillW = 246;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Force field presets">
            {WORK_FIELD_PRESETS.map((item) => {
              const active = presetId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => handleSelectPreset(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${reversed ? 'is-selected is-active' : ''}`}
              onClick={() => {
                setReversed((r) => !r);
                setActivePromptId('');
              }}
            >
              {reversed ? 'Orientation: B → A (Flipped)' : 'Flip Orientation (B → A)'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleResetPath}
            >
              Reset Path
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Interactive line integral path colored by tailwind and headwind work"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Background force field arrows */}
              <g opacity={0.55}>
                {fieldArrows.map((arr, idx) => {
                  const p1 = {
                    x: transform.toScreenX(arr.x),
                    y: transform.toScreenY(arr.y),
                  };
                  const p2 = {
                    x: transform.toScreenX(arr.endX),
                    y: transform.toScreenY(arr.endY),
                  };
                  const dx = p2.x - p1.x;
                  const dy = p2.y - p1.y;
                  const len = Math.hypot(dx, dy);
                  if (len < 3) return null;
                  const headSize = 6.5;
                  const trim = Math.min(headSize * 0.72, len * 0.36);
                  const head = arrowHead2D(p1, p2, headSize);
                  return (
                    <g key={`fa-${idx}`} opacity={0.45 + 0.45 * arr.norm}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x - (dx / len) * trim}
                        y2={p2.y - (dy / len) * trim}
                        stroke="var(--math-axis)"
                        strokeWidth={1.5}
                        strokeLinecap="round"
                      />
                      {head && <polygon points={head} fill="var(--math-axis)" />}
                    </g>
                  );
                })}
              </g>

              {/* 36 sampled curve segments colored by sign of F · T */}
              <g>
                {summary.segments.map((seg) => {
                  const isPos = seg.fDotT > 0.04;
                  const isNeg = seg.fDotT < -0.04;
                  const color = isPos
                    ? 'var(--math-area)'
                    : isNeg
                      ? 'var(--math-tangent)'
                      : 'var(--math-axis)';
                  const weight = clamp(Math.abs(seg.fDotT) / summary.maxAbsFDotT, 0, 1);
                  const strokeWidth = 3.0 + 4.6 * weight;
                  return (
                    <line
                      key={`seg-${seg.index}`}
                      x1={transform.toScreenX(seg.p0.x)}
                      y1={transform.toScreenY(seg.p0.y)}
                      x2={transform.toScreenX(seg.p1.x)}
                      y2={transform.toScreenY(seg.p1.y)}
                      stroke={color}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                    />
                  );
                })}
              </g>

              {/* Path orientation arrowheads */}
              <g pointerEvents="none">
                {orientationChevrons.map(
                  (c) =>
                    c.pts && (
                      <polygon
                        key={`orient-${c.u}`}
                        points={c.pts}
                        fill="var(--text-primary)"
                        stroke="var(--math-canvas-bg)"
                        strokeWidth={0.8}
                      />
                    ),
                )}
              </g>

              {/* Particle tangent line, projection, T(t), and F(r(t)) */}
              <g pointerEvents="none">
                <line
                  x1={tAxisNeg.x}
                  y1={tAxisNeg.y}
                  x2={tAxisPos.x}
                  y2={tAxisPos.y}
                  stroke="var(--math-axis)"
                  strokeWidth={1.1}
                  strokeDasharray="4 4"
                  opacity={0.55}
                />

                {/* Dashed perpendicular drop from F tip to tangent projection */}
                {forceMag > 1e-5 && (
                  <line
                    x1={forceTipScreen.x}
                    y1={forceTipScreen.y}
                    x2={projTipScreen.x}
                    y2={projTipScreen.y}
                    stroke="var(--math-secant)"
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                  />
                )}

                {/* Projected component (F · T) T along tangent */}
                {Math.abs(p.fDotT) > 0.03 && (
                  <line
                    x1={pPosScreen.x}
                    y1={pPosScreen.y}
                    x2={projTipScreen.x}
                    y2={projTipScreen.y}
                    stroke={p.fDotT >= 0 ? 'var(--math-area)' : 'var(--math-tangent)'}
                    strokeWidth={4.2}
                    strokeLinecap="round"
                  />
                )}

                {/* Unit tangent vector T(t) */}
                {(() => {
                  const head = arrowHead2D(pPosScreen, tangentTipScreen, 9.5);
                  return (
                    <g>
                      <line
                        x1={pPosScreen.x}
                        y1={pPosScreen.y}
                        x2={tangentTipScreen.x}
                        y2={tangentTipScreen.y}
                        stroke="var(--math-curve)"
                        strokeWidth={2.6}
                        strokeLinecap="round"
                      />
                      {head && <polygon points={head} fill="var(--math-curve)" />}
                      <text
                        x={tangentTipScreen.x + 8}
                        y={tangentTipScreen.y - 6}
                        fill="var(--math-curve)"
                        fontSize="13"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        T
                      </text>
                    </g>
                  );
                })()}

                {/* Local force vector F(r(t)) */}
                {forceMag > 1e-4 &&
                  (() => {
                    const head = arrowHead2D(pPosScreen, forceTipScreen, 9.5);
                    return (
                      <g>
                        <line
                          x1={pPosScreen.x}
                          y1={pPosScreen.y}
                          x2={forceTipScreen.x}
                          y2={forceTipScreen.y}
                          stroke="var(--math-secant)"
                          strokeWidth={2.6}
                          strokeLinecap="round"
                        />
                        {head && <polygon points={head} fill="var(--math-secant)" />}
                        <text
                          x={forceTipScreen.x + 8}
                          y={forceTipScreen.y + 4}
                          fill="var(--math-secant)"
                          fontSize="13"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                        >
                          F
                        </text>
                      </g>
                    );
                  })()}

                {/* Moving particle bead */}
                <circle
                  cx={pPosScreen.x}
                  cy={pPosScreen.y}
                  r={6.5}
                  fill="var(--math-curve)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>

              {/* Draggable handles A, M, B */}
              {(
                [
                  { id: 'A' as const, pt: pointA, color: 'var(--math-handle-p)' },
                  { id: 'M' as const, pt: pointM, color: 'var(--math-handle-q)' },
                  { id: 'B' as const, pt: pointB, color: 'var(--math-handle-p)' },
                ] as const
              ).map((h) => {
                const sx = transform.toScreenX(h.pt.x);
                const sy = transform.toScreenY(h.pt.y);
                return (
                  <g
                    key={h.id}
                    style={{ cursor: dragging === h.id ? 'grabbing' : 'grab' }}
                    onPointerDown={beginDrag(h.id)}
                  >
                    <circle cx={sx} cy={sy} r={18} fill="transparent" />
                    <circle
                      cx={sx}
                      cy={sy}
                      r={10.5}
                      fill={h.color}
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.4}
                    />
                    <text
                      x={sx}
                      y={sy + 4}
                      textAnchor="middle"
                      fill="var(--math-handle-label)"
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      pointerEvents="none"
                    >
                      {h.id}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Top-left work summary pill clear of axes */}
            <g pointerEvents="none">
              <rect
                x={14}
                y={12}
                width={topPillW}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={26}
                y={30}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {topPillText}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Tailwind (<MathTex tex={String.raw`\vec{F}\cdot\vec{T}>0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Headwind (<MathTex tex={String.raw`\vec{F}\cdot\vec{T}<0`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Unit Tangent <MathTex tex={String.raw`\vec{T}(t)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Force <MathTex tex={String.raw`\vec{F}(r(t))`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <span className="control-label-row">
              <span>Particle Progress t</span>
              <span className="mono-val">{formatNum(tParticle, 2)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={tParticle}
              onChange={(e) => {
                setIsAnimating(false);
                setTParticle(Number(e.target.value));
              }}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Field Arrow Scale</span>
              <span className="mono-val">{formatNum(arrowScale, 2)}×</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={arrowScale}
              onChange={(e) => setArrowScale(Number(e.target.value))}
            />
          </label>

          <div className="control-field" style={{ justifyContent: 'flex-end' }}>
            <span className="control-label-row">
              <span>Particle Playback</span>
              <span className="mono-val">Drag A, M, B</span>
            </span>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${isAnimating ? 'is-selected is-active' : ''}`}
              onClick={() => setIsAnimating((a) => !a)}
            >
              {isAnimating ? 'Pause Particle' : 'Animate Along C'}
            </button>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Line Integrals &amp; Work</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Field</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`W=\int_C \vec{F}\cdot d\vec{r}`} />
            </span>
            <span className="mono-val">{formatNum(summary.totalWork, 3)}</span>
          </div>
          <div className="readout-row">
            <span>Tailwind / Headwind</span>
            <span className="mono-val">
              +{formatNum(summary.positiveWork, 2)} / {formatNum(summary.negativeWork, 2)}
            </span>
          </div>
          <div className="readout-row">
            <span>
              At t = {formatNum(p.t, 2)} (<MathTex tex={String.raw`\vec{F}\cdot\vec{T}`} />)
            </span>
            <span className="mono-val">{formatNum(p.fDotT, 3)}</span>
          </div>
          <div className="readout-row">
            <span>Cumulative W(t)</span>
            <span className="mono-val">{formatNum(p.cumulativeWork, 3)}</span>
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((prompt) => {
            const isActive = activePromptId === prompt.id;
            return (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${isActive ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export default LineIntegralsWorkViz;
