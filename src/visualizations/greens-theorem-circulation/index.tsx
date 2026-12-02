import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum, type ViewportBounds } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  evaluateGreensTheorem,
  getGreensField,
  GREENS_FIELDS,
  GREENS_REGIONS,
  type GreensFieldId,
  type GreensRegionId,
  type MicroCell,
  type Vec2,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

// 1:1 geometric aspect ratio centered on [0, 2] x [0, 2]
const Y_MIN = -0.45;
const Y_MAX = 2.45;
const Y_SPAN = Y_MAX - Y_MIN;
const X_SPAN = (Y_SPAN * SVG_WIDTH) / SVG_HEIGHT;
const VIEWPORT: ViewportBounds = {
  xMin: 1 - X_SPAN / 2,
  xMax: 1 + X_SPAN / 2,
  yMin: Y_MIN,
  yMax: Y_MAX,
};

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  region: GreensRegionId;
  field: GreensFieldId;
  n: number;
  interiorOpacity: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'opposite-walls',
    title: '1. Shared walls run in opposite directions',
    description:
      'Every interior edge belongs to two adjacent CCW loops moving in opposite directions, so their line integrals cancel pair-for-pair.',
    region: 'square',
    field: 'rotation',
    n: 3,
    interiorOpacity: 1,
  },
  {
    id: 'shear-curl',
    title: '2. Straight shear arrows still carry curl',
    description:
      'With ⟨0, 0.5x²⟩ every vector points straight up, yet faster flow at larger x spins micro-loops stronger to the right (curl = x).',
    region: 'square',
    field: 'shear',
    n: 4,
    interiorOpacity: 0.35,
  },
  {
    id: 'conservative-zero',
    title: '3. Conservative field sums to zero everywhere',
    description:
      'For ⟨x, y⟩, Q_x − P_y = 0 at every point, so every micro-cell and the entire outer boundary ∂D have zero circulation.',
    region: 'quarter-disk',
    field: 'conservative',
    n: 3,
    interiorOpacity: 0.85,
  },
];

function pointInPolygon(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function GreensTheoremCirculationViz() {
  const [region, setRegion] = useState<GreensRegionId>('square');
  const [fieldId, setFieldId] = useState<GreensFieldId>('rotation');
  const [gridN, setGridN] = useState<number>(2);
  const [interiorOpacity, setInteriorOpacity] = useState<number>(1);
  const [arrowScale, setArrowScale] = useState<number>(0.85);
  const [selectedCellIdx, setSelectedCellIdx] = useState<number | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  const transform = useMemo(
    () => createPlotTransform(VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const fieldPreset = useMemo(() => getGreensField(fieldId), [fieldId]);

  const ev = useMemo(
    () => evaluateGreensTheorem(region, fieldId, gridN),
    [region, fieldId, gridN],
  );

  // Background vector field arrows
  const fieldArrows = useMemo(() => {
    const arrows: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      head: string;
    }> = [];
    const step = 0.42;
    for (let wx = -0.85; wx <= 2.85; wx += step) {
      for (let wy = -0.25; wy <= 2.25; wy += step) {
        const v = fieldPreset.evaluate(wx, wy);
        const mag = Math.hypot(v.x, v.y);
        if (mag < 1e-4) continue;
        // Softly compress long arrows so field remains legible
        const displayLen = Math.min(0.32, 0.14 * Math.sqrt(mag)) * arrowScale;
        const ux = v.x / mag;
        const uy = v.y / mag;
        const x1 = transform.toScreenX(wx);
        const y1 = transform.toScreenY(wy);
        const x2 = transform.toScreenX(wx + ux * displayLen);
        const y2 = transform.toScreenY(wy + uy * displayLen);
        const head = arrowHead2D({ x: x1, y: y1 }, { x: x2, y: y2 }, 6.5);
        arrows.push({
          key: `vf-${wx.toFixed(2)}-${wy.toFixed(2)}`,
          x1,
          y1,
          x2,
          y2,
          head,
        });
      }
    }
    return arrows;
  }, [fieldPreset, transform, arrowScale]);

  const pickCellFromPointer = (event: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const sx = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const wx = transform.toWorldX(sx);
    const wy = transform.toWorldY(sy);
    const idx = ev.cells.findIndex((c) => pointInPolygon({ x: wx, y: wy }, c.polygon));
    setSelectedCellIdx(idx >= 0 ? idx : null);
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    pickCellFromPointer(event);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    pickCellFromPointer(event);
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const selectedCell: MicroCell | null =
    selectedCellIdx !== null && selectedCellIdx < ev.cells.length
      ? ev.cells[selectedCellIdx]
      : null;

  const isInteriorFaded = interiorOpacity <= 0.05;

  const applyPrompt = (p: DiscoveryPrompt) => {
    setRegion(p.region);
    setFieldId(p.field);
    setGridN(p.n);
    setInteriorOpacity(p.interiorOpacity);
    setSelectedCellIdx(null);
    setActivePromptId(p.id);
  };

  const toggleFadeInterior = () => {
    setActivePromptId('');
    setInteriorOpacity((prev) => (prev > 0.15 ? 0 : 1));
  };

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Vector field preset">
            {GREENS_FIELDS.map((f) => {
              const active = fieldId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setFieldId(f.id);
                    setActivePromptId('');
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            {GREENS_REGIONS.map((r) => {
              const active = region === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => {
                    setRegion(r.id);
                    setSelectedCellIdx(null);
                    setActivePromptId('');
                  }}
                >
                  {r.label}
                </button>
              );
            })}
            <button
              type="button"
              className={`btn btn-sm preset-chip ${isInteriorFaded ? 'is-selected is-active' : ''}`}
              aria-pressed={isInteriorFaded}
              onClick={toggleFadeInterior}
            >
              {isInteriorFaded ? 'Show Interior Walls' : 'Fade Cancelled Interior Edges'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Green's theorem micro-cell circulation and boundary cancellation diagram"
            style={{ cursor: 'pointer' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} fill="var(--math-canvas-bg)" />
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Ambient vector field arrows */}
            <g opacity={0.34} style={{ pointerEvents: 'none' }}>
              {fieldArrows.map((a) => (
                <g key={a.key}>
                  <line
                    x1={a.x1}
                    y1={a.y1}
                    x2={a.x2}
                    y2={a.y2}
                    stroke="var(--math-curve)"
                    strokeWidth={1.35}
                    strokeLinecap="round"
                  />
                  {a.head && <polygon points={a.head} fill="var(--math-curve)" />}
                </g>
              ))}
            </g>

            {/* Micro-cell fills & inset CCW curl loops */}
            <g>
              {ev.cells.map((cell, idx) => {
                const polyStr = cell.polygon
                  .map(
                    (pt) =>
                      `${transform.toScreenX(pt.x).toFixed(2)},${transform.toScreenY(pt.y).toFixed(2)}`,
                  )
                  .join(' ');
                const isSelected = selectedCellIdx === idx;
                const ratio =
                  ev.maxAbsCurl > 1e-6 ? Math.abs(cell.curlAtCenter) / ev.maxAbsCurl : 0;
                const fillColor =
                  cell.curlAtCenter < -1e-6 ? 'var(--math-tangent)' : 'var(--math-area)';
                const fillOpacity =
                  ev.maxAbsCurl < 1e-6
                    ? 0.08
                    : clamp(0.1 + 0.34 * ratio, 0.1, 0.44);

                const cx = transform.toScreenX(cell.center.x);
                const cy = transform.toScreenY(cell.center.y);
                const cellScreenScale =
                  (SVG_HEIGHT / Y_SPAN) * Math.sqrt(Math.max(0.02, cell.area));
                const loopR = clamp(cellScreenScale * 0.24, 9, 38);
                // SVG y points down, so CCW in math coordinates sweeps upward on the right side.
                // Start at (cx + loopR, cy), sweep CCW (sweepFlag = 0 in SVG) 275 degrees to bottom-right.
                const startAngle = 0.25;
                const endAngle = 0.25 + (Math.PI * 1.55);
                const sx = cx + loopR * Math.cos(startAngle);
                const sy = cy - loopR * Math.sin(startAngle);
                const ex = cx + loopR * Math.cos(endAngle);
                const ey = cy - loopR * Math.sin(endAngle);
                const tanX = -Math.sin(endAngle);
                const tanY = -Math.cos(endAngle);
                const loopHead = arrowHead2D(
                  { x: ex - tanX * 10, y: ey - tanY * 10 },
                  { x: ex, y: ey },
                  clamp(loopR * 0.42, 5.5, 9),
                );

                return (
                  <g key={`cell-${cell.i}-${cell.j}`}>
                    <polygon
                      points={polyStr}
                      fill={fillColor}
                      fillOpacity={isSelected ? Math.min(0.55, fillOpacity + 0.18) : fillOpacity}
                      stroke={isSelected ? 'var(--accent)' : 'var(--math-grid-major)'}
                      strokeWidth={isSelected ? 2.2 : 0.9}
                    />
                    <g opacity={Math.abs(cell.curlAtCenter) < 1e-6 ? 0.38 : 0.92}>
                      <path
                        d={`M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${loopR.toFixed(2)} ${loopR.toFixed(2)} 0 1 0 ${ex.toFixed(2)} ${ey.toFixed(2)}`}
                        fill="none"
                        stroke={fillColor}
                        strokeWidth={clamp(loopR * 0.12, 1.5, 2.6)}
                        strokeDasharray={Math.abs(cell.curlAtCenter) < 1e-6 ? '3 3' : undefined}
                        strokeLinecap="round"
                      />
                      {Math.abs(cell.curlAtCenter) >= 1e-6 && loopHead && (
                        <polygon points={loopHead} fill={fillColor} />
                      )}
                    </g>
                  </g>
                );
              })}
            </g>

            {/* Shared interior opposing edge pairs (faded by interiorOpacity) */}
            {interiorOpacity > 0.01 && (
              <g opacity={interiorOpacity} style={{ pointerEvents: 'none' }}>
                {ev.interiorPairs.map((pair) => {
                  const ptsScreen = pair.points.map((pt) => ({
                    x: transform.toScreenX(pt.x),
                    y: transform.toScreenY(pt.y),
                  }));
                  // Screen-space tangent and normal at midpoint
                  const pFirst = ptsScreen[0];
                  const pLast = ptsScreen[ptsScreen.length - 1];
                  const dx = pLast.x - pFirst.x;
                  const dy = pLast.y - pFirst.y;
                  const len = Math.hypot(dx, dy);
                  if (len < 6) return null;
                  const ux = dx / len;
                  const uy = dy / len;
                  const nx = -uy;
                  const ny = ux;
                  const offset = 4.2;

                  const buildOffsetPath = (sign: 1 | -1) => {
                    const start = {
                      x: pFirst.x + nx * offset * sign + ux * 8,
                      y: pFirst.y + ny * offset * sign + uy * 8,
                    };
                    const end = {
                      x: pLast.x + nx * offset * sign - ux * 8,
                      y: pLast.y + ny * offset * sign - uy * 8,
                    };
                    const from = sign === 1 ? start : end;
                    const to = sign === 1 ? end : start;
                    const head = arrowHead2D(from, to, 7.5);
                    return { from, to, head };
                  };

                  const fwd = buildOffsetPath(1);
                  const bwd = buildOffsetPath(-1);

                  return (
                    <g key={pair.id}>
                      <line
                        x1={fwd.from.x}
                        y1={fwd.from.y}
                        x2={fwd.to.x}
                        y2={fwd.to.y}
                        stroke="var(--math-secant)"
                        strokeWidth={2}
                        strokeLinecap="round"
                      />
                      {fwd.head && <polygon points={fwd.head} fill="var(--math-secant)" />}
                      <line
                        x1={bwd.from.x}
                        y1={bwd.from.y}
                        x2={bwd.to.x}
                        y2={bwd.to.y}
                        stroke="var(--math-tangent)"
                        strokeWidth={2}
                        strokeLinecap="round"
                      />
                      {bwd.head && <polygon points={bwd.head} fill="var(--math-tangent)" />}
                    </g>
                  );
                })}
              </g>
            )}

            {/* Outer boundary ∂D with bold CCW arrowheads */}
            <g style={{ pointerEvents: 'none' }}>
              {ev.boundaryEdges.map((edge, idx) => {
                const ptsScreen = edge.points.map((pt) => ({
                  x: transform.toScreenX(pt.x),
                  y: transform.toScreenY(pt.y),
                }));
                const d = ptsScreen
                  .map((p, k) => `${k === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                  .join(' ');
                const midIdx = Math.floor(ptsScreen.length / 2);
                const pA = ptsScreen[Math.max(0, midIdx - 1)];
                const pB = ptsScreen[Math.min(ptsScreen.length - 1, midIdx)];
                const mid = {
                  x: (pA.x + pB.x) / 2,
                  y: (pA.y + pB.y) / 2,
                };
                const dx = pB.x - pA.x;
                const dy = pB.y - pA.y;
                const len = Math.hypot(dx, dy);
                const head =
                  len > 2
                    ? arrowHead2D(
                        { x: mid.x - (dx / len) * 14, y: mid.y - (dy / len) * 14 },
                        { x: mid.x + (dx / len) * 7, y: mid.y + (dy / len) * 7 },
                        9.5,
                      )
                    : '';

                return (
                  <g key={`bnd-${idx}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth={3.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {head && <polygon points={head} fill="var(--math-curve)" />}
                  </g>
                );
              })}
            </g>

            {/* Floating status pill clear of axes */}
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={14}
                y={14}
                width={selectedCell ? 284 : 254}
                height={32}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={26}
                y={34}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {selectedCell
                  ? `Cell (${selectedCell.i + 1},${selectedCell.j + 1}): circ=${formatNum(selectedCell.circulation, 3)} | curl=${formatNum(selectedCell.curlAtCenter, 2)}`
                  : `Click a cell to inspect | N=${ev.n} (${ev.n * ev.n} loops)`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Outer boundary <MathTex tex={String.raw`\partial D`} /> (CCW)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Micro-cell curl <MathTex tex={String.raw`Q_x - P_y`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            /
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Canceling interior pairs
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <span className="control-label-row">
              <span>Grid Subdivision N</span>
              <span className="mono-val">
                {gridN} × {gridN} ({gridN * gridN} cells)
              </span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={1}
              max={6}
              step={1}
              value={gridN}
              onChange={(e) => {
                setGridN(Number(e.target.value));
                setSelectedCellIdx(null);
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Interior Wall Opacity</span>
              <span className="mono-val">{Math.round(interiorOpacity * 100)}%</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={interiorOpacity}
              onChange={(e) => {
                setInteriorOpacity(Number(e.target.value));
                setActivePromptId('');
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
              min={0.4}
              max={1.4}
              step={0.1}
              value={arrowScale}
              onChange={(e) => setArrowScale(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Why Interior Circulations Cancel</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <MathTex tex={fieldPreset.formulaTex} />
            <MathTex tex={fieldPreset.curlTex} />
          </div>
          <div className="readout-row">
            <span>Sum of {ev.n * ev.n} micro-loops</span>
            <span className="mono-val">{formatNum(ev.sumMicroCirculation, 3)}</span>
          </div>
          <div className="readout-row">
            <span>
              Outer boundary <MathTex tex={String.raw`\oint_{\partial D} \vec{F}\cdot d\vec{r}`} />
            </span>
            <span className="mono-val">{formatNum(ev.boundaryCirculation, 3)}</span>
          </div>
          <div className="readout-row">
            <span>
              Double integral <MathTex tex={String.raw`\iint_D (Q_x - P_y)\,dA`} />
            </span>
            <span className="mono-val">{formatNum(ev.doubleIntegralCurl, 3)}</span>
          </div>
          <div className="readout-row">
            <span>Interior edge net sum ({ev.interiorPairs.length} walls)</span>
            <span className="mono-val">{formatNum(ev.interiorCancellationSum, 4)}</span>
          </div>
        </div>

        <div className="insight-callout">
          {selectedCell ? (
            <>
              <strong>
                Cell ({selectedCell.i + 1}, {selectedCell.j + 1}):
              </strong>{' '}
              Area = {formatNum(selectedCell.area, 3)}, curl at center ={' '}
              {formatNum(selectedCell.curlAtCenter, 3)}, and cell boundary circulation ={' '}
              {formatNum(selectedCell.circulation, 3)} (exact match with{' '}
              <MathTex tex={String.raw`\iint_{\text{cell}} (Q_x - P_y)\,dA`} />
              ).
            </>
          ) : (
            <>
              Every shared interior wall is traversed once forward and once backward by neighboring
              CCW cells. Fade the interior edges to watch all {ev.interiorPairs.length} internal
              walls vanish, leaving only <MathTex tex={String.raw`\partial D`} />!
            </>
          )}
        </div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`prompt-card ${activePromptId === p.id ? 'is-active' : ''}`}
              onClick={() => applyPrompt(p)}
            >
              <span className="prompt-title">{p.title}</span>
              <span className="prompt-desc">{p.description}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default GreensTheoremCirculationViz;
