import { useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  OPTIMIZATION_PRESETS,
  evaluateOptimization,
  getOptimizationPreset,
  sampleObjectiveCurve,
  sampleParabolaForInscribed,
  type OptimizationPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 500;

const LEFT_X = 16;
const LEFT_Y = 16;
const LEFT_W = 376;
const LEFT_H = 468;

const RIGHT_X = 412;
const RIGHT_Y = 16;
const RIGHT_W = 372;
const RIGHT_H = 468;

const INSCRIBED_PAD_X = 18;
const INSCRIBED_PAD_TOP = 44;
const INSCRIBED_PLOT_W = LEFT_W - INSCRIBED_PAD_X * 2;
const INSCRIBED_PLOT_H = LEFT_H - INSCRIBED_PAD_TOP - 22;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: OptimizationPresetId;
  x: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'box-tradeoff',
    title: '1. Crush box height vs. base area',
    description:
      'Start with a shallow cutout x = 0.45 in (big base, tiny walls), then drag past x* ≈ 1.47 in toward x = 3.35 in (tall chimney, tiny base). Volume peaks where the gains and losses balance.',
    preset: 'open-box',
    x: 0.45,
  },
  {
    id: 'inscribed-peak',
    title: '2. Inscribed rectangle flat peak at x = 2/√3',
    description:
      'At x* = 2/√3 ≈ 1.155, the tangent line on A(x) goes completely flat (A′(x*) = 0). Drag slightly left or right to watch A′(x) flip sign across the peak.',
    preset: 'inscribed-rect',
    x: 2 / Math.sqrt(3),
  },
  {
    id: 'river-ratio',
    title: '3. River fence 2:1 aspect ratio',
    description:
      'With 120 m of fencing along three sides, the maximum pasture occurs at x = 30 m and w = 60 m—meaning half the fence runs parallel to the river (2:1 shape).',
    preset: 'river-fence',
    x: 30,
  },
];

export function AppliedOptimizationViz() {
  const uid = useId().replace(/:/g, '');
  const leftClipId = `ao-left-${uid}`;
  const rightClipId = `ao-right-${uid}`;

  const [presetId, setPresetId] = useState<OptimizationPresetId>('open-box');
  const [x, setX] = useState<number>(getOptimizationPreset('open-box').defaultX);
  const [draggingPane, setDraggingPane] = useState<'left' | 'right' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const meta = getOptimizationPreset(presetId);
  const clampedX = clamp(x, meta.dragMin, meta.dragMax);
  const evaluation = useMemo(() => evaluateOptimization(presetId, clampedX), [presetId, clampedX]);

  const rightTransform = useMemo(
    () => createPlotTransform(meta.plotBounds, RIGHT_W, RIGHT_H),
    [meta.plotBounds],
  );

  const inscribedTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: -2.35, xMax: 2.35, yMin: -0.55, yMax: 4.55 },
        INSCRIBED_PLOT_W,
        INSCRIBED_PLOT_H,
      ),
    [],
  );

  const objectivePath = useMemo(() => {
    const pts = sampleObjectiveCurve(presetId, 160);
    return buildPolylinePath(pts, rightTransform);
  }, [presetId, rightTransform]);

  const parabolaPath = useMemo(() => {
    const pts = sampleParabolaForInscribed(120);
    return buildPolylinePath(pts, inscribedTransform);
  }, [inscribedTransform]);

  // Open-box physical layout geometry
  const sheetCx = LEFT_X + LEFT_W / 2;
  const sheetCy = LEFT_Y + 186;
  const sheetScale = 28; // 10 * 28 = 280px, 8 * 28 = 224px
  const sheetW = 10 * sheetScale;
  const sheetH = 8 * sheetScale;
  const sheetLeft = sheetCx - sheetW / 2;
  const sheetTop = sheetCy - sheetH / 2;

  // River-fence physical layout geometry
  const riverBankY = LEFT_Y + 114;
  const riverCx = LEFT_X + LEFT_W / 2;
  const riverScale = 2.65; // 120 * 2.65 = 318px max width, 60 * 2.65 = 159px max depth

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const updateFromLeftPane = (sx: number, sy: number) => {
    if (presetId === 'open-box') {
      const dxLeft = Math.abs(sx - sheetLeft);
      const dxRight = Math.abs(sheetLeft + sheetW - sx);
      const dyTop = Math.abs(sy - sheetTop);
      const dyBot = Math.abs(sheetTop + sheetH - sy);
      const distX = Math.min(dxLeft, dxRight);
      const distY = Math.min(dyTop, dyBot);
      const cutPx = Math.max(distX, distY);
      setX(clamp(cutPx / sheetScale, meta.dragMin, meta.dragMax));
    } else if (presetId === 'inscribed-rect') {
      const localX = clamp(sx - (LEFT_X + INSCRIBED_PAD_X), 0, INSCRIBED_PLOT_W);
      const wx = Math.abs(inscribedTransform.toWorldX(localX));
      setX(clamp(wx, meta.dragMin, meta.dragMax));
    } else {
      const depthPx = clamp(sy - riverBankY, 0, 60 * riverScale);
      setX(clamp(depthPx / riverScale, meta.dragMin, meta.dragMax));
    }
  };

  const updateFromRightPane = (sx: number) => {
    const localX = clamp(sx - RIGHT_X, 0, RIGHT_W);
    const wx = rightTransform.toWorldX(localX);
    setX(clamp(wx, meta.dragMin, meta.dragMax));
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const { sx, sy } = clientToSvg(event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    setActivePromptId('');
    if (sx >= RIGHT_X) {
      setDraggingPane('right');
      updateFromRightPane(sx);
    } else {
      setDraggingPane('left');
      updateFromLeftPane(sx, sy);
    }
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingPane) return;
    const { sx, sy } = clientToSvg(event.clientX, event.clientY);
    if (draggingPane === 'right') {
      updateFromRightPane(sx);
    } else {
      updateFromLeftPane(sx, sy);
    }
  };

  const handleSvgPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPane) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    setDraggingPane(null);
  };

  const handleSelectPreset = (nextId: OptimizationPresetId) => {
    const nextMeta = getOptimizationPreset(nextId);
    setPresetId(nextId);
    setX(nextMeta.defaultX);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setX(prompt.x);
    setActivePromptId(prompt.id);
  };

  // Right pane coordinates
  const optSx = rightTransform.toScreenX(meta.xOpt);
  const optSy = rightTransform.toScreenY(meta.optValue);
  const curSx = rightTransform.toScreenX(evaluation.x);
  const curSy = rightTransform.toScreenY(evaluation.value);
  const zeroYScreen = rightTransform.toScreenY(0);

  // Tangent line segment in right pane
  const tanHalfSpan = (meta.xMax - meta.xMin) * 0.25;
  const tanX1 = evaluation.x - tanHalfSpan;
  const tanY1 = evaluation.value + evaluation.derivative * (tanX1 - evaluation.x);
  const tanX2 = evaluation.x + tanHalfSpan;
  const tanY2 = evaluation.value + evaluation.derivative * (tanX2 - evaluation.x);

  // Open-box dimensions & isometric preview
  const boxCutPx = evaluation.x * sheetScale;
  const boxBaseW = Math.max(0, evaluation.primaryDim);
  const boxBaseD = Math.max(0, evaluation.secondaryDim);
  const boxH = evaluation.x;
  const isoScale = 12.5;
  const isoOriginX = sheetCx - 10;
  const isoOriginY = LEFT_Y + LEFT_H - 36;
  const isoWx = boxBaseW * isoScale;
  const isoDx = boxBaseD * isoScale * 0.45;
  const isoDy = boxBaseD * isoScale * 0.3;
  const isoHz = boxH * isoScale * 1.15;

  // River-fence dimensions
  const pastureW = evaluation.primaryDim;
  const pastureD = evaluation.secondaryDim;
  const pastureWPx = pastureW * riverScale;
  const pastureDPx = pastureD * riverScale;
  const pastureLeft = riverCx - pastureWPx / 2;
  const pastureRight = riverCx + pastureWPx / 2;
  const pastureBot = riverBankY + pastureDPx;

  // Inscribed rectangle dimensions
  const rectLeftSx = inscribedTransform.toScreenX(-evaluation.x);
  const rectRightSx = inscribedTransform.toScreenX(evaluation.x);
  const rectTopSy = inscribedTransform.toScreenY(evaluation.secondaryDim);
  const rectBotSy = inscribedTransform.toScreenY(0);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Optimization scenario presets">
            {OPTIMIZATION_PRESETS.map((p) => (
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

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              setX(meta.xOpt);
              setActivePromptId('');
            }}
          >
            Snap to Optimum
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            style={{ aspectRatio: '800 / 500' }}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Synchronized physical geometry and objective curve for applied optimization"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <clipPath id={leftClipId}>
                <rect x={0} y={0} width={LEFT_W} height={LEFT_H} rx={8} />
              </clipPath>
              <clipPath id={rightClipId}>
                <rect x={0} y={0} width={RIGHT_W} height={RIGHT_H} rx={8} />
              </clipPath>
            </defs>

            {/* Pane frames */}
            <rect
              x={LEFT_X}
              y={LEFT_Y}
              width={LEFT_W}
              height={LEFT_H}
              rx={10}
              fill="var(--math-canvas-bg)"
              stroke="var(--math-grid-major)"
              strokeWidth={1.2}
            />
            <rect
              x={RIGHT_X}
              y={RIGHT_Y}
              width={RIGHT_W}
              height={RIGHT_H}
              rx={10}
              fill="var(--math-canvas-bg)"
              stroke="var(--math-grid-major)"
              strokeWidth={1.2}
            />

            {/* LEFT PANE: Physical model */}
            <g transform={`translate(${LEFT_X}, ${LEFT_Y})`} clipPath={`url(#${leftClipId})`}>
              {/* Header badge */}
              <rect
                x={12}
                y={10}
                width={176}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={22}
                y={26}
                fill="var(--text-secondary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-sans)"
              >
                PHYSICAL SETUP (DRAG)
              </text>

              {presetId === 'open-box' && (
                <g transform={`translate(${-LEFT_X}, ${-LEFT_Y})`}>
                  {/* Full 10x8 sheet */}
                  <rect
                    x={sheetLeft}
                    y={sheetTop}
                    width={sheetW}
                    height={sheetH}
                    fill="var(--bg-subtle)"
                    stroke="var(--math-axis)"
                    strokeWidth={1.5}
                  />

                  {/* Folded base area */}
                  <rect
                    x={sheetLeft + boxCutPx}
                    y={sheetTop + boxCutPx}
                    width={Math.max(0, sheetW - 2 * boxCutPx)}
                    height={Math.max(0, sheetH - 2 * boxCutPx)}
                    fill="var(--math-area)"
                    fillOpacity={0.22}
                    stroke="var(--math-area)"
                    strokeWidth={1.6}
                    strokeDasharray="5 4"
                  />

                  {/* Four corner cutouts */}
                  {[
                    [sheetLeft, sheetTop],
                    [sheetLeft + sheetW - boxCutPx, sheetTop],
                    [sheetLeft, sheetTop + sheetH - boxCutPx],
                    [sheetLeft + sheetW - boxCutPx, sheetTop + sheetH - boxCutPx],
                  ].map(([cx, cy], idx) => (
                    <rect
                      key={idx}
                      x={cx}
                      y={cy}
                      width={boxCutPx}
                      height={boxCutPx}
                      fill="var(--math-delta-fill)"
                      stroke="var(--math-delta-stroke)"
                      strokeWidth={1.4}
                      strokeDasharray="4 3"
                    />
                  ))}

                  {/* Fold lines extending across flaps */}
                  <line
                    x1={sheetLeft + boxCutPx}
                    y1={sheetTop}
                    x2={sheetLeft + boxCutPx}
                    y2={sheetTop + sheetH}
                    stroke="var(--math-area)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.65}
                  />
                  <line
                    x1={sheetLeft + sheetW - boxCutPx}
                    y1={sheetTop}
                    x2={sheetLeft + sheetW - boxCutPx}
                    y2={sheetTop + sheetH}
                    stroke="var(--math-area)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.65}
                  />
                  <line
                    x1={sheetLeft}
                    y1={sheetTop + boxCutPx}
                    x2={sheetLeft + sheetW}
                    y2={sheetTop + boxCutPx}
                    stroke="var(--math-area)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.65}
                  />
                  <line
                    x1={sheetLeft}
                    y1={sheetTop + sheetH - boxCutPx}
                    x2={sheetLeft + sheetW}
                    y2={sheetTop + sheetH - boxCutPx}
                    stroke="var(--math-area)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.65}
                  />

                  {/* Top sheet width label: 10 in */}
                  <rect
                    x={sheetCx - 48}
                    y={sheetTop - 26}
                    width={96}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                  />
                  <text
                    x={sheetCx}
                    y={sheetTop - 12}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    10 in sheet
                  </text>

                  {/* Base dimensions inside box */}
                  <rect
                    x={sheetCx - 72}
                    y={sheetCy - 12}
                    width={144}
                    height={24}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                  />
                  <text
                    x={sheetCx}
                    y={sheetCy + 4}
                    textAnchor="middle"
                    fill="var(--math-area)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`${formatNum(boxBaseW, 2)} × ${formatNum(boxBaseD, 2)}`}
                  </text>

                  {/* Cutout x pill */}
                  <rect
                    x={sheetLeft + boxCutPx + 10}
                    y={sheetTop + boxCutPx + 8}
                    width={94}
                    height={22}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-p)"
                  />
                  <text
                    x={sheetLeft + boxCutPx + 57}
                    y={sheetTop + boxCutPx + 23}
                    textAnchor="middle"
                    fill="var(--math-handle-p)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`x = ${formatNum(evaluation.x, 2)}`}
                  </text>

                  {/* Draggable corner cutout handle */}
                  <circle
                    cx={sheetLeft + boxCutPx}
                    cy={sheetTop + boxCutPx}
                    r={9}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                    style={{ cursor: 'grab' }}
                  />

                  {/* Mini 3D isometric folded box preview */}
                  <g>
                    <rect
                      x={LEFT_X + 16}
                      y={LEFT_Y + 344}
                      width={LEFT_W - 32}
                      height={112}
                      rx={8}
                      fill="var(--bg-subtle)"
                      stroke="var(--border-color)"
                    />
                    <text
                      x={LEFT_X + 28}
                      y={LEFT_Y + 365}
                      fill="var(--text-secondary)"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-sans)"
                    >
                      FOLDED 3D PREVIEW
                    </text>
                    <text
                      x={LEFT_X + 28}
                      y={LEFT_Y + 384}
                      fill="var(--math-area)"
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {`V = ${formatNum(evaluation.value, 2)} in³`}
                    </text>
                    <text
                      x={LEFT_X + 28}
                      y={LEFT_Y + 402}
                      fill="var(--text-muted)"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                    >
                      {`h = ${formatNum(boxH, 2)} in`}
                    </text>

                    {/* Isometric open-top box */}
                    {(() => {
                      const bx = isoOriginX - isoWx * 0.25 + 48;
                      const by = isoOriginY;
                      const p0 = `${bx},${by}`;
                      const p1 = `${bx + isoWx},${by}`;
                      const p2 = `${bx + isoWx + isoDx},${by - isoDy}`;
                      const p3 = `${bx + isoDx},${by - isoDy}`;
                      const q0 = `${bx},${by - isoHz}`;
                      const q1 = `${bx + isoWx},${by - isoHz}`;
                      const q2 = `${bx + isoWx + isoDx},${by - isoDy - isoHz}`;
                      const q3 = `${bx + isoDx},${by - isoDy - isoHz}`;
                      return (
                        <g>
                          {/* Back interior */}
                          <polygon
                            points={`${p3} ${p2} ${q2} ${q3}`}
                            fill="var(--math-area)"
                            fillOpacity={0.14}
                            stroke="var(--math-area)"
                            strokeWidth={1.2}
                          />
                          {/* Left interior */}
                          <polygon
                            points={`${p0} ${p3} ${q3} ${q0}`}
                            fill="var(--math-area)"
                            fillOpacity={0.2}
                            stroke="var(--math-area)"
                            strokeWidth={1.2}
                          />
                          {/* Front face */}
                          <polygon
                            points={`${p0} ${p1} ${q1} ${q0}`}
                            fill="var(--math-area)"
                            fillOpacity={0.32}
                            stroke="var(--math-curve)"
                            strokeWidth={1.5}
                          />
                          {/* Right face */}
                          <polygon
                            points={`${p1} ${p2} ${q2} ${q1}`}
                            fill="var(--math-area)"
                            fillOpacity={0.25}
                            stroke="var(--math-curve)"
                            strokeWidth={1.5}
                          />
                        </g>
                      );
                    })()}
                  </g>
                </g>
              )}

              {presetId === 'inscribed-rect' && (
                <g transform={`translate(${INSCRIBED_PAD_X}, ${INSCRIBED_PAD_TOP})`}>
                  <PlotGrid transform={inscribedTransform} xLabel="x" yLabel="y" />
                  {/* Inscribed rectangle */}
                  <rect
                    x={rectLeftSx}
                    y={rectTopSy}
                    width={Math.max(0, rectRightSx - rectLeftSx)}
                    height={Math.max(0, rectBotSy - rectTopSy)}
                    fill="var(--math-area)"
                    fillOpacity={0.24}
                    stroke="var(--math-area)"
                    strokeWidth={2}
                  />
                  {/* Parabola y = 4 - x^2 */}
                  <path
                    d={parabolaPath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth="var(--math-curve-width)"
                    style={{ filter: 'var(--math-glow)' }}
                  />
                  {/* Mirror vertex (-x, 4 - x^2) */}
                  <circle
                    cx={rectLeftSx}
                    cy={rectTopSy}
                    r={5.5}
                    fill="var(--math-area)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2}
                  />
                  {/* Draggable vertex (x, 4 - x^2) */}
                  <circle
                    cx={rectRightSx}
                    cy={rectTopSy}
                    r={9}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                    style={{ cursor: 'grab' }}
                  />

                  {/* Corner pill */}
                  <rect
                    x={clamp(rectRightSx - 54, 6, INSCRIBED_PLOT_W - 128)}
                    y={clamp(rectTopSy - 34, 6, INSCRIBED_PLOT_H - 30)}
                    width={122}
                    height={22}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-p)"
                  />
                  <text
                    x={clamp(rectRightSx - 54, 6, INSCRIBED_PLOT_W - 128) + 61}
                    y={clamp(rectTopSy - 34, 6, INSCRIBED_PLOT_H - 30) + 15}
                    textAnchor="middle"
                    fill="var(--math-handle-p)"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`(${formatNum(evaluation.x, 2)}, ${formatNum(evaluation.secondaryDim, 2)})`}
                  </text>

                  {/* Dimensions summary pill at bottom */}
                  <rect
                    x={12}
                    y={INSCRIBED_PLOT_H - 36}
                    width={216}
                    height={24}
                    rx={6}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                  />
                  <text
                    x={22}
                    y={INSCRIBED_PLOT_H - 20}
                    fill="var(--math-area)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`w = ${formatNum(evaluation.primaryDim, 2)}, h = ${formatNum(evaluation.secondaryDim, 2)}`}
                  </text>
                </g>
              )}

              {presetId === 'river-fence' && (
                <g transform={`translate(${-LEFT_X}, ${-LEFT_Y})`}>
                  {/* River water band */}
                  <rect
                    x={LEFT_X + 16}
                    y={LEFT_Y + 50}
                    width={LEFT_W - 32}
                    height={64}
                    rx={8}
                    fill="var(--math-curve)"
                    fillOpacity={0.14}
                    stroke="var(--math-curve)"
                    strokeOpacity={0.35}
                    strokeWidth={1}
                  />
                  <path
                    d={`M ${LEFT_X + 28} ${LEFT_Y + 76} Q ${LEFT_X + 90} ${LEFT_Y + 66}, ${LEFT_X + 150} ${LEFT_Y + 76} T ${LEFT_X + 270} ${LEFT_Y + 76} T ${LEFT_X + 354} ${LEFT_Y + 76}`}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.6}
                    strokeOpacity={0.6}
                  />
                  <path
                    d={`M ${LEFT_X + 42} ${LEFT_Y + 94} Q ${LEFT_X + 104} ${LEFT_Y + 85}, ${LEFT_X + 164} ${LEFT_Y + 94} T ${LEFT_X + 284} ${LEFT_Y + 94} T ${LEFT_X + 350} ${LEFT_Y + 94}`}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.4}
                    strokeOpacity={0.45}
                  />
                  <rect
                    x={riverCx - 54}
                    y={LEFT_Y + 56}
                    width={108}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                  />
                  <text
                    x={riverCx}
                    y={LEFT_Y + 70}
                    textAnchor="middle"
                    fill="var(--math-curve)"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="var(--font-sans)"
                  >
                    RIVER (NO FENCE)
                  </text>

                  {/* Pasture area */}
                  <rect
                    x={pastureLeft}
                    y={riverBankY}
                    width={pastureWPx}
                    height={pastureDPx}
                    fill="var(--math-area)"
                    fillOpacity={0.24}
                  />

                  {/* 3 fenced sides */}
                  <polyline
                    points={`${pastureLeft},${riverBankY} ${pastureLeft},${pastureBot} ${pastureRight},${pastureBot} ${pastureRight},${riverBankY}`}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={3.5}
                    strokeLinejoin="round"
                  />

                  {/* Pasture area center label */}
                  {pastureWPx > 96 && pastureDPx > 34 && (
                    <g>
                      <rect
                        x={riverCx - 66}
                        y={riverBankY + pastureDPx / 2 - 12}
                        width={132}
                        height={24}
                        rx={6}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                      />
                      <text
                        x={riverCx}
                        y={riverBankY + pastureDPx / 2 + 4}
                        textAnchor="middle"
                        fill="var(--math-area)"
                        fontSize="12"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {`A = ${formatNum(evaluation.value, 0)} m²`}
                      </text>
                    </g>
                  )}

                  {/* Side depth label x */}
                  <rect
                    x={clamp(pastureRight + 8, LEFT_X + 20, LEFT_X + LEFT_W - 102)}
                    y={riverBankY + pastureDPx / 2 - 11}
                    width={86}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-handle-p)"
                  />
                  <text
                    x={clamp(pastureRight + 8, LEFT_X + 20, LEFT_X + LEFT_W - 102) + 43}
                    y={riverBankY + pastureDPx / 2 + 4}
                    textAnchor="middle"
                    fill="var(--math-handle-p)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`x = ${formatNum(pastureD, 1)} m`}
                  </text>

                  {/* Bottom width label w */}
                  <rect
                    x={riverCx - 64}
                    y={pastureBot + 10}
                    width={128}
                    height={22}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                  />
                  <text
                    x={riverCx}
                    y={pastureBot + 25}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {`w = ${formatNum(pastureW, 1)} m`}
                  </text>

                  {/* Draggable bottom-right corner handle */}
                  <circle
                    cx={pastureRight}
                    cy={pastureBot}
                    r={9}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                    style={{ cursor: 'ns-resize' }}
                  />

                  {/* Fence budget meter at bottom */}
                  <g>
                    <rect
                      x={LEFT_X + 16}
                      y={LEFT_Y + 356}
                      width={LEFT_W - 32}
                      height={96}
                      rx={8}
                      fill="var(--bg-subtle)"
                      stroke="var(--border-color)"
                    />
                    <text
                      x={LEFT_X + 28}
                      y={LEFT_Y + 378}
                      fill="var(--text-secondary)"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-sans)"
                    >
                      120 m FENCE BUDGET: 2x + w = 120
                    </text>

                    {(() => {
                      const barX = LEFT_X + 28;
                      const barY = LEFT_Y + 392;
                      const barW = LEFT_W - 56;
                      const barH = 18;
                      const xPart = (pastureD / 120) * barW;
                      const wPart = (pastureW / 120) * barW;
                      return (
                        <g>
                          <rect x={barX} y={barY} width={xPart} height={barH} fill="var(--math-handle-p)" fillOpacity={0.75} />
                          <rect x={barX + xPart} y={barY} width={wPart} height={barH} fill="var(--math-area)" fillOpacity={0.75} />
                          <rect x={barX + xPart + wPart} y={barY} width={xPart} height={barH} fill="var(--math-handle-p)" fillOpacity={0.75} />
                          <rect x={barX} y={barY} width={barW} height={barH} fill="none" stroke="var(--border-strong)" strokeWidth={1.2} />
                        </g>
                      );
                    })()}

                    <text
                      x={LEFT_X + 28}
                      y={LEFT_Y + 434}
                      fill="var(--text-primary)"
                      fontSize="11.5"
                      fontFamily="var(--font-mono)"
                    >
                      {`Ratio w : x = ${formatNum(pastureW / pastureD, 2)} : 1`}
                    </text>
                  </g>
                </g>
              )}
            </g>

            {/* RIGHT PANE: Objective curve */}
            <g transform={`translate(${RIGHT_X}, ${RIGHT_Y})`} clipPath={`url(#${rightClipId})`}>
              <PlotGrid transform={rightTransform} xLabel={meta.xSymbol} yLabel={meta.objectiveLabel} />

              {/* Optimum drop line */}
              <line
                x1={optSx}
                y1={optSy}
                x2={optSx}
                y2={zeroYScreen}
                stroke="var(--math-area)"
                strokeWidth={1.4}
                strokeDasharray="4 4"
                opacity={0.7}
              />

              {/* Objective curve */}
              <path
                d={objectivePath}
                fill="none"
                stroke="var(--math-curve)"
                strokeWidth="var(--math-curve-width)"
                style={{ filter: 'var(--math-glow)' }}
              />

              {/* Tangent line at current x */}
              <line
                x1={rightTransform.toScreenX(tanX1)}
                y1={rightTransform.toScreenY(tanY1)}
                x2={rightTransform.toScreenX(tanX2)}
                y2={rightTransform.toScreenY(tanY2)}
                stroke={evaluation.isNearOptimum ? 'var(--math-area)' : 'var(--math-tangent)'}
                strokeWidth={2.4}
              />

              {/* Peak optimum marker */}
              <circle
                cx={optSx}
                cy={optSy}
                r={6.5}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-area)"
                strokeWidth={2.5}
              />

              {/* Current point handle */}
              <circle
                cx={curSx}
                cy={curSy}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
                style={{ cursor: 'ew-resize' }}
              />

              {/* Top-right slope pill (clear of y-axis label) */}
              <rect
                x={RIGHT_W - 222}
                y={10}
                width={210}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke={evaluation.isNearOptimum ? 'var(--math-area)' : 'var(--math-tangent)'}
              />
              <text
                x={RIGHT_W - 212}
                y={27}
                fill={evaluation.isNearOptimum ? 'var(--math-area)' : 'var(--math-tangent)'}
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`slope f'(x) = ${formatNum(evaluation.derivative, 2)}`}
              </text>

              {/* Peak pill */}
              <rect
                x={clamp(optSx - 58, 10, RIGHT_W - 130)}
                y={Math.max(42, optSy - 34)}
                width={116}
                height={22}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-area)"
              />
              <text
                x={clamp(optSx - 58, 10, RIGHT_W - 130) + 58}
                y={Math.max(42, optSy - 34) + 15}
                textAnchor="middle"
                fill="var(--math-area)"
                fontSize="11"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {`Peak x* = ${formatNum(meta.xOpt, 2)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Objective <MathTex tex={meta.objectiveLabel} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Tangent slope <MathTex tex="f'(x)" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Physical area / optimum <MathTex tex="f'(x^*) = 0" />
          </span>
        </div>

        <div className="viz-controls-row">
          <div className="control-field" style={{ gridColumn: 'span 3' }}>
            <div className="control-label-row">
              <label htmlFor="ao-x-slider">
                Decision variable <MathTex tex={meta.xSymbol} />
              </label>
              <span className="mono-val">
                {formatNum(evaluation.x, 3)} {meta.unitLabel} (optimum {formatNum(meta.xOpt, 3)})
              </span>
            </div>
            <input
              id="ao-x-slider"
              className="range-slider"
              type="range"
              min={meta.dragMin}
              max={meta.dragMax}
              step={meta.step}
              value={evaluation.x}
              onChange={(e) => {
                setX(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <span className="eyebrow">Explore → Notice → Connect</span>
        <h2 className="panel-heading">Applied Optimization Workshop</h2>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Objective</span>
            <MathTex tex={meta.objectiveTex} />
          </div>
          <div className="readout-row">
            <span>Derivative</span>
            <MathTex tex={meta.derivativeTex} />
          </div>
          <div className="readout-row">
            <span>Current value</span>
            <span className="mono-val">
              {formatNum(evaluation.value, 2)} {meta.objectiveUnit}
            </span>
          </div>
          <div className="readout-row">
            <span>Tangent slope</span>
            <span
              className="mono-val"
              style={{
                color: evaluation.isNearOptimum ? 'var(--math-area)' : 'var(--math-tangent)',
              }}
            >
              {formatNum(evaluation.derivative, 3)}
              {evaluation.isNearOptimum ? '  (flat peak!)' : ''}
            </span>
          </div>
          <div className="readout-row">
            <span>Global optimum</span>
            <span className="mono-val">
              x* = {formatNum(meta.xOpt, 3)}, max = {formatNum(meta.optValue, 2)}
            </span>
          </div>
        </div>

        <div className="insight-callout">
          <strong>Key Intuition:</strong> Every optimization problem balances two competing forces.
          Before the peak, increasing <MathTex tex="x" /> grows the objective (<MathTex tex="f'(x) > 0" />);
          past the peak, shrinking another dimension wins (<MathTex tex="f'(x) < 0" />). The sweet spot sits
          precisely where the tug-of-war stalls at <MathTex tex="f'(x^*) = 0" />.
        </div>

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

export default AppliedOptimizationViz;
