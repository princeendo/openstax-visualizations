import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MathTex } from '../../components/MathTex';
import { Axes3D } from '../shared/Axes3D';
import { clamp, formatNum } from '../shared/plot';
import { sampleHeightSurface, sortByDepth } from '../shared/projection3d';
import { useOrbitCamera } from '../shared/useOrbitCamera';
import {
  build3DContourSegments,
  buildContourSvgPath,
  evaluateSurface,
  extractContourSegments,
  getSurfacePreset,
  sampleHorizontalPlaneQuads,
  SURFACE_PRESETS,
  type SurfacePresetId,
  type TaggedQuad,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const MAP_BOX = { x: 500, y: 125, w: 280, h: 280 };
const DOMAIN_MIN = -2.5;
const DOMAIN_MAX = 2.5;
const DOMAIN_SPAN = DOMAIN_MAX - DOMAIN_MIN;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: SurfacePresetId;
  c: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'steep-contours',
    title: '1. Tightly packed contours mean steep slope',
    description:
      'On the bowl (x² + y²)/2, equal vertical steps Δz produce rings that crowd closer near the rim because the surface gets steeper as r grows.',
    preset: 'bowl',
    c: 2.5,
  },
  {
    id: 'saddle-crossing',
    title: '2. Saddle point creates crossing contours at z = 0',
    description:
      'At c = 0 on (x² − y²)/2, the horizontal plane slices right through the saddle point, splitting the level set into crossing lines y = ±x.',
    preset: 'saddle',
    c: 0.0,
  },
  {
    id: 'closed-loops',
    title: '3. Closed loops mark peaks or valleys',
    description:
      'High slices on Twin Peaks encircle two separate summits; sweep c down below 1.2 to watch the two loops pinch together into one peanut contour.',
    preset: 'twin-peaks',
    c: 2.05,
  },
];

export function MultivariableSurfacesContoursViz() {
  const [preset, setPreset] = useState<SurfacePresetId>('saddle');
  const [cLevel, setCLevel] = useState<number>(getSurfacePreset('saddle').defaultC);
  const [showPlane, setShowPlane] = useState<boolean>(true);
  const [activePromptId, setActivePromptId] = useState<string>('saddle-crossing');
  const [isDraggingMap, setIsDraggingMap] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const mapClipId = useId();
  const stage3dClipId = useId();

  const { yaw, pitch, resetView, isOrbiting, orbitHandlers } = useOrbitCamera({
    yaw: 0.68,
    pitch: 0.46,
  });

  const meta = getSurfacePreset(preset);

  const camera = useMemo(
    () => ({
      yaw,
      pitch,
      scale: preset === 'bowl' ? 37 : 41,
      cx: 245,
      cy: preset === 'bowl' ? 325 : 290,
      distance: 18,
    }),
    [yaw, pitch, preset],
  );

  const toMapX = (wx: number) => MAP_BOX.x + ((wx - DOMAIN_MIN) / DOMAIN_SPAN) * MAP_BOX.w;
  const toMapY = (wy: number) => MAP_BOX.y + MAP_BOX.h - ((wy - DOMAIN_MIN) / DOMAIN_SPAN) * MAP_BOX.h;

  const evalFn = useMemo(
    () => (x: number, y: number) => evaluateSurface(preset, x, y),
    [preset],
  );

  const surfaceQuads = useMemo(
    () =>
      sampleHeightSurface(
        evalFn,
        [DOMAIN_MIN, DOMAIN_MAX],
        [DOMAIN_MIN, DOMAIN_MAX],
        18,
        18,
        camera,
      ),
    [evalFn, camera],
  );

  const planeQuads = useMemo(
    () =>
      showPlane
        ? sampleHorizontalPlaneQuads(
            cLevel,
            [DOMAIN_MIN, DOMAIN_MAX],
            [DOMAIN_MIN, DOMAIN_MAX],
            12,
            camera,
          )
        : [],
    [showPlane, cLevel, camera],
  );

  const combinedQuads = useMemo<TaggedQuad[]>(() => {
    const tagged: TaggedQuad[] = [
      ...surfaceQuads.map((quad) => ({ kind: 'surface' as const, quad, depth: quad.depth })),
      ...planeQuads.map((quad) => ({ kind: 'plane' as const, quad, depth: quad.depth })),
    ];
    return sortByDepth(tagged);
  }, [surfaceQuads, planeQuads]);

  const staticContours = useMemo(() => {
    return meta.contourLevels.map((level) => {
      const segs = extractContourSegments(
        evalFn,
        level,
        [DOMAIN_MIN, DOMAIN_MAX],
        [DOMAIN_MIN, DOMAIN_MAX],
        34,
      );
      return {
        level,
        path: buildContourSvgPath(segs, toMapX, toMapY),
      };
    });
  }, [meta.contourLevels, evalFn]);

  const activeContourSegs = useMemo(
    () =>
      extractContourSegments(
        evalFn,
        cLevel,
        [DOMAIN_MIN, DOMAIN_MAX],
        [DOMAIN_MIN, DOMAIN_MAX],
        40,
      ),
    [evalFn, cLevel],
  );

  const activeMapPath = useMemo(
    () => buildContourSvgPath(activeContourSegs, toMapX, toMapY),
    [activeContourSegs],
  );

  const active3DPath = useMemo(
    () => build3DContourSegments(activeContourSegs, cLevel, camera),
    [activeContourSegs, cLevel, camera],
  );

  const updateCFromClientY = (clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sy = ((clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const t = clamp((MAP_BOX.y + MAP_BOX.h - sy) / MAP_BOX.h, 0, 1);
    const nextC = meta.cMin + t * (meta.cMax - meta.cMin);
    setCLevel(Math.round(nextC * 100) / 100);
    setActivePromptId('');
  };

  const handleMapPointerDown = (event: PointerEvent<SVGGElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingMap(true);
    updateCFromClientY(event.clientY);
  };

  const handleMapPointerMove = (event: PointerEvent<SVGGElement>) => {
    if (!isDraggingMap) return;
    event.stopPropagation();
    updateCFromClientY(event.clientY);
  };

  const handleMapPointerUp = (event: PointerEvent<SVGGElement>) => {
    if (!isDraggingMap) return;
    event.stopPropagation();
    setIsDraggingMap(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const selectPreset = (nextId: SurfacePresetId) => {
    const nextMeta = getSurfacePreset(nextId);
    setPreset(nextId);
    setCLevel(nextMeta.defaultC);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setCLevel(prompt.c);
    setShowPlane(true);
    setActivePromptId(prompt.id);
  };

  const cFraction = clamp((cLevel - meta.cMin) / Math.max(1e-6, meta.cMax - meta.cMin), 0, 1);
  const gaugeMarkerY = MAP_BOX.y + MAP_BOX.h - cFraction * MAP_BOX.h;
  const domainTicks = [-2, -1, 0, 1, 2];

  const intuitionMessage = useMemo(() => {
    if (preset === 'saddle' && Math.abs(cLevel) < 0.08) {
      return 'At c ≈ 0, the horizontal slice hits the saddle point at (0, 0). The level curve degenerates into two crossing lines y = x and y = −x.';
    }
    if (preset === 'twin-peaks' && cLevel > 1.75) {
      return `At c = ${formatNum(cLevel, 2)}, the slicing plane cuts only the taller peaks, creating closed loops around local maxima.`;
    }
    if (preset === 'bowl') {
      const r = Math.sqrt(Math.max(0, 2 * cLevel));
      return `Each slice z = ${formatNum(cLevel, 2)} cuts the paraboloid in a circle of radius √(2c) ≈ ${formatNum(r, 2)}. Notice how rings pack tighter at larger c.`;
    }
    return meta.note;
  }, [preset, cLevel, meta.note]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Surface presets">
            {SURFACE_PRESETS.map((item) => (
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

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm ${showPlane ? 'is-selected' : ''}`}
              onClick={() => setShowPlane((prev) => !prev)}
            >
              {showPlane ? 'Hide Plane z = c' : 'Show Plane z = c'}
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
            aria-label="3D surface z equals f of x and y sliced by plane z equals c alongside its 2D topographic contour map"
          >
            <defs>
              <clipPath id={stage3dClipId}>
                <rect x={8} y={42} width={454} height={448} rx={8} />
              </clipPath>
              <clipPath id={mapClipId}>
                <rect x={MAP_BOX.x} y={MAP_BOX.y} width={MAP_BOX.w} height={MAP_BOX.h} rx={6} />
              </clipPath>
            </defs>

            {/* Pane Header Pills */}
            <g>
              <rect
                x={14}
                y={10}
                width={294}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={161}
                y={26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                3D Surface z = f(x, y) (drag to orbit)
              </text>

              <rect
                x={498}
                y={10}
                width={284}
                height={24}
                rx={12}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={640}
                y={26}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                2D Contour Map (drag vertically for c)
              </text>
            </g>

            {/* Center Divider */}
            <line
              x1={468}
              y1={12}
              x2={468}
              y2={492}
              stroke="var(--border-color)"
              strokeWidth={1.2}
            />

            {/* LEFT PANE: Orbitable 3D Surface + Horizontal Slice Plane */}
            <g
              {...orbitHandlers}
              style={{ cursor: isOrbiting ? 'grabbing' : 'grab' }}
              clipPath={`url(#${stage3dClipId})`}
            >
              <rect
                x={8}
                y={42}
                width={454}
                height={448}
                fill="var(--math-canvas-bg)"
                rx={8}
              />

              <Axes3D
                camera={camera}
                xRange={[-2.6, 2.6]}
                yRange={[-2.6, 2.6]}
                zRange={meta.zRange}
              />

              {combinedQuads.map((item, idx) =>
                item.kind === 'surface' ? (
                  <polygon
                    key={`sq-${idx}`}
                    points={item.quad.svgPoints}
                    fill="var(--math-area)"
                    fillOpacity={0.18 + 0.58 * item.quad.shade}
                    stroke="var(--math-curve)"
                    strokeOpacity={0.28}
                    strokeWidth={0.65}
                  />
                ) : (
                  <polygon
                    key={`pq-${idx}`}
                    points={item.quad.svgPoints}
                    fill="var(--math-tangent)"
                    fillOpacity={0.11}
                    stroke="var(--math-tangent)"
                    strokeOpacity={0.22}
                    strokeWidth={0.5}
                  />
                ),
              )}

              {active3DPath && (
                <g>
                  <path
                    d={active3DPath}
                    fill="none"
                    stroke="var(--math-canvas-bg)"
                    strokeOpacity={0.7}
                    strokeWidth={4.6}
                    strokeLinecap="round"
                  />
                  <path
                    d={active3DPath}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={2.7}
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>

            {/* Right Pane Level Indicator Badge */}
            <g>
              <rect
                x={500}
                y={64}
                width={280}
                height={28}
                rx={8}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={640}
                y={82}
                textAnchor="middle"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-tangent)"
              >
                {`Active Level Slice:  z = c = ${formatNum(cLevel, 2)}`}
              </text>
            </g>

            {/* Vertical c-level thermometer indicator along left edge of 2D map */}
            <g>
              <line
                x1={486}
                y1={MAP_BOX.y}
                x2={486}
                y2={MAP_BOX.y + MAP_BOX.h}
                stroke="var(--math-grid-major)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              <line
                x1={486}
                y1={gaugeMarkerY}
                x2={486}
                y2={MAP_BOX.y + MAP_BOX.h}
                stroke="var(--math-tangent)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              <circle
                cx={486}
                cy={gaugeMarkerY}
                r={5}
                fill="var(--math-tangent)"
                stroke="var(--math-handle-ring)"
                strokeWidth={1.6}
              />
            </g>

            {/* RIGHT PANE: Synced 2D Contour Map */}
            <g
              onPointerDown={handleMapPointerDown}
              onPointerMove={handleMapPointerMove}
              onPointerUp={handleMapPointerUp}
              onPointerCancel={handleMapPointerUp}
              style={{ cursor: isDraggingMap ? 'ns-resize' : 'ns-resize' }}
            >
              <rect
                x={MAP_BOX.x}
                y={MAP_BOX.y}
                width={MAP_BOX.w}
                height={MAP_BOX.h}
                rx={6}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-strong)"
                strokeWidth={1.2}
              />

              <g clipPath={`url(#${mapClipId})`}>
                {/* Domain grid */}
                {domainTicks.map((t) => {
                  const sx = toMapX(t);
                  const sy = toMapY(t);
                  const isZero = t === 0;
                  return (
                    <g key={`grid-${t}`}>
                      <line
                        x1={sx}
                        y1={MAP_BOX.y}
                        x2={sx}
                        y2={MAP_BOX.y + MAP_BOX.h}
                        stroke={isZero ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                        strokeWidth={isZero ? 1.3 : 0.8}
                        strokeOpacity={isZero ? 0.75 : 0.6}
                      />
                      <line
                        x1={MAP_BOX.x}
                        y1={sy}
                        x2={MAP_BOX.x + MAP_BOX.w}
                        y2={sy}
                        stroke={isZero ? 'var(--math-axis)' : 'var(--math-grid-major)'}
                        strokeWidth={isZero ? 1.3 : 0.8}
                        strokeOpacity={isZero ? 0.75 : 0.6}
                      />
                    </g>
                  );
                })}

                {/* 9 Background Level Contours */}
                {staticContours.map((item, idx) =>
                  item.path ? (
                    <path
                      key={`contour-${idx}`}
                      d={item.path}
                      fill="none"
                      stroke={item.level < 0 ? 'var(--math-secant)' : 'var(--math-curve)'}
                      strokeWidth={1.35}
                      strokeOpacity={0.38 + (idx / 8) * 0.35}
                      strokeLinecap="round"
                    />
                  ) : null,
                )}

                {/* Active f(x, y) = c Glowing Contour */}
                {activeMapPath && (
                  <g style={{ filter: 'var(--math-glow)' }}>
                    <path
                      d={activeMapPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeOpacity={0.22}
                      strokeWidth={7}
                      strokeLinecap="round"
                    />
                    <path
                      d={activeMapPath}
                      fill="none"
                      stroke="var(--math-tangent)"
                      strokeWidth={3.1}
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            </g>

            {/* 2D Contour Axis Ticks & Labels (outside clipPath) */}
            <g aria-hidden="true">
              {domainTicks.map((t) => (
                <g key={`tick-${t}`}>
                  <text
                    x={toMapX(t)}
                    y={MAP_BOX.y + MAP_BOX.h + 16}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-axis-label)"
                  >
                    {t}
                  </text>
                  <text
                    x={MAP_BOX.x - 10}
                    y={toMapY(t) + 4}
                    textAnchor="end"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                    fill="var(--math-axis-label)"
                  >
                    {t}
                  </text>
                </g>
              ))}
              <text
                x={MAP_BOX.x + MAP_BOX.w / 2}
                y={MAP_BOX.y + MAP_BOX.h + 34}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fontFamily="var(--font-mono)"
                fill="var(--math-axis-label)"
              >
                x
              </text>
              <text
                x={MAP_BOX.x + MAP_BOX.w / 2}
                y={MAP_BOX.y - 10}
                textAnchor="middle"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                y in [-2.5, 2.5]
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
                {`Slice plane z = ${formatNum(cLevel, 2)}  |  ${
                  activeContourSegs.length > 0
                    ? `Contour curve f(x, y) = ${formatNum(cLevel, 2)} projected onto xy-plane`
                    : 'No intersection inside [-2.5, 2.5]² at this height'
                }`}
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
              Active Slice <MathTex tex="f(x, y) = c" />
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <span>
              Level contours (<MathTex tex="k \ge 0" />)
            </span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <span>
              Level contours (<MathTex tex="k < 0" />)
            </span>
          </span>
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: '1.7fr 1fr' }}>
          <label className="control-field">
            <div className="control-label-row">
              <span>Horizontal Plane Height c (or drag vertically on contour map)</span>
              <span className="mono-val">c = {formatNum(cLevel, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={meta.cMin}
              max={meta.cMax}
              step={0.02}
              value={cLevel}
              onChange={(e) => {
                setCLevel(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          <div className="control-field">
            <div className="control-label-row">
              <span>Quick Slice Heights</span>
            </div>
            <div className="zoom-presets">
              {[
                { label: 'Low', val: meta.cMin + (meta.cMax - meta.cMin) * 0.18 },
                { label: 'Mid', val: (meta.cMin + meta.cMax) / 2 },
                { label: 'Zero', val: clamp(0, meta.cMin, meta.cMax) },
                { label: 'High', val: meta.cMin + (meta.cMax - meta.cMin) * 0.85 },
              ].map((snap) => (
                <button
                  key={snap.label}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setCLevel(Math.round(snap.val * 100) / 100);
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
          <h2 className="panel-heading">Topographic Slices in 3D &amp; 2D</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Surface</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Slice plane</span>
            <MathTex tex={String.raw`z = c = ${formatNum(cLevel, 2)}`} />
          </div>
          <div className="readout-row">
            <span>Level curve</span>
            <MathTex tex={String.raw`f(x, y) = ${formatNum(cLevel, 2)}`} />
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

export default MultivariableSurfacesContoursViz;
