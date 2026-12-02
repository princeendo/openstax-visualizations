import { useId, useMemo, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  build3DPolylinePath,
  project3D,
  sampleHeightSurface,
  type Camera3D,
} from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  CONTOUR_DOMAIN,
  CONTOUR_LEVELS,
  DEFAULT_QUADRATIC_PARAMS,
  EXTREMA_PRESETS,
  SURFACE_DOMAIN_X,
  SURFACE_DOMAIN_Y,
  SURFACE_Z_CLAMP,
  buildContourSvgPath,
  computeContourSegments,
  evalSurface,
  getCriticalPoints,
  getExtremaPreset,
  samplePrincipalRib,
  type ClassificationId,
  type ExtremaPresetId,
  type QuadraticParams,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const CONTOUR_X = 515;
const CONTOUR_Y = 120;
const CONTOUR_SIZE = 265;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ExtremaPresetId;
  quad?: QuadraticParams;
  inspectId?: string;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'twist-saddle',
    title: '1. Cross-term b² > ac twists a bowl into a saddle',
    description:
      'Both f_xx = 1.0 and f_yy = 1.0 curve upward along the coordinate axes, yet b = f_xy = 1.4 makes D = ac − b² = −0.96 < 0. Watch the diagonal principal ribs twist into opposite curvatures!',
    preset: 'quadratic',
    quad: { a: 1.0, b: 1.4, c: 1.0 },
    inspectId: 'origin',
  },
  {
    id: 'opposite-signs',
    title: '2. Opposite signs of f_xx and f_yy guarantee a saddle',
    description:
      'With a = 1.3 > 0 and c = −1.1 < 0 (even with zero twist b = 0), D = ac < 0 immediately. One parabola rib opens upward while the perpendicular rib opens downward.',
    preset: 'quadratic',
    quad: { a: 1.3, b: 0, c: -1.1 },
    inspectId: 'origin',
  },
  {
    id: 'two-point-compare',
    title: '3. Compare a saddle and local min side-by-side',
    description:
      'On f(x,y) = 0.28x³ − 0.85x + 0.5y² − 0.5y, click between P1 (Saddle) and P2 (Local Min) in the contour map to see X-shaped saddle contours vs. nested oval minimum rings.',
    preset: 'two-point',
    inspectId: 'saddle',
  },
];

function classificationColor(cls: ClassificationId): string {
  switch (cls) {
    case 'local-min':
      return 'var(--math-area)';
    case 'local-max':
      return 'var(--math-tangent)';
    case 'saddle':
      return 'var(--math-secant)';
    case 'inconclusive':
      return 'var(--text-muted)';
  }
}

function ribColor(curvature: number): string {
  if (curvature > 0.02) return 'var(--math-area)';
  if (curvature < -0.02) return 'var(--math-tangent)';
  return 'var(--math-secant)';
}

function shortBadgeText(cls: ClassificationId): string {
  switch (cls) {
    case 'local-min':
      return 'Min';
    case 'local-max':
      return 'Max';
    case 'saddle':
      return 'Saddle';
    case 'inconclusive':
      return 'D = 0';
  }
}

export function MultivariableExtremaSaddleViz() {
  const uid = useId().replace(/:/g, '');
  const leftClipId = `mes-3d-${uid}`;
  const contourClipId = `mes-contour-${uid}`;

  const [presetId, setPresetId] = useState<ExtremaPresetId>('quadratic');
  const [quad, setQuad] = useState<QuadraticParams>(DEFAULT_QUADRATIC_PARAMS);
  const [inspectedId, setInspectedId] = useState<string>('origin');
  const [ribSpan, setRibSpan] = useState<number>(1.35);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.46,
  });

  const camera: Camera3D = useMemo(
    () => ({
      yaw,
      pitch,
      scale: 58,
      cx: 255,
      cy: 285,
      distance: 16,
    }),
    [yaw, pitch],
  );

  const presetMeta = getExtremaPreset(presetId);

  const criticalPoints = useMemo(
    () => getCriticalPoints(presetId, quad),
    [presetId, quad],
  );

  const activeCp = useMemo(
    () => criticalPoints.find((c) => c.id === inspectedId) ?? criticalPoints[0],
    [criticalPoints, inspectedId],
  );

  const surfaceQuads = useMemo(
    () =>
      sampleHeightSurface(
        (x, y) => evalSurface(presetId, x, y, quad),
        SURFACE_DOMAIN_X,
        SURFACE_DOMAIN_Y,
        24,
        24,
        camera,
        SURFACE_Z_CLAMP,
      ),
    [presetId, quad, camera],
  );

  const rib1Path = useMemo(() => {
    const pts = samplePrincipalRib(
      presetId,
      activeCp,
      activeCp.dir1,
      quad,
      ribSpan,
      40,
      0.035,
    );
    return build3DPolylinePath(pts, camera);
  }, [presetId, activeCp, quad, ribSpan, camera]);

  const rib2Path = useMemo(() => {
    const pts = samplePrincipalRib(
      presetId,
      activeCp,
      activeCp.dir2,
      quad,
      ribSpan,
      40,
      0.035,
    );
    return build3DPolylinePath(pts, camera);
  }, [presetId, activeCp, quad, ribSpan, camera]);

  const contourTransform = useMemo(
    () => createPlotTransform(CONTOUR_DOMAIN, CONTOUR_SIZE, CONTOUR_SIZE),
    [],
  );

  const contourPaths = useMemo(() => {
    const fn = (x: number, y: number) => evalSurface(presetId, x, y, quad);
    const xRange: [number, number] = [CONTOUR_DOMAIN.xMin, CONTOUR_DOMAIN.xMax];
    const yRange: [number, number] = [CONTOUR_DOMAIN.yMin, CONTOUR_DOMAIN.yMax];

    return CONTOUR_LEVELS.map((level) => {
      const segs = computeContourSegments(fn, xRange, yRange, level, 38, 38);
      return {
        level,
        d: buildContourSvgPath(segs, contourTransform, CONTOUR_X, CONTOUR_Y),
      };
    });
  }, [presetId, quad, contourTransform]);

  const activeLevelPath = useMemo(() => {
    const fn = (x: number, y: number) => evalSurface(presetId, x, y, quad);
    const xRange: [number, number] = [CONTOUR_DOMAIN.xMin, CONTOUR_DOMAIN.xMax];
    const yRange: [number, number] = [CONTOUR_DOMAIN.yMin, CONTOUR_DOMAIN.yMax];
    const segs = computeContourSegments(fn, xRange, yRange, activeCp.z, 44, 44);
    return buildContourSvgPath(segs, contourTransform, CONTOUR_X, CONTOUR_Y);
  }, [presetId, quad, activeCp.z, contourTransform]);

  const handleSelectPreset = (nextId: ExtremaPresetId) => {
    setPresetId(nextId);
    setActivePromptId('');
    if (nextId === 'quadratic') {
      setInspectedId('origin');
    } else if (nextId === 'two-point') {
      setInspectedId('saddle');
    } else {
      setInspectedId('monkey');
    }
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    if (prompt.quad) {
      setQuad(prompt.quad);
    }
    if (prompt.inspectId) {
      setInspectedId(prompt.inspectId);
    }
    setActivePromptId(prompt.id);
  };

  const updateQuadParam = (key: keyof QuadraticParams, value: number) => {
    setQuad((prev) => ({ ...prev, [key]: clamp(value, -2, 2) }));
    setActivePromptId('');
  };

  const insightText = useMemo(() => {
    if (presetId === 'monkey-saddle') {
      return 'At (0, 0), every second derivative vanishes (f_xx = f_yy = f_xy = 0), so D = 0 gives no verdict. Looking at the 3D surface and 6-petal contours reveals a monkey saddle: three ridges and three valleys meet at the origin.';
    }
    if (activeCp.classification === 'saddle') {
      if (presetId === 'quadratic' && quad.a > 0 && quad.c > 0) {
        return `Even though f_xx = ${formatNum(activeCp.fxx)} > 0 and f_yy = ${formatNum(activeCp.fyy)} > 0 along the x and y axes, the mixed twist b = ${formatNum(activeCp.fxy)} makes b² > ac so D = ${formatNum(activeCp.D)} < 0. Along the rotated principal axes, k1 = ${formatNum(activeCp.k1)} and k2 = ${formatNum(activeCp.k2)} have opposite signs!`;
      }
      return `Because D = ${formatNum(activeCp.D)} < 0, the principal curvatures have opposite signs (k1 = ${formatNum(activeCp.k1)}, k2 = ${formatNum(activeCp.k2)}). Moving one way climbs uphill while moving perpendicularly drops downhill.`;
    }
    if (activeCp.classification === 'local-min') {
      return `Both principal curvatures are positive (k1 = ${formatNum(activeCp.k1)}, k2 = ${formatNum(activeCp.k2)}), so D > 0 and f_xx > 0. Every direction curves upward into a local bowl.`;
    }
    if (activeCp.classification === 'local-max') {
      return `Both principal curvatures are negative (k1 = ${formatNum(activeCp.k1)}, k2 = ${formatNum(activeCp.k2)}), so D > 0 and f_xx < 0. Every direction bends downward from a local dome.`;
    }
    return `D = 0 means at least one principal curvature vanishes (k1 = ${formatNum(activeCp.k1)}, k2 = ${formatNum(activeCp.k2)}), creating a flat trough/ridge or higher-order saddle that the second derivatives alone cannot distinguish.`;
  }, [presetId, activeCp, quad.a, quad.c]);

  const axis0X = CONTOUR_X + contourTransform.toScreenX(0);
  const axis0Y = CONTOUR_Y + contourTransform.toScreenY(0);

  // Principal axis crosshair endpoints on 2D contour plot
  const cpContourX = CONTOUR_X + contourTransform.toScreenX(activeCp.x);
  const cpContourY = CONTOUR_Y + contourTransform.toScreenY(activeCp.y);
  const pxScale = CONTOUR_SIZE / (CONTOUR_DOMAIN.xMax - CONTOUR_DOMAIN.xMin);
  const crossLen = 0.55 * pxScale;

  const badgeAccent = classificationColor(activeCp.classification);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Surface preset">
            {EXTREMA_PRESETS.map((p) => (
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
            {presetId === 'two-point' && (
              <>
                <button
                  type="button"
                  className={`btn btn-sm ${activeCp.id === 'saddle' ? 'is-selected' : ''}`}
                  onClick={() => {
                    setInspectedId('saddle');
                    setActivePromptId('');
                  }}
                >
                  Inspect Saddle
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${activeCp.id === 'min' ? 'is-selected' : ''}`}
                  onClick={() => {
                    setInspectedId('min');
                    setActivePromptId('');
                  }}
                >
                  Inspect Local Min
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={resetView}
            >
              Reset View
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            aria-label="3D surface with principal curvature ribs and synced 2D contour map"
          >
            <defs>
              <clipPath id={leftClipId}>
                <rect x="6" y="6" width="490" height="538" rx="6" />
              </clipPath>
              <clipPath id={contourClipId}>
                <rect
                  x={CONTOUR_X}
                  y={CONTOUR_Y}
                  width={CONTOUR_SIZE}
                  height={CONTOUR_SIZE}
                  rx="8"
                />
              </clipPath>
            </defs>

            <rect
              x="0"
              y="0"
              width={SVG_WIDTH}
              height={SVG_HEIGHT}
              fill="var(--math-canvas-bg)"
            />

            {/* Divider between 3D stage and 2D contour pane */}
            <line
              x1="498"
              y1="16"
              x2="498"
              y2="534"
              stroke="var(--border-color)"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* LEFT PANE: Orbitable 3D Surface */}
            <g
              clipPath={`url(#${leftClipId})`}
              {...orbitHandlers}
              style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
            >
              <rect x="0" y="0" width="498" height={SVG_HEIGHT} fill="transparent" />

              <Axes3D
                camera={camera}
                xRange={[-2, 2]}
                yRange={[-2, 2]}
                zRange={[-2.2, 2.2]}
                showFloorGrid
              />

              {/* Shaded surface quads */}
              <g>
                {surfaceQuads.map((q, idx) => (
                  <polygon
                    key={idx}
                    points={q.svgPoints}
                    fill="var(--math-area)"
                    fillOpacity={0.18 + 0.58 * q.shade}
                    stroke="var(--math-curve)"
                    strokeOpacity={0.28}
                    strokeWidth={0.7}
                  />
                ))}
              </g>

              {/* Floor projections and stems for critical points */}
              {criticalPoints.map((cp) => {
                const floorProj = project3D({ x: cp.x, y: cp.y, z: 0 }, camera);
                const surfProj = project3D({ x: cp.x, y: cp.y, z: cp.z }, camera);
                const isSelected = cp.id === activeCp.id;
                return (
                  <g key={`stem-${cp.id}`}>
                    <line
                      x1={floorProj.x}
                      y1={floorProj.y}
                      x2={surfProj.x}
                      y2={surfProj.y}
                      stroke={isSelected ? 'var(--math-handle-p)' : 'var(--math-handle-q)'}
                      strokeWidth={1.4}
                      strokeDasharray="3 3"
                      opacity={0.75}
                    />
                    <circle
                      cx={floorProj.x}
                      cy={floorProj.y}
                      r={3.5}
                      fill="none"
                      stroke={isSelected ? 'var(--math-handle-p)' : 'var(--math-handle-q)'}
                      strokeWidth={1.4}
                      opacity={0.75}
                    />
                  </g>
                );
              })}

              {/* Principal curvature parabola trace ribs through inspected point */}
              {rib1Path && (
                <g>
                  <path
                    d={rib1Path}
                    fill="none"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={5.2}
                    strokeLinecap="round"
                    opacity={0.65}
                  />
                  <path
                    d={rib1Path}
                    fill="none"
                    stroke={ribColor(activeCp.k1)}
                    strokeWidth={3.1}
                    strokeLinecap="round"
                  />
                </g>
              )}
              {rib2Path && (
                <g>
                  <path
                    d={rib2Path}
                    fill="none"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={5.2}
                    strokeLinecap="round"
                    opacity={0.65}
                  />
                  <path
                    d={rib2Path}
                    fill="none"
                    stroke={ribColor(activeCp.k2)}
                    strokeWidth={3.1}
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* Critical point markers on 3D surface */}
              {criticalPoints.map((cp) => {
                const p3 = project3D({ x: cp.x, y: cp.y, z: cp.z + 0.04 }, camera);
                const isSelected = cp.id === activeCp.id;
                return (
                  <g key={`3d-cp-${cp.id}`}>
                    <circle
                      cx={p3.x}
                      cy={p3.y}
                      r={isSelected ? 7.5 : 5.5}
                      fill={isSelected ? 'var(--math-handle-p)' : 'var(--math-handle-q)'}
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.2}
                    />
                  </g>
                );
              })}

              {/* Orbit instruction badge */}
              <g transform="translate(16, 14)" pointerEvents="none">
                <rect
                  x="0"
                  y="0"
                  width="206"
                  height="28"
                  rx="7"
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x="103"
                  y="18"
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  Drag 3D surface to orbit
                </text>
              </g>
            </g>

            {/* RIGHT PANE: Synced 2D Contour Plot */}
            <g>
              <text
                x={CONTOUR_X}
                y="104"
                fill="var(--text-primary)"
                fontSize="13"
                fontWeight="700"
                fontFamily="var(--font-sans)"
              >
                2D Contours f(x, y) = c
              </text>
              <text
                x={CONTOUR_X + CONTOUR_SIZE}
                y="104"
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                [-2, 2] x [-2, 2]
              </text>

              {/* Contour box background */}
              <rect
                x={CONTOUR_X}
                y={CONTOUR_Y}
                width={CONTOUR_SIZE}
                height={CONTOUR_SIZE}
                rx="8"
                fill="var(--bg-subtle)"
                fillOpacity={0.35}
                stroke="var(--border-strong)"
                strokeWidth={1.2}
              />

              <g clipPath={`url(#${contourClipId})`}>
                {/* Minimal crosshairs and unit grid */}
                {[-1, 1].map((gVal) => {
                  const gx = CONTOUR_X + contourTransform.toScreenX(gVal);
                  const gy = CONTOUR_Y + contourTransform.toScreenY(gVal);
                  return (
                    <g key={`cg-${gVal}`}>
                      <line
                        x1={gx}
                        y1={CONTOUR_Y}
                        x2={gx}
                        y2={CONTOUR_Y + CONTOUR_SIZE}
                        stroke="var(--math-grid-minor)"
                        strokeWidth={1}
                      />
                      <line
                        x1={CONTOUR_X}
                        y1={gy}
                        x2={CONTOUR_X + CONTOUR_SIZE}
                        y2={gy}
                        stroke="var(--math-grid-minor)"
                        strokeWidth={1}
                      />
                    </g>
                  );
                })}
                <line
                  x1={CONTOUR_X}
                  y1={axis0Y}
                  x2={CONTOUR_X + CONTOUR_SIZE}
                  y2={axis0Y}
                  stroke="var(--math-axis)"
                  strokeWidth={1}
                  opacity={0.55}
                />
                <line
                  x1={axis0X}
                  y1={CONTOUR_Y}
                  x2={axis0X}
                  y2={CONTOUR_Y + CONTOUR_SIZE}
                  stroke="var(--math-axis)"
                  strokeWidth={1}
                  opacity={0.55}
                />

                {/* Background level contours */}
                {contourPaths.map((cpItem) =>
                  cpItem.d ? (
                    <path
                      key={`lv-${cpItem.level}`}
                      d={cpItem.d}
                      fill="none"
                      stroke={
                        cpItem.level > 0
                          ? 'var(--math-area)'
                          : cpItem.level < 0
                            ? 'var(--math-tangent)'
                            : 'var(--math-axis)'
                      }
                      strokeWidth={1.25}
                      opacity={0.58}
                    />
                  ) : null,
                )}

                {/* Highlighted critical-level contour (shows saddle X-crossings!) */}
                {activeLevelPath && (
                  <path
                    d={activeLevelPath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={2.2}
                    strokeDasharray="5 3"
                    opacity={0.92}
                  />
                )}

                {/* Principal curvature crosshairs at inspected critical point */}
                <line
                  x1={cpContourX - activeCp.dir1[0] * crossLen}
                  y1={cpContourY + activeCp.dir1[1] * crossLen}
                  x2={cpContourX + activeCp.dir1[0] * crossLen}
                  y2={cpContourY - activeCp.dir1[1] * crossLen}
                  stroke={ribColor(activeCp.k1)}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
                <line
                  x1={cpContourX - activeCp.dir2[0] * crossLen}
                  y1={cpContourY + activeCp.dir2[1] * crossLen}
                  x2={cpContourX + activeCp.dir2[0] * crossLen}
                  y2={cpContourY - activeCp.dir2[1] * crossLen}
                  stroke={ribColor(activeCp.k2)}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />

                {/* Small axis tick labels */}
                <text
                  x={CONTOUR_X + CONTOUR_SIZE - 14}
                  y={axis0Y - 5}
                  fill="var(--math-axis-label)"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  x
                </text>
                <text
                  x={axis0X + 6}
                  y={CONTOUR_Y + 14}
                  fill="var(--math-axis-label)"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  y
                </text>

                {/* Critical point markers & clickable badges */}
                {criticalPoints.map((cp) => {
                  const sx = CONTOUR_X + contourTransform.toScreenX(cp.x);
                  const sy = CONTOUR_Y + contourTransform.toScreenY(cp.y);
                  const isSelected = cp.id === activeCp.id;
                  const tagText = shortBadgeText(cp.classification);
                  const tagW = tagText.length * 7 + 16;
                  const placeBelow = sy < CONTOUR_Y + 42;
                  const tagY = placeBelow ? sy + 13 : sy - 31;
                  const tagX = clamp(
                    sx - tagW / 2,
                    CONTOUR_X + 6,
                    CONTOUR_X + CONTOUR_SIZE - tagW - 6,
                  );

                  return (
                    <g
                      key={`2d-cp-${cp.id}`}
                      style={{ cursor: criticalPoints.length > 1 ? 'pointer' : 'default' }}
                      onClick={() => {
                        setInspectedId(cp.id);
                        setActivePromptId('');
                      }}
                    >
                      <circle cx={sx} cy={sy} r={18} fill="transparent" />
                      {isSelected && (
                        <circle
                          cx={sx}
                          cy={sy}
                          r={10}
                          fill="none"
                          stroke="var(--math-handle-p)"
                          strokeWidth={1.8}
                          opacity={0.55}
                        />
                      )}
                      <circle
                        cx={sx}
                        cy={sy}
                        r={5.5}
                        fill={isSelected ? 'var(--math-handle-p)' : 'var(--math-handle-q)'}
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2}
                      />
                      <rect
                        x={tagX}
                        y={tagY}
                        width={tagW}
                        height={19}
                        rx="5"
                        fill="var(--math-callout-bg)"
                        stroke={
                          isSelected ? classificationColor(cp.classification) : 'var(--math-callout-border)'
                        }
                        strokeWidth={isSelected ? 1.4 : 1}
                      />
                      <text
                        x={tagX + tagW / 2}
                        y={tagY + 13}
                        textAnchor="middle"
                        fill="var(--text-primary)"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {tagText}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Live Classification Card below 2D contour plot */}
              <g transform="translate(508, 400)">
                <rect
                  x="0"
                  y="0"
                  width="278"
                  height="134"
                  rx="10"
                  fill="var(--math-callout-bg)"
                  stroke={badgeAccent}
                  strokeWidth={1.6}
                />
                <rect
                  x="12"
                  y="11"
                  width="254"
                  height="26"
                  rx="6"
                  fill="var(--bg-subtle)"
                  stroke={badgeAccent}
                  strokeWidth={1}
                />
                <text
                  x="139"
                  y="28"
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {activeCp.classificationLabel}
                </text>

                <text
                  x="14"
                  y="56"
                  fill="var(--text-secondary)"
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                >
                  {`Point (${formatNum(activeCp.x)}, ${formatNum(activeCp.y)})   z = ${formatNum(activeCp.z)}`}
                </text>
                <text
                  x="14"
                  y="77"
                  fill="var(--text-secondary)"
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                >
                  {`f_xx=${formatNum(activeCp.fxx)}  f_yy=${formatNum(activeCp.fyy)}  f_xy=${formatNum(activeCp.fxy)}`}
                </text>
                <text
                  x="14"
                  y="98"
                  fill="var(--text-primary)"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {`D = f_xx f_yy - f_xy^2 = ${formatNum(activeCp.D)}`}
                </text>
                <text
                  x="14"
                  y="119"
                  fill="var(--text-muted)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {`Principal curvatures: k1=${formatNum(activeCp.k1)}, k2=${formatNum(activeCp.k2)}`}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Upward curvature (<MathTex tex="\kappa > 0" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Downward curvature (<MathTex tex="\kappa < 0" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            Flat / degenerate (<MathTex tex="\kappa = 0" />)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Critical level contour
          </span>
        </div>

        <div className="viz-controls-row">
          {presetId === 'quadratic' ? (
            <>
              <label className="control-field">
                <span className="control-label-row">
                  <span>
                    Pure curvature <MathTex tex="a = f_{xx}" />
                  </span>
                  <span className="mono-val">{formatNum(quad.a)}</span>
                </span>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.05}
                  value={quad.a}
                  onChange={(e) => updateQuadParam('a', Number(e.target.value))}
                />
              </label>

              <label className="control-field">
                <span className="control-label-row">
                  <span>
                    Pure curvature <MathTex tex="c = f_{yy}" />
                  </span>
                  <span className="mono-val">{formatNum(quad.c)}</span>
                </span>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.05}
                  value={quad.c}
                  onChange={(e) => updateQuadParam('c', Number(e.target.value))}
                />
              </label>

              <label className="control-field">
                <span className="control-label-row">
                  <span>
                    Cross-twist <MathTex tex="b = f_{xy}" />
                  </span>
                  <span className="mono-val">{formatNum(quad.b)}</span>
                </span>
                <input
                  className="range-slider"
                  type="range"
                  min={-2}
                  max={2}
                  step={0.05}
                  value={quad.b}
                  onChange={(e) => updateQuadParam('b', Number(e.target.value))}
                />
              </label>
            </>
          ) : (
            <label className="control-field">
              <span className="control-label-row">
                <span>Principal trace rib span</span>
                <span className="mono-val">±{formatNum(ribSpan)}</span>
              </span>
              <input
                className="range-slider"
                type="range"
                min={0.5}
                max={1.75}
                step={0.05}
                value={ribSpan}
                onChange={(e) => setRibSpan(Number(e.target.value))}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Second Derivative Test &amp; Saddle Twist</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Surface</span>
            <MathTex tex={presetMeta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Critical point</span>
            <span className="mono-val">
              ({formatNum(activeCp.x)}, {formatNum(activeCp.y)}, {formatNum(activeCp.z)})
            </span>
          </div>
          <div className="readout-row">
            <MathTex tex="D = f_{xx} f_{yy} - f_{xy}^2" />
            <span className="mono-val">{formatNum(activeCp.D)}</span>
          </div>
          <div className="readout-row">
            <MathTex tex="(\kappa_1, \kappa_2)" />
            <span className="mono-val">
              ({formatNum(activeCp.k1)}, {formatNum(activeCp.k2)})
            </span>
          </div>
          <div className="readout-row">
            <span>Classification</span>
            <span className="mono-val">{activeCp.classificationLabel}</span>
          </div>
        </div>

        <div className="insight-callout">{insightText}</div>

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

export default MultivariableExtremaSaddleViz;
