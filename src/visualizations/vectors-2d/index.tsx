import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum, type PlotTransform } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  clampVec2,
  computeVectors2DMetrics,
  neg2,
  type Vec2,
  type Vector2DMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
// 1:1 geometric aspect ratio containing [-6, 6] x [-5, 5]
const Y_HALF = 5;
const X_HALF = (Y_HALF * SVG_WIDTH) / SVG_HEIGHT;
const VIEWPORT = {
  xMin: -X_HALF,
  xMax: X_HALF,
  yMin: -Y_HALF,
  yMax: Y_HALF,
};

const DEFAULT_U: Vec2 = { x: 3, y: 1.5 };
const DEFAULT_V: Vec2 = { x: 1, y: 2.5 };

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  u: Vec2;
  v: Vec2;
  c: number;
  mode: Vector2DMode;
  showUnit: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'equal-diagonals',
    title: '1. Equal diagonals when u ⟂ v (Rectangle)',
    description:
      'Set u = ⟨3, 1.5⟩ and v = ⟨−1.5, 3⟩. The parallelogram turns into a rectangle, so its two diagonals |u + v| and |u − v| become exactly equal!',
    u: { x: 3, y: 1.5 },
    v: { x: -1.5, y: 3 },
    c: 1,
    mode: 'parallelogram',
    showUnit: false,
  },
  {
    id: 'subtraction-tip',
    title: '2. Why u − v points from v to u',
    description:
      'Because v + (u − v) = u, the difference vector bridges from the head of v to the head of u—matching u + (−v) at the origin.',
    u: { x: 3.5, y: 1.5 },
    v: { x: 1, y: 3 },
    c: 1,
    mode: 'difference',
    showUnit: false,
  },
  {
    id: 'unit-scaling',
    title: '3. Unit vector u/|u| keeps heading with length 1',
    description:
      'Drag u to stretch it or slide c negative: u/|u| stays pinned to the unit circle along u’s original ray while c·u scales and flips along the same line.',
    u: { x: 3.6, y: 2.7 },
    v: { x: 1, y: -2 },
    c: 1.5,
    mode: 'parallelogram',
    showUnit: true,
  },
];

interface VectorSegmentProps {
  from: Vec2;
  to: Vec2;
  transform: PlotTransform;
  color: string;
  strokeWidth?: number;
  dashed?: boolean;
  opacity?: number;
  arrowSize?: number;
}

function VectorSegment({
  from,
  to,
  transform,
  color,
  strokeWidth = 2.8,
  dashed = false,
  opacity = 1,
  arrowSize = 10,
}: VectorSegmentProps) {
  const p1 = { x: transform.toScreenX(from.x), y: transform.toScreenY(from.y) };
  const p2 = { x: transform.toScreenX(to.x), y: transform.toScreenY(to.y) };
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 2) return null;

  const trim = Math.min(arrowSize * 0.72, len * 0.35);
  const lineEndX = p2.x - (dx / len) * trim;
  const lineEndY = p2.y - (dy / len) * trim;
  const head = arrowHead2D(p1, p2, arrowSize);

  return (
    <g opacity={opacity}>
      <line
        x1={p1.x}
        y1={p1.y}
        x2={lineEndX}
        y2={lineEndY}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={dashed ? '6 4' : undefined}
      />
      {head && <polygon points={head} fill={color} />}
    </g>
  );
}

function SvgPillLabel({
  x,
  y,
  text,
  color = 'var(--text-primary)',
}: {
  x: number;
  y: number;
  text: string;
  color?: string;
}) {
  const w = Math.max(46, text.length * 7.6 + 28);
  const h = 22;
  const cx = clamp(x, w / 2 + 8, SVG_WIDTH - w / 2 - 8);
  const cy = clamp(y, h / 2 + 8, SVG_HEIGHT - h / 2 - 8);
  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={11}
        fill="var(--math-callout-bg)"
        stroke="var(--math-callout-border)"
        strokeWidth={1}
      />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="600"
        fontFamily="var(--font-mono)"
        fill={color}
      >
        {text}
      </text>
    </g>
  );
}

export function Vectors2DViz() {
  const [u, setU] = useState<Vec2>(DEFAULT_U);
  const [v, setV] = useState<Vec2>(DEFAULT_V);
  const [scalarC, setScalarC] = useState<number>(1);
  const [mode, setMode] = useState<Vector2DMode>('parallelogram');
  const [showUnit, setShowUnit] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'u' | 'v' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const transform = useMemo(() => createPlotTransform(VIEWPORT, SVG_WIDTH, SVG_HEIGHT), []);
  const metrics = useMemo(() => computeVectors2DMetrics(u, v, scalarC), [u, v, scalarC]);

  const pxPerUnit = SVG_HEIGHT / (VIEWPORT.yMax - VIEWPORT.yMin);
  const originScreen = {
    x: transform.toScreenX(0),
    y: transform.toScreenY(0),
  };

  const uLabelPrefix = Math.abs(scalarC - 1) < 1e-3 ? 'u' : `${formatNum(scalarC, 1)}u`;
  const hasScaling = Math.abs(scalarC - 1) > 1e-3;
  const negV = neg2(v);

  const toWorldFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { wx: 0, wy: 0, sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    return {
      wx: transform.toWorldX(sx),
      wy: transform.toWorldY(sy),
      sx,
      sy,
    };
  };

  const applyDraggedWorld = (target: 'u' | 'v', wx: number, wy: number) => {
    const snappedX = Math.round(wx * 4) / 4;
    const snappedY = Math.round(wy * 4) / 4;
    const next = clampVec2({ x: snappedX, y: snappedY }, -6, 6, -4.5, 4.5);
    if (target === 'u') {
      setU(next);
    } else {
      setV(next);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { wx, wy, sx, sy } = toWorldFromPointer(event.clientX, event.clientY);
    const uScreen = { x: transform.toScreenX(u.x), y: transform.toScreenY(u.y) };
    const vScreen = { x: transform.toScreenX(v.x), y: transform.toScreenY(v.y) };

    const distU = Math.hypot(sx - uScreen.x, sy - uScreen.y);
    const distV = Math.hypot(sx - vScreen.x, sy - vScreen.y);

    if (Math.min(distU, distV) > 46) return;
    const target: 'u' | 'v' = distU <= distV ? 'u' : 'v';

    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(target);
    setActivePromptId('');
    applyDraggedWorld(target, wx, wy);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { wx, wy } = toWorldFromPointer(event.clientX, event.clientY);
    applyDraggedWorld(dragging, wx, wy);
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setDragging(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setU(prompt.u);
    setV(prompt.v);
    setScalarC(prompt.c);
    setMode(prompt.mode);
    setShowUnit(prompt.showUnit);
    setActivePromptId(prompt.id);
  };

  const resetAll = () => {
    setU(DEFAULT_U);
    setV(DEFAULT_V);
    setScalarC(1);
    setMode('parallelogram');
    setShowUnit(false);
    setActivePromptId('');
  };

  // Right-angle marker at origin when uScaled and v are nearly orthogonal
  const rightAnglePath = useMemo(() => {
    if (!metrics.orthogonal || metrics.uScaledNorm < 0.4 || metrics.vNorm < 0.4) return '';
    const uHat = {
      x: metrics.uScaled.x / metrics.uScaledNorm,
      y: metrics.uScaled.y / metrics.uScaledNorm,
    };
    const vHat = {
      x: v.x / metrics.vNorm,
      y: v.y / metrics.vNorm,
    };
    const sz = 0.36;
    const p1 = { x: uHat.x * sz, y: uHat.y * sz };
    const p2 = { x: (uHat.x + vHat.x) * sz, y: (uHat.y + vHat.y) * sz };
    const p3 = { x: vHat.x * sz, y: vHat.y * sz };
    return `M ${transform.toScreenX(p1.x).toFixed(2)} ${transform.toScreenY(p1.y).toFixed(2)} L ${transform.toScreenX(p2.x).toFixed(2)} ${transform.toScreenY(p2.y).toFixed(2)} L ${transform.toScreenX(p3.x).toFixed(2)} ${transform.toScreenY(p3.y).toFixed(2)}`;
  }, [metrics.orthogonal, metrics.uScaled, metrics.uScaledNorm, metrics.vNorm, v, transform]);

  const intuitionText = useMemo(() => {
    if (mode === 'parallelogram') {
      if (metrics.orthogonal) {
        return 'u and v meet at 90°, turning the parallelogram into a rectangle—so both diagonals |u + v| and |u − v| are equal!';
      }
      return 'Adding two vectors spans a parallelogram: walking along u then v lands on the exact same corner as walking along v then u.';
    }
    if (mode === 'tip-to-tail') {
      return 'Tip-to-tail models vector addition as sequential displacement: place v’s tail on u’s tip and the resultant bridges start to finish.';
    }
    return 'Why does u − v point from v to u? Because v + (u − v) = u. You can also see it at the origin as u + (−v).';
  }, [mode, metrics.orthogonal]);

  const resultantTip = mode === 'difference' ? metrics.diff : metrics.sum;
  const resultantLabel =
    mode === 'difference' ? `${uLabelPrefix} - v` : `${uLabelPrefix} + v`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Vector operation mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'parallelogram' ? 'is-selected' : ''}`}
              aria-label="Parallelogram u plus v"
              onClick={() => {
                setMode('parallelogram');
                setActivePromptId('');
              }}
            >
              Parallelogram <MathTex tex={String.raw`\vec{u}+\vec{v}`} />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'tip-to-tail' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('tip-to-tail');
                setActivePromptId('');
              }}
            >
              Tip-to-Tail
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'difference' ? 'is-selected' : ''}`}
              aria-label="Difference u minus v"
              onClick={() => {
                setMode('difference');
                setActivePromptId('');
              }}
            >
              Difference <MathTex tex={String.raw`\vec{u}-\vec{v}`} />
            </button>
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm ${showUnit ? 'is-selected' : ''}`}
              aria-label="Show unit vector u divided by magnitude of u"
              onClick={() => {
                setShowUnit((prev) => !prev);
                setActivePromptId('');
              }}
            >
              Unit <MathTex tex={String.raw`\hat{u} = \vec{u}/|\vec{u}|`} />
            </button>
            <button type="button" className="btn btn-sm" onClick={resetAll}>
              Reset
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="img"
            aria-label="Interactive 2D vector addition, subtraction, and unit scaling plane"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Unit circle reference when unit vector toggle is active */}
            {showUnit && (
              <circle
                cx={originScreen.x}
                cy={originScreen.y}
                r={pxPerUnit}
                fill="none"
                stroke="var(--math-tangent)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
                opacity={0.42}
              />
            )}

            {/* Parallelogram mode geometry */}
            {mode === 'parallelogram' && (
              <g>
                <polygon
                  points={`${originScreen.x},${originScreen.y} ${transform.toScreenX(metrics.uScaled.x)},${transform.toScreenY(metrics.uScaled.y)} ${transform.toScreenX(metrics.sum.x)},${transform.toScreenY(metrics.sum.y)} ${transform.toScreenX(v.x)},${transform.toScreenY(v.y)}`}
                  fill="var(--math-area)"
                  fillOpacity={0.08}
                />
                <line
                  x1={transform.toScreenX(metrics.uScaled.x)}
                  y1={transform.toScreenY(metrics.uScaled.y)}
                  x2={transform.toScreenX(metrics.sum.x)}
                  y2={transform.toScreenY(metrics.sum.y)}
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                  opacity={0.72}
                />
                <line
                  x1={transform.toScreenX(v.x)}
                  y1={transform.toScreenY(v.y)}
                  x2={transform.toScreenX(metrics.sum.x)}
                  y2={transform.toScreenY(metrics.sum.y)}
                  stroke="var(--math-curve)"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                  opacity={0.72}
                />
                {/* Second diagonal v -> uScaled for diagonal length comparison */}
                <line
                  x1={transform.toScreenX(v.x)}
                  y1={transform.toScreenY(v.y)}
                  x2={transform.toScreenX(metrics.uScaled.x)}
                  y2={transform.toScreenY(metrics.uScaled.y)}
                  stroke="var(--text-muted)"
                  strokeWidth={1.5}
                  strokeDasharray="3 4"
                  opacity={metrics.orthogonal ? 0.85 : 0.45}
                />
                {rightAnglePath && (
                  <path
                    d={rightAnglePath}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeWidth={1.6}
                  />
                )}
              </g>
            )}

            {/* Tip-to-tail mode geometry */}
            {mode === 'tip-to-tail' && (
              <g>
                <polygon
                  points={`${originScreen.x},${originScreen.y} ${transform.toScreenX(metrics.uScaled.x)},${transform.toScreenY(metrics.uScaled.y)} ${transform.toScreenX(metrics.sum.x)},${transform.toScreenY(metrics.sum.y)}`}
                  fill="var(--math-area)"
                  fillOpacity={0.08}
                />
                <VectorSegment
                  from={metrics.uScaled}
                  to={metrics.sum}
                  transform={transform}
                  color="var(--math-secant)"
                  strokeWidth={2.6}
                  dashed
                />
                <SvgPillLabel
                  x={transform.toScreenX((metrics.uScaled.x + metrics.sum.x) / 2) + 26}
                  y={transform.toScreenY((metrics.uScaled.y + metrics.sum.y) / 2)}
                  text="+ v"
                  color="var(--math-secant)"
                />
              </g>
            )}

            {/* Difference mode geometry */}
            {mode === 'difference' && (
              <g>
                <polygon
                  points={`${originScreen.x},${originScreen.y} ${transform.toScreenX(v.x)},${transform.toScreenY(v.y)} ${transform.toScreenX(metrics.uScaled.x)},${transform.toScreenY(metrics.uScaled.y)}`}
                  fill="var(--math-area)"
                  fillOpacity={0.08}
                />
                {/* -v at origin */}
                <VectorSegment
                  from={{ x: 0, y: 0 }}
                  to={negV}
                  transform={transform}
                  color="var(--math-secant)"
                  strokeWidth={2}
                  dashed
                  opacity={0.55}
                />
                <SvgPillLabel
                  x={transform.toScreenX(negV.x) - 18}
                  y={transform.toScreenY(negV.y) + 18}
                  text="-v"
                  color="var(--math-secant)"
                />
                {/* Translated -v from tip of uScaled to uScaled - v */}
                <VectorSegment
                  from={metrics.uScaled}
                  to={metrics.diff}
                  transform={transform}
                  color="var(--math-secant)"
                  strokeWidth={2.2}
                  dashed
                  opacity={0.82}
                />
                {/* Congruent difference bridge FROM v TO uScaled */}
                <VectorSegment
                  from={v}
                  to={metrics.uScaled}
                  transform={transform}
                  color="var(--math-area)"
                  strokeWidth={2.8}
                  opacity={0.92}
                />
                <SvgPillLabel
                  x={transform.toScreenX((v.x + metrics.uScaled.x) / 2)}
                  y={transform.toScreenY((v.y + metrics.uScaled.y) / 2) - 18}
                  text="v -> u"
                  color="var(--math-area)"
                />
              </g>
            )}

            {/* Resultant vector */}
            <VectorSegment
              from={{ x: 0, y: 0 }}
              to={resultantTip}
              transform={transform}
              color="var(--math-area)"
              strokeWidth={3.3}
              arrowSize={11}
            />
            {(Math.abs(resultantTip.x) > 0.25 || Math.abs(resultantTip.y) > 0.25) && (
              <SvgPillLabel
                x={transform.toScreenX(resultantTip.x) + (resultantTip.x >= 0 ? 18 : -18)}
                y={transform.toScreenY(resultantTip.y) + (resultantTip.y >= 0 ? -18 : 18)}
                text={resultantLabel}
                color="var(--math-area)"
              />
            )}

            {/* Ghost unscaled u when c != 1 so handle u always has a shaft */}
            {hasScaling && (
              <VectorSegment
                from={{ x: 0, y: 0 }}
                to={u}
                transform={transform}
                color="var(--math-curve)"
                strokeWidth={2}
                dashed
                opacity={0.42}
                arrowSize={8}
              />
            )}

            {/* Active u (or c*u) */}
            <VectorSegment
              from={{ x: 0, y: 0 }}
              to={metrics.uScaled}
              transform={transform}
              color="var(--math-curve)"
              strokeWidth={3}
              arrowSize={10}
            />

            {/* Vector v at origin */}
            <VectorSegment
              from={{ x: 0, y: 0 }}
              to={v}
              transform={transform}
              color="var(--math-secant)"
              strokeWidth={mode === 'tip-to-tail' ? 2.2 : 3}
              opacity={mode === 'tip-to-tail' ? 0.42 : 1}
              arrowSize={10}
            />

            {/* Optional Unit vector u/|u| */}
            {showUnit && metrics.uNorm > 1e-6 && (
              <g>
                <VectorSegment
                  from={{ x: 0, y: 0 }}
                  to={metrics.uUnit}
                  transform={transform}
                  color="var(--math-tangent)"
                  strokeWidth={3.2}
                  arrowSize={9}
                />
                <circle
                  cx={transform.toScreenX(metrics.uUnit.x)}
                  cy={transform.toScreenY(metrics.uUnit.y)}
                  r={4.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.6}
                />
                <SvgPillLabel
                  x={transform.toScreenX(metrics.uUnit.x * 1.35)}
                  y={transform.toScreenY(metrics.uUnit.y * 1.35) + 18}
                  text="u/|u|"
                  color="var(--math-tangent)"
                />
              </g>
            )}

            {/* Origin anchor */}
            <circle cx={originScreen.x} cy={originScreen.y} r={4} fill="var(--math-axis)" />

            {/* Draggable handle for u */}
            <g style={{ cursor: dragging === 'u' ? 'grabbing' : 'grab' }}>
              <circle
                cx={transform.toScreenX(u.x)}
                cy={transform.toScreenY(u.y)}
                r={16}
                fill="transparent"
              />
              <circle
                cx={transform.toScreenX(u.x)}
                cy={transform.toScreenY(u.y)}
                r={8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <text
                x={transform.toScreenX(u.x)}
                y={transform.toScreenY(u.y) + 3.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-label)"
                style={{ pointerEvents: 'none' }}
              >
                u
              </text>
            </g>

            {/* Draggable handle for v */}
            <g style={{ cursor: dragging === 'v' ? 'grabbing' : 'grab' }}>
              <circle
                cx={transform.toScreenX(v.x)}
                cy={transform.toScreenY(v.y)}
                r={16}
                fill="transparent"
              />
              <circle
                cx={transform.toScreenX(v.x)}
                cy={transform.toScreenY(v.y)}
                r={8}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.4}
              />
              <text
                x={transform.toScreenX(v.x)}
                y={transform.toScreenY(v.y) + 3.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--math-handle-label)"
                style={{ pointerEvents: 'none' }}
              >
                v
              </text>
            </g>

            {/* Top-left regime status pill */}
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={14}
                y={14}
                width={metrics.orthogonal ? 256 : 238}
                height={26}
                rx={13}
                fill="var(--math-callout-bg)"
                stroke={
                  metrics.orthogonal ? 'var(--math-area)' : 'var(--math-callout-border)'
                }
                strokeWidth={1.2}
              />
              <text
                x={metrics.orthogonal ? 142 : 133}
                y={31}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill={metrics.orthogonal ? 'var(--math-area)' : 'var(--text-primary)'}
              >
                {metrics.orthogonal
                  ? `Rectangle! |u+v| = |u-v| = ${formatNum(metrics.sumNorm, 2)}`
                  : `|${uLabelPrefix}+v|=${formatNum(metrics.sumNorm, 2)}  |${uLabelPrefix}-v|=${formatNum(metrics.diffNorm, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              <MathTex tex={hasScaling ? String.raw`c\vec{u}` : String.raw`\vec{u}`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              <MathTex tex={String.raw`\vec{v}`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              {mode === 'difference' ? (
                <MathTex tex={String.raw`c\vec{u}-\vec{v}`} />
              ) : (
                <MathTex tex={String.raw`c\vec{u}+\vec{v}`} />
              )}
            </span>
          </span>
          {showUnit && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
              <span>
                <MathTex tex={String.raw`\hat{u}=\vec{u}/|\vec{u}|`} />
              </span>
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>
                Scalar Multiplier <MathTex tex="c" /> (scales <MathTex tex={String.raw`\vec{u}`} />)
              </span>
              <span className="mono-val">c = {formatNum(scalarC, 1)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2}
              max={2}
              step={0.1}
              value={scalarC}
              onChange={(e) => {
                setScalarC(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Quick Scalar Snaps</span>
            </div>
            <div className="zoom-presets">
              {[-2, -1, 0, 1, 2].map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`btn btn-sm ${Math.abs(scalarC - val) < 1e-6 ? 'is-selected' : ''}`}
                  onClick={() => {
                    setScalarC(val);
                    setActivePromptId('');
                  }}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">2D Vector Geometry</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\vec{u}`} /> (drag blue tip)
            </span>
            <MathTex
              tex={String.raw`\langle ${formatNum(u.x, 2)},\; ${formatNum(u.y, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\vec{v}`} /> (drag amber tip)
            </span>
            <MathTex
              tex={String.raw`\langle ${formatNum(v.x, 2)},\; ${formatNum(v.y, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>
              <MathTex
                tex={
                  mode === 'difference'
                    ? String.raw`c\vec{u}-\vec{v}`
                    : String.raw`c\vec{u}+\vec{v}`
                }
              />
            </span>
            <MathTex
              tex={String.raw`\langle ${formatNum(resultantTip.x, 2)},\; ${formatNum(resultantTip.y, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Magnitudes</span>
            <MathTex
              tex={String.raw`|c\vec{u}|=${formatNum(metrics.uScaledNorm, 2)},\; |\vec{v}|=${formatNum(metrics.vNorm, 2)}`}
            />
          </div>
          {showUnit && (
            <div className="readout-row">
              <span>Unit vector</span>
              <MathTex
                tex={String.raw`\hat{u} \approx \langle ${formatNum(metrics.uUnit.x, 2)},\; ${formatNum(metrics.uUnit.y, 2)} \rangle`}
              />
            </div>
          )}
        </div>

        <div className="insight-callout">{intuitionText}</div>

        <div>
          <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: '0.55rem' }}>
            Try These Discoveries
          </h3>
          <div className="prompt-list">
            {DISCOVERY_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${activePromptId === prompt.id ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default Vectors2DViz;
