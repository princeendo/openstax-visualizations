import { useEffect, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  CUBIC_LOOP_CROSSING_T,
  CUBIC_LOOP_CROSSING_X,
  type LissajousRatioId,
  MAIN_PLOT_HEIGHT,
  MAIN_PLOT_WIDTH,
  PARAMETRIC_PRESETS,
  type ParametricPresetId,
  evaluateParametricPoint,
  findNearestParametricT,
  getParametricPreset,
  getTimeStripViewport,
  parseLissajousRatio,
  sampleParametricTrajectory,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;
const MAIN_TOP_Y = 10;
const STRIP_TOP_Y = 368;
const STRIP_HEIGHT = 170;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: ParametricPresetId;
  t: number;
  ratio?: LissajousRatioId;
  delta?: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'cycloid-cusp',
    title: '1. Rolling cycloid cusp at t = 2π',
    description:
      'At t = 2π ≈ 6.28, the wheel completes one full revolution and the rim point kisses the ground y = 0—momentarily stopping before snapping upward.',
    preset: 'cycloid',
    t: 2 * Math.PI,
  },
  {
    id: 'cubic-crossing',
    title: '2. Self-intersection at two different times on the cubic loop',
    description:
      'The curve passes through (0.4, 0) twice: first at t = -√2.2 ≈ -1.48 heading down-right, and again at t = +√2.2 ≈ +1.48 heading up-right!',
    preset: 'loop-cubic',
    t: CUBIC_LOOP_CROSSING_T,
  },
  {
    id: 'lissajous-knot',
    title: '3. Lissajous 2:3 knot',
    description:
      'Horizontal frequency a = 2 and vertical frequency b = 3 weave 2 horizontal lobes against 3 vertical lobes in a closed rhythmic knot.',
    preset: 'lissajous',
    ratio: '2:3',
    delta: Math.PI / 4,
    t: 1.4 * Math.PI,
  },
];

export function ParametricCurvesViz() {
  const [preset, setPreset] = useState<ParametricPresetId>('lissajous');
  const [ratio, setRatio] = useState<LissajousRatioId>('2:3');
  const [delta, setDelta] = useState<number>(Math.PI / 4);
  const [t, setT] = useState<number>(1.4 * Math.PI);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'particle' | 'strip' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const presetMeta = getParametricPreset(preset);
  const params = useMemo(() => ({ ratio, delta }), [ratio, delta]);
  const clampedT = clamp(t, presetMeta.tMin, presetMeta.tMax);

  const mainTransform = useMemo(
    () => createPlotTransform(presetMeta.viewport, MAIN_PLOT_WIDTH, MAIN_PLOT_HEIGHT),
    [presetMeta.viewport],
  );

  const stripViewport = useMemo(
    () => getTimeStripViewport(preset, params),
    [preset, params],
  );

  const stripTransform = useMemo(
    () => createPlotTransform(stripViewport, SVG_WIDTH, STRIP_HEIGHT),
    [stripViewport],
  );

  const fullSamples = useMemo(
    () => sampleParametricTrajectory(preset, presetMeta.tMin, presetMeta.tMax, params, 320),
    [preset, presetMeta.tMin, presetMeta.tMax, params],
  );

  const tracedSamples = useMemo(
    () => sampleParametricTrajectory(preset, presetMeta.tMin, clampedT, params, 240),
    [preset, presetMeta.tMin, clampedT, params],
  );

  const ghostPath = useMemo(
    () => buildPolylinePath(fullSamples, mainTransform),
    [fullSamples, mainTransform],
  );

  const tracedPath = useMemo(
    () => buildPolylinePath(tracedSamples, mainTransform),
    [tracedSamples, mainTransform],
  );

  const stripPaths = useMemo(() => {
    const xPts = fullSamples.map((p) => ({ x: p.t, y: p.x }));
    const yPts = fullSamples.map((p) => ({ x: p.t, y: p.y }));
    return {
      xPath: buildPolylinePath(xPts, stripTransform),
      yPath: buildPolylinePath(yPts, stripTransform),
    };
  }, [fullSamples, stripTransform]);

  const currentPt = useMemo(
    () => evaluateParametricPoint(preset, clampedT, params),
    [preset, clampedT, params],
  );

  useEffect(() => {
    if (!isPlaying) {
      lastTimeRef.current = null;
      return;
    }
    let rafId = 0;
    const speed = (presetMeta.tMax - presetMeta.tMin) / 6.5;
    const tick = (now: number) => {
      if (lastTimeRef.current !== null) {
        const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
        setT((prev) => {
          const next = prev + dt * speed;
          return next > presetMeta.tMax ? presetMeta.tMin : next;
        });
      }
      lastTimeRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, presetMeta.tMin, presetMeta.tMax]);

  const selectPreset = (nextId: ParametricPresetId) => {
    const meta = getParametricPreset(nextId);
    setIsPlaying(false);
    setPreset(nextId);
    setT(meta.defaultT);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setIsPlaying(false);
    setPreset(prompt.preset);
    if (prompt.ratio) setRatio(prompt.ratio);
    if (prompt.delta !== undefined) setDelta(prompt.delta);
    setT(prompt.t);
    setActivePromptId(prompt.id);
  };

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const handlePointerDown =
    (which: 'particle' | 'strip') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsPlaying(false);
      setDragging(which);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    if (dragging === 'strip') {
      const nextT = stripTransform.toWorldX(sx);
      setT(clamp(nextT, presetMeta.tMin, presetMeta.tMax));
    } else {
      const wx = mainTransform.toWorldX(sx);
      const wy = mainTransform.toWorldY(sy - MAIN_TOP_Y);
      setT(findNearestParametricT(preset, wx, wy, clampedT, params));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  const pSx = mainTransform.toScreenX(currentPt.x);
  const pSy = mainTransform.toScreenY(currentPt.y);

  // Cycloid rolling wheel screen geometry
  const wheelCenterSx = mainTransform.toScreenX(clampedT);
  const wheelCenterSy = mainTransform.toScreenY(1);
  const wheelRadiusPx = Math.abs(
    mainTransform.toScreenX(1) - mainTransform.toScreenX(0),
  );

  // Strip screen coords
  const stripCursorSx = stripTransform.toScreenX(clampedT);
  const stripXSy = stripTransform.toScreenY(currentPt.x);
  const stripYSy = stripTransform.toScreenY(currentPt.y);

  const { a: freqA, b: freqB } = parseLissajousRatio(ratio);

  const insightMessage = useMemo(() => {
    if (preset === 'cycloid') {
      const mod2Pi = Math.abs(((clampedT + Math.PI) % (2 * Math.PI)) - Math.PI);
      if (mod2Pi < 0.22) {
        return `Near a ground cusp! At t = 2πk, the rolling wheel’s bottom rim touches y = 0 and reverses direction sharply—creating a non-differentiable corner.`;
      }
      return `Watch the rolling circle of radius 1 centered at (t, 1): as it rolls without slipping, its rim point sweeps out x(t) = t − sin(t), y(t) = 1 − cos(t).`;
    }
    if (preset === 'loop-cubic') {
      if (Math.abs(Math.abs(clampedT) - CUBIC_LOOP_CROSSING_T) < 0.16) {
        return `Right near the crossing (0.4, 0)! Notice the t-strip below: y(t) = 0 at both t = −1.48 and t = +1.48 while x(t) = t² − 1.8 matches at both times.`;
      }
      return `Parametric curves aren’t limited to functions y = f(x): x(t) = t² − 1.8 turns around at t = 0 so the trajectory loops back across itself.`;
    }
    if (preset === 'lissajous') {
      return `Frequency ratio ${freqA}:${freqB} drives ${freqA} horizontal oscillations for every ${freqB} vertical oscillations—phase shift δ = ${formatNum(delta, 2)} twists the 3D-like ribbon.`;
    }
    return `As t advances, cos(t) and sin(t) oscillate 90° out of phase—stretching the unit circle into an ellipse with radii 2.8 and 1.8.`;
  }, [preset, clampedT, freqA, freqB, delta]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Parametric curve presets">
            {PARAMETRIC_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${preset === p.id ? 'is-selected' : ''}`}
                onClick={() => selectPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {preset === 'lissajous' &&
              (['2:3', '3:4', '1:2'] as LissajousRatioId[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`btn btn-sm ${ratio === r ? 'is-selected' : ''}`}
                  onClick={() => {
                    setRatio(r);
                    setActivePromptId('');
                  }}
                >
                  {r}
                </button>
              ))}
            <button
              type="button"
              className={`btn btn-sm ${isPlaying ? 'btn-primary' : ''}`}
              onClick={() => setIsPlaying((v) => !v)}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="img"
            aria-label={`Parametric curve ${presetMeta.label} traced up to t = ${formatNum(clampedT, 2)} with synced x(t) and y(t) strip`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <clipPath id="pc-main-clip">
                <rect x={0} y={0} width={MAIN_PLOT_WIDTH} height={MAIN_PLOT_HEIGHT} />
              </clipPath>
              <clipPath id="pc-strip-clip">
                <rect x={0} y={0} width={SVG_WIDTH} height={STRIP_HEIGHT} />
              </clipPath>
            </defs>

            {/* Top Main (x, y) Plane */}
            <g transform={`translate(0, ${MAIN_TOP_Y})`}>
              <rect
                x={0}
                y={0}
                width={MAIN_PLOT_WIDTH}
                height={MAIN_PLOT_HEIGHT}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />
              <PlotGrid transform={mainTransform} xLabel="x" yLabel="y" />

              <g clipPath="url(#pc-main-clip)">
                {/* Ghost full future curve */}
                <path
                  d={ghostPath}
                  fill="none"
                  stroke="var(--text-muted)"
                  strokeWidth={1.8}
                  strokeDasharray="5 5"
                  opacity={0.42}
                />

                {/* Traced trajectory up to time t */}
                <path
                  d={tracedPath}
                  fill="none"
                  stroke="var(--math-curve)"
                  strokeWidth="var(--math-curve-width)"
                  strokeLinecap="round"
                  style={{ filter: 'var(--math-glow)' }}
                />

                {/* Rolling wheel overlay for cycloid */}
                {preset === 'cycloid' && (
                  <g>
                    <circle
                      cx={wheelCenterSx}
                      cy={wheelCenterSy}
                      r={wheelRadiusPx}
                      fill="var(--math-delta-fill)"
                      stroke="var(--math-secant)"
                      strokeWidth={1.8}
                    />
                    <line
                      x1={wheelCenterSx}
                      y1={wheelCenterSy}
                      x2={pSx}
                      y2={pSy}
                      stroke="var(--math-secant)"
                      strokeWidth={1.8}
                    />
                    <circle
                      cx={wheelCenterSx}
                      cy={wheelCenterSy}
                      r={3.5}
                      fill="var(--math-secant)"
                    />
                  </g>
                )}

                {/* Self-crossing marker on cubic loop */}
                {preset === 'loop-cubic' && (
                  <circle
                    cx={mainTransform.toScreenX(CUBIC_LOOP_CROSSING_X)}
                    cy={mainTransform.toScreenY(0)}
                    r={5}
                    fill="none"
                    stroke="var(--math-tangent)"
                    strokeWidth={2}
                  />
                )}

                {/* Draggable glowing particle */}
                <g onPointerDown={handlePointerDown('particle')} style={{ cursor: 'grab' }}>
                  <circle cx={pSx} cy={pSy} r={22} fill="transparent" />
                  <circle
                    cx={pSx}
                    cy={pSy}
                    r={9}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.6}
                    style={{ filter: 'var(--math-glow)' }}
                  />
                  <g
                    transform={`translate(${clamp(pSx + 14, 12, MAIN_PLOT_WIDTH - 142)}, ${clamp(pSy - 30, 12, MAIN_PLOT_HEIGHT - 30)})`}
                  >
                    <rect
                      width={128}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={64}
                      y={15}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      ({formatNum(currentPt.x, 2)}, {formatNum(currentPt.y, 2)})
                    </text>
                  </g>
                </g>
              </g>
            </g>

            {/* Bottom Synced x(t) & y(t) vs t Strip */}
            <g transform={`translate(0, ${STRIP_TOP_Y})`}>
              <rect
                x={0}
                y={0}
                width={SVG_WIDTH}
                height={STRIP_HEIGHT}
                fill="var(--math-canvas-bg)"
                stroke="var(--border-color)"
                strokeWidth={1}
              />
              <PlotGrid transform={stripTransform} xLabel="t" />

              <g clipPath="url(#pc-strip-clip)">
                <path
                  d={stripPaths.xPath}
                  fill="none"
                  stroke="var(--math-secant)"
                  strokeWidth={2.1}
                />
                <path
                  d={stripPaths.yPath}
                  fill="none"
                  stroke="var(--math-area)"
                  strokeWidth={2.1}
                />

                {/* Vertical synced cursor */}
                <line
                  x1={stripCursorSx}
                  y1={0}
                  x2={stripCursorSx}
                  y2={STRIP_HEIGHT}
                  stroke="var(--math-handle-q)"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />
                <circle
                  cx={stripCursorSx}
                  cy={stripXSy}
                  r={4.5}
                  fill="var(--math-secant)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
                <circle
                  cx={stripCursorSx}
                  cy={stripYSy}
                  r={4.5}
                  fill="var(--math-area)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.5}
                />
              </g>

              {/* Strip header pill */}
              <g transform="translate(12, 8)">
                <rect
                  width={186}
                  height={22}
                  rx={5}
                  fill="var(--math-callout-bg)"
                  stroke="var(--math-callout-border)"
                  strokeWidth={1}
                />
                <text
                  x={93}
                  y={15}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  x(t) &amp; y(t) vs time t
                </text>
              </g>

              {/* Draggable scrubber on strip */}
              <g onPointerDown={handlePointerDown('strip')} style={{ cursor: 'ew-resize' }}>
                <rect
                  x={stripCursorSx - 18}
                  y={0}
                  width={36}
                  height={STRIP_HEIGHT}
                  fill="transparent"
                />
                <circle
                  cx={stripCursorSx}
                  cy={16}
                  r={7}
                  fill="var(--math-handle-q)"
                  stroke="var(--math-handle-ring)"
                  strokeWidth={2}
                />
              </g>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            Traced <MathTex tex={String.raw`(x(t),\,y(t))`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
            <MathTex tex={String.raw`x(t)`} />
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
            <MathTex tex={String.raw`y(t)`} />
          </span>
        </div>

        <div
          className="viz-controls-row"
          style={{
            gridTemplateColumns:
              preset === 'lissajous' ? 'repeat(2, minmax(0, 1fr))' : '1fr',
          }}
        >
          <label className="control-field">
            <div className="control-label-row">
              <span>Time parameter t</span>
              <span className="mono-val">{formatNum(clampedT, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={presetMeta.tMin}
              max={presetMeta.tMax}
              step={0.02}
              value={clampedT}
              onChange={(e) => {
                setIsPlaying(false);
                setT(Number(e.target.value));
                setActivePromptId('');
              }}
            />
          </label>

          {preset === 'lissajous' && (
            <label className="control-field">
              <div className="control-label-row">
                <span>Phase offset δ</span>
                <span className="mono-val">{formatNum(delta, 2)} rad</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={Math.PI}
                step={0.05}
                value={delta}
                onChange={(e) => {
                  setDelta(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>
          )}
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">One Clock Drives Two Independent Waves</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row" style={{ flexWrap: 'wrap' }}>
            <span>Equations</span>
            <MathTex
              tex={
                preset === 'lissajous'
                  ? String.raw`x = 2.4\sin(${freqA}t+\delta),\; y = 2\sin(${freqB}t)`
                  : presetMeta.formulaTex
              }
            />
          </div>
          <div className="readout-row">
            <span>Parameter t</span>
            <MathTex tex={String.raw`t = ${formatNum(clampedT, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Horizontal x(t)</span>
            <MathTex tex={String.raw`x(t) = ${formatNum(currentPt.x, 3)}`} />
          </div>
          <div className="readout-row">
            <span>Vertical y(t)</span>
            <MathTex tex={String.raw`y(t) = ${formatNum(currentPt.y, 3)}`} />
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

export default ParametricCurvesViz;
