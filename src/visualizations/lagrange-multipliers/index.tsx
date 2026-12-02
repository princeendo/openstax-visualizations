import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  LAGRANGE_PRESETS,
  LAGRANGE_VIEWPORT,
  buildContourSvgPath,
  computeContourSegments,
  evalObjective,
  evaluateLagrangeAtParam,
  getLagrangePreset,
  projectWorldToConstraintParam,
  sampleConstraintCurve,
  type LagrangePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: LagrangePresetId;
  param: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'tangent-push',
    title: '1. Non-zero tangent push along g means f can still grow',
    description:
      'At θ = 0.28 on x² + y² = 4, the active contour x + 2y = f(P) slices across the circle. Because the amber tangent component of ∇f is non-zero, sliding along the circle still raises f.',
    preset: 'circle-linear',
    param: 0.28,
  },
  {
    id: 'kissing-tangency',
    title: '2. Kissing tangency forces ∇f ∥ ∇g',
    description:
      'Slide P to (2/√5, 4/√5) ≈ (0.89, 1.79). The active level line kisses the circle tangentially, the tangent push drops to 0, and ∇f = λ∇g aligns perfectly!',
    preset: 'circle-linear',
    param: Math.atan2(2, 1),
  },
  {
    id: 'ellipse-four',
    title: '3. Four alternating Lagrange extrema on an ellipse',
    description:
      'For f(x,y) = xy on x²/4 + y²/2 = 1, hyperbola contours kiss the ellipse at four symmetric corners: two maxima (+√2) in quadrants I & III and two minima (−√2) in II & IV.',
    preset: 'ellipse-product',
    param: Math.PI / 4,
  },
];

export function LagrangeMultipliersViz() {
  const uid = useId().replace(/:/g, '');
  const stageClipId = `lm-stage-${uid}`;

  const [presetId, setPresetId] = useState<LagrangePresetId>('circle-linear');
  const [param, setParam] = useState<number>(
    getLagrangePreset('circle-linear').defaultParam,
  );
  const [showDecomposition, setShowDecomposition] = useState<boolean>(true);
  const [dragging, setDragging] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getLagrangePreset(presetId);

  const transform = useMemo(
    () => createPlotTransform(LAGRANGE_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const evaluation = useMemo(
    () => evaluateLagrangeAtParam(presetId, param),
    [presetId, param],
  );

  const backgroundContourPaths = useMemo(() => {
    const fn = (x: number, y: number) => evalObjective(presetId, x, y);
    return presetMeta.contourLevels.map((level) => {
      const segs = computeContourSegments(fn, LAGRANGE_VIEWPORT, level, 52, 38);
      return {
        level,
        d: buildContourSvgPath(segs, transform),
      };
    });
  }, [presetId, presetMeta.contourLevels, transform]);

  const activeContourPath = useMemo(() => {
    const fn = (x: number, y: number) => evalObjective(presetId, x, y);
    const segs = computeContourSegments(
      fn,
      LAGRANGE_VIEWPORT,
      evaluation.fVal,
      62,
      46,
    );
    return buildContourSvgPath(segs, transform);
  }, [presetId, evaluation.fVal, transform]);

  const constraintPath = useMemo(() => {
    const pts = sampleConstraintCurve(presetId, 140);
    return buildPolylinePath(pts, transform);
  }, [presetId, transform]);

  const handleSelectPreset = (nextId: LagrangePresetId) => {
    const nextMeta = getLagrangePreset(nextId);
    setPresetId(nextId);
    setParam(nextMeta.defaultParam);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setParam(prompt.param);
    setActivePromptId(prompt.id);
  };

  const snapToExtremumKind = (kind: 'max' | 'min') => {
    const candidates = presetMeta.extrema.filter((ex) => ex.kind === kind);
    if (candidates.length === 0) return;
    let best = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(evaluation.x - c.x, evaluation.y - c.y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    setParam(best.param);
    setActivePromptId('');
  };

  const updateParamFromClient = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const wx = transform.toWorldX(sx);
    const wy = transform.toWorldY(sy);
    setParam(projectWorldToConstraintParam(presetId, wx, wy));
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setActivePromptId('');
    updateParamFromClient(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateParamFromClient(event.clientX, event.clientY);
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragging) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if capture already released
      }
    }
    setDragging(false);
  };

  // Screen coordinates for P and vectors
  const pScreen = {
    x: transform.toScreenX(evaluation.x),
    y: transform.toScreenY(evaluation.y),
  };

  const fScale = presetMeta.gradFVisScale;
  const gScale = presetMeta.gradGVisScale;

  // Cap visual arrow length at 1.9 world units to avoid flying off canvas
  const gradFLen = Math.hypot(evaluation.gradF.x, evaluation.gradF.y) * fScale;
  const effectiveFScale = gradFLen > 1.9 ? (1.9 / gradFLen) * fScale : fScale;

  const gradFTipWorld = {
    x: evaluation.x + evaluation.gradF.x * effectiveFScale,
    y: evaluation.y + evaluation.gradF.y * effectiveFScale,
  };
  const gradGTipWorld = {
    x: evaluation.x + evaluation.gradG.x * gScale,
    y: evaluation.y + evaluation.gradG.y * gScale,
  };
  const tanCompTipWorld = {
    x: evaluation.x + evaluation.tangentVec.x * effectiveFScale,
    y: evaluation.y + evaluation.tangentVec.y * effectiveFScale,
  };
  const normCompTipWorld = {
    x: evaluation.x + evaluation.normalVec.x * effectiveFScale,
    y: evaluation.y + evaluation.normalVec.y * effectiveFScale,
  };

  const gradFTip = {
    x: transform.toScreenX(gradFTipWorld.x),
    y: transform.toScreenY(gradFTipWorld.y),
  };
  const gradGTip = {
    x: transform.toScreenX(gradGTipWorld.x),
    y: transform.toScreenY(gradGTipWorld.y),
  };
  const tanCompTip = {
    x: transform.toScreenX(tanCompTipWorld.x),
    y: transform.toScreenY(tanCompTipWorld.y),
  };
  const normCompTip = {
    x: transform.toScreenX(normCompTipWorld.x),
    y: transform.toScreenY(normCompTipWorld.y),
  };

  // Tangent line segment at P
  const tanHalf = 1.55;
  const tanLineA = {
    x: transform.toScreenX(evaluation.x - evaluation.unitTangent.x * tanHalf),
    y: transform.toScreenY(evaluation.y - evaluation.unitTangent.y * tanHalf),
  };
  const tanLineB = {
    x: transform.toScreenX(evaluation.x + evaluation.unitTangent.x * tanHalf),
    y: transform.toScreenY(evaluation.y + evaluation.unitTangent.y * tanHalf),
  };

  const arrowGradF = arrowHead2D(pScreen, gradFTip, 10);
  const arrowGradG = arrowHead2D(pScreen, gradGTip, 10);
  const arrowTanComp = arrowHead2D(pScreen, tanCompTip, 8);

  // Label offsets that avoid tip collision even when grad f and grad g are collinear
  const gradFDirLen = Math.max(1, Math.hypot(gradFTip.x - pScreen.x, gradFTip.y - pScreen.y));
  const gradFLabelPos = {
    x: clamp(gradFTip.x + ((gradFTip.x - pScreen.x) / gradFDirLen) * 26, 36, SVG_WIDTH - 38),
    y: clamp(gradFTip.y + ((gradFTip.y - pScreen.y) / gradFDirLen) * 18, 24, SVG_HEIGHT - 20),
  };

  const gradGDirLen = Math.max(1, Math.hypot(gradGTip.x - pScreen.x, gradGTip.y - pScreen.y));
  const gUnitX = (gradGTip.x - pScreen.x) / gradGDirLen;
  const gUnitY = (gradGTip.y - pScreen.y) / gradGDirLen;
  const tipsClose = Math.hypot(gradFTip.x - gradGTip.x, gradFTip.y - gradGTip.y) < 52;
  const gradGLabelPos = tipsClose
    ? {
        x: clamp(pScreen.x + gUnitX * gradGDirLen * 0.55 - gUnitY * 28, 36, SVG_WIDTH - 38),
        y: clamp(pScreen.y + gUnitY * gradGDirLen * 0.55 + gUnitX * 22, 24, SVG_HEIGHT - 20),
      }
    : {
        x: clamp(gradGTip.x + gUnitX * 26, 36, SVG_WIDTH - 38),
        y: clamp(gradGTip.y + gUnitY * 18, 24, SVG_HEIGHT - 20),
      };

  // Place P pill away from tangent & normal vectors
  const pLabelPos = {
    x: clamp(pScreen.x - gUnitX * 28, 42, SVG_WIDTH - 46),
    y: clamp(pScreen.y - gUnitY * 22, 24, SVG_HEIGHT - 22),
  };

  const hasMax = presetMeta.extrema.some((e) => e.kind === 'max');
  const hasMin = presetMeta.extrema.some((e) => e.kind === 'min');

  const tangentMeterRatio = clamp(
    Math.abs(evaluation.tangentComp) / presetMeta.maxTangentForMeter,
    0,
    1,
  );
  const meterBarFill = clamp(1 - tangentMeterRatio, 0, 1);

  const insightMessage = useMemo(() => {
    if (evaluation.isExtremum) {
      const kindWord =
        evaluation.nearestKind === 'max'
          ? 'maximum'
          : evaluation.nearestKind === 'min'
            ? 'minimum'
            : 'extremum';
      return `Tangency achieved! The level contour f(x,y) = ${formatNum(evaluation.fVal)} kisses the constraint tangentially, leaving zero push along the path and aligning grad f = ${formatNum(evaluation.lambdaProj)} grad g at a constrained ${kindWord}.`;
    }
    const dirHint =
      evaluation.tangentComp > 0
        ? 'Sliding counter-clockwise / forward along the tangent arrow increases f.'
        : 'Sliding clockwise / backward against the tangent arrow increases f.';
    return `Here |grad_t f| = ${formatNum(Math.abs(evaluation.tangentComp))} ≠ 0, so the level contour cuts transversely across the constraint. ${dirHint}`;
  }, [evaluation]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Lagrange multiplier presets">
            {LAGRANGE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="preset-pills">
            {hasMax && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => snapToExtremumKind('max')}
              >
                Snap to Max
              </button>
            )}
            {hasMin && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => snapToExtremumKind('min')}
              >
                Snap to Min
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setParam(presetMeta.defaultParam);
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
            style={{ cursor: dragging ? 'grabbing' : 'grab' }}
            aria-label="Lagrange multipliers interactive contour and gradient canvas"
          >
            <defs>
              <clipPath id={stageClipId}>
                <rect x="0" y="0" width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <rect
              x="0"
              y="0"
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            <g clipPath={`url(#${stageClipId})`}>
              <PlotGrid transform={transform} xLabel="x" yLabel="y" />

              {/* Background family of level contours f(x,y) = c */}
              {backgroundContourPaths.map((c) =>
                c.d ? (
                  <path
                    key={`bg-c-${c.level}`}
                    d={c.d}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.15}
                    opacity={0.28}
                  />
                ) : null,
              )}

              {/* Dynamic active contour passing through P */}
              {activeContourPath && (
                <path
                  d={activeContourPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={2.9}
                  opacity={0.95}
                  style={{ filter: 'var(--math-glow)' }}
                />
              )}

              {/* Constraint curve g(x,y) = k */}
              <path
                d={constraintPath}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={3.1}
                strokeLinecap="round"
              />

              {/* Clickable extrema markers on the constraint */}
              {presetMeta.extrema.map((ex, i) => {
                const exSx = transform.toScreenX(ex.x);
                const exSy = transform.toScreenY(ex.y);
                return (
                  <g
                    key={`ex-${i}`}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setParam(ex.param);
                      setActivePromptId('');
                    }}
                  >
                    <circle cx={exSx} cy={exSy} r={12} fill="transparent" />
                    <circle
                      cx={exSx}
                      cy={exSy}
                      r={4.2}
                      fill="var(--bg-surface)"
                      stroke="var(--math-secant)"
                      strokeWidth={1.8}
                      opacity={0.85}
                    />
                  </g>
                );
              })}

              {/* Tangent line to constraint at P */}
              <line
                x1={tanLineA.x}
                y1={tanLineA.y}
                x2={tanLineB.x}
                y2={tanLineB.y}
                stroke="var(--math-axis)"
                strokeWidth={1.35}
                strokeDasharray="4 4"
                opacity={0.8}
              />

              {/* Orthogonal projection triangle for grad f onto tangent & normal */}
              {showDecomposition && (
                <g>
                  <line
                    x1={gradFTip.x}
                    y1={gradFTip.y}
                    x2={tanCompTip.x}
                    y2={tanCompTip.y}
                    stroke="var(--math-axis)"
                    strokeWidth={1.15}
                    strokeDasharray="3 3"
                    opacity={0.75}
                  />
                  <line
                    x1={gradFTip.x}
                    y1={gradFTip.y}
                    x2={normCompTip.x}
                    y2={normCompTip.y}
                    stroke="var(--math-axis)"
                    strokeWidth={1.15}
                    strokeDasharray="3 3"
                    opacity={0.75}
                  />
                  {Math.hypot(tanCompTip.x - pScreen.x, tanCompTip.y - pScreen.y) > 2 && (
                    <g>
                      <line
                        x1={pScreen.x}
                        y1={pScreen.y}
                        x2={tanCompTip.x}
                        y2={tanCompTip.y}
                        stroke="var(--math-handle-q)"
                        strokeWidth={2.4}
                      />
                      {arrowTanComp && (
                        <polygon points={arrowTanComp} fill="var(--math-handle-q)" />
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* Constraint normal grad g(P) */}
              <g>
                <line
                  x1={pScreen.x}
                  y1={pScreen.y}
                  x2={gradGTip.x}
                  y2={gradGTip.y}
                  stroke="var(--math-area)"
                  strokeWidth={2.7}
                  strokeLinecap="round"
                />
                {arrowGradG && <polygon points={arrowGradG} fill="var(--math-area)" />}
              </g>

              {/* Objective gradient grad f(P) */}
              <g>
                <line
                  x1={pScreen.x}
                  y1={pScreen.y}
                  x2={gradFTip.x}
                  y2={gradFTip.y}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.8}
                  strokeLinecap="round"
                />
                {arrowGradF && <polygon points={arrowGradF} fill="var(--math-tangent)" />}
              </g>

              {/* Vector label pills */}
              <g pointerEvents="none">
                <rect
                  x={gradGLabelPos.x - 28}
                  y={gradGLabelPos.y - 11}
                  width="56"
                  height="20"
                  rx="5"
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-area)"
                  strokeWidth={1}
                />
                <text
                  x={gradGLabelPos.x}
                  y={gradGLabelPos.y + 3}
                  textAnchor="middle"
                  fill="var(--math-area)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  grad g
                </text>

                <rect
                  x={gradFLabelPos.x - 28}
                  y={gradFLabelPos.y - 11}
                  width="56"
                  height="20"
                  rx="5"
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1}
                />
                <text
                  x={gradFLabelPos.x}
                  y={gradFLabelPos.y + 3}
                  textAnchor="middle"
                  fill="var(--math-tangent)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  grad f
                </text>
              </g>

              {/* Draggable handle P on constraint */}
              <g>
                {evaluation.isExtremum && (
                  <circle
                    cx={pScreen.x}
                    cy={pScreen.y}
                    r={14}
                    fill="var(--math-area)"
                    fillOpacity={0.22}
                    stroke="var(--math-area)"
                    strokeWidth={2}
                  />
                )}
                <circle
                  cx={pScreen.x}
                  cy={pScreen.y}
                  r={8}
                  fill={evaluation.isExtremum ? 'var(--math-area)' : 'var(--math-handle-p)'}
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.4}
                />
                <text
                  x={pScreen.x}
                  y={pScreen.y + 3.5}
                  textAnchor="middle"
                  fill="var(--math-handle-label)"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  pointerEvents="none"
                >
                  P
                </text>

                {/* Coordinate badge near P */}
                <g pointerEvents="none">
                  <rect
                    x={pLabelPos.x - 42}
                    y={pLabelPos.y - 10}
                    width="84"
                    height="20"
                    rx="5"
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={pLabelPos.x}
                    y={pLabelPos.y + 4}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {`(${formatNum(evaluation.x)}, ${formatNum(evaluation.y)})`}
                  </text>
                </g>
              </g>

              {/* Top-left live active contour pill */}
              <g transform="translate(14, 14)" pointerEvents="none">
                <rect
                  x="0"
                  y="0"
                  width="196"
                  height="32"
                  rx="8"
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-curve)"
                  strokeWidth={1.3}
                />
                <text
                  x="98"
                  y="20"
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {`Active f(P) = ${formatNum(evaluation.fVal)}`}
                </text>
              </g>

              {/* Bottom-right Collinearity / Tangency Meter HUD */}
              <g transform="translate(514, 418)" pointerEvents="none">
                <rect
                  x="0"
                  y="0"
                  width="272"
                  height="118"
                  rx="10"
                  fill="var(--math-callout-bg)"
                  stroke={
                    evaluation.isExtremum
                      ? 'var(--math-area)'
                      : 'var(--math-callout-border)'
                  }
                  strokeWidth={evaluation.isExtremum ? 2 : 1.2}
                />
                <text
                  x="14"
                  y="22"
                  fill="var(--text-primary)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-sans)"
                >
                  Collinearity / Tangency Meter
                </text>

                <text
                  x="14"
                  y="42"
                  fill="var(--text-secondary)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {`|proj_tan grad f| = ${formatNum(Math.abs(evaluation.tangentComp))}`}
                </text>

                {/* Alignment meter bar */}
                <rect
                  x="14"
                  y="51"
                  width="244"
                  height="10"
                  rx="5"
                  fill="var(--bg-subtle)"
                  stroke="var(--border-color)"
                  strokeWidth={1}
                />
                <rect
                  x="14"
                  y="51"
                  width={Math.max(8, 244 * meterBarFill)}
                  height="10"
                  rx="5"
                  fill={evaluation.isExtremum ? 'var(--math-area)' : 'var(--math-secant)'}
                />

                {/* Status banner */}
                <rect
                  x="12"
                  y="72"
                  width="248"
                  height="34"
                  rx="7"
                  fill="var(--bg-subtle)"
                  stroke={
                    evaluation.isExtremum ? 'var(--math-area)' : 'var(--border-strong)'
                  }
                  strokeWidth={1.2}
                />
                <text
                  x="136"
                  y="93"
                  textAnchor="middle"
                  fill={
                    evaluation.isExtremum ? 'var(--math-area)' : 'var(--text-secondary)'
                  }
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {evaluation.isExtremum
                    ? 'Extrema Found! grad f = lambda grad g'
                    : 'Drag P along g until tangent push = 0'}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Active contour <MathTex tex="f(x,y) = f(P)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Constraint <MathTex tex={presetMeta.constraintTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <MathTex tex="\nabla f(P)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex="\nabla g(P)" />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <span className="control-label-row">
              <span>{presetMeta.paramLabel}</span>
              <span className="mono-val">{formatNum(param)}</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.paramMin}
              max={presetMeta.paramMax}
              step={presetMeta.paramStep}
              value={param}
              onChange={(e) => {
                setParam(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <span className="control-label-row">
              <span>Tangent push component</span>
              <span className="mono-val">{formatNum(evaluation.tangentComp)}</span>
            </span>
            <button
              type="button"
              className={`btn btn-sm ${showDecomposition ? 'is-selected' : ''}`}
              onClick={() => setShowDecomposition((prev) => !prev)}
            >
              {showDecomposition ? 'Hide Orthogonal Projection' : 'Show Orthogonal Projection'}
            </button>
          </div>

          <div className="control-field">
            <span className="control-label-row">
              <span>
                Multiplier <MathTex tex="\lambda_{\text{proj}}" />
              </span>
              <span className="mono-val">{formatNum(evaluation.lambdaProj)}</span>
            </span>
            <span className="mono-val">
              Alignment: {Math.round(evaluation.collinearity * 100)}%
            </span>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Lagrange Multipliers &amp; Tangency</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Objective</span>
            <MathTex tex={presetMeta.objectiveTex} />
          </div>
          <div className="readout-row">
            <span>Constraint</span>
            <MathTex tex={presetMeta.constraintTex} />
          </div>
          <div className="readout-row">
            <span>Point P</span>
            <span className="mono-val">
              ({formatNum(evaluation.x)}, {formatNum(evaluation.y)})
            </span>
          </div>
          <div className="readout-row">
            <MathTex tex="f(P)" />
            <span className="mono-val">{formatNum(evaluation.fVal)}</span>
          </div>
          <div className="readout-row">
            <MathTex tex="\nabla f(P)" />
            <span className="mono-val">
              ({formatNum(evaluation.gradF.x)}, {formatNum(evaluation.gradF.y)})
            </span>
          </div>
          <div className="readout-row">
            <MathTex tex="\nabla g(P)" />
            <span className="mono-val">
              ({formatNum(evaluation.gradG.x)}, {formatNum(evaluation.gradG.y)})
            </span>
          </div>
          <div className="readout-row">
            <MathTex tex="|\nabla f \cdot \hat{t}|" />
            <span className="mono-val">
              {formatNum(Math.abs(evaluation.tangentComp))}
            </span>
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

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
      </aside>
    </div>
  );
}

export default LagrangeMultipliersViz;
