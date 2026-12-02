import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  CONSERVATIVE_BOUNDS,
  CONSERVATIVE_PRESETS,
  analyzeCompetingPaths,
  buildPotentialContours,
  clampConservativePoint,
  evalConservativeField,
  evalQuadraticThroughMid,
  getConservativePreset,
  type ConservativePresetId,
  type Vec2,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

type DragTarget = 'A' | 'B' | 'M1' | 'M2' | null;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ConservativePresetId;
  showContours: boolean;
  a: Vec2;
  b: Vec2;
  m1: Vec2;
  m2: Vec2;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'detours-cancel',
    title: '1. Path independence means detours cancel out',
    description:
      'In F = ∇(½(x² − y²) + 0.6x), drag M1 high and M2 low. Extra uphill work on a wild detour is always paid back on the return leg, locking W(C1) = W(C2) = φ(B) − φ(A).',
    preset: 'saddle-grad',
    showContours: true,
    a: { x: -2.0, y: -0.9 },
    b: { x: 2.0, y: 1.1 },
    m1: { x: -0.3, y: 2.3 },
    m2: { x: 0.7, y: -2.2 },
  },
  {
    id: 'closed-loop-zero',
    title: '2. Closed loop W(C1) − W(C2) = 0 for conservative F = ∇φ',
    description:
      'In Radial Gravity, A and B sit on level rings φ(A) and φ(B). Walking out on C1 and back on −C2 returns to the exact starting potential, so loop work is 0.000.',
    preset: 'radial-gravity',
    showContours: true,
    a: { x: -1.9, y: 0.5 },
    b: { x: 0.5, y: 0.3 },
    m1: { x: -0.6, y: 2.1 },
    m2: { x: -0.6, y: -1.6 },
  },
  {
    id: 'nonconservative-loop-area',
    title: '3. Non-conservative swirl rewards wider enclosing loops',
    description:
      'In ⟨−y + 0.4x, x⟩ (curl = 2 ≠ 0), no potential exists. Pull M1 up and M2 down to widen the enclosed loop: W(C1) − W(C2) grows proportional to 2 × Area!',
    preset: 'nonconservative-vortex',
    showContours: false,
    a: { x: -2.1, y: 0.0 },
    b: { x: 2.1, y: 0.0 },
    m1: { x: 0.0, y: 2.1 },
    m2: { x: 0.0, y: -2.0 },
  },
];

export function ConservativeFieldsPotentialViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `cfp-clip-${uid}`;

  const [presetId, setPresetId] = useState<ConservativePresetId>('saddle-grad');
  const [showContours, setShowContours] = useState(true);
  const [arrowScale, setArrowScale] = useState(1.0);
  const [pointA, setPointA] = useState<Vec2>({ x: -2.0, y: -0.9 });
  const [pointB, setPointB] = useState<Vec2>({ x: 2.0, y: 1.1 });
  const [pointM1, setPointM1] = useState<Vec2>({ x: -0.3, y: 2.3 });
  const [pointM2, setPointM2] = useState<Vec2>({ x: 0.7, y: -2.2 });
  const [dragging, setDragging] = useState<DragTarget>(null);
  const [activePromptId, setActivePromptId] = useState<string>('detours-cancel');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(CONSERVATIVE_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const meta = getConservativePreset(presetId);

  const analysis = useMemo(
    () => analyzeCompetingPaths(presetId, pointA, pointM1, pointM2, pointB),
    [presetId, pointA, pointM1, pointM2, pointB],
  );

  const bgContours = useMemo(() => {
    if (!showContours || !meta.isConservative) return [];
    return buildPotentialContours(presetId, undefined, CONSERVATIVE_BOUNDS);
  }, [presetId, showContours, meta.isConservative]);

  const endpointContours = useMemo(() => {
    if (!showContours || !meta.isConservative) return [];
    const levels: number[] = [];
    if (analysis.phiA !== null) levels.push(analysis.phiA);
    if (analysis.phiB !== null) levels.push(analysis.phiB);
    return buildPotentialContours(presetId, levels, CONSERVATIVE_BOUNDS);
  }, [presetId, showContours, meta.isConservative, analysis.phiA, analysis.phiB]);

  const fieldArrows = useMemo(() => {
    const cols = 11;
    const rows = 9;
    const xSpan = CONSERVATIVE_BOUNDS.xMax - CONSERVATIVE_BOUNDS.xMin;
    const ySpan = CONSERVATIVE_BOUNDS.yMax - CONSERVATIVE_BOUNDS.yMin;
    const dx = xSpan / cols;
    const dy = ySpan / rows;
    const baseStep = Math.min(dx, dy);
    const items: Array<{ x: number; y: number; endX: number; endY: number; norm: number }> = [];

    for (let i = 0; i < cols; i += 1) {
      const x = CONSERVATIVE_BOUNDS.xMin + (i + 0.5) * dx;
      for (let j = 0; j < rows; j += 1) {
        const y = CONSERVATIVE_BOUNDS.yMin + (j + 0.5) * dy;
        const f = evalConservativeField(presetId, x, y);
        const mag = Math.hypot(f.x, f.y);
        if (mag < 1e-6) continue;
        const norm = Math.tanh(mag / 2.2);
        const len = baseStep * (0.26 + 0.42 * norm) * arrowScale;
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

  const c1Path = useMemo(
    () => buildPolylinePath(analysis.c1Points, transform),
    [analysis.c1Points, transform],
  );
  const c2Path = useMemo(
    () => buildPolylinePath(analysis.c2Points, transform),
    [analysis.c2Points, transform],
  );

  // Enclosed loop polygon between C1 and C2
  const loopFillPath = useMemo(() => {
    const combined = [
      ...analysis.c1Points,
      ...[...analysis.c2Points].reverse().slice(1),
    ];
    if (combined.length < 3) return '';
    return (
      combined
        .map((pt, idx) => {
          const sx = transform.toScreenX(pt.x);
          const sy = transform.toScreenY(pt.y);
          return `${idx === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, [analysis.c1Points, analysis.c2Points, transform]);

  // Directional chevrons on C1 and C2
  const pathChevrons = useMemo(() => {
    const makeChevron = (m: Vec2, u: number) => {
      const s = evalQuadraticThroughMid(pointA, m, pointB, u);
      const sp = Math.hypot(s.deriv.x, s.deriv.y);
      const tx = sp > 1e-6 ? s.deriv.x / sp : 1;
      const ty = sp > 1e-6 ? s.deriv.y / sp : 0;
      const p1 = {
        x: transform.toScreenX(s.pos.x - tx * 0.12),
        y: transform.toScreenY(s.pos.y - ty * 0.12),
      };
      const p2 = {
        x: transform.toScreenX(s.pos.x + tx * 0.12),
        y: transform.toScreenY(s.pos.y + ty * 0.12),
      };
      return arrowHead2D(p1, p2, 10);
    };
    return {
      c1: [makeChevron(pointM1, 0.25), makeChevron(pointM1, 0.75)],
      c2: [makeChevron(pointM2, 0.25), makeChevron(pointM2, 0.75)],
    };
  }, [pointA, pointB, pointM1, pointM2, transform]);

  const clientToWorld = (clientX: number, clientY: number): Vec2 => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return clampConservativePoint(
      { x: transform.toWorldX(sx), y: transform.toWorldY(sy) },
      CONSERVATIVE_BOUNDS,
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
    else if (dragging === 'B') setPointB(pt);
    else if (dragging === 'M1') setPointM1(pt);
    else if (dragging === 'M2') setPointM2(pt);
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const handleSelectPreset = (nextId: ConservativePresetId) => {
    setPresetId(nextId);
    setActivePromptId('');
    if (nextId !== 'nonconservative-vortex') {
      setShowContours(true);
    }
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setShowContours(prompt.showContours);
    setPointA(prompt.a);
    setPointB(prompt.b);
    setPointM1(prompt.m1);
    setPointM2(prompt.m2);
    setActivePromptId(prompt.id);
  };

  const handleSnapC2Straight = () => {
    setPointM2({
      x: 0.5 * (pointA.x + pointB.x),
      y: 0.5 * (pointA.y + pointB.y),
    });
    setActivePromptId('');
  };

  const handleResetPaths = () => {
    setPointA({ x: -2.0, y: -0.9 });
    setPointB({ x: 2.0, y: 1.1 });
    setPointM1({ x: -0.3, y: 2.3 });
    setPointM2({ x: 0.7, y: -2.2 });
    setActivePromptId('');
  };

  const isExactMatch = Math.abs(analysis.loopCirculation) < 1e-3;
  const topPillText = meta.isConservative
    ? `W(C1) = W(C2) = ${formatNum(analysis.workC1, 3)}   |   ΔW = ${formatNum(analysis.loopCirculation, 3)}`
    : `W(C1 − C2) = ${formatNum(analysis.loopCirculation, 3)}   |   2·Area = ${formatNum(2 * analysis.signedLoopArea, 3)}`;
  const topPillW = meta.isConservative ? 356 : 386;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Conservative vs non-conservative field modes">
            {CONSERVATIVE_PRESETS.map((item) => {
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
            {meta.isConservative && (
              <button
                type="button"
                className={`btn btn-sm preset-chip ${showContours ? 'is-selected is-active' : ''}`}
                onClick={() => setShowContours((c) => !c)}
              >
                {showContours ? 'Hide Contours' : 'Potential Contours'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleResetPaths}
            >
              Reset Paths
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Two competing paths C1 and C2 between endpoints A and B in a vector field"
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
              {/* Potential level contours phi(x,y) = c */}
              {meta.isConservative && showContours && (
                <g>
                  {bgContours.map((seg, idx) => (
                    <line
                      key={`bgc-${idx}`}
                      x1={transform.toScreenX(seg.a.x)}
                      y1={transform.toScreenY(seg.a.y)}
                      x2={transform.toScreenX(seg.b.x)}
                      y2={transform.toScreenY(seg.b.y)}
                      stroke="var(--math-grid-major)"
                      strokeWidth={1.3}
                      strokeDasharray="4 4"
                    />
                  ))}
                  {endpointContours.map((seg, idx) => (
                    <line
                      key={`epc-${idx}`}
                      x1={transform.toScreenX(seg.a.x)}
                      y1={transform.toScreenY(seg.a.y)}
                      x2={transform.toScreenX(seg.b.x)}
                      y2={transform.toScreenY(seg.b.y)}
                      stroke="var(--math-area)"
                      strokeWidth={1.7}
                      strokeOpacity={0.65}
                      strokeDasharray="5 3"
                    />
                  ))}
                </g>
              )}

              {/* Shaded loop area between C1 and C2 */}
              {loopFillPath && (
                <path
                  d={loopFillPath}
                  fill="var(--math-delta-fill)"
                  stroke="none"
                />
              )}

              {/* Background force field arrows */}
              <g opacity={0.5}>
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
                  const headSize = 6.2;
                  const trim = Math.min(headSize * 0.72, len * 0.36);
                  const head = arrowHead2D(p1, p2, headSize);
                  return (
                    <g key={`cf-arr-${idx}`} opacity={0.45 + 0.45 * arr.norm}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x - (dx / len) * trim}
                        y2={p2.y - (dy / len) * trim}
                        stroke="var(--math-axis)"
                        strokeWidth={1.4}
                        strokeLinecap="round"
                      />
                      {head && <polygon points={head} fill="var(--math-axis)" />}
                    </g>
                  );
                })}
              </g>

              {/* Path C1 and Path C2 */}
              <path
                d={c1Path}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth={3.4}
                strokeLinecap="round"
              />
              <path
                d={c2Path}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={3.4}
                strokeLinecap="round"
              />

              {/* Directional chevrons along C1 and C2 */}
              <g pointerEvents="none">
                {pathChevrons.c1.map(
                  (pts, idx) =>
                    pts && (
                      <polygon
                        key={`c1-ch-${idx}`}
                        points={pts}
                        fill="var(--math-curve)"
                      />
                    ),
                )}
                {pathChevrons.c2.map(
                  (pts, idx) =>
                    pts && (
                      <polygon
                        key={`c2-ch-${idx}`}
                        points={pts}
                        fill="var(--math-secant)"
                      />
                    ),
                )}
              </g>

              {/* Path labels near M1 and M2 */}
              <g pointerEvents="none">
                <text
                  x={transform.toScreenX(pointM1.x) + 16}
                  y={transform.toScreenY(pointM1.y) - 10}
                  fill="var(--math-curve)"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  C1
                </text>
                <text
                  x={transform.toScreenX(pointM2.x) + 16}
                  y={transform.toScreenY(pointM2.y) + 16}
                  fill="var(--math-secant)"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  C2
                </text>
              </g>

              {/* Draggable handles: M1, M2, A, B */}
              {(
                [
                  { id: 'M1' as const, pt: pointM1, color: 'var(--math-curve)', r: 10 },
                  { id: 'M2' as const, pt: pointM2, color: 'var(--math-secant)', r: 10 },
                  { id: 'A' as const, pt: pointA, color: 'var(--math-area)', r: 11.5 },
                  { id: 'B' as const, pt: pointB, color: 'var(--math-area)', r: 11.5 },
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
                      r={h.r}
                      fill={h.color}
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.4}
                    />
                    <text
                      x={sx}
                      y={sy + 4}
                      textAnchor="middle"
                      fill="var(--math-handle-label)"
                      fontSize={h.id.length > 1 ? '10' : '11.5'}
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

            {/* Top-left path-independence / circulation status pill */}
            <g pointerEvents="none">
              <rect
                x={14}
                y={12}
                width={topPillW}
                height={30}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke={
                  isExactMatch ? 'var(--math-area)' : 'var(--math-tangent)'
                }
                strokeWidth={1.6}
              />
              <text
                x={26}
                y={31}
                fill={isExactMatch ? 'var(--math-area)' : 'var(--math-tangent)'}
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {topPillText}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Path <MathTex tex={String.raw`C_1`} /> (<MathTex tex={String.raw`M_1`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Path <MathTex tex={String.raw`C_2`} /> (<MathTex tex={String.raw`M_2`} />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Endpoints A, B{meta.isConservative ? ' & φ contours' : ''}
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-delta-stroke)' }}
            />
            Enclosed Loop <MathTex tex={String.raw`C_1 - C_2`} />
          </span>
        </div>

        <div className="viz-controls-row">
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
              <span>Compare Straight Route</span>
              <span className="mono-val">Drag A, B, M1, M2</span>
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleSnapC2Straight}
            >
              Snap C2 Straight (A → B)
            </button>
          </div>

          <div className="control-field" style={{ justifyContent: 'flex-end' }}>
            <span className="control-label-row">
              <span>Loop Difference</span>
              <span className="mono-val">
                {formatNum(analysis.loopCirculation, 3)}
              </span>
            </span>
            <span
              className="mono-val"
              style={{
                color: isExactMatch ? 'var(--math-area)' : 'var(--math-tangent)',
                fontWeight: 700,
              }}
            >
              {isExactMatch
                ? 'Exact Match (0.000)'
                : 'Path-Dependent Loop!'}
            </span>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Conservative Fields &amp; Potentials</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Field</span>
            <MathTex tex={meta.fieldTex} />
          </div>
          {meta.potentialTex && (
            <div className="readout-row">
              <span>Potential</span>
              <MathTex tex={meta.potentialTex} />
            </div>
          )}
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`W(C_1)`} />
            </span>
            <span className="mono-val" style={{ color: 'var(--math-curve)' }}>
              {formatNum(analysis.workC1, 4)}
            </span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`W(C_2)`} />
            </span>
            <span className="mono-val" style={{ color: 'var(--math-secant)' }}>
              {formatNum(analysis.workC2, 4)}
            </span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`W(C_1-C_2)`} />
            </span>
            <span
              className="mono-val"
              style={{
                color: isExactMatch ? 'var(--math-area)' : 'var(--math-tangent)',
                fontWeight: 700,
              }}
            >
              {formatNum(analysis.loopCirculation, 4)}
            </span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\phi(B)-\phi(A)`} />
            </span>
            <span className="mono-val">
              {analysis.potentialDiff !== null
                ? formatNum(analysis.potentialDiff, 4)
                : 'No potential φ exists'}
            </span>
          </div>
        </div>

        <div className="insight-callout">{meta.description}</div>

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

export default ConservativeFieldsPotentialViz;
