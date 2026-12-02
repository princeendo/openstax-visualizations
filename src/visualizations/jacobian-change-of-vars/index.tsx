import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import {
  buildPolylinePath,
  clamp,
  createPlotTransform,
  formatNum,
} from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  evaluateProbeCell,
  getDomainConfig,
  sampleMappedGridLines,
  type TransformPreset,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const PANE_W = 370;
const PANE_H = 420;
const LEFT_X = 15;
const RIGHT_X = 415;
const PANE_Y = 65;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: TransformPreset;
  u0: number;
  v0: number;
  cellSize: number;
  a: number;
  b: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'linear-uniform',
    title: '1. Linear map stretches all cells identically',
    description:
      'In Linear Shear & Scale, drag the probe cell anywhere on (u, v): every square maps to the exact same parallelogram with constant |det J| = |ab − 0.18|.',
    preset: 'linear',
    u0: 0.2,
    v0: 0.2,
    cellSize: 0.4,
    a: 1.2,
    b: 0.9,
  },
  {
    id: 'polar-det-r',
    title: '2. Polar transformation reproduces det J = r',
    description:
      'Switch to Polar T(r, θ) = (r cos θ, r sin θ) and slide r = u₀ outward from 0.5 to 2.0: the θ-arc grows proportionally to r, scaling area by |det J| = r.',
    preset: 'polar',
    u0: 1.75,
    v0: 0.75,
    cellSize: 0.35,
    a: 1.2,
    b: 0.9,
  },
  {
    id: 'det-zero-collapse',
    title: '3. Area collapses where partial columns align (det J = 0)',
    description:
      'When columns T_u and T_v become collinear—here a = 0.6, b = 0.3 (or at (0, 0) in the Parabolic map)—the parallelogram squashes flat to area 0!',
    preset: 'linear',
    u0: 0.2,
    v0: 0.2,
    cellSize: 0.4,
    a: 0.6,
    b: 0.3,
  },
];

export function JacobianChangeOfVarsViz() {
  const [preset, setPreset] = useState<TransformPreset>('polar');
  const [u0, setU0] = useState(1.35);
  const [v0, setV0] = useState(0.7);
  const [cellSize, setCellSize] = useState(0.36);
  const [a, setA] = useState(1.2);
  const [b, setB] = useState(0.9);
  const [draggingProbe, setDraggingProbe] = useState(false);
  const [activePromptId, setActivePromptId] = useState('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragOffsetRef = useRef<{ du: number; dv: number }>({ du: 0, dv: 0 });
  const activePointerId = useRef<number | null>(null);

  const cfg = useMemo(() => getDomainConfig(preset), [preset]);
  const uvTransform = useMemo(
    () => createPlotTransform(cfg.uvBounds, PANE_W, PANE_H),
    [cfg],
  );
  const xyTransform = useMemo(
    () => createPlotTransform(cfg.xyBounds, PANE_W, PANE_H),
    [cfg],
  );

  const params = useMemo(() => ({ preset, a, b }), [preset, a, b]);
  const probe = useMemo(
    () => evaluateProbeCell(u0, v0, cellSize, cellSize, params),
    [u0, v0, cellSize, params],
  );

  const mappedGrid = useMemo(() => sampleMappedGridLines(params, 32), [params]);

  const mappedUPaths = useMemo(
    () =>
      mappedGrid.uConstCurves.map((pts) => buildPolylinePath(pts, xyTransform)),
    [mappedGrid, xyTransform],
  );
  const mappedVPaths = useMemo(
    () =>
      mappedGrid.vConstCurves.map((pts) => buildPolylinePath(pts, xyTransform)),
    [mappedGrid, xyTransform],
  );

  // Domain probe rect screen coords (inside left pane)
  const probeLeftX = uvTransform.toScreenX(probe.u0);
  const probeRightX = uvTransform.toScreenX(probe.u0 + probe.du);
  const probeTopY = uvTransform.toScreenY(probe.v0 + probe.dv);
  const probeBottomY = uvTransform.toScreenY(probe.v0);

  // Warped boundary polygon points (inside right pane)
  const warpedPolygonPoints = useMemo(
    () =>
      probe.warpedBoundary
        .map(
          (pt) =>
            `${xyTransform.toScreenX(pt.x).toFixed(1)},${xyTransform.toScreenY(pt.y).toFixed(1)}`,
        )
        .join(' '),
    [probe.warpedBoundary, xyTransform],
  );

  const parallelogramPoints = useMemo(
    () =>
      probe.parallelogramCorners
        .map(
          (pt) =>
            `${xyTransform.toScreenX(pt.x).toFixed(1)},${xyTransform.toScreenY(pt.y).toFixed(1)}`,
        )
        .join(' '),
    [probe.parallelogramCorners, xyTransform],
  );

  const imgOrigin = {
    x: xyTransform.toScreenX(probe.origin.x),
    y: xyTransform.toScreenY(probe.origin.y),
  };
  const imgTuTip = {
    x: xyTransform.toScreenX(probe.origin.x + probe.tuVec.x),
    y: xyTransform.toScreenY(probe.origin.y + probe.tuVec.y),
  };
  const imgTvTip = {
    x: xyTransform.toScreenX(probe.origin.x + probe.tvVec.x),
    y: xyTransform.toScreenY(probe.origin.y + probe.tvVec.y),
  };
  const tuArrow = arrowHead2D(imgOrigin, imgTuTip, 8);
  const tvArrow = arrowHead2D(imgOrigin, imgTvTip, 8);

  const clientToUV = (event: PointerEvent<Element>) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const svgX = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    const svgY = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const localX = svgX - LEFT_X;
    const localY = svgY - PANE_Y;
    return {
      u: uvTransform.toWorldX(localX),
      v: uvTransform.toWorldY(localY),
    };
  };

  const handleLeftPanePointerDown = (event: PointerEvent<SVGGElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const pt = clientToUV(event);
    if (!pt) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    activePointerId.current = event.pointerId;
    setDraggingProbe(true);
    setActivePromptId('');

    const insideCell =
      pt.u >= probe.u0 &&
      pt.u <= probe.u0 + probe.du &&
      pt.v >= probe.v0 &&
      pt.v <= probe.v0 + probe.dv;

    if (insideCell) {
      dragOffsetRef.current = { du: pt.u - probe.u0, dv: pt.v - probe.v0 };
    } else {
      dragOffsetRef.current = { du: probe.du * 0.5, dv: probe.dv * 0.5 };
      setU0(clamp(pt.u - probe.du * 0.5, cfg.uRange[0], cfg.uRange[1] - probe.du));
      setV0(clamp(pt.v - probe.dv * 0.5, cfg.vRange[0], cfg.vRange[1] - probe.dv));
    }
  };

  const handleLeftPanePointerMove = (event: PointerEvent<SVGGElement>) => {
    if (activePointerId.current !== event.pointerId) return;
    const pt = clientToUV(event);
    if (!pt) return;
    setU0(
      clamp(
        pt.u - dragOffsetRef.current.du,
        cfg.uRange[0],
        cfg.uRange[1] - probe.du,
      ),
    );
    setV0(
      clamp(
        pt.v - dragOffsetRef.current.dv,
        cfg.vRange[0],
        cfg.vRange[1] - probe.dv,
      ),
    );
  };

  const endLeftPaneDrag = (event: PointerEvent<SVGGElement>) => {
    if (activePointerId.current !== event.pointerId) return;
    activePointerId.current = null;
    setDraggingProbe(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handlePresetChange = (next: TransformPreset) => {
    setPreset(next);
    setActivePromptId('');
    if (next === 'polar') {
      setU0(1.35);
      setV0(0.7);
    } else if (next === 'parabolic') {
      setU0(0.65);
      setV0(0.45);
    } else {
      setU0(0.2);
      setV0(0.2);
    }
  };

  const applyPrompt = (p: DiscoveryPrompt) => {
    setPreset(p.preset);
    setU0(p.u0);
    setV0(p.v0);
    setCellSize(p.cellSize);
    setA(p.a);
    setB(p.b);
    setActivePromptId(p.id);
  };

  const insightText = useMemo(() => {
    if (probe.jacobian.absDet < 0.04) {
      return `Notice |det J| ≈ ${formatNum(probe.jacobian.absDet, 2)}! Partial columns T_u and T_v nearly align, collapsing the 2D patch down toward a 1D sliver.`;
    }
    if (preset === 'polar') {
      return `For Polar coordinates, |det J| = r = ${formatNum(probe.u0, 2)}. Moving radially outward stretches the θ-arc linearly, scaling area by r du dv.`;
    }
    if (preset === 'parabolic') {
      return `Near the origin (0, 0), |det J| = 0.49(u² + v²) shrinks to 0; farther out, the conformal map preserves right angles while scaling area by ${formatNum(probe.jacobian.absDet, 2)}×.`;
    }
    return `Every cell of area ${formatNum(probe.domainArea, 3)} maps to a parallelogram of area ${formatNum(probe.parallelogramArea, 3)} = |det J| Δu Δv regardless of where you drag it.`;
  }, [probe, preset]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Transformation preset">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'linear' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('linear')}
            >
              Linear Shear & Scale
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'polar' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('polar')}
            >
              Polar Transformation
            </button>
            <button
              type="button"
              className={`btn btn-sm preset-chip ${preset === 'parabolic' ? 'is-selected is-active' : ''}`}
              onClick={() => handlePresetChange('parabolic')}
            >
              Parabolic Conformal Map
            </button>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => handlePresetChange(preset)}
          >
            Reset Probe
          </button>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Dual-pane Jacobian change of variables visualization"
          >
            <defs>
              <clipPath id="uv-pane-clip">
                <rect x={0} y={0} width={PANE_W} height={PANE_H} rx={8} />
              </clipPath>
              <clipPath id="xy-pane-clip">
                <rect x={0} y={0} width={PANE_W} height={PANE_H} rx={8} />
              </clipPath>
            </defs>

            {/* Pane Header Pills */}
            <g transform={`translate(${LEFT_X + PANE_W * 0.5}, 34)`} pointerEvents="none">
              <rect
                x={-135}
                y={-14}
                width={270}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={0}
                y={3}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                (u, v) Domain — drag cell
              </text>
            </g>

            <g transform={`translate(${RIGHT_X + PANE_W * 0.5}, 34)`} pointerEvents="none">
              <rect
                x={-135}
                y={-14}
                width={270}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={0}
                y={3}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                (x, y) = T(u, v) Image
              </text>
            </g>

            {/* LEFT PANE: (u, v) Domain */}
            <g
              transform={`translate(${LEFT_X}, ${PANE_Y})`}
              style={{ cursor: draggingProbe ? 'grabbing' : 'grab' }}
              onPointerDown={handleLeftPanePointerDown}
              onPointerMove={handleLeftPanePointerMove}
              onPointerUp={endLeftPaneDrag}
              onPointerCancel={endLeftPaneDrag}
            >
              <g clipPath="url(#uv-pane-clip)">
                <rect
                  x={0}
                  y={0}
                  width={PANE_W}
                  height={PANE_H}
                  fill="var(--math-canvas-bg)"
                />
                <PlotGrid transform={uvTransform} xLabel="u" yLabel="v" />

                {/* Sampled rectangular domain grid lines */}
                {cfg.uLines.map((uVal, i) => {
                  const sx = uvTransform.toScreenX(uVal);
                  const sy1 = uvTransform.toScreenY(cfg.vRange[0]);
                  const sy2 = uvTransform.toScreenY(cfg.vRange[1]);
                  return (
                    <line
                      key={`ugrid-${i}`}
                      x1={sx}
                      y1={sy1}
                      x2={sx}
                      y2={sy2}
                      stroke="var(--math-curve)"
                      strokeWidth={1.2}
                      strokeOpacity={0.34}
                    />
                  );
                })}
                {cfg.vLines.map((vVal, i) => {
                  const sy = uvTransform.toScreenY(vVal);
                  const sx1 = uvTransform.toScreenX(cfg.uRange[0]);
                  const sx2 = uvTransform.toScreenX(cfg.uRange[1]);
                  return (
                    <line
                      key={`vgrid-${i}`}
                      x1={sx1}
                      y1={sy}
                      x2={sx2}
                      y2={sy}
                      stroke="var(--math-secant)"
                      strokeWidth={1.2}
                      strokeOpacity={0.34}
                    />
                  );
                })}

                {/* Highlighted draggable probe cell */}
                <rect
                  x={probeLeftX}
                  y={probeTopY}
                  width={Math.max(2, probeRightX - probeLeftX)}
                  height={Math.max(2, probeBottomY - probeTopY)}
                  fill="var(--math-tangent)"
                  fillOpacity={0.28}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.4}
                />
                <line
                  x1={probeLeftX}
                  y1={probeBottomY}
                  x2={probeRightX}
                  y2={probeBottomY}
                  stroke="var(--math-curve)"
                  strokeWidth={3}
                />
                <line
                  x1={probeLeftX}
                  y1={probeBottomY}
                  x2={probeLeftX}
                  y2={probeTopY}
                  stroke="var(--math-secant)"
                  strokeWidth={3}
                />
                <circle
                  cx={probeLeftX}
                  cy={probeBottomY}
                  r={5.5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.8}
                />
              </g>
              <rect
                x={0}
                y={0}
                width={PANE_W}
                height={PANE_H}
                rx={8}
                fill="none"
                stroke="var(--math-callout-border)"
                strokeWidth={1.4}
              />
            </g>

            {/* Mapping badge between panes */}
            <g transform="translate(400, 275)" pointerEvents="none">
              <circle
                cx={0}
                cy={0}
                r={15}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                T→
              </text>
            </g>

            {/* RIGHT PANE: (x, y) Image */}
            <g transform={`translate(${RIGHT_X}, ${PANE_Y})`}>
              <g clipPath="url(#xy-pane-clip)">
                <rect
                  x={0}
                  y={0}
                  width={PANE_W}
                  height={PANE_H}
                  fill="var(--math-canvas-bg)"
                />
                <PlotGrid transform={xyTransform} xLabel="x" yLabel="y" />

                {/* Mapped curvilinear grid */}
                {mappedUPaths.map((d, i) => (
                  <path
                    key={`mu-${i}`}
                    d={d}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={1.25}
                    strokeOpacity={0.34}
                  />
                ))}
                {mappedVPaths.map((d, i) => (
                  <path
                    key={`mv-${i}`}
                    d={d}
                    fill="none"
                    stroke="var(--math-secant)"
                    strokeWidth={1.25}
                    strokeOpacity={0.34}
                  />
                ))}

                {/* True curvilinear warped cell */}
                <polygon
                  points={warpedPolygonPoints}
                  fill="var(--math-area)"
                  fillOpacity={0.35}
                  stroke="var(--math-tangent)"
                  strokeWidth={2.2}
                />

                {/* Tangent Jacobian parallelogram */}
                <polygon
                  points={parallelogramPoints}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                />

                {/* Basis column vectors T_u du and T_v dv */}
                <line
                  x1={imgOrigin.x}
                  y1={imgOrigin.y}
                  x2={imgTuTip.x}
                  y2={imgTuTip.y}
                  stroke="var(--math-curve)"
                  strokeWidth={2.8}
                  strokeLinecap="round"
                />
                {tuArrow && <polygon points={tuArrow} fill="var(--math-curve)" />}

                <line
                  x1={imgOrigin.x}
                  y1={imgOrigin.y}
                  x2={imgTvTip.x}
                  y2={imgTvTip.y}
                  stroke="var(--math-secant)"
                  strokeWidth={2.8}
                  strokeLinecap="round"
                />
                {tvArrow && <polygon points={tvArrow} fill="var(--math-secant)" />}

                <circle
                  cx={imgOrigin.x}
                  cy={imgOrigin.y}
                  r={5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.6}
                />
              </g>
              <rect
                x={0}
                y={0}
                width={PANE_W}
                height={PANE_H}
                rx={8}
                fill="none"
                stroke="var(--math-callout-border)"
                strokeWidth={1.4}
              />
            </g>

            {/* Footer area comparison pill */}
            <g transform="translate(400, 518)" pointerEvents="none">
              <rect
                x={-230}
                y={-15}
                width={460}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={0}
                y={3}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`ΔuΔv = ${formatNum(probe.domainArea, 3)}  |  |det J| = ${formatNum(probe.jacobian.absDet, 2)}  |  Warped ≈ ${formatNum(probe.warpedArea, 3)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Warped cell T(R)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>Tangent vector T_u Δu</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Tangent vector T_v Δv & parallelogram</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Probe cell boundary</span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Cell size Δu = Δv</span>
              <span className="mono-val">{formatNum(cellSize, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0.14}
              max={0.62}
              step={0.02}
              value={cellSize}
              onChange={(e) => {
                setCellSize(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          {preset === 'linear' ? (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Linear scale a (x_u)</span>
                  <span className="mono-val">{formatNum(a, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0.2}
                  max={1.8}
                  step={0.05}
                  value={a}
                  onChange={(e) => {
                    setA(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Linear scale b (y_v)</span>
                  <span className="mono-val">{formatNum(b, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={0.2}
                  max={1.8}
                  step={0.05}
                  value={b}
                  onChange={(e) => {
                    setB(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>{preset === 'polar' ? 'Radius r = u₀' : 'Coordinate u₀'}</span>
                  <span className="mono-val">{formatNum(probe.u0, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={cfg.uRange[0]}
                  max={Number((cfg.uRange[1] - probe.du).toFixed(2))}
                  step={0.03}
                  value={probe.u0}
                  onChange={(e) => {
                    setU0(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
              <label className="control-field">
                <div className="control-label-row">
                  <span>{preset === 'polar' ? 'Angle θ = v₀' : 'Coordinate v₀'}</span>
                  <span className="mono-val">{formatNum(probe.v0, 2)}</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={cfg.vRange[0]}
                  max={Number((cfg.vRange[1] - probe.dv).toFixed(2))}
                  step={0.03}
                  value={probe.v0}
                  onChange={(e) => {
                    setV0(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Jacobian Area Stretch |det J|</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Jacobian matrix</span>
            <MathTex
              tex={String.raw`J = \begin{bmatrix} ${formatNum(probe.jacobian.xu, 2)} & ${formatNum(probe.jacobian.xv, 2)} \\ ${formatNum(probe.jacobian.yu, 2)} & ${formatNum(probe.jacobian.yv, 2)} \end{bmatrix}`}
            />
          </div>
          <div className="readout-row">
            <span>Scale factor</span>
            <MathTex
              tex={String.raw`\det J = ${formatNum(probe.jacobian.det, 3)},\;\; |\det J| = ${formatNum(probe.jacobian.absDet, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Domain cell</span>
            <MathTex
              tex={String.raw`\Delta u\,\Delta v = ${formatNum(probe.domainArea, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Mapped area</span>
            <MathTex
              tex={String.raw`|\det J|\Delta u\,\Delta v = ${formatNum(probe.parallelogramArea, 3)} \approx ${formatNum(probe.warpedArea, 3)}`}
            />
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

export default JacobianChangeOfVarsViz;
