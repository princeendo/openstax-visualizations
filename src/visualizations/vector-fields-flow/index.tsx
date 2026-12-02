import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { clamp, createPlotTransform, formatNum } from '../shared/plot';
import { arrowHead2D } from '../shared/projection3d';
import {
  VECTOR_FIELD_BOUNDS,
  VECTOR_FIELD_PRESETS,
  advanceTracers,
  buildFieldArrowGrid,
  buildPresetHintCurves,
  createSeedTracers,
  evalDivergenceAndCurl,
  evalVectorField,
  getVectorFieldPreset,
  type TracerParticle,
  type Vec2,
  type VectorFieldPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: VectorFieldPresetId;
  showHints: boolean;
  probe: Vec2;
  extraSeed?: Vec2;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'vortex-closed-orbits',
    title: '1. Vortex spins forever without outward radial drift',
    description:
      'In ⟨−y, x⟩, every arrow is perpendicular to the radial vector ⟨x, y⟩ (r · F = 0). Tracers orbit on exact circles with ∇·F = 0 and curl = 2.',
    preset: 'vortex',
    showHints: true,
    probe: { x: 1.5, y: 0 },
    extraSeed: { x: 1.5, y: 0 },
  },
  {
    id: 'saddle-hyperbolic-flow',
    title: '2. Saddle compresses along y while stretching along x',
    description:
      'In ⟨x, −y⟩, tracers drop down near the y-axis and flare outward along the x-axis along hyperbolas xy = c. Both divergence and curl vanish (0).',
    preset: 'saddle',
    showHints: true,
    probe: { x: 0.9, y: 1.6 },
    extraSeed: { x: 0.55, y: 2.3 },
  },
  {
    id: 'swirl-sink-balance',
    title: '3. Swirl spiral balances inward sink with rotation',
    description:
      'Adding −0.4⟨x, y⟩ to ⟨−y, x⟩ creates negative divergence (∇·F = −0.8) while keeping curl = 2, pulling circular orbits into inward logarithmic spirals.',
    preset: 'swirl',
    showHints: true,
    probe: { x: 2.0, y: 0.8 },
    extraSeed: { x: 2.2, y: 1.4 },
  },
];

export function VectorFieldsFlowViz() {
  const uid = useId().replace(/:/g, '');
  const clipId = `vff-clip-${uid}`;

  const [presetId, setPresetId] = useState<VectorFieldPresetId>('vortex');
  const [showHints, setShowHints] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [arrowScale, setArrowScale] = useState(1.0);
  const [gridCols, setGridCols] = useState(13);
  const [flowSpeed, setFlowSpeed] = useState(1.0);
  const [tracers, setTracers] = useState<TracerParticle[]>(() =>
    createSeedTracers('vortex', 1),
  );
  const [probe, setProbe] = useState<Vec2>({ x: 1.5, y: 0 });
  const [activePromptId, setActivePromptId] = useState<string>(
    'vortex-closed-orbits',
  );

  const nextIdRef = useRef(100);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const transform = useMemo(
    () => createPlotTransform(VECTOR_FIELD_BOUNDS, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const meta = getVectorFieldPreset(presetId);

  const gridRows = useMemo(
    () => Math.max(7, Math.round((gridCols * 11) / 13)),
    [gridCols],
  );

  const arrows = useMemo(
    () =>
      buildFieldArrowGrid(
        presetId,
        gridCols,
        gridRows,
        arrowScale,
        VECTOR_FIELD_BOUNDS,
      ),
    [presetId, gridCols, gridRows, arrowScale],
  );

  const hintCurves = useMemo(
    () => buildPresetHintCurves(presetId, VECTOR_FIELD_BOUNDS),
    [presetId],
  );

  useEffect(() => {
    if (!isPlaying) return undefined;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = clamp(rawDt, 0.004, 0.04) * 0.65 * flowSpeed;
      setTracers((prev) => advanceTracers(prev, presetId, dt, 28, VECTOR_FIELD_BOUNDS));
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, presetId, flowSpeed]);

  const handleSelectPreset = (nextId: VectorFieldPresetId) => {
    setPresetId(nextId);
    setTracers(createSeedTracers(nextId, 1));
    setProbe({ x: 1.2, y: 0.8 });
    setActivePromptId('');
  };

  const handleClearReseed = () => {
    setTracers(createSeedTracers(presetId, 1));
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPresetId(prompt.preset);
    setShowHints(prompt.showHints);
    setProbe(prompt.probe);
    const baseSeeds = createSeedTracers(prompt.preset, 1);
    if (prompt.extraSeed) {
      const id = nextIdRef.current++;
      baseSeeds.push({
        id,
        x: prompt.extraSeed.x,
        y: prompt.extraSeed.y,
        seedX: prompt.extraSeed.x,
        seedY: prompt.extraSeed.y,
        trail: [{ x: prompt.extraSeed.x, y: prompt.extraSeed.y }],
        isUser: true,
        stepsAlive: 0,
      });
    }
    setTracers(baseSeeds);
    setIsPlaying(true);
    setActivePromptId(prompt.id);
  };

  const handleCanvasPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
    const sy = ((event.clientY - rect.top) / rect.height) * SVG_HEIGHT;
    const wx = clamp(
      transform.toWorldX(sx),
      VECTOR_FIELD_BOUNDS.xMin + 0.12,
      VECTOR_FIELD_BOUNDS.xMax - 0.12,
    );
    const wy = clamp(
      transform.toWorldY(sy),
      VECTOR_FIELD_BOUNDS.yMin + 0.12,
      VECTOR_FIELD_BOUNDS.yMax - 0.12,
    );

    const id = nextIdRef.current++;
    setProbe({ x: wx, y: wy });
    setActivePromptId('');
    setTracers((prev) => {
      const capped = prev.length >= 26 ? prev.slice(prev.length - 25) : prev;
      return [
        ...capped,
        {
          id,
          x: wx,
          y: wy,
          seedX: wx,
          seedY: wy,
          trail: [{ x: wx, y: wy }],
          isUser: true,
          stepsAlive: 0,
        },
      ];
    });
  };

  const probeF = useMemo(
    () => evalVectorField(presetId, probe.x, probe.y),
    [presetId, probe.x, probe.y],
  );
  const probeMag = Math.hypot(probeF.x, probeF.y);
  const probeDivCurl = useMemo(
    () => evalDivergenceAndCurl(presetId, probe.x, probe.y),
    [presetId, probe.x, probe.y],
  );

  const hintBadgeText = `Click anywhere to drop tracer  •  ${tracers.length} active`;
  const hintBadgeW = 312;

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Vector field presets">
            {VECTOR_FIELD_PRESETS.map((p) => {
              const active = presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`btn btn-sm preset-chip ${active ? 'is-selected is-active' : ''}`}
                  onClick={() => handleSelectPreset(p.id)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="preset-pills">
            <button
              type="button"
              className={`btn btn-sm preset-chip ${showHints ? 'is-selected is-active' : ''}`}
              onClick={() => setShowHints((v) => !v)}
            >
              {showHints ? 'Hide Stream Hints' : 'Show Equipotential / Stream Hints'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleClearReseed}
            >
              Clear / Reseed
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label="Interactive 2D vector field with flowline tracer particles"
            style={{ cursor: 'crosshair' }}
            onPointerDown={handleCanvasPointerDown}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} />
              </clipPath>
            </defs>

            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            <g clipPath={`url(#${clipId})`}>
              {/* Optional equipotential / streamline hint curves */}
              {showHints && (
                <g opacity={0.55}>
                  {hintCurves.polylines.map((poly, idx) => {
                    const d = poly
                      .map((pt, k) => {
                        const sx = transform.toScreenX(pt.x);
                        const sy = transform.toScreenY(pt.y);
                        return `${k === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <path
                        key={`poly-${idx}`}
                        d={d}
                        fill="none"
                        stroke="var(--math-axis)"
                        strokeWidth={1.3}
                        strokeDasharray="5 5"
                      />
                    );
                  })}
                  {hintCurves.segments.map((seg, idx) => (
                    <line
                      key={`seg-${idx}`}
                      x1={transform.toScreenX(seg.a.x)}
                      y1={transform.toScreenY(seg.a.y)}
                      x2={transform.toScreenX(seg.b.x)}
                      y2={transform.toScreenY(seg.b.y)}
                      stroke="var(--math-axis)"
                      strokeWidth={1.3}
                      strokeDasharray="5 5"
                    />
                  ))}
                </g>
              )}

              {/* Vector field arrow grid */}
              <g>
                {arrows.map((arrow, idx) => {
                  const p1 = {
                    x: transform.toScreenX(arrow.x),
                    y: transform.toScreenY(arrow.y),
                  };
                  const p2 = {
                    x: transform.toScreenX(arrow.endX),
                    y: transform.toScreenY(arrow.endY),
                  };
                  const dx = p2.x - p1.x;
                  const dy = p2.y - p1.y;
                  const len = Math.hypot(dx, dy);
                  if (len < 3) return null;
                  const headSize = clamp(5.5 + 3 * arrow.strengthNorm, 5.5, 9);
                  const trim = Math.min(headSize * 0.72, len * 0.38);
                  const lineEndX = p2.x - (dx / len) * trim;
                  const lineEndY = p2.y - (dy / len) * trim;
                  const head = arrowHead2D(p1, p2, headSize);
                  const opacity = 0.42 + 0.5 * arrow.strengthNorm;

                  return (
                    <g key={`arr-${idx}`} opacity={opacity}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={lineEndX}
                        y2={lineEndY}
                        stroke="var(--math-curve)"
                        strokeWidth={1.7}
                        strokeLinecap="round"
                      />
                      {head && <polygon points={head} fill="var(--math-curve)" />}
                    </g>
                  );
                })}
              </g>

              {/* Fading tracer ribbons & glowing heads */}
              <g>
                {tracers.map((particle) => {
                  const color = particle.isUser
                    ? 'var(--math-tangent)'
                    : 'var(--math-area)';
                  const nPts = particle.trail.length;
                  const headSx = transform.toScreenX(particle.x);
                  const headSy = transform.toScreenY(particle.y);

                  return (
                    <g key={`tr-${particle.id}`}>
                      {particle.trail.map((pt, k) => {
                        if (k === 0) return null;
                        const prev = particle.trail[k - 1];
                        const frac = k / Math.max(1, nPts - 1);
                        return (
                          <line
                            key={`seg-${k}`}
                            x1={transform.toScreenX(prev.x)}
                            y1={transform.toScreenY(prev.y)}
                            x2={transform.toScreenX(pt.x)}
                            y2={transform.toScreenY(pt.y)}
                            stroke={color}
                            strokeWidth={1.4 + 2.1 * frac}
                            strokeOpacity={0.14 + 0.82 * frac}
                            strokeLinecap="round"
                          />
                        );
                      })}
                      <circle
                        cx={headSx}
                        cy={headSy}
                        r={particle.isUser ? 6.2 : 5.2}
                        fill={color}
                        fillOpacity={0.28}
                      />
                      <circle
                        cx={headSx}
                        cy={headSy}
                        r={particle.isUser ? 3.8 : 3.2}
                        fill={color}
                        stroke="var(--math-handle-ring)"
                        strokeWidth={1.3}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Probe crosshair */}
              <g pointerEvents="none">
                <circle
                  cx={transform.toScreenX(probe.x)}
                  cy={transform.toScreenY(probe.y)}
                  r={7}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={1.6}
                  strokeDasharray="3 2"
                />
              </g>
            </g>

            {/* Top-left instruction pill clear of axes */}
            <g pointerEvents="none">
              <rect
                x={14}
                y={12}
                width={hintBadgeW}
                height={28}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={26}
                y={30}
                fill="var(--text-primary)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {hintBadgeText}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Field <MathTex tex={String.raw`\vec{F}(x,y)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            Seeded Flowlines
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
            Dropped Tracers
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: 'var(--math-axis)', opacity: 0.65 }}
            />
            {meta.hintLabel}
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <span className="control-label-row">
              <span>Vector Scale</span>
              <span className="mono-val">{formatNum(arrowScale, 2)}×</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={arrowScale}
              onChange={(e) => setArrowScale(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Grid Density</span>
              <span className="mono-val">
                {gridCols} × {gridRows}
              </span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={9}
              max={17}
              step={2}
              value={gridCols}
              onChange={(e) => setGridCols(Number(e.target.value))}
            />
          </label>

          <label className="control-field">
            <span className="control-label-row">
              <span>Tracer Speed</span>
              <span className="mono-val">{formatNum(flowSpeed, 2)}×</span>
            </span>
            <input
              className="range-slider"
              type="range"
              min={0.25}
              max={2.0}
              step={0.05}
              value={flowSpeed}
              onChange={(e) => setFlowSpeed(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore -&gt; Notice -&gt; Connect</span>
          <h2 className="panel-heading">Vector Fields &amp; Flowlines</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Field</span>
            <MathTex tex={meta.formulaTex} />
          </div>
          <div className="readout-row">
            <span>Probe (x, y)</span>
            <span className="mono-val">
              ({formatNum(probe.x, 2)}, {formatNum(probe.y, 2)})
            </span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\vec{F}(x,y)`} />
            </span>
            <span className="mono-val">
              ⟨{formatNum(probeF.x, 2)}, {formatNum(probeF.y, 2)}⟩ (|F| ={' '}
              {formatNum(probeMag, 2)})
            </span>
          </div>
          <div className="readout-row">
            <span>
              <MathTex tex={String.raw`\nabla\cdot\vec{F}\;/\;\operatorname{curl}\vec{F}`} />
            </span>
            <span className="mono-val">
              div = {formatNum(probeDivCurl.div, 2)}, curl ={' '}
              {formatNum(probeDivCurl.curl, 2)}
            </span>
          </div>
        </div>

        <div className="insight-callout">{meta.description}</div>

        <div className="prompt-list">
          {DISCOVERY_PROMPTS.map((prompt) => {
            const isActive = activePromptId === prompt.id;
            return (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-card ${isActive ? 'is-active' : ''}`}
                onClick={() => applyPrompt(prompt)}
              >
                <span className="prompt-title">{prompt.title}</span>
                <span className="prompt-desc">{prompt.description}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export default VectorFieldsFlowViz;
