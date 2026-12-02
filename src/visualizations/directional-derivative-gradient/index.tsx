import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D, build3DPolylinePath, project3D, type Camera3D } from '../shared/projection3d';
import { Axes3D } from '../shared/Axes3D';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  BASE_X_MAX,
  BASE_X_MIN,
  BASE_Y_MAX,
  BASE_Y_MIN,
  DIR_DERIV_PRESETS,
  buildLocalContours,
  buildSurfaceAndSliceQuads,
  evaluateDirectionalDerivative,
  getDirDerivPreset,
  normalizeAngle,
  sampleSliceCurve3D,
  type DirDerivPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const COMPASS_X = 500;
const COMPASS_Y = 120;
const COMPASS_SIZE = 280;
const COMPASS_HALF_SPAN = 1.65;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: DirDerivPresetId;
  x0: number;
  y0: number;
  thetaOffset: number; // offset from gradAngle
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'steepest-ascent',
    title: '1. Steepest climb: align u with ∇f',
    description:
      'On Gaussian Hill, pointing u directly along ∇f hits the maximum directional derivative D_u f = +|∇f| straight up the hill.',
    preset: 'gaussian-hill',
    x0: 0.85,
    y0: 0.55,
    thetaOffset: 0,
  },
  {
    id: 'contour-zero-slope',
    title: '2. Zero slope: ride tangent to a contour',
    description:
      'Turning u 90° perpendicular to ∇f on Saddle Pass slices horizontally along the level curve f(x,y) = c, giving D_u f = 0.',
    preset: 'saddle-pass',
    x0: 0.8,
    y0: 0.6,
    thetaOffset: Math.PI / 2,
  },
  {
    id: 'steepest-descent',
    title: '3. Steepest descent: turn 180° opposite ∇f',
    description:
      'On Twin Peaks, aiming u opposite ∇f reverses the slope triangle completely to D_u f = −|∇f|.',
    preset: 'twin-peaks',
    x0: 0.2,
    y0: 0.5,
    thetaOffset: Math.PI,
  },
];

export function DirectionalDerivativeGradientViz() {
  const initialPreset = getDirDerivPreset('gaussian-hill');
  const [preset, setPreset] = useState<DirDerivPresetId>('gaussian-hill');
  const [x0, setX0] = useState<number>(initialPreset.defaultX0);
  const [y0, setY0] = useState<number>(initialPreset.defaultY0);
  const [theta, setTheta] = useState<number>(initialPreset.defaultTheta);
  const [draggingCompass, setDraggingCompass] = useState<boolean>(false);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const clip3DId = useId();
  const compassSvgRef = useRef<SVGSVGElement | null>(null);

  const { yaw, pitch, resetView, orbitHandlers, isOrbiting } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.44,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 68,
      cx: 245,
      cy: 292,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const ev = useMemo(
    () => evaluateDirectionalDerivative(preset, x0, y0, theta),
    [preset, x0, y0, theta],
  );

  const quads3D = useMemo(
    () => buildSurfaceAndSliceQuads(preset, ev.x0, ev.y0, ev.theta, camera),
    [preset, ev.x0, ev.y0, ev.theta, camera],
  );

  const sliceCurvePath3D = useMemo(() => {
    const pts = sampleSliceCurve3D(preset, ev.x0, ev.y0, ev.theta, 48).map((p) => ({
      x: p.x,
      y: p.y,
      z: p.z + 0.018,
    }));
    return build3DPolylinePath(pts, camera);
  }, [preset, ev.x0, ev.y0, ev.theta, camera]);

  // 3D base point P and slope triangle
  const slopeRun = 1.0;
  const clampedDeriv3D = clamp(ev.directionalDeriv, -2.1, 2.1);
  const p3D = project3D({ x: ev.x0, y: ev.y0, z: ev.z0 }, camera);
  const runEnd3D = project3D(
    {
      x: ev.x0 + slopeRun * ev.ux,
      y: ev.y0 + slopeRun * ev.uy,
      z: ev.z0,
    },
    camera,
  );
  const tangentTip3D = project3D(
    {
      x: ev.x0 + slopeRun * ev.ux,
      y: ev.y0 + slopeRun * ev.uy,
      z: ev.z0 + slopeRun * clampedDeriv3D,
    },
    camera,
  );
  const slopeArrow3D = arrowHead2D(p3D, tangentTip3D, 9);

  // 2D Compass contour map centered on (x0, y0)
  const compassBounds = useMemo(
    () => ({
      xMin: ev.x0 - COMPASS_HALF_SPAN,
      xMax: ev.x0 + COMPASS_HALF_SPAN,
      yMin: ev.y0 - COMPASS_HALF_SPAN,
      yMax: ev.y0 + COMPASS_HALF_SPAN,
    }),
    [ev.x0, ev.y0],
  );

  const compassTransform = useMemo(
    () => createPlotTransform(compassBounds, COMPASS_SIZE, COMPASS_SIZE),
    [compassBounds],
  );

  const contours2D = useMemo(
    () =>
      buildLocalContours(
        ev.preset.fn,
        ev.preset.contourLevels,
        compassBounds,
        compassTransform,
        40,
      ),
    [ev.preset, compassBounds, compassTransform],
  );

  const activeContour2D = useMemo(
    () =>
      buildLocalContours(
        ev.preset.fn,
        [ev.z0],
        compassBounds,
        compassTransform,
        40,
      )[0],
    [ev.preset, ev.z0, compassBounds, compassTransform],
  );

  const center2D = { x: COMPASS_SIZE / 2, y: COMPASS_SIZE / 2 };
  const unitRadiusPx = COMPASS_SIZE / (2 * COMPASS_HALF_SPAN);
  const uTip2D = {
    x: center2D.x + unitRadiusPx * ev.ux,
    y: center2D.y - unitRadiusPx * ev.uy,
  };
  const uArrow2D = arrowHead2D(center2D, uTip2D, 8.5);

  const gradDisplayLen =
    ev.gradNorm > 1e-4 ? clamp(ev.gradNorm, 0.35, 1.35) : 0;
  const gradTip2D = {
    x:
      center2D.x +
      (ev.gradNorm > 1e-4
        ? (ev.fx / ev.gradNorm) * gradDisplayLen * unitRadiusPx
        : 0),
    y:
      center2D.y -
      (ev.gradNorm > 1e-4
        ? (ev.fy / ev.gradNorm) * gradDisplayLen * unitRadiusPx
        : 0),
  };
  const gradArrow2D =
    ev.gradNorm > 1e-4 ? arrowHead2D(center2D, gradTip2D, 8.5) : '';

  const selectPreset = (nextId: DirDerivPresetId) => {
    const meta = getDirDerivPreset(nextId);
    setPreset(nextId);
    setX0(meta.defaultX0);
    setY0(meta.defaultY0);
    setTheta(meta.defaultTheta);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    const baseEval = evaluateDirectionalDerivative(
      prompt.preset,
      prompt.x0,
      prompt.y0,
      0,
    );
    setPreset(prompt.preset);
    setX0(prompt.x0);
    setY0(prompt.y0);
    setTheta(normalizeAngle(baseEval.gradAngle + prompt.thetaOffset));
    setActivePromptId(prompt.id);
  };

  const handleAlignWithGradient = () => {
    if (ev.gradNorm > 1e-5) {
      setTheta(ev.gradAngle);
      setActivePromptId('');
    }
  };

  const updateThetaFromCompassPointer = (event: PointerEvent<SVGSVGElement>) => {
    const svg = compassSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const lx = ((event.clientX - rect.left) / rect.width) * COMPASS_SIZE;
    const ly = ((event.clientY - rect.top) / rect.height) * COMPASS_SIZE;
    const dx = lx - center2D.x;
    const dy = center2D.y - ly;
    if (Math.hypot(dx, dy) > 4) {
      setTheta(normalizeAngle(Math.atan2(dy, dx)));
    }
  };

  const onCompassPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingCompass(true);
    setActivePromptId('');
    updateThetaFromCompassPointer(event);
  };

  const onCompassPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingCompass) return;
    event.stopPropagation();
    updateThetaFromCompassPointer(event);
  };

  const onCompassPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (!draggingCompass) return;
    event.stopPropagation();
    setDraggingCompass(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  // Cosine meter gauge coordinates (x: 500..780, y: 422..502)
  const meterCenterX = 640;
  const meterHalfWidth = 105;
  const meterFillPx =
    ev.gradNorm > 1e-5
      ? (ev.directionalDeriv / ev.gradNorm) * meterHalfWidth
      : 0;

  const insightMessage = useMemo(() => {
    if (ev.gradNorm < 0.05) {
      return `At (${formatNum(ev.x0, 2)}, ${formatNum(ev.y0, 2)}), ∇f ≈ (0, 0) is near a stationary peak or saddle center, so every heading has D_u f ≈ 0.`;
    }
    if (ev.cosDiff > 0.97) {
      return `Aligned with ∇f! The slicing plane cuts straight up the steepest grade: D_u f = +|∇f| = +${formatNum(ev.gradNorm, 3)}.`;
    }
    if (ev.cosDiff < -0.97) {
      return `Pointing opposite ∇f! You face straight downhill at steepest descent D_u f = −|∇f| = −${formatNum(ev.gradNorm, 3)}.`;
    }
    if (Math.abs(ev.cosDiff) < 0.08) {
      return `Your heading u is nearly tangent to the level contour through P (u ⊥ ∇f), so the slice curve is momentarily flat: D_u f ≈ 0.`;
    }
    return `Spinning u scales the slope by cos φ = ${formatNum(ev.cosDiff, 2)}: D_u f = |∇f| cos φ = ${formatNum(ev.directionalDeriv, 3)}.`;
  }, [ev]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose terrain preset">
            {DIR_DERIV_PRESETS.map((item) => {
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
              onClick={handleAlignWithGradient}
              aria-label="Align u with gradient of f"
            >
              Align u with ∇f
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
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            aria-label="Interactive 3D directional derivative slice and 2D gradient compass"
          >
            <defs>
              <clipPath id={clip3DId}>
                <rect x={8} y={10} width={472} height={530} rx={8} />
              </clipPath>
            </defs>

            <rect
              x={0}
              y={0}
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            {/* LEFT 3D STAGE PANE */}
            <g
              clipPath={`url(#${clip3DId})`}
              style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
              {...orbitHandlers}
            >
              <rect
                x={8}
                y={10}
                width={472}
                height={530}
                fill="transparent"
              />

              <Axes3D
                camera={camera}
                xRange={[-2.2, 2.2]}
                yRange={[-2.2, 2.2]}
                zRange={[-0.6, 2.6]}
                labels={{ x: 'x', y: 'y', z: 'z' }}
              />

              {/* Depth-sorted 3D surface and vertical slicing plane */}
              <g>
                {quads3D.map((q, idx) =>
                  q.kind === 'surface' ? (
                    <polygon
                      key={`surf-${idx}`}
                      points={q.svgPoints}
                      fill="var(--math-area)"
                      fillOpacity={0.18 + 0.58 * q.shade}
                      stroke="var(--math-area)"
                      strokeOpacity={0.28}
                      strokeWidth={0.65}
                    />
                  ) : (
                    <polygon
                      key={`slice-${idx}`}
                      points={q.svgPoints}
                      fill="var(--math-secant)"
                      fillOpacity={0.11}
                      stroke="var(--math-secant)"
                      strokeOpacity={0.22}
                      strokeWidth={0.55}
                    />
                  ),
                )}
              </g>

              {/* 3D slice curve along u */}
              {sliceCurvePath3D && (
                <path
                  d={sliceCurvePath3D}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={3.1}
                  strokeLinecap="round"
                  style={{ filter: 'var(--math-glow)' }}
                />
              )}

              {/* 3D slope triangle at P */}
              <line
                x1={p3D.x}
                y1={p3D.y}
                x2={runEnd3D.x}
                y2={runEnd3D.y}
                stroke="var(--math-axis)"
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />
              <line
                x1={runEnd3D.x}
                y1={runEnd3D.y}
                x2={tangentTip3D.x}
                y2={tangentTip3D.y}
                stroke="var(--math-secant)"
                strokeWidth={1.8}
                strokeDasharray="3 2"
              />
              <line
                x1={p3D.x}
                y1={p3D.y}
                x2={tangentTip3D.x}
                y2={tangentTip3D.y}
                stroke="var(--math-tangent)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              {slopeArrow3D && (
                <polygon points={slopeArrow3D} fill="var(--math-tangent)" />
              )}

              {/* Base point P in 3D */}
              <circle
                cx={p3D.x}
                cy={p3D.y}
                r={5.8}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Label for 3D slope arrow */}
              <g
                transform={`translate(${clamp(tangentTip3D.x + 8, 18, 410)}, ${clamp(tangentTip3D.y - 12, 46, 495)})`}
              >
                <rect
                  x={0}
                  y={0}
                  width={56}
                  height={20}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1}
                />
                <text
                  x={28}
                  y={14}
                  textAnchor="middle"
                  fill="var(--math-tangent)"
                  fontSize={10.5}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  D_u f
                </text>
              </g>

              {/* Top-left 3D title */}
              <g transform="translate(18, 18)">
                <rect
                  x={0}
                  y={0}
                  width={260}
                  height={26}
                  rx={6}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                />
                <text
                  x={130}
                  y={17}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  3D Terrain Slice · Drag here to orbit
                </text>
              </g>
            </g>

            {/* Divider line */}
            <line
              x1={486}
              y1={20}
              x2={486}
              y2={530}
              stroke="var(--border-color)"
              strokeWidth={1}
            />

            {/* RIGHT 2D CONTOUR COMPASS PANE */}
            <text
              x={COMPASS_X}
              y={74}
              fill="var(--text-primary)"
              fontSize={13.5}
              fontWeight={700}
              fontFamily="var(--font-sans)"
            >
              2D Contour Compass at P
            </text>
            <text
              x={COMPASS_X}
              y={96}
              fill="var(--text-muted)"
              fontSize={11}
              fontFamily="var(--font-mono)"
            >
              {`Centered at (${formatNum(ev.x0, 2)}, ${formatNum(ev.y0, 2)}) · Drag u handle`}
            </text>

            <svg
              ref={compassSvgRef}
              x={COMPASS_X}
              y={COMPASS_Y}
              width={COMPASS_SIZE}
              height={COMPASS_SIZE}
              viewBox={`0 0 ${COMPASS_SIZE} ${COMPASS_SIZE}`}
              style={{ cursor: draggingCompass ? 'grabbing' : 'pointer' }}
              onPointerDown={onCompassPointerDown}
              onPointerMove={onCompassPointerMove}
              onPointerUp={onCompassPointerUp}
              onPointerCancel={onCompassPointerUp}
            >
              <rect
                x={0}
                y={0}
                width={COMPASS_SIZE}
                height={COMPASS_SIZE}
                fill="var(--bg-subtle)"
                fillOpacity={0.35}
              />

              {/* Clean minimal crosshairs centered on P(x0, y0) */}
              <line
                x1={center2D.x}
                y1={0}
                x2={center2D.x}
                y2={COMPASS_SIZE}
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />
              <line
                x1={0}
                y1={center2D.y}
                x2={COMPASS_SIZE}
                y2={center2D.y}
                stroke="var(--math-grid-major)"
                strokeWidth={1}
              />

              {/* Local contour curves */}
              {contours2D.map((c) => (
                <path
                  key={`lc-${c.level}`}
                  d={c.path}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={1.3}
                  strokeOpacity={0.48}
                  strokeDasharray={c.level < 0 ? '4 3' : undefined}
                />
              ))}

              {/* Active contour through (x0, y0) */}
              {activeContour2D && activeContour2D.path && (
                <path
                  d={activeContour2D.path}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={2.2}
                  strokeOpacity={0.88}
                />
              )}

              {/* Unit compass circle */}
              <circle
                cx={center2D.x}
                cy={center2D.y}
                r={unitRadiusPx}
                fill="none"
                stroke="var(--math-axis)"
                strokeWidth={1.3}
                strokeDasharray="4 4"
                opacity={0.75}
              />

              {/* Fixed gradient vector grad f */}
              {ev.gradNorm > 1e-4 && (
                <g>
                  <line
                    x1={center2D.x}
                    y1={center2D.y}
                    x2={gradTip2D.x}
                    y2={gradTip2D.y}
                    stroke="var(--math-secant)"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                  {gradArrow2D && (
                    <polygon points={gradArrow2D} fill="var(--math-secant)" />
                  )}
                  <g
                    transform={`translate(${clamp(
                      Math.hypot(gradTip2D.x - uTip2D.x, gradTip2D.y - uTip2D.y) < 42
                        ? gradTip2D.x + 14
                        : gradTip2D.x + 8,
                      6,
                      COMPASS_SIZE - 58,
                    )}, ${clamp(
                      Math.hypot(gradTip2D.x - uTip2D.x, gradTip2D.y - uTip2D.y) < 42
                        ? gradTip2D.y - 26
                        : gradTip2D.y - 10,
                      6,
                      COMPASS_SIZE - 24,
                    )})`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={52}
                      height={18}
                      rx={4}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-secant)"
                      strokeWidth={1}
                    />
                    <text
                      x={26}
                      y={13}
                      textAnchor="middle"
                      fill="var(--math-secant)"
                      fontSize={10.5}
                      fontWeight={700}
                      fontFamily="var(--font-mono)"
                    >
                      grad f
                    </text>
                  </g>
                </g>
              )}

              {/* Draggable unit heading vector u */}
              <line
                x1={center2D.x}
                y1={center2D.y}
                x2={uTip2D.x}
                y2={uTip2D.y}
                stroke="var(--math-tangent)"
                strokeWidth={2.8}
                strokeLinecap="round"
              />
              {uArrow2D && (
                <polygon points={uArrow2D} fill="var(--math-tangent)" />
              )}

              {/* Base point P center dot */}
              <circle
                cx={center2D.x}
                cy={center2D.y}
                r={5.2}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              {/* Draggable handle ring at tip of u */}
              <circle
                cx={uTip2D.x}
                cy={uTip2D.y}
                r={8}
                fill="var(--math-tangent)"
                fillOpacity={0.22}
                stroke="var(--math-tangent)"
                strokeWidth={2}
              />
              <circle
                cx={uTip2D.x}
                cy={uTip2D.y}
                r={4.2}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.6}
              />

              <g
                transform={`translate(${clamp(uTip2D.x + 10, 6, COMPASS_SIZE - 32)}, ${clamp(
                  ev.gradNorm > 1e-4 &&
                    Math.hypot(gradTip2D.x - uTip2D.x, gradTip2D.y - uTip2D.y) < 42
                    ? uTip2D.y + 10
                    : uTip2D.y - 10,
                  6,
                  COMPASS_SIZE - 24,
                )})`}
              >
                <rect
                  x={0}
                  y={0}
                  width={24}
                  height={18}
                  rx={4}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={1}
                />
                <text
                  x={12}
                  y={13}
                  textAnchor="middle"
                  fill="var(--math-tangent)"
                  fontSize={11}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                >
                  u
                </text>
              </g>
            </svg>

            <rect
              x={COMPASS_X}
              y={COMPASS_Y}
              width={COMPASS_SIZE}
              height={COMPASS_SIZE}
              rx={6}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={1}
              pointerEvents="none"
            />

            {/* D_u f Cosine Sweep Meter below 2D compass */}
            <rect
              x={500}
              y={420}
              width={280}
              height={84}
              rx={6}
              fill="var(--bg-subtle)"
              stroke="var(--border-color)"
            />
            <text
              x={514}
              y={440}
              fill="var(--text-secondary)"
              fontSize={11}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              {`D_u f = |grad f| cos φ = ${ev.directionalDeriv >= 0 ? '+' : ''}${formatNum(ev.directionalDeriv, 3)}`}
            </text>

            {/* Meter track */}
            <rect
              x={meterCenterX - meterHalfWidth}
              y={456}
              width={meterHalfWidth * 2}
              height={12}
              rx={6}
              fill="var(--math-grid-major)"
              fillOpacity={0.45}
            />
            {/* Meter fill from 0 */}
            <rect
              x={meterFillPx >= 0 ? meterCenterX : meterCenterX + meterFillPx}
              y={456}
              width={Math.max(2, Math.abs(meterFillPx))}
              height={12}
              rx={6}
              fill="var(--math-tangent)"
            />
            <line
              x1={meterCenterX}
              y1={452}
              x2={meterCenterX}
              y2={472}
              stroke="var(--math-axis)"
              strokeWidth={1.5}
            />

            <text
              x={meterCenterX - meterHalfWidth}
              y={489}
              textAnchor="start"
              fill="var(--text-muted)"
              fontSize={10}
              fontFamily="var(--font-mono)"
            >
              {`−|grad f| (${formatNum(-ev.gradNorm, 2)})`}
            </text>
            <text
              x={meterCenterX}
              y={489}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize={10}
              fontFamily="var(--font-mono)"
            >
              0
            </text>
            <text
              x={meterCenterX + meterHalfWidth}
              y={489}
              textAnchor="end"
              fill="var(--text-muted)"
              fontSize={10}
              fontFamily="var(--font-mono)"
            >
              {`+${formatNum(ev.gradNorm, 2)}`}
            </text>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>Surface & contours</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>Vertical slice curve</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>Gradient <MathTex tex="\nabla f" /></span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>Heading <MathTex tex="\mathbf{u}" /> & slope <MathTex tex="D_{\mathbf{u}}f" /></span>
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
              min={BASE_X_MIN}
              max={BASE_X_MAX}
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
              min={BASE_Y_MIN}
              max={BASE_Y_MAX}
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
              <span>Compass angle <MathTex tex="\theta" /></span>
              <span className="mono-val">
                {`${Math.round((ev.theta * 180) / Math.PI)}° (${formatNum(ev.theta, 2)} rad)`}
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={0}
              max={Math.PI * 2}
              step={0.02}
              value={ev.theta}
              onChange={(e) => {
                setTheta(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Why the Gradient Points Straight Uphill</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Terrain</span>
            <MathTex tex={ev.preset.tex} />
          </div>
          <div className="readout-row">
            <span>Unit heading</span>
            <MathTex
              tex={String.raw`\mathbf{u} = \langle ${formatNum(ev.ux, 2)},\, ${formatNum(ev.uy, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Gradient vector</span>
            <MathTex
              tex={String.raw`\nabla f = \langle ${formatNum(ev.fx, 2)},\, ${formatNum(ev.fy, 2)} \rangle`}
            />
          </div>
          <div className="readout-row">
            <span>Max steepness</span>
            <MathTex tex={String.raw`|\nabla f| = ${formatNum(ev.gradNorm, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Directional slope</span>
            <MathTex
              tex={String.raw`D_{\mathbf{u}}f = \nabla f \cdot \mathbf{u} = ${formatNum(ev.directionalDeriv, 3)}`}
            />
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

export default DirectionalDerivativeGradientViz;
