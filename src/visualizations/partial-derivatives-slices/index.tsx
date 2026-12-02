import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import {
  build3DPolylinePath,
  project3D,
  sampleHeightSurface,
  sortByDepth,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  computeTangentSegment3D,
  evaluatePartialDerivatives,
  evaluatePartialSurface,
  getPartialPreset,
  PARTIAL_PRESETS,
  sampleVerticalSlicePlaneQuads,
  sampleXSliceCurve,
  sampleYSliceCurve,
  type PartialPresetId,
  type SliceMode,
  type TaggedPartialQuad,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const STAGE_3D_BOX = { x: 8, y: 42, w: 482, h: 448 };
const SLICE_BOX = { x: 520, y: 110, w: 260, h: 280 };
const DOMAIN_MIN = -2.2;
const DOMAIN_MAX = 2.2;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: PartialPresetId;
  sliceMode: SliceMode;
  x0: number;
  y0: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'freeze-y',
    title: '1. Holding y constant turns a 3D surface into a 1D curve',
    description:
      'On the paraboloid, freezing y = y₀ = 1.0 slices out a single downward parabola z(x). Its 2D slope at x₀ = 0.8 is exactly f_x(0.8, 1.0) = −0.56.',
    preset: 'paraboloid-dip',
    sliceMode: 'fx',
    x0: 0.8,
    y0: 1.0,
  },
  {
    id: 'opposite-signs',
    title: '2. Independent signs: f_x > 0 while f_y < 0 on saddle',
    description:
      'At (1, 1) on the saddle, walking in +x climbs uphill (f_x = +0.8), while walking in +y plunges downhill (f_y = −0.8).',
    preset: 'saddle',
    sliceMode: 'both',
    x0: 1.0,
    y0: 1.0,
  },
  {
    id: 'flat-ridge',
    title: '3. Flat ridge where both partials vanish',
    description:
      'On Twisted Ridge at (0, −0.5), the 0.4y twist cancels 0.2 cos(0) so f_x = 0 and f_y = 0 simultaneously—creating a horizontal tangent in both directions.',
    preset: 'twisted-ridge',
    sliceMode: 'both',
    x0: 0.0,
    y0: -0.5,
  },
];

export function PartialDerivativesSlicesViz() {
  const [preset, setPreset] = useState<PartialPresetId>('saddle');
  const [sliceMode, setSliceMode] = useState<SliceMode>('fx');
  const [x0, setX0] = useState<number>(1.0);
  const [y0, setY0] = useState<number>(0.7);
  const [activePromptId, setActivePromptId] = useState<string>('');
  const [dragCoord, setDragCoord] = useState<'x' | 'y' | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const stage3dClipId = useId();
  const slice2dClipId = useId();

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.45,
  });

  const meta = getPartialPreset(preset);
  const { z: z0, fx, fy } = evaluatePartialDerivatives(preset, x0, y0);

  const camera = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 46,
      cx: 255,
      cy: 285,
      distance: 18,
    }),
    [yaw, pitch],
  );

  const surfaceQuads = useMemo(
    () =>
      sampleHeightSurface(
        (x, y) => evaluatePartialSurface(preset, x, y),
        [DOMAIN_MIN, DOMAIN_MAX],
        [DOMAIN_MIN, DOMAIN_MAX],
        18,
        18,
        camera,
      ),
    [preset, camera],
  );

  const combinedQuads = useMemo<TaggedPartialQuad[]>(() => {
    const list: TaggedPartialQuad[] = surfaceQuads.map((quad) => ({
      kind: 'surface',
      quad,
      depth: quad.depth,
    }));

    if (sliceMode === 'fx' || sliceMode === 'both') {
      const planeX = sampleVerticalSlicePlaneQuads(
        'y-const',
        y0,
        [DOMAIN_MIN, DOMAIN_MAX],
        meta.zRange,
        6,
        camera,
      );
      for (const quad of planeX) {
        list.push({ kind: 'plane-x', quad, depth: quad.depth });
      }
    }

    if (sliceMode === 'fy' || sliceMode === 'both') {
      const planeY = sampleVerticalSlicePlaneQuads(
        'x-const',
        x0,
        [DOMAIN_MIN, DOMAIN_MAX],
        meta.zRange,
        6,
        camera,
      );
      for (const quad of planeY) {
        list.push({ kind: 'plane-y', quad, depth: quad.depth });
      }
    }

    return sortByDepth(list);
  }, [surfaceQuads, sliceMode, x0, y0, meta.zRange, camera]);

  const xSlice3DPath = useMemo(() => {
    if (sliceMode === 'fy') return '';
    const pts = sampleXSliceCurve(preset, y0, DOMAIN_MIN, DOMAIN_MAX, 56);
    return build3DPolylinePath(pts, camera);
  }, [sliceMode, preset, y0, camera]);

  const ySlice3DPath = useMemo(() => {
    if (sliceMode === 'fx') return '';
    const pts = sampleYSliceCurve(preset, x0, DOMAIN_MIN, DOMAIN_MAX, 56);
    return build3DPolylinePath(pts, camera);
  }, [sliceMode, preset, x0, camera]);

  const xTangent3DPath = useMemo(() => {
    if (sliceMode === 'fy') return '';
    const [a, b] = computeTangentSegment3D(preset, x0, y0, 'x', 0.95);
    return build3DPolylinePath([a, b], camera);
  }, [sliceMode, preset, x0, y0, camera]);

  const yTangent3DPath = useMemo(() => {
    if (sliceMode === 'fx') return '';
    const [a, b] = computeTangentSegment3D(preset, x0, y0, 'y', 0.95);
    return build3DPolylinePath([a, b], camera);
  }, [sliceMode, preset, x0, y0, camera]);

  const pointPProj = project3D({ x: x0, y: y0, z: z0 }, camera);
  const floorPProj = project3D({ x: x0, y: y0, z: 0 }, camera);

  // 2D Cross-section helpers
  const [zMin2D, zMax2D] = meta.zRange;
  const toSliceX = (t: number) =>
    SLICE_BOX.x + ((t - DOMAIN_MIN) / (DOMAIN_MAX - DOMAIN_MIN)) * SLICE_BOX.w;
  const toSliceY = (z: number) =>
    SLICE_BOX.y + SLICE_BOX.h - ((z - zMin2D) / (zMax2D - zMin2D)) * SLICE_BOX.h;

  const xSlice2DPath = useMemo(() => {
    const pts = sampleXSliceCurve(preset, y0, DOMAIN_MIN, DOMAIN_MAX, 72);
    return pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toSliceX(pt.x).toFixed(2)} ${toSliceY(pt.z).toFixed(2)}`)
      .join(' ');
  }, [preset, y0, zMin2D, zMax2D]);

  const ySlice2DPath = useMemo(() => {
    const pts = sampleYSliceCurve(preset, x0, DOMAIN_MIN, DOMAIN_MAX, 72);
    return pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toSliceX(pt.y).toFixed(2)} ${toSliceY(pt.z).toFixed(2)}`)
      .join(' ');
  }, [preset, x0, zMin2D, zMax2D]);

  const make2DTangentCoords = (t0: number, slope: number) => {
    const halfDt = 0.85 / Math.max(1, Math.abs(slope) * 0.55);
    return {
      x1: toSliceX(t0 - halfDt),
      y1: toSliceY(z0 - slope * halfDt),
      x2: toSliceX(t0 + halfDt),
      y2: toSliceY(z0 + slope * halfDt),
      triX: toSliceX(t0 + 0.55),
      triY: toSliceY(z0 + slope * 0.55),
    };
  };

  const xTan2D = make2DTangentCoords(x0, fx);
  const yTan2D = make2DTangentCoords(y0, fy);

  const toLocalSvg = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * SVG_WIDTH;
  };

  const updateFromSliceDrag = (clientX: number, target: 'x' | 'y') => {
    const sx = toLocalSvg(clientX);
    const t = clamp(
      DOMAIN_MIN + ((sx - SLICE_BOX.x) / SLICE_BOX.w) * (DOMAIN_MAX - DOMAIN_MIN),
      -2.0,
      2.0,
    );
    const rounded = Math.round(t * 20) / 20;
    if (target === 'x') {
      setX0(rounded);
    } else {
      setY0(rounded);
    }
    setActivePromptId('');
  };

  const handleSlicePointerDown = (e: PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const sx = toLocalSvg(e.clientX);
    let target: 'x' | 'y' = sliceMode === 'fy' ? 'y' : 'x';
    if (sliceMode === 'both') {
      const distX = Math.abs(sx - toSliceX(x0));
      const distY = Math.abs(sx - toSliceX(y0));
      target = distY < distX ? 'y' : 'x';
    }
    setDragCoord(target);
    updateFromSliceDrag(e.clientX, target);
  };

  const handleSlicePointerMove = (e: PointerEvent<SVGGElement>) => {
    if (!dragCoord) return;
    e.stopPropagation();
    updateFromSliceDrag(e.clientX, dragCoord);
  };

  const handleSlicePointerUp = (e: PointerEvent<SVGGElement>) => {
    if (!dragCoord) return;
    e.stopPropagation();
    setDragCoord(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const selectPreset = (nextId: PartialPresetId) => {
    setPreset(nextId);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setSliceMode(prompt.sliceMode);
    setX0(prompt.x0);
    setY0(prompt.y0);
    setActivePromptId(prompt.id);
  };

  const tTicks = [-2, -1, 0, 1, 2];
  const zTicks = [-2, -1, 0, 1, 2].filter((z) => z >= zMin2D && z <= zMax2D);

  const intuitionMessage = useMemo(() => {
    if (Math.abs(fx) < 0.04 && Math.abs(fy) < 0.04) {
      return `At (${formatNum(x0, 2)}, ${formatNum(y0, 2)}), both partial derivatives vanish (f_x ≈ 0, f_y ≈ 0)—the tangent plane is horizontal here!`;
    }
    if (sliceMode === 'both' && fx * fy < -0.02) {
      return `Opposite slopes at (${formatNum(x0, 2)}, ${formatNum(y0, 2)}): f_x = ${formatNum(fx, 2)} while f_y = ${formatNum(fy, 2)}. One direction climbs while the perpendicular slice drops.`;
    }
    if (sliceMode === 'fx') {
      return `Freezing y = ${formatNum(y0, 2)} turns z = f(x, y) into a 1D curve z(x). Drag horizontally on the right graph (or slide x₀) to watch the tangent slope f_x = ${formatNum(fx, 2)} respond.`;
    }
    if (sliceMode === 'fy') {
      return `Freezing x = ${formatNum(x0, 2)} turns z = f(x, y) into a 1D curve z(y). Drag horizontally on the right graph (or slide y₀) to measure f_y = ${formatNum(fy, 2)}.`;
    }
    return meta.note;
  }, [fx, fy, x0, y0, sliceMode, meta.note]);

  const sliceHeaderTitle =
    sliceMode === 'fx'
      ? `Cross-Section y = ${formatNum(y0, 2)} (drag x₀)`
      : sliceMode === 'fy'
        ? `Cross-Section x = ${formatNum(x0, 2)} (drag y₀)`
        : 'Both Slices (drag dot left/right)';

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Surface presets">
            {PARTIAL_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Slice direction">
            <button
              type="button"
              className={`btn btn-sm ${sliceMode === 'fx' ? 'is-selected' : ''}`}
              onClick={() => {
                setSliceMode('fx');
                setActivePromptId('');
              }}
            >
              Slice: x-dir (f_x)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${sliceMode === 'fy' ? 'is-selected' : ''}`}
              onClick={() => {
                setSliceMode('fy');
                setActivePromptId('');
              }}
            >
              y-dir (f_y)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${sliceMode === 'both' ? 'is-selected' : ''}`}
              onClick={() => {
                setSliceMode('both');
                setActivePromptId('');
              }}
            >
              Both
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
            aria-label="3D surface with vertical coordinate slice plane and tangent segment alongside 2D cross-section slope graph"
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
              <clipPath id={slice2dClipId}>
                <rect
                  x={SLICE_BOX.x}
                  y={SLICE_BOX.y}
                  width={SLICE_BOX.w}
                  height={SLICE_BOX.h}
                  rx={6}
                />
              </clipPath>
            </defs>

            {/* Pane Header Pills */}
            <g>
              <rect
                x={14}
                y={10}
                width={304}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={166}
                y={26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                3D Surface &amp; Slice Plane (drag to orbit)
              </text>

              <rect
                x={514}
                y={10}
                width={272}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={650}
                y={26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {sliceHeaderTitle}
              </text>
            </g>

            {/* Center Divider */}
            <line
              x1={496}
              y1={12}
              x2={496}
              y2={492}
              stroke="var(--border-color)"
              strokeWidth={1.2}
            />

            {/* LEFT PANE: Orbitable 3D Surface + Vertical Slice Plane */}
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
                xRange={[-2.4, 2.4]}
                yRange={[-2.4, 2.4]}
                zRange={meta.zRange}
              />

              {combinedQuads.map((item, idx) => {
                if (item.kind === 'surface') {
                  return (
                    <polygon
                      key={`pq-${idx}`}
                      points={item.quad.svgPoints}
                      fill="var(--math-area)"
                      fillOpacity={0.18 + 0.58 * item.quad.shade}
                      stroke="var(--math-curve)"
                      strokeOpacity={0.28}
                      strokeWidth={0.6}
                    />
                  );
                }
                const isSecondary = sliceMode === 'both' && item.kind === 'plane-y';
                return (
                  <polygon
                    key={`pq-${idx}`}
                    points={item.quad.svgPoints}
                    fill={isSecondary ? 'var(--math-secant)' : 'var(--math-curve)'}
                    fillOpacity={0.09}
                    stroke={isSecondary ? 'var(--math-secant)' : 'var(--math-curve)'}
                    strokeOpacity={0.18}
                    strokeWidth={0.5}
                  />
                );
              })}

              {/* Vertical drop line from P(x0, y0, z0) to xy-plane */}
              <line
                x1={floorPProj.x}
                y1={floorPProj.y}
                x2={pointPProj.x}
                y2={pointPProj.y}
                stroke="var(--math-axis)"
                strokeWidth={1.3}
                strokeDasharray="4 3"
                opacity={0.8}
              />
              <circle
                cx={floorPProj.x}
                cy={floorPProj.y}
                r={3.2}
                fill="var(--math-axis)"
              />

              {/* 3D Slice Curves */}
              {xSlice3DPath && (
                <path
                  d={xSlice3DPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth={2.9}
                  strokeLinecap="round"
                />
              )}
              {ySlice3DPath && (
                <path
                  d={ySlice3DPath}
                  fill="none"
                  stroke={sliceMode === 'both' ? 'var(--math-secant)' : 'var(--math-curve)'}
                  strokeWidth={2.9}
                  strokeLinecap="round"
                />
              )}

              {/* 3D Tangent Segments */}
              {xTangent3DPath && (
                <path
                  d={xTangent3DPath}
                  fill="none"
                  stroke="var(--math-tangent)"
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
              )}
              {yTangent3DPath && (
                <path
                  d={yTangent3DPath}
                  fill="none"
                  stroke={sliceMode === 'both' ? 'var(--math-secant)' : 'var(--math-tangent)'}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
              )}

              {/* Point P(x0, y0, z0) */}
              <circle
                cx={pointPProj.x}
                cy={pointPProj.y}
                r={5.8}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2}
              />
            </g>

            {/* Slope Readout Pill above 2D slice pane */}
            <g>
              <rect
                x={520}
                y={60}
                width={260}
                height={32}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={650}
                y={80}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                {sliceMode === 'fx'
                  ? `f_x = ${formatNum(fx, 2)}   at x₀ = ${formatNum(x0, 2)}`
                  : sliceMode === 'fy'
                    ? `f_y = ${formatNum(fy, 2)}   at y₀ = ${formatNum(y0, 2)}`
                    : `f_x = ${formatNum(fx, 2)}  |  f_y = ${formatNum(fy, 2)}`}
              </text>
            </g>

            {/* RIGHT PANE: 2D Cross-Section Graph */}
            <g
              onPointerDown={handleSlicePointerDown}
              onPointerMove={handleSlicePointerMove}
              onPointerUp={handleSlicePointerUp}
              onPointerCancel={handleSlicePointerUp}
              style={{ cursor: 'ew-resize' }}
            >
              <rect
                x={SLICE_BOX.x}
                y={SLICE_BOX.y}
                width={SLICE_BOX.w}
                height={SLICE_BOX.h}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-strong)"
                strokeWidth={1.2}
              />

              <g clipPath={`url(#${slice2dClipId})`}>
                {/* Gridlines */}
                {tTicks.map((tv) => {
                  const sx = toSliceX(tv);
                  return (
                    <line
                      key={`tx-${tv}`}
                      x1={sx}
                      y1={SLICE_BOX.y}
                      x2={sx}
                      y2={SLICE_BOX.y + SLICE_BOX.h}
                      stroke={tv === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                      strokeWidth={tv === 0 ? 1.25 : 0.8}
                      strokeOpacity={tv === 0 ? 0.75 : 0.6}
                    />
                  );
                })}
                {zTicks.map((zv) => {
                  const sy = toSliceY(zv);
                  return (
                    <line
                      key={`tz-${zv}`}
                      x1={SLICE_BOX.x}
                      y1={sy}
                      x2={SLICE_BOX.x + SLICE_BOX.w}
                      y2={sy}
                      stroke={zv === 0 ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                      strokeWidth={zv === 0 ? 1.25 : 0.8}
                      strokeOpacity={zv === 0 ? 0.75 : 0.6}
                    />
                  );
                })}

                {/* x-slice curve + tangent */}
                {(sliceMode === 'fx' || sliceMode === 'both') && (
                  <g>
                    <path
                      d={xSlice2DPath}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth={2.6}
                      strokeLinecap="round"
                    />
                    {/* Rise/run triangle */}
                    <path
                      d={`M ${toSliceX(x0).toFixed(2)} ${toSliceY(z0).toFixed(2)} L ${xTan2D.triX.toFixed(2)} ${toSliceY(z0).toFixed(2)} L ${xTan2D.triX.toFixed(2)} ${xTan2D.triY.toFixed(2)}`}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.3}
                      strokeDasharray="3 3"
                      opacity={0.7}
                    />
                    <line
                      x1={xTan2D.x1}
                      y1={xTan2D.y1}
                      x2={xTan2D.x2}
                      y2={xTan2D.y2}
                      stroke="var(--math-tangent)"
                      strokeWidth={2.7}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={toSliceX(x0)}
                      cy={toSliceY(z0)}
                      r={6.4}
                      fill="var(--math-tangent)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2}
                    />
                  </g>
                )}

                {/* y-slice curve + tangent */}
                {(sliceMode === 'fy' || sliceMode === 'both') && (
                  <g>
                    <path
                      d={ySlice2DPath}
                      fill="none"
                      stroke={sliceMode === 'both' ? 'var(--math-secant)' : 'var(--math-curve)'}
                      strokeWidth={2.6}
                      strokeLinecap="round"
                    />
                    {sliceMode === 'fy' && (
                      <path
                        d={`M ${toSliceX(y0).toFixed(2)} ${toSliceY(z0).toFixed(2)} L ${yTan2D.triX.toFixed(2)} ${toSliceY(z0).toFixed(2)} L ${yTan2D.triX.toFixed(2)} ${yTan2D.triY.toFixed(2)}`}
                        fill="none"
                        stroke="var(--math-tangent)"
                        strokeWidth={1.3}
                        strokeDasharray="3 3"
                        opacity={0.7}
                      />
                    )}
                    <line
                      x1={yTan2D.x1}
                      y1={yTan2D.y1}
                      x2={yTan2D.x2}
                      y2={yTan2D.y2}
                      stroke={sliceMode === 'both' ? 'var(--math-secant)' : 'var(--math-tangent)'}
                      strokeWidth={2.7}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={toSliceX(y0)}
                      cy={toSliceY(z0)}
                      r={6.4}
                      fill={sliceMode === 'both' ? 'var(--math-secant)' : 'var(--math-tangent)'}
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2}
                    />
                  </g>
                )}
              </g>
            </g>

            {/* 2D Cross-Section Ticks & Labels */}
            <g aria-hidden="true">
              {tTicks.map((tv) => (
                <text
                  key={`xt-${tv}`}
                  x={toSliceX(tv)}
                  y={SLICE_BOX.y + SLICE_BOX.h + 16}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {tv}
                </text>
              ))}
              {zTicks.map((zv) => (
                <text
                  key={`zt-${zv}`}
                  x={SLICE_BOX.x - 8}
                  y={toSliceY(zv) + 4}
                  textAnchor="end"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--math-axis-label)"
                >
                  {zv}
                </text>
              ))}
              <text
                x={SLICE_BOX.x + SLICE_BOX.w / 2}
                y={SLICE_BOX.y + SLICE_BOX.h + 34}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                {sliceMode === 'fx'
                  ? `x (with y = ${formatNum(y0, 2)} frozen)`
                  : sliceMode === 'fy'
                    ? `y (with x = ${formatNum(x0, 2)} frozen)`
                    : 't (x₀ on curve, y₀ on amber)'}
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
                fill="var(--text-primary)"
              >
                {`P(${formatNum(x0, 2)}, ${formatNum(y0, 2)}, ${formatNum(z0, 2)})   |   f_x = ${formatNum(fx, 2)}   |   f_y = ${formatNum(fy, 2)}`}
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
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              {sliceMode === 'fy' ? (
                <>
                  Slice <MathTex tex="x = x_0" />
                </>
              ) : (
                <>
                  Slice <MathTex tex="y = y_0" />
                </>
              )}
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            <span>
              {sliceMode === 'fy' ? (
                <>
                  Tangent slope <MathTex tex="f_y" />
                </>
              ) : (
                <>
                  Tangent slope <MathTex tex="f_x" />
                </>
              )}
            </span>
          </span>
          {sliceMode === 'both' && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
              <span>
                Sideways slice &amp; slope <MathTex tex="f_y" />
              </span>
            </span>
          )}
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Coordinate x₀</span>
              <span className="mono-val">x₀ = {formatNum(x0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.0}
              max={2.0}
              step={0.05}
              value={x0}
              onChange={(e) => {
                setX0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Coordinate y₀</span>
              <span className="mono-val">y₀ = {formatNum(y0, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={-2.0}
              max={2.0}
              step={0.05}
              value={y0}
              onChange={(e) => {
                setY0(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Snap Point (x₀, y₀)</span>
            </div>
            <div className="zoom-presets">
              {[
                { label: '(0, 0)', x: 0, y: 0 },
                { label: '(1, 1)', x: 1, y: 1 },
                { label: '(0, −0.5)', x: 0, y: -0.5 },
              ].map((snap) => (
                <button
                  key={snap.label}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setX0(snap.x);
                    setY0(snap.y);
                    setActivePromptId('');
                  }}
                >
                  {snap.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Freeze One Variable, Measure Slope</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Surface</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Point P</span>
            <MathTex
              tex={String.raw`(${formatNum(x0, 2)},\; ${formatNum(y0, 2)},\; ${formatNum(z0, 2)})`}
            />
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={meta.fxTex} />
            </span>
            <MathTex tex={String.raw`f_x = ${formatNum(fx, 2)}`} />
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={meta.fyTex} />
            </span>
            <MathTex tex={String.raw`f_y = ${formatNum(fy, 2)}`} />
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

export default PartialDerivativesSlicesViz;
