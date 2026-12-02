import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import { build3DPolylinePath, project3D, type Camera3D, type Vec3 } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  BASE_COORD_MAX,
  BASE_COORD_MIN,
  STEP_MAX,
  STEP_MIN,
  TANGENT_PLANE_PRESETS,
  ZOOM_MAX,
  ZOOM_MIN,
  buildLocalSurfaceAndPlaneQuads,
  clampTangentPlaneInputs,
  evaluateTangentPlane,
  getTangentPlanePreset,
  type TangentPlanePresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: TangentPlanePresetId;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  zoom: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'small-step-error',
    title: '1. Halve the step & watch error drop 4×',
    description:
      'Near (0.8, 0.6) on the Elliptic Hill, Δx = 0.20, Δy = 0.15 keeps |Δz − dz| tiny because the error scales like O(Δx² + Δy²).',
    preset: 'elliptic-hill',
    x0: 0.8,
    y0: 0.6,
    dx: 0.2,
    dy: 0.15,
    zoom: 1.5,
  },
  {
    id: 'zoom-flattens',
    title: '2. Zoom in 4× until curvature melts away',
    description:
      'At 4× magnification centered on P, the zoomed Sine Wave hugs its tangent plane L(x, y) almost like a flat sheet.',
    preset: 'sine-wave',
    x0: 0.4,
    y0: 0.3,
    dx: 0.25,
    dy: 0.2,
    zoom: 4,
  },
  {
    id: 'level-tangent',
    title: '3. Walk along a level-curve tangent (dz = 0)',
    description:
      'At (1.0, 0.5) on the Saddle Sheet, f_x = 0.90 and f_y = −0.45. Stepping (0.30, 0.60) satisfies dz = 0, while curvature creates a small Δz.',
    preset: 'saddle-sheet',
    x0: 1.0,
    y0: 0.5,
    dx: 0.3,
    dy: 0.6,
    zoom: 1.5,
  },
];

export function TangentPlaneApproxViz() {
  const initialPreset = getTangentPlanePreset('elliptic-hill');
  const [preset, setPreset] = useState<TangentPlanePresetId>('elliptic-hill');
  const [x0, setX0] = useState<number>(initialPreset.defaultX0);
  const [y0, setY0] = useState<number>(initialPreset.defaultY0);
  const [dx, setDx] = useState<number>(initialPreset.defaultDx);
  const [dy, setDy] = useState<number>(initialPreset.defaultDy);
  const [zoom, setZoom] = useState<number>(initialPreset.defaultZoom);
  const [activePromptId, setActivePromptId] = useState<string>('');
  const [draggingStep, setDraggingStep] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const stepDragRef = useRef<{
    pointerId: number;
    lastSx: number;
    lastSy: number;
  } | null>(null);

  const { yaw, pitch, resetView, orbitHandlers, isOrbiting } = useOrbitCamera({
    yaw: 0.72,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 82,
      cx: 400,
      cy: 280,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const ev = useMemo(
    () => evaluateTangentPlane(preset, x0, y0, dx, dy),
    [preset, x0, y0, dx, dy],
  );

  const uStep = ev.dx * zoom;
  const vStep = ev.dy * zoom;
  const surfaceHalfExtent = clamp(
    Math.max(2.05, Math.abs(uStep) + 0.3, Math.abs(vStep) + 0.3),
    2.05,
    2.85,
  );
  const planeHalfExtent = 1.75;

  const quads = useMemo(
    () =>
      buildLocalSurfaceAndPlaneQuads(
        preset,
        ev.x0,
        ev.y0,
        zoom,
        camera,
        surfaceHalfExtent,
        planeHalfExtent,
      ),
    [preset, ev.x0, ev.y0, zoom, camera, surfaceHalfExtent],
  );

  const tangentOutlinePath = useMemo(() => {
    const r = planeHalfExtent;
    const zPlane = (u: number, v: number) => clamp(ev.fx0 * u + ev.fy0 * v, -2.75, 2.75);
    const corners: Vec3[] = [
      { x: -r, y: -r, z: zPlane(-r, -r) },
      { x: r, y: -r, z: zPlane(r, -r) },
      { x: r, y: r, z: zPlane(r, r) },
      { x: -r, y: r, z: zPlane(-r, r) },
      { x: -r, y: -r, z: zPlane(-r, -r) },
    ];
    return build3DPolylinePath(corners, camera);
  }, [ev.fx0, ev.fy0, camera]);

  // Local zoomed coordinates for key points
  const wL = clamp(ev.dz * zoom, -3.1, 3.1);
  const wF = clamp(ev.deltaZ * zoom, -3.1, 3.1);

  const ptOrigin = project3D({ x: 0, y: 0, z: 0 }, camera);
  const ptStepX = project3D({ x: uStep, y: 0, z: 0 }, camera);
  const ptStepBase = project3D({ x: uStep, y: vStep, z: 0 }, camera);
  const ptPlaneL = project3D({ x: uStep, y: vStep, z: wL }, camera);
  const ptSurfaceQ = project3D({ x: uStep, y: vStep, z: wF }, camera);

  const selectPreset = (nextId: TangentPlanePresetId) => {
    const meta = getTangentPlanePreset(nextId);
    setPreset(nextId);
    setX0(meta.defaultX0);
    setY0(meta.defaultY0);
    setDx(meta.defaultDx);
    setDy(meta.defaultDy);
    setZoom(meta.defaultZoom);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setX0(prompt.x0);
    setY0(prompt.y0);
    setDx(prompt.dx);
    setDy(prompt.dy);
    setZoom(prompt.zoom);
    setActivePromptId(prompt.id);
  };

  const handleHalveStep = () => {
    setDx((prev) => Number((prev * 0.5).toFixed(3)));
    setDy((prev) => Number((prev * 0.5).toFixed(3)));
    setActivePromptId('');
  };

  const getSvgPoint = (event: PointerEvent<Element>) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 400, sy: 275 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((event.clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const onStepHandleDown = (event: PointerEvent<SVGCircleElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { sx, sy } = getSvgPoint(event);
    stepDragRef.current = { pointerId: event.pointerId, lastSx: sx, lastSy: sy };
    setDraggingStep(true);
    setActivePromptId('');
  };

  const onStepHandleMove = (event: PointerEvent<SVGCircleElement>) => {
    const state = stepDragRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const { sx, sy } = getSvgPoint(event);
    const dsx = sx - state.lastSx;
    const dsy = sy - state.lastSy;
    state.lastSx = sx;
    state.lastSy = sy;

    const eps = 0.01;
    const p0 = project3D({ x: uStep, y: vStep, z: 0 }, camera);
    const px = project3D({ x: uStep + eps, y: vStep, z: 0 }, camera);
    const py = project3D({ x: uStep, y: vStep + eps, z: 0 }, camera);

    const ax = (px.x - p0.x) / eps;
    const ay = (px.y - p0.y) / eps;
    const bx = (py.x - p0.x) / eps;
    const by = (py.y - p0.y) / eps;
    const det = ax * by - bx * ay;

    if (Math.abs(det) > 25) {
      const du = (by * dsx - bx * dsy) / det;
      const dv = (-ay * dsx + ax * dsy) / det;
      const next = clampTangentPlaneInputs(
        x0,
        y0,
        dx + du / zoom,
        dy + dv / zoom,
        zoom,
      );
      setDx(Number(next.dx.toFixed(3)));
      setDy(Number(next.dy.toFixed(3)));
    }
  };

  const onStepHandleUp = (event: PointerEvent<SVGCircleElement>) => {
    const state = stepDragRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    event.stopPropagation();
    stepDragRef.current = null;
    setDraggingStep(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const errorMidY = (ptPlaneL.y + ptSurfaceQ.y) / 2;
  const errorMidX = ptSurfaceQ.x;
  const showErrorCallout = Math.abs(ptSurfaceQ.y - ptPlaneL.y) > 8;
  const errorBadgeText = `|Δz - dz| = ${formatNum(ev.error, 4)}`;
  const errorBadgeWidth = Math.max(132, errorBadgeText.length * 7.6 + 28);
  const badgeOnRight = errorMidX < 560;
  const errorBadgeX = badgeOnRight
    ? errorMidX + 14
    : errorMidX - errorBadgeWidth - 14;

  const insightMessage = useMemo(() => {
    if (Math.abs(ev.dz) < 0.015 && ev.stepLength > 0.08) {
      return `Your step (Δx, Δy) is nearly perpendicular to ∇f = (${formatNum(ev.fx0, 2)}, ${formatNum(ev.fy0, 2)}), so the tangent plane predicts dz ≈ 0 while surface curvature still bends by Δz = ${formatNum(ev.deltaZ, 4)}.`;
    }
    if (zoom >= 3.2) {
      return `At ${formatNum(zoom, 1)}× magnification around P, the quadratic remainder shrinks relative to the viewport so the surface looks nearly flat against its tangent plane.`;
    }
    if (ev.stepLength < 0.28) {
      return `Small step |Δr| = ${formatNum(ev.stepLength, 2)}: linear prediction dz = ${formatNum(ev.dz, 4)} tracks exact Δz = ${formatNum(ev.deltaZ, 4)} within ${formatNum(ev.error, 5)}.`;
    }
    return `Tangent plane predicts dz = ${formatNum(ev.dz, 4)} while exact surface changes by Δz = ${formatNum(ev.deltaZ, 4)} — try halving the step or zooming in toward P.`;
  }, [ev, zoom]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose surface preset">
            {TANGENT_PLANE_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => selectPreset(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleHalveStep}
              aria-label="Halve step dx and dy"
            >
              Halve Step
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={resetView}
            >
              Reset View
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => selectPreset(preset)}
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
            style={{ cursor: draggingStep ? 'grabbing' : isOrbiting ? 'grabbing' : 'grab' }}
            aria-label="Interactive 3D tangent plane linear approximation stage"
            {...orbitHandlers}
          >
            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            <Axes3D
              camera={camera}
              xRange={[-2.2, 2.2]}
              yRange={[-2.2, 2.2]}
              zRange={[-2.1, 2.1]}
              labels={{ x: 'Δx', y: 'Δy', z: 'Δz' }}
            />

            {/* Depth-sorted surface and tangent plane quads */}
            <g>
              {quads.map((q, idx) =>
                q.kind === 'surface' ? (
                  <polygon
                    key={`s-${idx}`}
                    points={q.svgPoints}
                    fill="var(--math-area)"
                    fillOpacity={0.22 + 0.56 * q.shade}
                    stroke="var(--math-area)"
                    strokeOpacity={0.28}
                    strokeWidth={0.65}
                  />
                ) : (
                  <polygon
                    key={`p-${idx}`}
                    points={q.svgPoints}
                    fill="var(--math-secant)"
                    fillOpacity={0.14 + 0.1 * q.shade}
                    stroke="var(--math-secant)"
                    strokeOpacity={0.42}
                    strokeWidth={0.75}
                  />
                ),
              )}
            </g>

            {/* Crisp border around tangent plane patch */}
            {tangentOutlinePath && (
              <path
                d={tangentOutlinePath}
                fill="none"
                stroke="var(--math-secant)"
                strokeWidth={1.8}
                strokeOpacity={0.85}
              />
            )}

            {/* Horizontal displacement legs in local z = 0 plane */}
            <line
              x1={ptOrigin.x}
              y1={ptOrigin.y}
              x2={ptStepX.x}
              y2={ptStepX.y}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            <line
              x1={ptStepX.x}
              y1={ptStepX.y}
              x2={ptStepBase.x}
              y2={ptStepBase.y}
              stroke="var(--math-delta-stroke)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            <line
              x1={ptOrigin.x}
              y1={ptOrigin.y}
              x2={ptStepBase.x}
              y2={ptStepBase.y}
              stroke="var(--math-axis)"
              strokeWidth={1.4}
              strokeDasharray="3 3"
              opacity={0.75}
            />

            {/* Segment on tangent plane from P to L */}
            <line
              x1={ptOrigin.x}
              y1={ptOrigin.y}
              x2={ptPlaneL.x}
              y2={ptPlaneL.y}
              stroke="var(--math-secant)"
              strokeWidth={2.4}
              strokeLinecap="round"
            />

            {/* Vertical comparison pole at (x0+dx, y0+dy) */}
            <line
              x1={ptStepBase.x}
              y1={ptStepBase.y}
              x2={ptPlaneL.x}
              y2={ptPlaneL.y}
              stroke="var(--math-secant)"
              strokeWidth={2.4}
              strokeDasharray="3 2"
            />
            <line
              x1={ptStepBase.x}
              y1={ptStepBase.y}
              x2={ptSurfaceQ.x}
              y2={ptSurfaceQ.y}
              stroke="var(--math-curve)"
              strokeWidth={2.2}
              strokeOpacity={0.75}
            />

            {/* Error gap |Δz - dz| between L and Q */}
            <line
              x1={ptPlaneL.x}
              y1={ptPlaneL.y}
              x2={ptSurfaceQ.x}
              y2={ptSurfaceQ.y}
              stroke="var(--math-tangent)"
              strokeWidth={4.4}
              strokeLinecap="round"
            />

            {/* Base point P(x0, y0, z0) */}
            <circle
              cx={ptOrigin.x}
              cy={ptOrigin.y}
              r={6.5}
              fill="var(--math-handle-p)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2.2}
            />
            <g transform={`translate(${ptOrigin.x - 24}, ${ptOrigin.y - 26})`}>
              <rect
                x={0}
                y={0}
                width={38}
                height={20}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={19}
                y={14}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize={11.5}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                P
              </text>
            </g>

            {/* Draggable horizontal step handle on z = z0 plane */}
            <circle
              cx={ptStepBase.x}
              cy={ptStepBase.y}
              r={13}
              fill="transparent"
              style={{ cursor: 'move' }}
              onPointerDown={onStepHandleDown}
              onPointerMove={onStepHandleMove}
              onPointerUp={onStepHandleUp}
              onPointerCancel={onStepHandleUp}
            />
            <circle
              cx={ptStepBase.x}
              cy={ptStepBase.y}
              r={5.8}
              fill="var(--math-handle-q)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2}
              pointerEvents="none"
            />

            {/* Tangent plane prediction point L */}
            <circle
              cx={ptPlaneL.x}
              cy={ptPlaneL.y}
              r={5.2}
              fill="var(--math-secant)"
              stroke="var(--math-handle-ring)"
              strokeWidth={1.8}
            />
            <text
              x={ptPlaneL.x + 10}
              y={ptPlaneL.y + 4}
              fill="var(--math-secant)"
              fontSize={11.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              L
            </text>

            {/* Exact surface point Q */}
            <circle
              cx={ptSurfaceQ.x}
              cy={ptSurfaceQ.y}
              r={5.8}
              fill="var(--math-curve)"
              stroke="var(--math-handle-ring)"
              strokeWidth={2}
            />
            <text
              x={ptSurfaceQ.x + 10}
              y={ptSurfaceQ.y - 6}
              fill="var(--math-curve)"
              fontSize={11.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              Q
            </text>

            {/* Error callout pill */}
            {showErrorCallout && (
              <g transform={`translate(${errorBadgeX}, ${errorMidY - 12})`}>
                <rect
                  x={0}
                  y={0}
                  width={errorBadgeWidth}
                  height={24}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1.2}
                />
                <text
                  x={errorBadgeWidth / 2}
                  y={16}
                  textAnchor="middle"
                  fill="var(--math-tangent)"
                  fontSize={11}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  {errorBadgeText}
                </text>
              </g>
            )}

            {/* Top-left centered zoom status badge */}
            <g transform="translate(16, 16)">
              <rect
                x={0}
                y={0}
                width={268}
                height={26}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={134}
                y={17}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize={11}
                fontFamily="var(--font-mono)"
              >
                {`P(${formatNum(ev.x0, 2)}, ${formatNum(ev.y0, 2)}, ${formatNum(ev.z0, 2)}) · Zoom ${formatNum(zoom, 1)}×`}
              </text>
            </g>

            {/* Bottom hint */}
            <g transform="translate(16, 512)">
              <rect
                x={0}
                y={0}
                width={305}
                height={24}
                rx={6}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
              />
              <text
                x={152.5}
                y={16}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize={10.8}
                fontFamily="var(--font-mono)"
              >
                Drag stage to orbit · Drag gold dot to step (Δx, Δy)
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Surface <MathTex tex="z = f(x,y)" /></span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Tangent plane <MathTex tex="L(x,y)" /> (<MathTex tex="dz" />)</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>Exact jump <MathTex tex="\Delta z" /></span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Error gap <MathTex tex="|\Delta z - dz|" /></span>
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Base <MathTex tex="x_0" /></span>
              <span className="mono-val">{formatNum(ev.x0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={BASE_COORD_MIN}
              max={BASE_COORD_MAX}
              step={0.05}
              value={ev.x0}
              onChange={(e) => {
                setX0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Base <MathTex tex="y_0" /></span>
              <span className="mono-val">{formatNum(ev.y0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={BASE_COORD_MIN}
              max={BASE_COORD_MAX}
              step={0.05}
              value={ev.y0}
              onChange={(e) => {
                setY0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Zoom around <MathTex tex="P" /></span>
              <span className="mono-val">{formatNum(zoom, 1)}×</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={0.1}
              value={zoom}
              onChange={(e) => {
                setZoom(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step <MathTex tex="\Delta x = dx" /></span>
              <span className="mono-val">{formatNum(ev.dx, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={STEP_MIN}
              max={STEP_MAX}
              step={0.05}
              value={ev.dx}
              onChange={(e) => {
                setDx(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Step <MathTex tex="\Delta y = dy" /></span>
              <span className="mono-val">{formatNum(ev.dy, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={STEP_MIN}
              max={STEP_MAX}
              step={0.05}
              value={ev.dy}
              onChange={(e) => {
                setDy(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Smooth Surfaces Flatten Into Planes Locally</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Surface</span>
            <MathTex tex={ev.preset.tex} />
          </div>
          <div className="readout-row">
            <span>Partials at <MathTex tex="P" /></span>
            <MathTex
              tex={String.raw`f_x=${formatNum(ev.fx0, 2)},\; f_y=${formatNum(ev.fy0, 2)}`}
            />
          </div>
          <div className="readout-row">
            <span>Total differential</span>
            <MathTex tex={String.raw`dz = f_x\,\Delta x + f_y\,\Delta y = ${formatNum(ev.dz, 4)}`} />
          </div>
          <div className="readout-row">
            <span>Exact surface jump</span>
            <MathTex tex={String.raw`\Delta z = ${formatNum(ev.deltaZ, 4)}`} />
          </div>
          <div className="readout-row">
            <span>Linearization error</span>
            <MathTex tex={String.raw`|\Delta z - dz| = ${formatNum(ev.error, 5)}`} />
          </div>
        </div>

        <div className="insight-callout">{insightMessage}</div>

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

export default TangentPlaneApproxViz;
