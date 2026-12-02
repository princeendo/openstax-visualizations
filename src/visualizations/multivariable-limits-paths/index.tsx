import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import { build3DPolylinePath, project3D } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  buildLiftedPath3D,
  computePathLimit,
  evaluateApproachPoint,
  evaluateLimitSurface,
  getLimitPreset,
  LIMIT_PRESETS,
  paramFromDiskCoords,
  sampleApproachBranches,
  sampleLimitPolarMesh,
  type ApproachPathType,
  type LimitPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const STAGE_3D_BOX = { x: 8, y: 42, w: 492, h: 448 };
const DISK_BOX = { x: 525, y: 48, w: 255, h: 212 };
const DISK_CX = DISK_BOX.x + DISK_BOX.w / 2;
const DISK_CY = DISK_BOX.y + DISK_BOX.h / 2;
const DISK_RADIUS_PX = 84;
const DISK_WORLD_R = 1.8;

const PROFILE_BOX = { x: 525, y: 300, w: 255, h: 178 };
const R_MAX_PROFILE = 1.5;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: LimitPresetId;
  pathType: ApproachPathType;
  param: number;
  rProbe: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'line-ridge',
    title: '1. Line-dependent ridge in xy/(x² + y²)',
    description:
      'Along y = x (m = 1), the function stays flat at 0.5 all the way to the origin. Tilt the ray to m = −1 and it drops to −0.5—different paths, no limit!',
    preset: 'xy-over-r2',
    pathType: 'ray',
    param: 1.0,
    rProbe: 0.65,
  },
  {
    id: 'parabola-trap',
    title: '2. Parabolic ridge trap y = x² breaks x²y/(x⁴ + y²)',
    description:
      'Try Ray y = mx first: every straight line hits 0! Now ride Parabola y = x² (k = 1) along the curved crest—it lands at 0.5 ≠ 0.',
    preset: 'x2y-over-x4y2',
    pathType: 'parabola',
    param: 1.0,
    rProbe: 0.5,
  },
  {
    id: 'true-limit',
    title: '3. True limit 0 pins all approaches',
    description:
      'On 3x²y/(x² + y²), no matter how you twist the ray slope m or parabolic curvature k, every 1D profile pinches down to 0 at r = 0.',
    preset: 'true-zero',
    pathType: 'parabola',
    param: 1.0,
    rProbe: 0.55,
  },
];

export function MultivariableLimitsPathsViz() {
  const [preset, setPreset] = useState<LimitPresetId>('x2y-over-x4y2');
  const [pathType, setPathType] = useState<ApproachPathType>('parabola');
  const [param, setParam] = useState<number>(1.0);
  const [rProbe, setRProbe] = useState<number>(0.5);
  const [activePromptId, setActivePromptId] = useState<string>('parabola-trap');
  const [draggingTarget, setDraggingTarget] = useState<'disk' | 'profile' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const stage3dClipId = useId();
  const diskClipId = useId();
  const profileClipId = useId();

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.66,
    pitch: 0.45,
  });

  const meta = getLimitPreset(preset);

  const camera = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 52,
      cx: 255,
      cy: 285,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const surfaceQuads = useMemo(
    () => sampleLimitPolarMesh(preset, camera),
    [preset, camera],
  );

  const branches = useMemo(
    () => sampleApproachBranches(preset, pathType, param, R_MAX_PROFILE, 56),
    [preset, pathType, param],
  );

  const left3DPath = useMemo(() => {
    const pts = buildLiftedPath3D(branches.left, meta.zVisualScale, 1.85);
    return build3DPolylinePath(pts, camera);
  }, [branches.left, meta.zVisualScale, camera]);

  const right3DPath = useMemo(() => {
    const pts = buildLiftedPath3D(branches.right, meta.zVisualScale, 1.85);
    return build3DPolylinePath(pts, camera);
  }, [branches.right, meta.zVisualScale, camera]);

  const pathLimit = computePathLimit(preset, pathType, param);

  const originFloorProj = project3D({ x: 0, y: 0, z: 0 }, camera);
  const landingProj = project3D({ x: 0, y: 0, z: pathLimit * meta.zVisualScale }, camera);

  const probeXY = evaluateApproachPoint(pathType, param, rProbe);
  const probeZ = evaluateLimitSurface(preset, probeXY.x, probeXY.y);
  const probeInsideMesh = Math.hypot(probeXY.x, probeXY.y) <= 1.85;
  const probe3DProj = project3D(
    {
      x: probeXY.x,
      y: probeXY.y,
      z: (Number.isFinite(probeZ) ? probeZ : 0) * meta.zVisualScale,
    },
    camera,
  );

  // Disk coordinate transforms
  const diskScale = DISK_RADIUS_PX / DISK_WORLD_R;
  const toDiskX = (wx: number) => DISK_CX + wx * diskScale;
  const toDiskY = (wy: number) => DISK_CY - wy * diskScale;

  const diskCurvePath = useMemo(() => {
    const pts = [...branches.left, ...branches.right];
    const parts: string[] = [];
    let penDown = false;
    for (const pt of pts) {
      if (Math.hypot(pt.x, pt.y) > DISK_WORLD_R * 1.05) {
        penDown = false;
        continue;
      }
      const sx = toDiskX(pt.x);
      const sy = toDiskY(pt.y);
      parts.push(`${penDown ? 'L' : 'M'} ${sx.toFixed(2)} ${sy.toFixed(2)}`);
      penDown = true;
    }
    return parts.join(' ');
  }, [branches]);

  // Handle dot on disk (at r = 1.05 clamped inside disk)
  const diskHandleR = pathType === 'ray' ? 1.15 : clamp(1.0 / Math.max(0.5, Math.sqrt(Math.abs(param))), 0.65, 1.15);
  const diskHandleWorld = evaluateApproachPoint(pathType, param, diskHandleR);

  // 1D profile coordinate transforms
  const [zMin1D, zMax1D] = meta.zRange1D;
  const toProfX = (r: number) =>
    PROFILE_BOX.x + ((r + R_MAX_PROFILE) / (2 * R_MAX_PROFILE)) * PROFILE_BOX.w;
  const toProfY = (z: number) =>
    PROFILE_BOX.y + PROFILE_BOX.h - ((z - zMin1D) / (zMax1D - zMin1D)) * PROFILE_BOX.h;

  const buildBranchPath1D = (samples: ReadonlyArray<{ r: number; z: number }>) => {
    const parts: string[] = [];
    let penDown = false;
    for (const s of samples) {
      if (!Number.isFinite(s.z)) {
        penDown = false;
        continue;
      }
      const sx = toProfX(s.r);
      const sy = toProfY(s.z);
      parts.push(`${penDown ? 'L' : 'M'} ${sx.toFixed(2)} ${sy.toFixed(2)}`);
      penDown = true;
    }
    return parts.join(' ');
  };

  const left1DPath = useMemo(() => buildBranchPath1D(branches.left), [branches.left, zMin1D, zMax1D]);
  const right1DPath = useMemo(() => buildBranchPath1D(branches.right), [branches.right, zMin1D, zMax1D]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const updateFromDiskDrag = (clientX: number, clientY: number) => {
    const { sx, sy } = toSvgCoords(clientX, clientY);
    const wx = (sx - DISK_CX) / diskScale;
    const wy = (DISK_CY - sy) / diskScale;
    setParam(paramFromDiskCoords(pathType, wx, wy));
    setActivePromptId('');
  };

  const updateFromProfileDrag = (clientX: number) => {
    const { sx } = toSvgCoords(clientX, 0);
    const rawR =
      -R_MAX_PROFILE + ((sx - PROFILE_BOX.x) / PROFILE_BOX.w) * (2 * R_MAX_PROFILE);
    const clamped = clamp(rawR, -1.45, 1.45);
    const snapped = Math.abs(clamped) < 0.04 ? (clamped >= 0 ? 0.04 : -0.04) : clamped;
    setRProbe(Math.round(snapped * 100) / 100);
    setActivePromptId('');
  };

  const handleDiskPointerDown = (e: PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget('disk');
    updateFromDiskDrag(e.clientX, e.clientY);
  };

  const handleDiskPointerMove = (e: PointerEvent<SVGGElement>) => {
    if (draggingTarget !== 'disk') return;
    e.stopPropagation();
    updateFromDiskDrag(e.clientX, e.clientY);
  };

  const handleProfilePointerDown = (e: PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingTarget('profile');
    updateFromProfileDrag(e.clientX);
  };

  const handleProfilePointerMove = (e: PointerEvent<SVGGElement>) => {
    if (draggingTarget !== 'profile') return;
    e.stopPropagation();
    updateFromProfileDrag(e.clientX);
  };

  const endPaneDrag = (e: PointerEvent<SVGGElement>) => {
    if (!draggingTarget) return;
    e.stopPropagation();
    setDraggingTarget(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const selectPreset = (nextId: LimitPresetId) => {
    setPreset(nextId);
    setActivePromptId('');
  };

  const selectPathType = (nextType: ApproachPathType) => {
    setPathType(nextType);
    setParam((prev) => clamp(prev, nextType === 'ray' ? -3 : -2.5, nextType === 'ray' ? 3 : 2.5));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setPathType(prompt.pathType);
    setParam(prompt.param);
    setRProbe(prompt.rProbe);
    setActivePromptId(prompt.id);
  };

  const paramSymbol = pathType === 'ray' ? 'm' : 'k';
  const pathFormulaText =
    pathType === 'ray' ? `y = ${formatNum(param, 2)}x` : `y = ${formatNum(param, 2)}x²`;
  const pathFormulaTex =
    pathType === 'ray'
      ? String.raw`y = ${formatNum(param, 2)}x`
      : String.raw`y = ${formatNum(param, 2)}x^2`;

  const zTicks1D = preset === 'true-zero' ? [-2, -1, 0, 1, 2] : [-0.5, 0, 0.5];

  const intuitionMessage = useMemo(() => {
    if (preset === 'x2y-over-x4y2' && pathType === 'ray') {
      return 'Along every straight ray y = mx, the limit is 0! Don’t be fooled—switch to Parabola y = kx² to test curved approaches.';
    }
    if (preset === 'x2y-over-x4y2' && pathType === 'parabola' && Math.abs(pathLimit) > 0.05) {
      return `Busted! Along y = ${formatNum(param, 2)}x², the surface climbs a hidden ridge straight to L = ${formatNum(pathLimit, 3)} ≠ 0, proving the 2D limit does NOT exist.`;
    }
    if (preset === 'xy-over-r2' && pathType === 'ray') {
      return `Along y = ${formatNum(param, 2)}x, every point sits at constant height ${formatNum(pathLimit, 3)}. Change slope m in the domain disk to watch the limit jump!`;
    }
    return meta.note;
  }, [preset, pathType, param, pathLimit, meta.note]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="2D limit function presets">
            {LIMIT_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Approach path family">
            <button
              type="button"
              className={`btn btn-sm ${pathType === 'ray' ? 'is-selected' : ''}`}
              onClick={() => selectPathType('ray')}
            >
              Ray y = mx
            </button>
            <button
              type="button"
              className={`btn btn-sm ${pathType === 'parabola' ? 'is-selected' : ''}`}
              onClick={() => selectPathType('parabola')}
            >
              Parabola y = kx²
            </button>
            <button type="button" className="btn btn-sm" onClick={resetView}>
              Reset View
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="3D surface with approach curve, 2D domain disk for setting path parameter, and 1D profile plot converging to the path limit"
          >
            <defs>
              <clipPath id={stage3dClipId}>
                <rect
                  x={STAGE_3D_BOX.x}
                  y={STAGE_3D_BOX.y}
                  width={STAGE_3D_BOX.w}
                  height={STAGE_3D_BOX.h}
                  rx={8}
                />
              </clipPath>
              <clipPath id={diskClipId}>
                <circle cx={DISK_CX} cy={DISK_CY} r={DISK_RADIUS_PX} />
              </clipPath>
              <clipPath id={profileClipId}>
                <rect
                  x={PROFILE_BOX.x}
                  y={PROFILE_BOX.y}
                  width={PROFILE_BOX.w}
                  height={PROFILE_BOX.h}
                  rx={6}
                />
              </clipPath>
            </defs>

            {/* Pane Header Pills */}
            <g>
              <rect
                x={14}
                y={10}
                width={306}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={167}
                y={26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                3D Surface &amp; Lifted Path (drag to orbit)
              </text>

              <rect
                x={522}
                y={10}
                width={260}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={652}
                y={26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {`Domain Disk: drag ${pathType === 'ray' ? 'ray m' : 'parabola k'}`}
              </text>
            </g>

            {/* Center Divider */}
            <line
              x1={504}
              y1={12}
              x2={504}
              y2={492}
              stroke="var(--border-color)"
              strokeWidth={1.2}
            />

            {/* LEFT PANE: Orbitable 3D Surface + Approach Curve */}
            <g
              {...orbitHandlers}
              style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
              clipPath={`url(#${stage3dClipId})`}
            >
              <rect
                x={STAGE_3D_BOX.x}
                y={STAGE_3D_BOX.y}
                width={STAGE_3D_BOX.w}
                height={STAGE_3D_BOX.h}
                fill="var(--math-canvas-bg)"
                rx={8}
              />

              <Axes3D
                camera={camera}
                xRange={[-2.1, 2.1]}
                yRange={[-2.1, 2.1]}
                zRange={meta.zRange3D}
              />

              {surfaceQuads.map((quad, idx) => (
                <polygon
                  key={`lq-${idx}`}
                  points={quad.svgPoints}
                  fill="var(--math-area)"
                  fillOpacity={0.18 + 0.58 * quad.shade}
                  stroke="var(--math-curve)"
                  strokeOpacity={0.28}
                  strokeWidth={0.6}
                />
              ))}

              {/* Vertical drop line at origin to limit landing height */}
              <line
                x1={originFloorProj.x}
                y1={originFloorProj.y}
                x2={landingProj.x}
                y2={landingProj.y}
                stroke="var(--math-tangent)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                opacity={0.75}
              />

              {/* Lifted 3D approach branches */}
              {left3DPath && (
                <path
                  d={left3DPath}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              )}
              {right3DPath && (
                <path
                  d={right3DPath}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              )}

              {/* Limit landing dot at r -> 0 */}
              <circle
                cx={landingProj.x}
                cy={landingProj.y}
                r={5.8}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-tangent)"
                strokeWidth={2.6}
              />

              {/* Probe point on 3D lifted curve */}
              {probeInsideMesh && Number.isFinite(probeZ) && (
                <circle
                  cx={probe3DProj.x}
                  cy={probe3DProj.y}
                  r={5}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.8}
                />
              )}
            </g>

            {/* TOP-RIGHT PANE: 2D Domain Disk */}
            <g
              onPointerDown={handleDiskPointerDown}
              onPointerMove={handleDiskPointerMove}
              onPointerUp={endPaneDrag}
              onPointerCancel={endPaneDrag}
              style={{ cursor: 'crosshair' }}
            >
              <rect
                x={DISK_BOX.x}
                y={DISK_BOX.y}
                width={DISK_BOX.w}
                height={DISK_BOX.h}
                rx={8}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />

              {/* Concentric domain rings */}
              {[0.9, 1.8].map((rad) => (
                <circle
                  key={`ring-${rad}`}
                  cx={DISK_CX}
                  cy={DISK_CY}
                  r={rad * diskScale}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1}
                  strokeDasharray={rad < 1.5 ? '3 3' : undefined}
                />
              ))}

              {/* Crosshair axes */}
              <line
                x1={DISK_CX - DISK_RADIUS_PX - 10}
                y1={DISK_CY}
                x2={DISK_CX + DISK_RADIUS_PX + 10}
                y2={DISK_CY}
                stroke="var(--math-axis)"
                strokeWidth={1.1}
                opacity={0.7}
              />
              <line
                x1={DISK_CX}
                y1={DISK_CY - DISK_RADIUS_PX - 10}
                x2={DISK_CX}
                y2={DISK_CY + DISK_RADIUS_PX + 10}
                stroke="var(--math-axis)"
                strokeWidth={1.1}
                opacity={0.7}
              />

              {/* Approach path inside disk */}
              <g clipPath={`url(#${diskClipId})`}>
                {diskCurvePath && (
                  <path
                    d={diskCurvePath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={2.7}
                    strokeLinecap="round"
                  />
                )}
              </g>

              {/* Origin puncture */}
              <circle
                cx={DISK_CX}
                cy={DISK_CY}
                r={3.5}
                fill="var(--math-canvas-bg)"
                stroke="var(--math-axis)"
                strokeWidth={1.6}
              />

              {/* Probe point on disk */}
              {Math.hypot(probeXY.x, probeXY.y) <= DISK_WORLD_R && (
                <circle
                  cx={toDiskX(probeXY.x)}
                  cy={toDiskY(probeXY.y)}
                  r={4.2}
                  fill="var(--math-handle-p)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.4}
                />
              )}

              {/* Draggable handle for slope m / curvature k */}
              <circle
                cx={toDiskX(diskHandleWorld.x)}
                cy={toDiskY(diskHandleWorld.y)}
                r={7}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />

              <text
                x={DISK_CX + DISK_RADIUS_PX + 14}
                y={DISK_CY + 4}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                x
              </text>
              <text
                x={DISK_CX + 6}
                y={DISK_CY - DISK_RADIUS_PX - 6}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                y
              </text>
            </g>

            {/* Bottom-right Header Pill */}
            <g>
              <rect
                x={522}
                y={268}
                width={260}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={652}
                y={284}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {`1D Profile z(r) along ${pathFormulaText}`}
              </text>
            </g>

            {/* BOTTOM-RIGHT PANE: 1D Profile Plot z(r) vs r */}
            <g
              onPointerDown={handleProfilePointerDown}
              onPointerMove={handleProfilePointerMove}
              onPointerUp={endPaneDrag}
              onPointerCancel={endPaneDrag}
              style={{ cursor: 'ew-resize' }}
            >
              <rect
                x={PROFILE_BOX.x}
                y={PROFILE_BOX.y}
                width={PROFILE_BOX.w}
                height={PROFILE_BOX.h}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-strong)"
                strokeWidth={1.1}
              />

              <g clipPath={`url(#${profileClipId})`}>
                {/* Horizontal z gridlines */}
                {zTicks1D.map((zt) => {
                  const sy = toProfY(zt);
                  return (
                    <line
                      key={`zgrid-${zt}`}
                      x1={PROFILE_BOX.x}
                      y1={sy}
                      x2={PROFILE_BOX.x + PROFILE_BOX.w}
                      y2={sy}
                      stroke={zt === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                      strokeWidth={zt === 0 ? 1.2 : 0.85}
                      strokeOpacity={zt === 0 ? 0.75 : 0.65}
                    />
                  );
                })}

                {/* Vertical r = -1, 0, 1 gridlines */}
                {[-1, 0, 1].map((rt) => {
                  const sx = toProfX(rt);
                  return (
                    <line
                      key={`rgrid-${rt}`}
                      x1={sx}
                      y1={PROFILE_BOX.y}
                      x2={sx}
                      y2={PROFILE_BOX.y + PROFILE_BOX.h}
                      stroke={rt === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                      strokeWidth={rt === 0 ? 1.2 : 0.85}
                      strokeOpacity={rt === 0 ? 0.75 : 0.65}
                    />
                  );
                })}

                {/* Guide dashed horizontal line at L_path */}
                <line
                  x1={PROFILE_BOX.x}
                  y1={toProfY(pathLimit)}
                  x2={PROFILE_BOX.x + PROFILE_BOX.w}
                  y2={toProfY(pathLimit)}
                  stroke="var(--math-tangent)"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                  opacity={0.55}
                />

                {/* Left and Right branches */}
                {left1DPath && (
                  <path
                    d={left1DPath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                )}
                {right1DPath && (
                  <path
                    d={right1DPath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                )}

                {/* Open circle at r = 0 showing L_path */}
                <circle
                  cx={toProfX(0)}
                  cy={toProfY(pathLimit)}
                  r={5.2}
                  fill="var(--math-canvas-bg)"
                  stroke="var(--math-tangent)"
                  strokeWidth={2.4}
                />

                {/* Probe point on 1D curve */}
                {Number.isFinite(probeZ) && (
                  <circle
                    cx={toProfX(rProbe)}
                    cy={toProfY(probeZ)}
                    r={5.2}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={1.8}
                  />
                )}
              </g>
            </g>

            {/* 1D Profile Axis Ticks (outside clipPath) */}
            <g aria-hidden="true">
              {[-1, 0, 1].map((rt) => (
                <text
                  key={`rtick-${rt}`}
                  x={toProfX(rt)}
                  y={PROFILE_BOX.y + PROFILE_BOX.h + 14}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {rt}
                </text>
              ))}
              {zTicks1D.map((zt) => (
                <text
                  key={`ztick-${zt}`}
                  x={PROFILE_BOX.x - 6}
                  y={toProfY(zt) + 3.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {zt}
                </text>
              ))}
              <text
                x={PROFILE_BOX.x + PROFILE_BOX.w - 4}
                y={PROFILE_BOX.y + PROFILE_BOX.h + 14}
                textAnchor="end"
                fontSize="10"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                r
              </text>
            </g>

            {/* Bottom Summary Pill */}
            <g>
              <rect
                x={56}
                y={506}
                width={688}
                height={30}
                rx={15}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={400}
                y={525}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                {`Path ${pathFormulaText}   |   r = ${formatNum(rProbe, 2)} -> f = ${formatNum(probeZ, 3)}   |   Path Limit L = ${formatNum(pathLimit, 3)}`}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <span>
              Surface <MathTex tex="z = f(x, y)" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              Approach path <MathTex tex={pathFormulaTex} /> &amp; limit{' '}
              <MathTex tex="L_{\text{path}}" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-handle-p)' }} />
            <span>
              Probe point at <MathTex tex={`r = ${formatNum(rProbe, 2)}`} />
            </span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1.2fr 1.2fr 0.8fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>{pathType === 'ray' ? 'Ray Slope m' : 'Parabola Curvature k'}</span>
              <span className="mono-val">
                {paramSymbol} = {formatNum(param, 2)}
              </span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={pathType === 'ray' ? -3 : -2.5}
              max={pathType === 'ray' ? 3 : 2.5}
              step={0.05}
              value={param}
              onChange={(e) => {
                setParam(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Approach Radius r (drag bottom plot)</span>
              <span className="mono-val">r = {formatNum(rProbe, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-1.45}
              max={1.45}
              step={0.02}
              value={rProbe}
              onChange={(e) => {
                const val = Number(e.target.value);
                setRProbe(Math.abs(val) < 0.03 ? (val >= 0 ? 0.03 : -0.03) : val);
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Quick Probe</span>
            </div>
            <div className="zoom-presets">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setRProbe(0.05);
                  setActivePromptId('');
                }}
              >
                r → 0⁺
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setRProbe(-0.05);
                  setActivePromptId('');
                }}
              >
                r → 0⁻
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Testing Limits Along 1D Paths</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Function</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Path</span>
            <MathTex tex={pathFormulaTex} />
          </div>
          <div className="readout-row">
            <span>Path limit (r → 0)</span>
            <MathTex tex={String.raw`L_{\text{path}} = ${formatNum(pathLimit, 3)}`} />
          </div>
          <div className="readout-row">
            <span>2D Limit at (0, 0)</span>
            <MathTex
              tex={
                meta.trueLimitExists
                  ? String.raw`\lim_{(x,y)\to(0,0)} f = 0`
                  : String.raw`\text{Does Not Exist}`
              }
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

export default MultivariableLimitsPathsViz;
