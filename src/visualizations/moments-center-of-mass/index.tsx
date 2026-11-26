import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  MOMENT_PRESETS,
  computeMomentSummary,
  getMomentPreset,
  sampleMomentLamina,
  type MomentPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: MomentPresetId;
  fulcrumX: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'triangle-one-third',
    title: '1. Triangle balances 1/3 from its heavy wall',
    description:
      'Starting at midpoint x_f = 2.00 tips left—even though half the width is on each side! Slide the fulcrum to x_bar = 1.33 (one-third from the tall left wall) to balance.',
    preset: 'right-triangle',
    fulcrumX: 2.0,
  },
  {
    id: 'skew-lobe-tail',
    title: '2. Skewed lobe pulls center of mass past geometric midpoint',
    description:
      'On x²(2.5 − x) over [0, 2.5], the geometric midpoint is 1.25, but the tall right bulge pulls x_bar = 1.50! Drag the fulcrum right until the beam snaps level.',
    preset: 'skew-lobe',
    fulcrumX: 1.25,
  },
  {
    id: 'semicircle-vertical',
    title: '3. Semicircle vertical balance',
    description:
      'Left-right symmetry locks x_bar = 0, yet y_bar = 8/(3π) ≈ 0.85 sits well below half-height 1.0 because more area is concentrated along the wide bottom base.',
    preset: 'semicircle',
    fulcrumX: 0,
  },
];

export function MomentsCenterOfMassViz() {
  const [preset, setPreset] = useState<MomentPresetId>('right-triangle');
  const [fulcrumX, setFulcrumX] = useState<number>(2.0);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('triangle-one-third');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getMomentPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(presetMeta.viewport, SVG_WIDTH, SVG_HEIGHT),
    [presetMeta.viewport],
  );

  const laminaPoints = useMemo(() => sampleMomentLamina(preset, 180), [preset]);
  const summary = useMemo(
    () => computeMomentSummary(preset, fulcrumX),
    [preset, fulcrumX],
  );

  const laminaPolygonPoints = useMemo(() => {
    const pts: string[] = [];
    const yZero = transform.toScreenY(0);
    pts.push(`${transform.toScreenX(presetMeta.a).toFixed(2)},${yZero.toFixed(2)}`);
    for (const pt of laminaPoints) {
      pts.push(
        `${transform.toScreenX(pt.x).toFixed(2)},${transform.toScreenY(pt.y).toFixed(2)}`,
      );
    }
    pts.push(`${transform.toScreenX(presetMeta.b).toFixed(2)},${yZero.toFixed(2)}`);
    return pts.join(' ');
  }, [laminaPoints, presetMeta.a, presetMeta.b, transform]);

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handleFulcrumPointerDown = (event: React.PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = clamp(toWorldX(event.clientX), presetMeta.a, presetMeta.b);
    setActivePromptId('');
    // Subtle magnetic snap when within balance tolerance
    if (Math.abs(wx - summary.xBar) < 0.03) {
      setFulcrumX(summary.xBar);
    } else {
      setFulcrumX(wx);
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(false);
  };

  const selectPreset = (nextId: MomentPresetId) => {
    const meta = getMomentPreset(nextId);
    setPreset(nextId);
    setFulcrumX(meta.defaultFulcrum);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setFulcrumX(prompt.fulcrumX);
    setActivePromptId(prompt.id);
  };

  const yZero = transform.toScreenY(0);
  const aSx = transform.toScreenX(presetMeta.a);
  const bSx = transform.toScreenX(presetMeta.b);
  const fulcrumSx = transform.toScreenX(summary.fulcrumX);
  const comSx = transform.toScreenX(summary.xBar);
  const comSy = transform.toScreenY(summary.yBar);
  const midSx = transform.toScreenX(presetMeta.geometricMidpoint);

  const plankLeft = aSx - 18;
  const plankRight = bSx + 18;
  const pivotY = yZero + 6;
  const fulcrumBaseY = Math.min(SVG_HEIGHT - 36, yZero + 70);

  const statusText = summary.isBalanced
    ? `Balanced! x_f = ${formatNum(summary.xBar, 2)}`
    : summary.torque > 0
      ? `Tilts Right (torque = +${formatNum(summary.torque, 2)})`
      : `Tilts Left (torque = ${formatNum(summary.torque, 2)})`;

  const intuitionMessage = useMemo(() => {
    if (summary.isBalanced) {
      return `Balanced! At x_f = ${formatNum(summary.xBar, 3)}, left torque and right torque cancel exactly—even though left area (${formatNum(summary.leftMass, 2)}) and right area (${formatNum(summary.rightMass, 2)}) need not be equal!`;
    }
    const direction = summary.torque > 0 ? 'right' : 'left';
    return `Gravity pulls through the center of mass (x_bar = ${formatNum(summary.xBar, 2)}), creating a net ${direction}ward torque τ = M(x_bar − x_f) = ${formatNum(summary.torque, 2)}. Slide the fulcrum toward x_bar!`;
  }, [summary]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose a lamina shape">
            {MOMENT_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${preset === item.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${summary.isBalanced ? 'btn-primary' : ''}`}
            onClick={() => {
              setFulcrumX(summary.xBar);
              setActivePromptId('');
            }}
            aria-label="Snap fulcrum to center of mass x-bar"
          >
            Snap Fulcrum to <MathTex tex={String.raw`\bar{x}`} />
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive center of mass and balance fulcrum explorer"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Geometric midpoint reference tick on x-axis */}
            <g opacity={0.75}>
              <line
                x1={midSx}
                y1={yZero - 6}
                x2={midSx}
                y2={yZero + 6}
                stroke="var(--text-muted)"
                strokeWidth={1.6}
              />
              <text
                x={midSx}
                y={yZero - 11}
                textAnchor="middle"
                fontSize="10"
                fill="var(--text-muted)"
                fontFamily="var(--font-mono)"
              >
                mid={formatNum(presetMeta.geometricMidpoint, 2)}
              </text>
            </g>

            {/* Rotating plank + lamina + centroid crosshair */}
            <g transform={`rotate(${summary.tiltDegrees.toFixed(3)}, ${fulcrumSx.toFixed(2)}, ${pivotY.toFixed(2)})`}>
              {/* Lamina body */}
              <polygon
                points={laminaPolygonPoints}
                fill={summary.isBalanced ? 'var(--math-area)' : 'var(--math-curve)'}
                fillOpacity={summary.isBalanced ? 0.28 : 0.2}
                stroke={summary.isBalanced ? 'var(--math-area)' : 'var(--math-curve)'}
                strokeWidth="var(--math-curve-width)"
                strokeLinejoin="round"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Balance plank resting beneath lamina */}
              <rect
                x={plankLeft}
                y={yZero}
                width={plankRight - plankLeft}
                height={7}
                rx={3}
                fill="var(--math-axis)"
              />

              {/* Centroid vertical plumb line & gravity arrow */}
              <line
                x1={comSx}
                y1={comSy}
                x2={comSx}
                y2={yZero + 38}
                stroke="var(--math-tangent)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              <polygon
                points={`${comSx},${yZero + 44} ${comSx - 5},${yZero + 34} ${comSx + 5},${yZero + 34}`}
                fill="var(--math-tangent)"
              />

              {/* Centroid crosshair (xBar, yBar) */}
              <g>
                <line
                  x1={comSx - 10}
                  y1={comSy}
                  x2={comSx + 10}
                  y2={comSy}
                  stroke="var(--math-tangent)"
                  strokeWidth={2}
                />
                <line
                  x1={comSx}
                  y1={comSy - 10}
                  x2={comSx}
                  y2={comSy + 10}
                  stroke="var(--math-tangent)"
                  strokeWidth={2}
                />
                <circle
                  cx={comSx}
                  cy={comSy}
                  r={5.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <rect
                  x={clamp(comSx + 12, 12, SVG_WIDTH - 160)}
                  y={clamp(comSy - 14, 14, SVG_HEIGHT - 60)}
                  width={148}
                  height={24}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={clamp(comSx + 86, 86, SVG_WIDTH - 86)}
                  y={clamp(comSy + 2, 30, SVG_HEIGHT - 44)}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--math-tangent)"
                  fontFamily="var(--font-mono)"
                >
                  COM ({formatNum(summary.xBar, 2)}, {formatNum(summary.yBar, 2)})
                </text>
              </g>
            </g>

            {/* Lever arm indicator when unbalanced */}
            {!summary.isBalanced && Math.abs(comSx - fulcrumSx) > 10 && (
              <g pointerEvents="none">
                <line
                  x1={fulcrumSx}
                  y1={pivotY + 24}
                  x2={comSx}
                  y2={pivotY + 24}
                  stroke="var(--math-secant)"
                  strokeWidth={2}
                />
                <rect
                  x={clamp((fulcrumSx + comSx) / 2 - 54, 12, SVG_WIDTH - 120)}
                  y={pivotY + 28}
                  width={108}
                  height={20}
                  rx={4}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={clamp((fulcrumSx + comSx) / 2, 66, SVG_WIDTH - 66)}
                  y={pivotY + 42}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="var(--math-secant)"
                  fontFamily="var(--font-mono)"
                >
                  arm = {formatNum(Math.abs(summary.xBar - summary.fulcrumX), 2)}
                </text>
              </g>
            )}

            {/* Ground support track */}
            <line
              x1={plankLeft - 10}
              y1={fulcrumBaseY}
              x2={plankRight + 10}
              y2={fulcrumBaseY}
              stroke="var(--math-grid-major)"
              strokeWidth={2}
            />

            {/* Draggable triangular fulcrum */}
            <g
              onPointerDown={handleFulcrumPointerDown}
              style={{ cursor: 'ew-resize' }}
            >
              <rect
                x={fulcrumSx - 30}
                y={pivotY - 6}
                width={60}
                height={fulcrumBaseY - pivotY + 34}
                fill="transparent"
              />
              <polygon
                points={`${fulcrumSx},${pivotY} ${fulcrumSx - 22},${fulcrumBaseY} ${fulcrumSx + 22},${fulcrumBaseY}`}
                fill={summary.isBalanced ? 'var(--math-area)' : 'var(--math-handle-q)'}
                fillOpacity={0.85}
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <circle
                cx={fulcrumSx}
                cy={pivotY}
                r={5.5}
                fill={summary.isBalanced ? 'var(--math-area)' : 'var(--math-handle-q)'}
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
              <rect
                x={fulcrumSx - 48}
                y={fulcrumBaseY + 6}
                width={96}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke={summary.isBalanced ? 'var(--math-area)' : 'var(--math-callout-border)'}
                strokeWidth={1.2}
              />
              <text
                x={fulcrumSx}
                y={fulcrumBaseY + 21}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={summary.isBalanced ? 'var(--math-area)' : 'var(--math-handle-q)'}
                fontFamily="var(--font-mono)"
              >
                x_f = {formatNum(summary.fulcrumX, 2)}
              </text>
            </g>

            {/* Balance status callout badge (top right) */}
            <g pointerEvents="none">
              <rect
                x={SVG_WIDTH - 266}
                y={16}
                width={250}
                height={32}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke={summary.isBalanced ? 'var(--math-area)' : 'var(--math-callout-border)'}
                strokeWidth={summary.isBalanced ? 1.8 : 1.2}
              />
              <text
                x={SVG_WIDTH - 141}
                y={36}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill={summary.isBalanced ? 'var(--math-area)' : 'var(--math-secant)'}
                fontFamily="var(--font-mono)"
              >
                {statusText}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                height: 10,
                background: summary.isBalanced ? 'var(--math-area)' : 'var(--math-curve)',
                opacity: 0.45,
              }}
            />
            <MathTex tex={presetMeta.formulaTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Centroid <MathTex tex={String.raw`(\bar{x}, \bar{y})`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-q)' }} />
            Fulcrum <MathTex tex={String.raw`x_f`} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field" style={{ gridColumn: 'span 2' }}>
            <div className="control-label-row">
              <span>Fulcrum position x_f</span>
              <span className="mono-val">
                {formatNum(summary.fulcrumX, 3)} (COM at {formatNum(summary.xBar, 3)})
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.a}
              max={presetMeta.b}
              step={0.01}
              value={summary.fulcrumX}
              onChange={(e) => {
                setFulcrumX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Left vs Right mass</span>
              <span className="mono-val">
                {formatNum(summary.leftMass, 2)} | {formatNum(summary.rightMass, 2)}
              </span>
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Equal torque, not equal area!
            </span>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Center of Mass &amp; Balance Fulcrum</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Total mass (ρ = 1)</span>
            <MathTex
              tex={String.raw`M = \int_a^b f(x)\,dx = ${formatNum(summary.mass, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Horizontal balance</span>
            <MathTex
              tex={String.raw`\bar{x} = \frac{M_y}{M} = ${formatNum(summary.xBar, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Vertical centroid</span>
            <MathTex
              tex={String.raw`\bar{y} = \frac{M_x}{M} = ${formatNum(summary.yBar, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Net torque around x_f</span>
            <MathTex
              tex={String.raw`\tau = M(\bar{x} - x_f) = ${formatNum(summary.torque, 3)}`}
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionMessage}</div>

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

export default MomentsCenterOfMassViz;
