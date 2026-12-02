import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum, type PlotTransform } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  computeAngleArcSpec,
  computeDotProjection,
  computeProjectionLineEndpoints,
  computeRightAngleMarker,
  makeOrthogonalVector,
  norm2,
  type DotSignRegime,
  type Vec2,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
// 1:1 geometric aspect ratio containing [-5.5, 5.5] x [-4.5, 4.5]
const Y_HALF = 4.5;
const X_HALF = (Y_HALF * SVG_WIDTH) / SVG_HEIGHT;
const VIEWPORT = {
  xMin: -X_HALF,
  xMax: X_HALF,
  yMin: -Y_HALF,
  yMax: Y_HALF,
};

const DEFAULT_U: Vec2 = { x: 3.5, y: 1.0 };
const DEFAULT_V: Vec2 = { x: 2.0, y: 3.0 };

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  u: Vec2;
  v: Vec2;
  showPerp: boolean;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'orthogonal-zero',
    title: '1. Orthogonal threshold at θ = 90°',
    description:
      'At θ = 90°, v casts zero shadow onto u: comp_u(v) = 0 and u · v = 0. Swing v slightly past 90° to watch the shadow flip backward onto −u!',
    u: { x: 3.0, y: 1.5 },
    v: { x: -1.5, y: 3.0 },
    showPerp: true,
  },
  {
    id: 'parallel-max',
    title: '2. Parallel alignment gives maximum u · v = |u||v|',
    description:
      'When v points along u (θ = 0°), cos θ = 1 and the perpendicular component v_perp vanishes—100% of v’s length lies along u.',
    u: { x: 3.0, y: 1.5 },
    v: { x: 4.0, y: 2.0 },
    showPerp: false,
  },
  {
    id: 'stretch-u-invariant-shadow',
    title: '3. Stretching |u| scales u · v without changing the shadow',
    description:
      'Slide |u| up and down while keeping u’s direction fixed: the shadow comp_u(v) stays frozen at 2.00 because it depends only on u/|u|, while u · v = |u|·comp_u(v) scales proportionally!',
    u: { x: 4.5, y: 0.0 },
    v: { x: 2.0, y: 3.0 },
    showPerp: true,
  },
];

const REGIME_LABELS: Record<DotSignRegime, { label: string; color: string }> = {
  acute: { label: 'Acute (u·v > 0)', color: 'var(--math-area)' },
  orthogonal: { label: 'Orthogonal (u·v = 0)', color: 'var(--math-curve)' },
  obtuse: { label: 'Obtuse (u·v < 0)', color: 'var(--math-tangent)' },
  degenerate: { label: 'Zero Vector (u·v = 0)', color: 'var(--text-muted)' },
};

function VectorArrow({
  from,
  to,
  transform,
  color,
  strokeWidth = 2.8,
  dashed = false,
  opacity = 1,
  arrowSize = 10,
}: {
  from: Vec2;
  to: Vec2;
  transform: PlotTransform;
  color: string;
  strokeWidth?: number;
  dashed?: boolean;
  opacity?: number;
  arrowSize?: number;
}) {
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

function SvgPill({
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
  const w = Math.max(46, text.length * 7.4 + 28);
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

export function DotProductProjectionViz() {
  const [u, setU] = useState<Vec2>(DEFAULT_U);
  const [v, setV] = useState<Vec2>(DEFAULT_V);
  const [showPerp, setShowPerp] = useState<boolean>(true);
  const [dragging, setDragging] = useState<'u' | 'v' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const transform = useMemo(() => createPlotTransform(VIEWPORT, SVG_WIDTH, SVG_HEIGHT), []);
  const metrics = useMemo(() => computeDotProjection(u, v), [u, v]);

  const originScreen = { x: transform.toScreenX(0), y: transform.toScreenY(0) };

  const projLine = useMemo(() => computeProjectionLineEndpoints(u, 14), [u]);
  const rightAnglePts = useMemo(
    () => computeRightAngleMarker(metrics.proj, u, v, 0.28),
    [metrics.proj, u, v],
  );
  const angleArc = useMemo(() => computeAngleArcSpec(u, v), [u, v]);

  const rightAnglePath = useMemo(() => {
    if (!rightAnglePts) return '';
    return rightAnglePts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${transform.toScreenX(pt.x).toFixed(2)} ${transform.toScreenY(pt.y).toFixed(2)}`,
      )
      .join(' ');
  }, [rightAnglePts, transform]);

  const arcSvg = useMemo(() => {
    if (!angleArc) return null;
    const rPx = 38;
    const sx = originScreen.x + rPx * Math.cos(angleArc.startAngle);
    const sy = originScreen.y - rPx * Math.sin(angleArc.startAngle);
    const ex = originScreen.x + rPx * Math.cos(angleArc.endAngle);
    const ey = originScreen.y - rPx * Math.sin(angleArc.endAngle);
    // In SVG screen coordinates (+y down), CCW math angle sweep corresponds to sweepFlag = 0
    const sweepFlag = angleArc.sweepCCW ? 0 : 1;
    const largeFlag = angleArc.largeArc ? 1 : 0;
    const labelDist = rPx + 28;
    const lx = originScreen.x + labelDist * Math.cos(angleArc.bisectorAngle);
    const ly = originScreen.y - labelDist * Math.sin(angleArc.bisectorAngle);
    return {
      d: `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${rPx} ${rPx} 0 ${largeFlag} ${sweepFlag} ${ex.toFixed(2)} ${ey.toFixed(2)}`,
      lx,
      ly,
    };
  }, [angleArc, originScreen.x, originScreen.y]);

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
    const snapped = {
      x: clamp(Math.round(wx * 4) / 4, -5.5, 5.5),
      y: clamp(Math.round(wy * 4) / 4, -4.0, 4.0),
    };
    if (target === 'u') {
      setU(snapped);
    } else {
      setV(snapped);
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

  const vAngleDeg = useMemo(() => {
    const deg = (Math.atan2(v.y, v.x) * 180) / Math.PI;
    return ((deg % 360) + 360) % 360;
  }, [v.x, v.y]);

  const handleVAngleChange = (deg: number) => {
    const len = Math.max(1.0, norm2(v));
    const rad = (deg * Math.PI) / 180;
    setV({
      x: clamp(len * Math.cos(rad), -5.5, 5.5),
      y: clamp(len * Math.sin(rad), -4.0, 4.0),
    });
    setActivePromptId('');
  };

  const handleULengthChange = (nextLen: number) => {
    const curLen = norm2(u);
    const dir = curLen > 1e-6 ? { x: u.x / curLen, y: u.y / curLen } : { x: 1, y: 0 };
    setU({
      x: clamp(dir.x * nextLen, -5.5, 5.5),
      y: clamp(dir.y * nextLen, -4.0, 4.0),
    });
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setU(prompt.u);
    setV(prompt.v);
    setShowPerp(prompt.showPerp);
    setActivePromptId(prompt.id);
  };

  const regimeMeta = REGIME_LABELS[metrics.regime];

  const intuitionText = useMemo(() => {
    if (metrics.regime === 'degenerate') {
      return 'Move either vector away from the origin to cast a non-zero projection shadow.';
    }
    if (metrics.regime === 'orthogonal') {
      return 'Zero shadow! Because v is perpendicular to u, dropping straight down lands right on the origin, making u · v = 0.';
    }
    if (metrics.regime === 'acute') {
      return 'Angle θ < 90°: v leans forward along u, so its shadow comp_u(v) is positive and u · v > 0.';
    }
    return 'Angle θ > 90°: v leans backward past perpendicular, flipping its shadow onto −u and turning u · v negative.';
  }, [metrics.regime]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Projection overlays and quick snaps">
            <button
              type="button"
              className={`btn btn-sm ${showPerp ? 'is-selected' : ''}`}
              aria-label="Show perpendicular component v perp equals v minus proj_u(v)"
              onClick={() => {
                setShowPerp((prev) => !prev);
                setActivePromptId('');
              }}
            >
              Show <MathTex tex={String.raw`\vec{v}_\perp = \vec{v} - \mathrm{proj}_{\vec{u}}\vec{v}`} />
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setV(makeOrthogonalVector(u, v));
                setActivePromptId('');
              }}
            >
              Snap v ⟂ u (90°)
            </button>
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setU(DEFAULT_U);
                setV(DEFAULT_V);
                setShowPerp(true);
                setActivePromptId('');
              }}
            >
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
            aria-label="Interactive 2D dot product and orthogonal shadow projection plot"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Infinite dashed projection line along u */}
            {projLine && (
              <line
                x1={transform.toScreenX(projLine[0].x)}
                y1={transform.toScreenY(projLine[0].y)}
                x2={transform.toScreenX(projLine[1].x)}
                y2={transform.toScreenY(projLine[1].y)}
                stroke="var(--math-axis)"
                strokeWidth={1.35}
                strokeDasharray="6 5"
                opacity={0.55}
              />
            )}

            {/* Shaded right triangle O -> proj -> v */}
            {metrics.regime !== 'degenerate' && (
              <polygon
                points={`${originScreen.x},${originScreen.y} ${transform.toScreenX(metrics.proj.x)},${transform.toScreenY(metrics.proj.y)} ${transform.toScreenX(v.x)},${transform.toScreenY(v.y)}`}
                fill="var(--math-area)"
                fillOpacity={0.07}
              />
            )}

            {/* Angle arc theta between u and v */}
            {arcSvg && (
              <g>
                <path
                  d={arcSvg.d}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.9}
                />
                {metrics.thetaDeg !== null && (
                  <SvgPill
                    x={arcSvg.lx}
                    y={arcSvg.ly}
                    text={`${formatNum(metrics.thetaDeg, 1)}°`}
                    color="var(--math-tangent)"
                  />
                )}
              </g>
            )}

            {/* Perpendicular drop from v down to proj_u(v) + right-angle square */}
            {metrics.regime !== 'degenerate' && metrics.vPerpNorm > 0.12 && (
              <g>
                <line
                  x1={transform.toScreenX(v.x)}
                  y1={transform.toScreenY(v.y)}
                  x2={transform.toScreenX(metrics.proj.x)}
                  y2={transform.toScreenY(metrics.proj.y)}
                  stroke={showPerp ? 'var(--math-tangent)' : 'var(--text-muted)'}
                  strokeWidth={showPerp ? 2.2 : 1.7}
                  strokeDasharray="5 4"
                  opacity={showPerp ? 0.85 : 0.72}
                />
                {rightAnglePath && (
                  <path
                    d={rightAnglePath}
                    fill="none"
                    stroke="var(--math-area)"
                    strokeWidth={1.7}
                  />
                )}
              </g>
            )}

            {/* Optional v_perp vector drawn at origin as well */}
            {showPerp && metrics.vPerpNorm > 0.15 && (
              <g>
                <VectorArrow
                  from={{ x: 0, y: 0 }}
                  to={metrics.vPerp}
                  transform={transform}
                  color="var(--math-tangent)"
                  strokeWidth={2.2}
                  dashed
                  opacity={0.78}
                  arrowSize={9}
                />
                <SvgPill
                  x={transform.toScreenX(metrics.vPerp.x) + (metrics.vPerp.x >= 0 ? 22 : -22)}
                  y={transform.toScreenY(metrics.vPerp.y) + (metrics.vPerp.y >= 0 ? -16 : 16)}
                  text="v_perp"
                  color="var(--math-tangent)"
                />
              </g>
            )}

            {/* Projection shadow highlight band along u */}
            {norm2(metrics.proj) > 0.1 && (
              <line
                x1={originScreen.x}
                y1={originScreen.y}
                x2={transform.toScreenX(metrics.proj.x)}
                y2={transform.toScreenY(metrics.proj.y)}
                stroke="var(--math-area)"
                strokeWidth={8.5}
                strokeLinecap="round"
                opacity={0.28}
              />
            )}

            {/* Vector u */}
            <VectorArrow
              from={{ x: 0, y: 0 }}
              to={u}
              transform={transform}
              color="var(--math-curve)"
              strokeWidth={2.8}
              arrowSize={10}
            />

            {/* Orthogonal projection vector proj_u(v) */}
            {norm2(metrics.proj) > 0.12 && (
              <g>
                <VectorArrow
                  from={{ x: 0, y: 0 }}
                  to={metrics.proj}
                  transform={transform}
                  color="var(--math-area)"
                  strokeWidth={3.4}
                  opacity={0.92}
                  arrowSize={11}
                />
                <circle
                  cx={transform.toScreenX(metrics.proj.x)}
                  cy={transform.toScreenY(metrics.proj.y)}
                  r={4.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.6}
                />
                <SvgPill
                  x={transform.toScreenX(metrics.proj.x)}
                  y={transform.toScreenY(metrics.proj.y) + 22}
                  text="proj_u(v)"
                  color="var(--math-area)"
                />
              </g>
            )}

            {/* Vector v */}
            <VectorArrow
              from={{ x: 0, y: 0 }}
              to={v}
              transform={transform}
              color="var(--math-secant)"
              strokeWidth={3}
              arrowSize={10}
            />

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

            {/* Top-left sign regime pill */}
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={14}
                y={14}
                width={266}
                height={26}
                rx={13}
                fill="var(--math-callout-bg)"
                stroke={regimeMeta.color}
                strokeWidth={1.2}
              />
              <text
                x={147}
                y={31}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill={regimeMeta.color}
              >
                {`${regimeMeta.label}  |  u·v = ${formatNum(metrics.dot, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              Base <MathTex tex={String.raw`\vec{u}`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              Projected <MathTex tex={String.raw`\vec{v}`} />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              Shadow <MathTex tex={String.raw`\mathrm{proj}_{\vec{u}}\vec{v}`} />
            </span>
          </span>
          {showPerp && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
              <span>
                Orthogonal <MathTex tex={String.raw`\vec{v}_\perp`} />
              </span>
            </span>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>
                Swing <MathTex tex={String.raw`\vec{v}`} /> heading (or drag amber tip)
              </span>
              <span className="mono-val">{formatNum(vAngleDeg, 0)}°</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={360}
              step={1}
              value={vAngleDeg}
              onChange={(e) => handleVAngleChange(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>
                Stretch <MathTex tex={String.raw`|\vec{u}|`} /> (or drag blue tip)
              </span>
              <span className="mono-val">|u| = {formatNum(metrics.uNorm, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.5}
              max={5.5}
              step={0.25}
              value={clamp(metrics.uNorm, 0.5, 5.5)}
              onChange={(e) => handleULengthChange(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Dot Product as Signed Shadow</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Vectors</span>
            <MathTex
              tex={String.raw`\vec{u}=\langle ${formatNum(u.x, 2)}, ${formatNum(u.y, 2)}\rangle,\; \vec{v}=\langle ${formatNum(v.x, 2)}, ${formatNum(v.y, 2)}\rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Dot product</span>
            <MathTex
              tex={String.raw`\vec{u}\cdot\vec{v} = ${formatNum(metrics.dot, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Geometric form</span>
            <MathTex
              tex={String.raw`|\vec{u}||\vec{v}|\cos\theta = ${formatNum(metrics.geometricDot, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Scalar shadow</span>
            <MathTex
              tex={String.raw`\mathrm{comp}_{\vec{u}}(\vec{v}) = \frac{\vec{u}\cdot\vec{v}}{|\vec{u}|} = ${formatNum(metrics.comp, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Vector projection</span>
            <MathTex
              tex={String.raw`\mathrm{proj}_{\vec{u}}\vec{v} = \langle ${formatNum(metrics.proj.x, 2)},\; ${formatNum(metrics.proj.y, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Angle &amp; Regime</span>
            <span className="mono-val">
              {metrics.thetaDeg !== null && metrics.thetaRad !== null
                ? `${formatNum(metrics.thetaDeg, 1)}° (${formatNum(metrics.thetaRad, 2)} rad) · ${regimeMeta.label}`
                : regimeMeta.label}
            </span>
          </div>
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

export default DotProductProjectionViz;
