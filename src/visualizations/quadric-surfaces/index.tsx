import { useId, useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { buildPolylinePath, createPlotTransform, formatNum } from '../shared/plot';
import { build3DPolylinePath, project3D, type Camera3D } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  QUADRIC_PRESETS,
  buildQuadricSceneQuads,
  evaluateQuadricTrace,
  getQuadricPreset,
  type QuadricId,
  type SliceAxis,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const LEFT_PANE_W = 516;
const TRACE_BOX = { x: 536, y: 144, size: 244 };
const TRACE_LIMIT = 2.8;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  quadricId: QuadricId;
  sliceAxis: SliceAxis;
  cSlice: number;
  a: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'saddle-switch',
    title: '1. Saddle traces switch hyperbola orientation across z = 0',
    description:
      'On the hyperbolic paraboloid, slide z = c from +1.2 down to −1.2: hyperbolas opening along y pinch into two crossing lines at z = 0, then reopen along x!',
    quadricId: 'hyperbolic-paraboloid',
    sliceAxis: 'z',
    cSlice: 0.9,
    a: 1.4,
  },
  {
    id: 'one-vs-two-sheets',
    title: '2. One-sheet vs two-sheet gap around z = 0',
    description:
      'Compare Hyperboloid (2 Sheets) at z = 0.4 against z = 1.5: between z = −c and +c there is zero intersection (empty trace), unlike the 1-sheet throat.',
    quadricId: 'hyperboloid-two',
    sliceAxis: 'z',
    cSlice: 0.4,
    a: 1.3,
  },
  {
    id: 'cone-pinch',
    title: '3. Cone cross-sections pinch to a point at origin',
    description:
      'Slice the elliptic cone at z = 0 to see the ellipse collapse to a single vertex point; then switch to vertical slice x = 0 to reveal two crossing lines.',
    quadricId: 'elliptic-cone',
    sliceAxis: 'z',
    cSlice: 0.0,
    a: 1.4,
  },
];

export function QuadricSurfacesViz() {
  const [quadricId, setQuadricId] = useState<QuadricId>('hyperbolic-paraboloid');
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('z');
  const [cSlice, setCSlice] = useState<number>(0.8);
  const [aParam, setAParam] = useState<number>(1.3);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const leftClipId = useId();
  const traceClipId = useId();

  const { yaw, pitch, resetView, orbitHandlers } = useOrbitCamera({
    yaw: 0.72,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 43,
      cx: 260,
      cy: 292,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const presetMeta = getQuadricPreset(quadricId);

  const sceneQuads = useMemo(
    () => buildQuadricSceneQuads(quadricId, aParam, sliceAxis, cSlice, camera),
    [quadricId, aParam, sliceAxis, cSlice, camera],
  );

  const traceEval = useMemo(
    () => evaluateQuadricTrace(quadricId, aParam, sliceAxis, cSlice),
    [quadricId, aParam, sliceAxis, cSlice],
  );

  const traceTransform = useMemo(
    () =>
      createPlotTransform(
        {
          xMin: -TRACE_LIMIT,
          xMax: TRACE_LIMIT,
          yMin: -TRACE_LIMIT,
          yMax: TRACE_LIMIT,
        },
        TRACE_BOX.size,
        TRACE_BOX.size,
      ),
    [],
  );

  const trace3DPaths = useMemo(
    () => traceEval.branches3D.map((pts) => build3DPolylinePath(pts, camera)),
    [traceEval.branches3D, camera],
  );

  const trace2DPaths = useMemo(
    () =>
      traceEval.branches2D.map((pts) =>
        buildPolylinePath(pts, traceTransform, TRACE_BOX.size * 1.5),
      ),
    [traceEval.branches2D, traceTransform],
  );

  const pointMarker3DScreen = traceEval.pointMarker3D
    ? project3D(traceEval.pointMarker3D, camera)
    : null;

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setQuadricId(prompt.quadricId);
    setSliceAxis(prompt.sliceAxis);
    setCSlice(prompt.cSlice);
    setAParam(prompt.a);
    setActivePromptId(prompt.id);
  };

  const axis1Label = sliceAxis === 'z' ? 'x' : 'y';
  const axis2Label = sliceAxis === 'z' ? 'y' : 'z';

  const insightText = useMemo(() => {
    if (traceEval.kind === 'empty') {
      return `At ${sliceAxis} = ${formatNum(cSlice, 2)}, the cutting plane misses the ${presetMeta.label.toLowerCase()} completely, leaving an empty 2D trace.`;
    }
    if (traceEval.kind === 'point') {
      return `At ${sliceAxis} = ${formatNum(cSlice, 2)}, the plane kisses the surface at a single tangent/pinch point.`;
    }
    if (traceEval.kind === 'lines') {
      return `Right at ${sliceAxis} = ${formatNum(cSlice, 2)}, the conic trace degenerates into two straight crossing lines!`;
    }
    return `Slicing the ${presetMeta.label.toLowerCase()} by ${sliceAxis} = ${formatNum(cSlice, 2)} yields a ${traceEval.label.toLowerCase()} in the (${axis1Label}, ${axis2Label}) trace pane.`;
  }, [traceEval.kind, traceEval.label, sliceAxis, cSlice, presetMeta.label, axis1Label, axis2Label]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Quadric surface presets">
            {QUADRIC_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm ${quadricId === item.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setQuadricId(item.id);
                  setActivePromptId('');
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="preset-pills" role="group" aria-label="Slice plane controls">
            <button
              type="button"
              className={`btn btn-sm ${sliceAxis === 'z' ? 'is-selected' : ''}`}
              onClick={() => {
                setSliceAxis('z');
                setActivePromptId('');
              }}
            >
              Plane z = c
            </button>
            <button
              type="button"
              className={`btn btn-sm ${sliceAxis === 'x' ? 'is-selected' : ''}`}
              onClick={() => {
                setSliceAxis('x');
                setActivePromptId('');
              }}
            >
              Plane x = c
            </button>
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Quadric surfaces 3D explorer and synced 2D trace cross-section"
          >
            <defs>
              <clipPath id={leftClipId}>
                <rect x={0} y={0} width={LEFT_PANE_W} height={SVG_HEIGHT} />
              </clipPath>
              <clipPath id={traceClipId}>
                <rect
                  x={TRACE_BOX.x}
                  y={TRACE_BOX.y}
                  width={TRACE_BOX.size}
                  height={TRACE_BOX.size}
                  rx={6}
                />
              </clipPath>
            </defs>

            {/* Left 3D Orbitable Pane */}
            <g
              clipPath={`url(#${leftClipId})`}
              style={{ cursor: 'grab' }}
              {...orbitHandlers}
            >
              <rect x={0} y={0} width={LEFT_PANE_W} height={SVG_HEIGHT} fill="transparent" />

              <Axes3D camera={camera} range={3.2} />

              {sceneQuads.map((quad, idx) =>
                quad.role === 'surface' ? (
                  <polygon
                    key={`sq-${idx}`}
                    points={quad.svgPoints}
                    fill="var(--math-area)"
                    fillOpacity={0.18 + 0.54 * quad.shade}
                    stroke="var(--math-curve)"
                    strokeOpacity={0.22}
                    strokeWidth={0.65}
                  />
                ) : (
                  <polygon
                    key={`pl-${idx}`}
                    points={quad.svgPoints}
                    fill="var(--math-tangent)"
                    fillOpacity={0.12 + 0.08 * quad.shade}
                    stroke="var(--math-tangent)"
                    strokeOpacity={0.22}
                    strokeWidth={0.6}
                  />
                ),
              )}

              {/* 3D Trace Curve on cutting plane */}
              {trace3DPaths.map((dPath, idx) =>
                dPath ? (
                  <path
                    key={`t3-${idx}`}
                    d={dPath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                ) : null,
              )}

              {pointMarker3DScreen && (
                <circle
                  cx={pointMarker3DScreen.x}
                  cy={pointMarker3DScreen.y}
                  r={5.5}
                  fill="var(--math-tangent)"
                  stroke="var(--math-canvas-bg)"
                  strokeWidth={2}
                />
              )}

              <g transform="translate(14, 14)" pointerEvents="none">
                <rect
                  x={0}
                  y={0}
                  width={204}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={10}
                  y={16}
                  fill="var(--text-secondary)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  Drag left pane to orbit 3D
                </text>
              </g>
            </g>

            {/* Pane Divider */}
            <line
              x1={520}
              y1={18}
              x2={520}
              y2={SVG_HEIGHT - 18}
              stroke="var(--border-color)"
              strokeWidth={1.2}
            />

            {/* Right 2D Trace Cross-Section Pane */}
            <g>
              <text
                x={TRACE_BOX.x + TRACE_BOX.size / 2}
                y={108}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="13.5"
                fontWeight="700"
                fontFamily="var(--font-sans)"
              >
                2D Trace Cross-Section
              </text>
              <text
                x={TRACE_BOX.x + TRACE_BOX.size / 2}
                y={128}
                textAnchor="middle"
                fill="var(--math-tangent)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`Slice ${sliceAxis} = ${formatNum(cSlice, 2)}`}
              </text>

              {/* Background Box */}
              <rect
                x={TRACE_BOX.x}
                y={TRACE_BOX.y}
                width={TRACE_BOX.size}
                height={TRACE_BOX.size}
                rx={8}
                fill="var(--bg-subtle)"
                stroke="var(--border-strong)"
                strokeWidth={1.2}
              />

              {/* Clipped minimal crosshairs, ticks, and conic trace */}
              <g clipPath={`url(#${traceClipId})`}>
                {[-2, -1, 1, 2].map((tick) => {
                  const sx = TRACE_BOX.x + traceTransform.toScreenX(tick);
                  const sy = TRACE_BOX.y + traceTransform.toScreenY(tick);
                  return (
                    <g key={`tg-${tick}`}>
                      <line
                        x1={sx}
                        y1={TRACE_BOX.y}
                        x2={sx}
                        y2={TRACE_BOX.y + TRACE_BOX.size}
                        stroke="var(--math-grid-major)"
                        strokeWidth={0.75}
                        opacity={0.65}
                      />
                      <line
                        x1={TRACE_BOX.x}
                        y1={sy}
                        x2={TRACE_BOX.x + TRACE_BOX.size}
                        y2={sy}
                        stroke="var(--math-grid-major)"
                        strokeWidth={0.75}
                        opacity={0.65}
                      />
                    </g>
                  );
                })}

                {/* Main axes */}
                <line
                  x1={TRACE_BOX.x}
                  y1={TRACE_BOX.y + traceTransform.toScreenY(0)}
                  x2={TRACE_BOX.x + TRACE_BOX.size}
                  y2={TRACE_BOX.y + traceTransform.toScreenY(0)}
                  stroke="var(--math-axis)"
                  strokeWidth={1.3}
                />
                <line
                  x1={TRACE_BOX.x + traceTransform.toScreenX(0)}
                  y1={TRACE_BOX.y}
                  x2={TRACE_BOX.x + traceTransform.toScreenX(0)}
                  y2={TRACE_BOX.y + TRACE_BOX.size}
                  stroke="var(--math-axis)"
                  strokeWidth={1.3}
                />

                {/* Trace Curves */}
                <g transform={`translate(${TRACE_BOX.x}, ${TRACE_BOX.y})`}>
                  {trace2DPaths.map((dPath, idx) =>
                    dPath ? (
                      <path
                        key={`t2-${idx}`}
                        d={dPath}
                        fill="none"
                        stroke="var(--math-tangent)"
                        strokeWidth={2.8}
                        strokeLinecap="round"
                      />
                    ) : null,
                  )}
                  {traceEval.pointMarker2D && (
                    <circle
                      cx={traceTransform.toScreenX(traceEval.pointMarker2D.x)}
                      cy={traceTransform.toScreenY(traceEval.pointMarker2D.y)}
                      r={5}
                      fill="var(--math-tangent)"
                      stroke="var(--math-canvas-bg)"
                      strokeWidth={1.8}
                    />
                  )}
                </g>

                {traceEval.kind === 'empty' && (
                  <text
                    x={TRACE_BOX.x + TRACE_BOX.size / 2}
                    y={TRACE_BOX.y + TRACE_BOX.size / 2 - 12}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="12"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    No intersection
                  </text>
                )}

                {/* Minimal axis labels inside corners */}
                <text
                  x={TRACE_BOX.x + TRACE_BOX.size - 12}
                  y={TRACE_BOX.y + traceTransform.toScreenY(0) - 6}
                  textAnchor="end"
                  fill="var(--math-axis-label)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {axis1Label}
                </text>
                <text
                  x={TRACE_BOX.x + traceTransform.toScreenX(0) + 8}
                  y={TRACE_BOX.y + 15}
                  textAnchor="start"
                  fill="var(--math-axis-label)"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {axis2Label}
                </text>
              </g>

              {/* Trace classification pill below trace box */}
              <rect
                x={TRACE_BOX.x}
                y={TRACE_BOX.y + TRACE_BOX.size + 16}
                width={TRACE_BOX.size}
                height={32}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={TRACE_BOX.x + TRACE_BOX.size / 2}
                y={TRACE_BOX.y + TRACE_BOX.size + 36}
                textAnchor="middle"
                fill="var(--math-tangent)"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {traceEval.label}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>{presetMeta.label}</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              Cutting plane {sliceAxis} = {formatNum(cSlice, 2)} & conic trace
            </span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Trace plane level {sliceAxis} = c</span>
              <span className="mono-val">{formatNum(cSlice, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2}
              max={2}
              step={0.05}
              value={cSlice}
              onChange={(e) => {
                setCSlice(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
          <label className="control-field">
            <div className="control-label-row">
              <span>Shape parameter a</span>
              <span className="mono-val">{formatNum(aParam, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.8}
              max={2}
              step={0.05}
              value={aParam}
              onChange={(e) => {
                setAParam(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Quadric Surfaces & Trace Lab</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Surface</span>
            <span className="mono-val">{presetMeta.label}</span>
          </div>
          <div className="readout-row">
            <span>Canonical equation</span>
            <MathTex tex={presetMeta.equationTex} />
          </div>
          <div className="readout-row">
            <span>Parameters</span>
            <MathTex
              tex={String.raw`a = ${formatNum(aParam, 2)},\; b = ${formatNum(presetMeta.b, 1)},\; c = ${formatNum(presetMeta.c, 1)}`}
            />
          </div>
          <div className="readout-row">
            <span>Trace plane</span>
            <MathTex tex={String.raw`${sliceAxis} = ${formatNum(cSlice, 2)}`} />
          </div>
          <div className="readout-row">
            <span>Cross-section</span>
            <span className="mono-val">{traceEval.label}</span>
          </div>
        </div>

        <div className="insight-callout">{insightText}</div>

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

export default QuadricSurfacesViz;
