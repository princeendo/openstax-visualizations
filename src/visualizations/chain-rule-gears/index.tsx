import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import {
  buildPolylinePath,
  buildTicks,
  chooseGridStep,
  clamp,
  createPlotTransform,
  formatNum,
  formatTick,
} from '../shared/plot';
import {
  CHAIN_PRESETS,
  evaluateChain,
  getChainPreset,
  lineToDomain,
  mapToLine,
  sampleComposedCurve,
  type ChainPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 540;

const LINE_LEFT = 62;
const LINE_RIGHT = 528;
const Y_X_LINE = 104;
const Y_U_LINE = 270;
const Y_Y_LINE = 436;

const INSET_X = 562;
const INSET_Y = 52;
const INSET_W = 216;
const INSET_H = 196;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ChainPresetId;
  x: number;
  dx: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'zero-stall',
    title: "1. Zero inner derivative stalls the chain (g'(0) = 0)",
    description:
      "At x = 0 on sin(x²), g'(0) = 0 crushes Δx into nearly zero Δu, so the outer function barely sees any input change.",
    preset: 'sin-square',
    x: 0,
    dx: 0.14,
  },
  {
    id: 'neg-times-neg',
    title: '2. Negative × Negative = Positive overall slope',
    description:
      "At x = −1.65 on sin(x²), g'(x) < 0 flips the first ribbon backward and f'(u) < 0 flips the second ribbon again—restoring forward motion!",
    preset: 'sin-square',
    x: -1.65,
    dx: 0.14,
  },
  {
    id: 'shrink-dx',
    title: "3. Shrink Δx to match exact f'(g(x))g'(x)",
    description:
      'Compare Δy/Δx at dx = 0.03 vs larger dx on (2x − 1)³/4. As Δx shrinks, the finite stretch ratio converges onto the exact derivative product.',
    preset: 'double-linear-pow',
    x: 1.0,
    dx: 0.03,
  },
];

function buildRibbonPath(
  x1: number,
  x2: number,
  yTop: number,
  u1: number,
  u2: number,
  yBot: number,
): string {
  const midY = (yTop + yBot) / 2;
  return [
    `M ${x1.toFixed(2)} ${yTop.toFixed(2)}`,
    `C ${x1.toFixed(2)} ${midY.toFixed(2)}, ${u1.toFixed(2)} ${midY.toFixed(2)}, ${u1.toFixed(2)} ${yBot.toFixed(2)}`,
    `L ${u2.toFixed(2)} ${yBot.toFixed(2)}`,
    `C ${u2.toFixed(2)} ${midY.toFixed(2)}, ${x2.toFixed(2)} ${midY.toFixed(2)}, ${x2.toFixed(2)} ${yTop.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function buildEdgeCurve(
  xStart: number,
  yStart: number,
  xEnd: number,
  yEnd: number,
): string {
  const midY = (yStart + yEnd) / 2;
  return `M ${xStart.toFixed(2)} ${yStart.toFixed(2)} C ${xStart.toFixed(2)} ${midY.toFixed(
    2,
  )}, ${xEnd.toFixed(2)} ${midY.toFixed(2)}, ${xEnd.toFixed(2)} ${yEnd.toFixed(2)}`;
}

export function ChainRuleGearsViz() {
  const [presetId, setPresetId] = useState<ChainPresetId>('sin-square');
  const [x, setX] = useState<number>(0.95);
  const [dx, setDx] = useState<number>(0.22);
  const [dragging, setDragging] = useState<'x' | 'dx' | 'inset' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const idPrefix = useId().replace(/:/g, '');

  const preset = getChainPreset(presetId);
  const clampedX = clamp(x, preset.xDragMin, preset.xDragMax);
  const evalData = useMemo(
    () => evaluateChain(presetId, clampedX, dx),
    [presetId, clampedX, dx],
  );

  // Number-line pixel mappings
  const x1Sx = mapToLine(evalData.x, preset.xDomain, LINE_LEFT, LINE_RIGHT);
  const x2Sx = mapToLine(evalData.x2, preset.xDomain, LINE_LEFT, LINE_RIGHT);
  const u1Sx = mapToLine(evalData.u1, preset.uDomain, LINE_LEFT, LINE_RIGHT);
  const u2Sx = mapToLine(evalData.u2, preset.uDomain, LINE_LEFT, LINE_RIGHT);
  const y1Sx = mapToLine(evalData.y1, preset.yDomain, LINE_LEFT, LINE_RIGHT);
  const y2Sx = mapToLine(evalData.y2, preset.yDomain, LINE_LEFT, LINE_RIGHT);

  // Ticks for each number line
  const xTicks = useMemo(() => {
    const step = chooseGridStep(preset.xDomain[1] - preset.xDomain[0]);
    return { step, ticks: buildTicks(preset.xDomain[0], preset.xDomain[1], step) };
  }, [preset.xDomain]);

  const uTicks = useMemo(() => {
    const step = chooseGridStep(preset.uDomain[1] - preset.uDomain[0]);
    return { step, ticks: buildTicks(preset.uDomain[0], preset.uDomain[1], step) };
  }, [preset.uDomain]);

  const yTicks = useMemo(() => {
    const step = chooseGridStep(preset.yDomain[1] - preset.yDomain[0]);
    return { step, ticks: buildTicks(preset.yDomain[0], preset.yDomain[1], step) };
  }, [preset.yDomain]);

  // 2D inset transform & curve
  const insetTransform = useMemo(() => {
    const padY = (preset.yDomain[1] - preset.yDomain[0]) * 0.08;
    return createPlotTransform(
      {
        xMin: preset.xDomain[0],
        xMax: preset.xDomain[1],
        yMin: preset.yDomain[0] - padY,
        yMax: preset.yDomain[1] + padY,
      },
      INSET_W,
      INSET_H,
    );
  }, [preset]);

  const insetCurvePath = useMemo(() => {
    const pts = sampleComposedCurve(presetId, preset.xDomain[0], preset.xDomain[1], 140);
    return buildPolylinePath(pts, insetTransform);
  }, [presetId, preset.xDomain, insetTransform]);

  const clientToSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: LINE_LEFT, sy: Y_X_LINE };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const handlePointerDown =
    (target: 'x' | 'dx' | 'inset') => (event: React.PointerEvent<SVGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(target);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx } = clientToSvgPoint(event.clientX, event.clientY);
    if (dragging === 'x') {
      const nextX = lineToDomain(sx, preset.xDomain, LINE_LEFT, LINE_RIGHT);
      setX(clamp(nextX, preset.xDragMin, preset.xDragMax));
    } else if (dragging === 'dx') {
      const nextX2 = lineToDomain(sx, preset.xDomain, LINE_LEFT, LINE_RIGHT);
      setDx(clamp(nextX2 - clampedX, 0.03, 0.4));
    } else if (dragging === 'inset') {
      const insetLocalX = clamp(sx - INSET_X, 0, INSET_W);
      const nextX = insetTransform.toWorldX(insetLocalX);
      setX(clamp(nextX, preset.xDragMin, preset.xDragMax));
    }
  };

  const handleSvgPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragging && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(null);
  };

  const selectPreset = (nextId: ChainPresetId) => {
    const nextPreset = getChainPreset(nextId);
    setPresetId(nextId);
    setX(clamp(x, nextPreset.xDragMin, nextPreset.xDragMax));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setX(prompt.x);
    setDx(prompt.dx);
    setActivePromptId(prompt.id);
  };

  const innerFlipped = evalData.innerDeriv < -1e-6;
  const outerFlipped = evalData.outerDeriv < -1e-6;
  const innerZero = Math.abs(evalData.innerDeriv) < 1e-3;
  const outerZero = Math.abs(evalData.outerDeriv) < 1e-3;

  // Tangent segment inside 2D inset
  const tanHalfDx = (preset.xDomain[1] - preset.xDomain[0]) * 0.16;
  const tx1 = evalData.x - tanHalfDx;
  const ty1 = evalData.y1 - evalData.totalDeriv * tanHalfDx;
  const tx2 = evalData.x + tanHalfDx;
  const ty2 = evalData.y1 + evalData.totalDeriv * tanHalfDx;

  const intuitionNote = innerZero
    ? `Inner stall! g'(${formatNum(evalData.x, 2)}) ≈ 0 collapses Δu toward zero, so the entire chain stops regardless of f'(u).`
    : innerFlipped && outerFlipped
      ? `Double flip! g'(x) < 0 reverses the x → u step, and f'(u) < 0 reverses u → y again. Two reversals cancel out, giving positive slope ${formatNum(
          evalData.totalDeriv,
          2,
        )}.`
      : innerFlipped || outerFlipped
        ? `One stage reverses direction (${innerFlipped ? "g'(x) < 0" : "f'(u) < 0"}), flipping the arrow leftward so the overall slope ${formatNum(
            evalData.totalDeriv,
            2,
          )} is negative.`
        : `Step Δx stretches by g'(x) = ${formatNum(
            evalData.innerDeriv,
            2,
          )} into Δu, then stretches again by f'(u) = ${formatNum(
            evalData.outerDeriv,
            2,
          )} for a combined multiplier of ${formatNum(evalData.totalDeriv, 2)}.`;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Composite function presets">
            {CHAIN_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${presetId === p.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setDx(0.03);
              setActivePromptId('');
            }}
          >
            Snap Δx → 0.03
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
            role="img"
            aria-label="Three parallel number lines showing the chain rule stretch multipliers from x to u to y"
          >
            <defs>
              <clipPath id={`inset-clip-${idPrefix}`}>
                <rect x={0} y={0} width={INSET_W} height={INSET_H} />
              </clipPath>
              <marker
                id={`step-arrow-pos-${idPrefix}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--math-area)" />
              </marker>
              <marker
                id={`step-arrow-neg-${idPrefix}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--math-tangent)" />
              </marker>
            </defs>

            {/* Stage Headers */}
            <text
              x={22}
              y={30}
              fill="var(--text-muted)"
              fontSize="11"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              THREE-STAGE STRETCH PIPELINE (DRAG x OR x + Δx)
            </text>

            {/* Ribbon 1: x -> u */}
            <path
              d={buildRibbonPath(x1Sx, x2Sx, Y_X_LINE, u1Sx, u2Sx, Y_U_LINE)}
              fill={innerFlipped ? 'var(--math-tangent)' : 'var(--math-delta-fill)'}
              fillOpacity={innerFlipped ? 0.14 : 1}
            />
            <path
              d={buildEdgeCurve(x1Sx, Y_X_LINE, u1Sx, Y_U_LINE)}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2}
            />
            <path
              d={buildEdgeCurve(x2Sx, Y_X_LINE, u2Sx, Y_U_LINE)}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />

            {/* Ribbon 2: u -> y */}
            <path
              d={buildRibbonPath(u1Sx, u2Sx, Y_U_LINE, y1Sx, y2Sx, Y_Y_LINE)}
              fill={outerFlipped ? 'var(--math-tangent)' : 'var(--math-delta-fill)'}
              fillOpacity={outerFlipped ? 0.14 : 1}
            />
            <path
              d={buildEdgeCurve(u1Sx, Y_U_LINE, y1Sx, Y_Y_LINE)}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth={2}
            />
            <path
              d={buildEdgeCurve(u2Sx, Y_U_LINE, y2Sx, Y_Y_LINE)}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />

            {/* Stretch Pill 1 between x and u */}
            <g transform={`translate(295, ${(Y_X_LINE + Y_U_LINE) / 2 - 14})`}>
              <rect
                x={-112}
                y={0}
                width={224}
                height={28}
                rx={14}
                fill="var(--math-callout-bg)"
                stroke={innerFlipped ? 'var(--math-tangent)' : 'var(--math-callout-border)'}
                strokeWidth={1.3}
              />
              <text
                x={0}
                y={18}
                textAnchor="middle"
                fill={innerFlipped ? 'var(--math-tangent)' : 'var(--text-primary)'}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`g'(x) = ${formatNum(evalData.innerDeriv, 2)}${
                  innerFlipped ? '  FLIP (−)' : innerZero ? '  STALL (0)' : '  (+)'
                }`}
              </text>
            </g>

            {/* Stretch Pill 2 between u and y */}
            <g transform={`translate(295, ${(Y_U_LINE + Y_Y_LINE) / 2 - 14})`}>
              <rect
                x={-112}
                y={0}
                width={224}
                height={28}
                rx={14}
                fill="var(--math-callout-bg)"
                stroke={outerFlipped ? 'var(--math-tangent)' : 'var(--math-callout-border)'}
                strokeWidth={1.3}
              />
              <text
                x={0}
                y={18}
                textAnchor="middle"
                fill={outerFlipped ? 'var(--math-tangent)' : 'var(--text-primary)'}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`f'(u) = ${formatNum(evalData.outerDeriv, 2)}${
                  outerFlipped ? '  FLIP (−)' : outerZero ? '  STALL (0)' : '  (+)'
                }`}
              </text>
            </g>

            {/* NUMBER LINE 1: Input x */}
            <g>
              <text
                x={22}
                y={Y_X_LINE - 22}
                fill="var(--math-curve)"
                fontSize="13"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                Input x
              </text>
              <text
                x={LINE_RIGHT}
                y={Y_X_LINE - 22}
                textAnchor="end"
                fill="var(--text-secondary)"
                fontSize="11.5"
                fontFamily="var(--font-mono)"
              >
                Δx = {formatNum(evalData.dx, 3)} →
              </text>
              <line
                x1={LINE_LEFT}
                y1={Y_X_LINE}
                x2={LINE_RIGHT}
                y2={Y_X_LINE}
                stroke="var(--math-axis)"
                strokeWidth={2}
              />
              {xTicks.ticks.map((t) => {
                const tx = mapToLine(t, preset.xDomain, LINE_LEFT, LINE_RIGHT);
                return (
                  <g key={`xt-${t.toFixed(4)}`}>
                    <line
                      x1={tx}
                      y1={Y_X_LINE - 5}
                      x2={tx}
                      y2={Y_X_LINE + 5}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                    />
                    <text
                      x={tx}
                      y={Y_X_LINE + 19}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                    >
                      {formatTick(t, xTicks.step)}
                    </text>
                  </g>
                );
              })}

              {/* Highlighted [x, x + dx] bar */}
              <line
                x1={x1Sx}
                y1={Y_X_LINE}
                x2={x2Sx}
                y2={Y_X_LINE}
                stroke="var(--math-area)"
                strokeWidth={5}
                strokeLinecap="round"
                markerEnd={
                  Math.abs(x2Sx - x1Sx) > 10 ? `url(#step-arrow-pos-${idPrefix})` : undefined
                }
              />

              {/* Draggable x + dx handle */}
              <g
                onPointerDown={handlePointerDown('dx')}
                style={{ cursor: dragging === 'dx' ? 'grabbing' : 'ew-resize' }}
                role="slider"
                aria-label="Drag step width delta x"
                aria-valuenow={Number(evalData.dx.toFixed(3))}
              >
                <circle cx={x2Sx} cy={Y_X_LINE} r={16} fill="transparent" />
                <circle
                  cx={x2Sx}
                  cy={Y_X_LINE}
                  r={6.5}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
                <text
                  x={x2Sx + 4}
                  y={Y_X_LINE - 12}
                  textAnchor="start"
                  fill="var(--math-secant)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  x+Δx
                </text>
              </g>

              {/* Draggable x probe handle */}
              <g
                onPointerDown={handlePointerDown('x')}
                style={{ cursor: dragging === 'x' ? 'grabbing' : 'ew-resize' }}
                role="slider"
                aria-label="Drag probe input x"
                aria-valuenow={Number(evalData.x.toFixed(2))}
              >
                <circle cx={x1Sx} cy={Y_X_LINE} r={20} fill="transparent" />
                <circle
                  cx={x1Sx}
                  cy={Y_X_LINE}
                  r={8.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2.5}
                />
                <text
                  x={x1Sx - 4}
                  y={Y_X_LINE - 14}
                  textAnchor="end"
                  fill="var(--math-curve)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  x={formatNum(evalData.x, 2)}
                </text>
              </g>
            </g>

            {/* NUMBER LINE 2: Intermediate u = g(x) */}
            <g>
              <text
                x={22}
                y={Y_U_LINE - 22}
                fill="var(--math-secant)"
                fontSize="13"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                Middle u = g(x)
              </text>
              <text
                x={LINE_RIGHT}
                y={Y_U_LINE - 22}
                textAnchor="end"
                fill={evalData.du < 0 ? 'var(--math-tangent)' : 'var(--text-secondary)'}
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                Δu = {formatNum(evalData.du, 3)} {evalData.du < -1e-6 ? '← reversed' : '→'}
              </text>
              <line
                x1={LINE_LEFT}
                y1={Y_U_LINE}
                x2={LINE_RIGHT}
                y2={Y_U_LINE}
                stroke="var(--math-axis)"
                strokeWidth={2}
              />
              {uTicks.ticks.map((t) => {
                const tx = mapToLine(t, preset.uDomain, LINE_LEFT, LINE_RIGHT);
                return (
                  <g key={`ut-${t.toFixed(4)}`}>
                    <line
                      x1={tx}
                      y1={Y_U_LINE - 5}
                      x2={tx}
                      y2={Y_U_LINE + 5}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                    />
                    <text
                      x={tx}
                      y={Y_U_LINE + 19}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                    >
                      {formatTick(t, uTicks.step)}
                    </text>
                  </g>
                );
              })}

              <line
                x1={u1Sx}
                y1={Y_U_LINE}
                x2={u2Sx}
                y2={Y_U_LINE}
                stroke={evalData.du < 0 ? 'var(--math-tangent)' : 'var(--math-area)'}
                strokeWidth={5}
                strokeLinecap="round"
                markerEnd={
                  Math.abs(u2Sx - u1Sx) > 10
                    ? `url(#${
                        evalData.du < 0 ? 'step-arrow-neg' : 'step-arrow-pos'
                      }-${idPrefix})`
                    : undefined
                }
              />
              <circle
                cx={u2Sx}
                cy={Y_U_LINE}
                r={5.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <circle
                cx={u1Sx}
                cy={Y_U_LINE}
                r={7}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
            </g>

            {/* NUMBER LINE 3: Output y = f(u) */}
            <g>
              <text
                x={22}
                y={Y_Y_LINE - 22}
                fill="var(--math-tangent)"
                fontSize="13"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                Output y = f(u)
              </text>
              <text
                x={LINE_RIGHT}
                y={Y_Y_LINE - 22}
                textAnchor="end"
                fill={evalData.dy < 0 ? 'var(--math-tangent)' : 'var(--math-area)'}
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                Δy = {formatNum(evalData.dy, 3)} {evalData.dy < -1e-6 ? '← reversed' : '→'}
              </text>
              <line
                x1={LINE_LEFT}
                y1={Y_Y_LINE}
                x2={LINE_RIGHT}
                y2={Y_Y_LINE}
                stroke="var(--math-axis)"
                strokeWidth={2}
              />
              {yTicks.ticks.map((t) => {
                const tx = mapToLine(t, preset.yDomain, LINE_LEFT, LINE_RIGHT);
                return (
                  <g key={`yt-${t.toFixed(4)}`}>
                    <line
                      x1={tx}
                      y1={Y_Y_LINE - 5}
                      x2={tx}
                      y2={Y_Y_LINE + 5}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                    />
                    <text
                      x={tx}
                      y={Y_Y_LINE + 19}
                      textAnchor="middle"
                      fill="var(--math-axis-label)"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                    >
                      {formatTick(t, yTicks.step)}
                    </text>
                  </g>
                );
              })}

              <line
                x1={y1Sx}
                y1={Y_Y_LINE}
                x2={y2Sx}
                y2={Y_Y_LINE}
                stroke={evalData.dy < 0 ? 'var(--math-tangent)' : 'var(--math-area)'}
                strokeWidth={5}
                strokeLinecap="round"
                markerEnd={
                  Math.abs(y2Sx - y1Sx) > 10
                    ? `url(#${
                        evalData.dy < 0 ? 'step-arrow-neg' : 'step-arrow-pos'
                      }-${idPrefix})`
                    : undefined
                }
              />
              <circle
                cx={y2Sx}
                cy={Y_Y_LINE}
                r={5.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <circle
                cx={y1Sx}
                cy={Y_Y_LINE}
                r={7}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />
            </g>

            {/* Bottom Summary Pill under number lines */}
            <g transform="translate(62, 480)">
              <rect
                width={466}
                height={42}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={14}
                y={26}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`Δy/Δx = ${formatNum(evalData.totalSecant, 3)}   vs   f'(g(x))·g'(x) = ${formatNum(
                  evalData.totalDeriv,
                  3,
                )}`}
              </text>
            </g>

            {/* RIGHT PANEL: 2D Composed Curve Inset */}
            <line
              x1={546}
              y1={16}
              x2={546}
              y2={SVG_HEIGHT - 16}
              stroke="var(--math-grid-major)"
              strokeWidth={1.2}
            />
            <text
              x={INSET_X}
              y={30}
              fill="var(--text-muted)"
              fontSize="11"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              2D VIEW: y = f(g(x))
            </text>

            <g
              transform={`translate(${INSET_X}, ${INSET_Y})`}
              onPointerDown={handlePointerDown('inset')}
              style={{ cursor: dragging === 'inset' ? 'grabbing' : 'ew-resize' }}
            >
              <rect
                x={0}
                y={0}
                width={INSET_W}
                height={INSET_H}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--math-grid-major)"
                strokeWidth={1.2}
              />
              {/* Axes in inset */}
              {insetTransform.bounds.yMin <= 0 && insetTransform.bounds.yMax >= 0 && (
                <line
                  x1={0}
                  y1={insetTransform.toScreenY(0)}
                  x2={INSET_W}
                  y2={insetTransform.toScreenY(0)}
                  stroke="var(--math-axis)"
                  strokeWidth={1.1}
                />
              )}
              {insetTransform.bounds.xMin <= 0 && insetTransform.bounds.xMax >= 0 && (
                <line
                  x1={insetTransform.toScreenX(0)}
                  y1={0}
                  x2={insetTransform.toScreenX(0)}
                  y2={INSET_H}
                  stroke="var(--math-axis)"
                  strokeWidth={1.1}
                />
              )}

              <g clipPath={`url(#inset-clip-${idPrefix})`}>
                <path
                  d={insetCurvePath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={2.4}
                />
                {/* Tangent line at x */}
                <line
                  x1={insetTransform.toScreenX(tx1)}
                  y1={insetTransform.toScreenY(ty1)}
                  x2={insetTransform.toScreenX(tx2)}
                  y2={insetTransform.toScreenY(ty2)}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                />
                {/* Secant dot (x + dx, y2) */}
                <circle
                  cx={insetTransform.toScreenX(evalData.x2)}
                  cy={insetTransform.toScreenY(evalData.y2)}
                  r={4.5}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
                {/* Probe dot (x, y1) */}
                <circle
                  cx={insetTransform.toScreenX(evalData.x)}
                  cy={insetTransform.toScreenY(evalData.y1)}
                  r={6.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            </g>

            {/* Right-bottom Chain Multiplier Card */}
            <g transform={`translate(${INSET_X}, 270)`}>
              <rect
                width={INSET_W}
                height={252}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={14}
                y={26}
                fill="var(--text-muted)"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                MULTIPLIER BREAKDOWN
              </text>

              <text
                x={14}
                y={56}
                fill="var(--math-curve)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                Step 1: x → u = g(x)
              </text>
              <text
                x={14}
                y={76}
                fill="var(--text-primary)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                {`g'(x) = ${formatNum(evalData.innerDeriv, 3)}`}
              </text>
              <text
                x={14}
                y={94}
                fill={innerFlipped ? 'var(--math-tangent)' : 'var(--math-area)'}
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {innerZero
                  ? '• stalls Δu → 0'
                  : innerFlipped
                    ? '• reverses direction (−)'
                    : '• preserves direction (+)'}
              </text>

              <line
                x1={14}
                y1={110}
                x2={INSET_W - 14}
                y2={110}
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />

              <text
                x={14}
                y={134}
                fill="var(--math-secant)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                Step 2: u → y = f(u)
              </text>
              <text
                x={14}
                y={154}
                fill="var(--text-primary)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                {`f'(u) = ${formatNum(evalData.outerDeriv, 3)}`}
              </text>
              <text
                x={14}
                y={172}
                fill={outerFlipped ? 'var(--math-tangent)' : 'var(--math-area)'}
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {outerZero
                  ? '• flattens Δy → 0'
                  : outerFlipped
                    ? '• reverses direction (−)'
                    : '• preserves direction (+)'}
              </text>

              <line
                x1={14}
                y1={188}
                x2={INSET_W - 14}
                y2={188}
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />

              <text
                x={14}
                y={212}
                fill="var(--math-tangent)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                Total Slope Product
              </text>
              <text
                x={14}
                y={234}
                fill="var(--text-primary)"
                fontSize="13"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`${formatNum(evalData.outerDeriv, 2)} × ${formatNum(
                  evalData.innerDeriv,
                  2,
                )} = ${formatNum(evalData.totalDeriv, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex={preset.gTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <MathTex tex={preset.fTex} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Forward stretch (+)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Flipped stretch (−)</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Probe input x</span>
              <span className="mono-val">{formatNum(evalData.x, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={preset.xDragMin}
              max={preset.xDragMax}
              step={0.02}
              value={evalData.x}
              onChange={(e) => {
                setX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step width Δx</span>
              <span className="mono-val">{formatNum(evalData.dx, 3)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.03}
              max={0.4}
              step={0.01}
              value={evalData.dx}
              onChange={(e) => {
                setDx(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Composed formula</span>
              <span className="mono-val">
                <MathTex tex={preset.composedTex} />
              </span>
            </div>
            <div className="zoom-presets">
              {[0.03, 0.14, 0.35].map((stepPreset) => (
                <button
                  key={stepPreset}
                  type="button"
                  className={`btn btn-sm ${
                    Math.abs(evalData.dx - stepPreset) < 0.008 ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setDx(stepPreset);
                    setActivePromptId('');
                  }}
                >
                  Δx={stepPreset}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why Derivatives Multiply</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Inner stretch</span>
            <MathTex
              tex={String.raw`g'(${formatNum(evalData.x, 2)}) = ${formatNum(evalData.innerDeriv, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Outer stretch</span>
            <MathTex
              tex={String.raw`f'(${formatNum(evalData.u1, 2)}) = ${formatNum(evalData.outerDeriv, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Exact product</span>
            <MathTex
              tex={String.raw`f'(g(x))\cdot g'(x) = ${formatNum(evalData.totalDeriv, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Finite ratio</span>
            <MathTex
              tex={String.raw`\frac{\Delta y}{\Delta x} = \frac{${formatNum(evalData.dy, 3)}}{${formatNum(evalData.dx, 3)}} = ${formatNum(evalData.totalSecant, 3)}`}
            />
          </div>
        </div>

        <div className="insight-callout">{intuitionNote}</div>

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

export default ChainRuleGearsViz;
