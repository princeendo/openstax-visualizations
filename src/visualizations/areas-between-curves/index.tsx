import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  AREAS_VIEWPORT,
  AREA_PRESETS,
  buildShadedRegions,
  computeAreaIntegrals,
  evaluateCurvePair,
  getAreaPreset,
  sampleCurvePair,
  type AreaMode,
  type AreaPresetId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  preset: AreaPresetId;
  a: number;
  b: number;
  xSlice: number;
  mode: AreaMode;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'parabola-enclosed',
    title: '1. Enclosed lens between parabola and line',
    description:
      'Because f(x) stays strictly above g(x) between their two intersections, geometric and naive integrals agree everywhere inside the lens.',
    preset: 'parabola-line',
    a: -2.79,
    b: 1.79,
    xSlice: -0.5,
    mode: 'geometric',
  },
  {
    id: 'cubic-trap',
    title: '2. Crossing flip trap on cubic vs line',
    description:
      'Over [−1.80, 1.80], f and g swap places at x = 0! Naive ∫(f − g) dx cancels to ~0, hiding over 2.11 square units of real geometric area.',
    preset: 'cubic-cross',
    a: -1.8,
    b: 1.8,
    xSlice: 0.9,
    mode: 'naive',
  },
  {
    id: 'slide-crossing',
    title: '3. Slide the vertical slice across a crossing',
    description:
      'Drag the vertical strip across x ≈ 0.79 (π/4) on the Trig Lens to watch y_top and y_bot trade curves mid-integral.',
    preset: 'trig-lens',
    a: -2.35,
    b: 2.0,
    xSlice: 1.2,
    mode: 'geometric',
  },
];

export function AreasBetweenCurvesViz() {
  const [preset, setPreset] = useState<AreaPresetId>('cubic-cross');
  const [a, setA] = useState<number>(-1.8);
  const [b, setB] = useState<number>(1.8);
  const [xSlice, setXSlice] = useState<number>(0.9);
  const [mode, setMode] = useState<AreaMode>('geometric');
  const [dragging, setDragging] = useState<'a' | 'b' | 'slice' | null>(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const presetMeta = getAreaPreset(preset);

  const transform = useMemo(
    () => createPlotTransform(AREAS_VIEWPORT, SVG_WIDTH, SVG_HEIGHT),
    [],
  );

  const { fPoints, gPoints } = useMemo(
    () => sampleCurvePair(preset, AREAS_VIEWPORT.xMin, AREAS_VIEWPORT.xMax, 240),
    [preset],
  );

  const fPath = useMemo(() => buildPolylinePath(fPoints, transform), [fPoints, transform]);
  const gPath = useMemo(() => buildPolylinePath(gPoints, transform), [gPoints, transform]);

  const summary = useMemo(() => computeAreaIntegrals(preset, a, b), [preset, a, b]);
  const shadedBands = useMemo(() => buildShadedRegions(preset, a, b, 52), [preset, a, b]);

  const clampedSlice = clamp(xSlice, a, b);
  const sliceSample = useMemo(
    () => evaluateCurvePair(preset, clampedSlice),
    [preset, clampedSlice],
  );

  const toWorldX = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const sx = clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH);
    return transform.toWorldX(sx);
  };

  const handlePointerDown =
    (which: 'a' | 'b' | 'slice') => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const wx = toWorldX(event.clientX);
    setActivePromptId('');

    if (dragging === 'a') {
      const nextA = clamp(wx, AREAS_VIEWPORT.xMin + 0.1, b - 0.25);
      setA(nextA);
      setXSlice((prev) => clamp(prev, nextA, b));
    } else if (dragging === 'b') {
      const nextB = clamp(wx, a + 0.25, AREAS_VIEWPORT.xMax - 0.1);
      setB(nextB);
      setXSlice((prev) => clamp(prev, a, nextB));
    } else {
      setXSlice(clamp(wx, a, b));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const selectPreset = (nextId: AreaPresetId) => {
    const meta = getAreaPreset(nextId);
    setPreset(nextId);
    setA(meta.defaultA);
    setB(meta.defaultB);
    setXSlice(meta.defaultSlice);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setPreset(prompt.preset);
    setA(prompt.a);
    setB(prompt.b);
    setXSlice(prompt.xSlice);
    setMode(prompt.mode);
    setActivePromptId(prompt.id);
  };

  const yZeroScreen = transform.toScreenY(0);
  const aSx = transform.toScreenX(a);
  const bSx = transform.toScreenX(b);
  const sliceSx = transform.toScreenX(clampedSlice);
  const sliceTopSy = transform.toScreenY(sliceSample.yTop);
  const sliceBotSy = transform.toScreenY(sliceSample.yBot);
  const sliceMidSy = 0.5 * (sliceTopSy + sliceBotSy);

  // Visual strip width ~10px centered on xSlice
  const stripHalfPx = 6;
  const stripHeightPx = Math.max(2, Math.abs(sliceBotSy - sliceTopSy));

  // Avoid overlap between a and b pills when handles approach each other
  const boundsClose = bSx - aSx < 92;
  const aBadgeOffsetX = boundsClose ? -22 : 0;
  const bBadgeOffsetX = boundsClose ? 22 : 0;
  const bBadgeOffsetY = boundsClose ? 36 : 12;

  const sliceIsFTop = sliceSample.dominant !== 'g';
  const gColor = mode === 'naive' ? 'var(--math-tangent)' : 'var(--math-secant)';
  const sliceColor = sliceIsFTop ? 'var(--math-area)' : gColor;

  // Position slice callout cleanly left or right of the slice inside the stage
  const placeCalloutLeft = sliceSx > SVG_WIDTH - 205;
  const calloutX = placeCalloutLeft ? sliceSx - 178 : sliceSx + 16;
  const calloutY = clamp(sliceMidSy - 26, 18, SVG_HEIGHT - 68);

  const intuitionText = useMemo(() => {
    const count = summary.crossings.length;
    if (count > 0 && mode === 'naive') {
      return `Warning: ${count} crossing${count > 1 ? 's' : ''} inside [a, b]! Where g > f (coral), f(x) − g(x) < 0 subtracts from the total instead of adding area.`;
    }
    if (count > 0) {
      return `The curves cross ${count} time${count > 1 ? 's' : ''} inside [a, b], splitting the integral into ${summary.subintervals.length} subintervals so each vertical strip stays positive: (y_top − y_bot) dx.`;
    }
    return `No crossings inside [a, b]: ${sliceIsFTop ? 'f(x)' : 'g(x)'} stays on top across the entire interval, so geometric area and signed ∫(f − g) dx match.`;
  }, [summary, mode, sliceIsFTop]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose curve pair">
            {AREA_PRESETS.map((item) => (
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

          <div className="preset-pills" role="group" aria-label="Area calculation mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'geometric' ? 'is-selected' : ''}`}
              aria-label="Unsigned Geometric Area integral of absolute value of f minus g"
              onClick={() => {
                setMode('geometric');
                setActivePromptId('');
              }}
            >
              Geometric <MathTex tex={String.raw`\int |f-g|`} />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'naive' ? 'is-selected' : ''}`}
              aria-label="Naive integral of f minus g"
              onClick={() => {
                setMode('naive');
                setActivePromptId('');
              }}
            >
              Naive <MathTex tex={String.raw`\int (f-g)`} />
            </button>
          </div>
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive areas between intersecting curves explorer"
          >
            <PlotGrid transform={transform} xLabel="x" yLabel="y" />

            {/* Shaded bands split cleanly at crossings */}
            {shadedBands.map((band, idx) => {
              const topStr = band.topPoints
                .map((p) => `${transform.toScreenX(p.x).toFixed(2)},${transform.toScreenY(p.y).toFixed(2)}`)
                .join(' ');
              const botStr = [...band.botPoints]
                .reverse()
                .map((p) => `${transform.toScreenX(p.x).toFixed(2)},${transform.toScreenY(p.y).toFixed(2)}`)
                .join(' ');
              const fillColor = band.dominant === 'f' ? 'var(--math-area)' : gColor;

              return (
                <polygon
                  key={`band-${idx}`}
                  points={`${topStr} ${botStr}`}
                  fill={fillColor}
                  fillOpacity={0.24}
                  stroke={fillColor}
                  strokeOpacity={0.35}
                  strokeWidth={1}
                />
              );
            })}

            {/* Curve g(x) */}
            <path
              d={gPath}
              fill="none"
              stroke="var(--math-secant)"
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="7 4"
            />

            {/* Curve f(x) */}
            <path
              d={fPath}
              fill="none"
              stroke="var(--math-curve)"
              strokeWidth="var(--math-curve-width)"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'var(--math-glow)' }}
            />

            {/* Interior crossing markers */}
            {summary.crossings.map((xc, idx) => {
              const sample = evaluateCurvePair(preset, xc);
              const sx = transform.toScreenX(xc);
              const sy = transform.toScreenY(sample.f);
              const pillY = clamp(sy - 30, 14, SVG_HEIGHT - 36);
              return (
                <g key={`cross-${idx}`}>
                  <line
                    x1={sx}
                    y1={0}
                    x2={sx}
                    y2={SVG_HEIGHT}
                    stroke="var(--math-axis)"
                    strokeOpacity={0.45}
                    strokeWidth={1.2}
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx={sx}
                    cy={sy}
                    r={5.5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-tangent)"
                    strokeWidth={2.2}
                  />
                  <rect
                    x={sx - 44}
                    y={pillY}
                    width={88}
                    height={20}
                    rx={5}
                    fill="var(--math-callout-bg)"
                    stroke="var(--math-callout-border)"
                    strokeWidth={1}
                  />
                  <text
                    x={sx}
                    y={pillY + 14}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    x={formatNum(xc, 2)}
                  </text>
                </g>
              );
            })}

            {/* Vertical bound guides at a and b */}
            <line
              x1={aSx}
              y1={transform.toScreenY(evaluateCurvePair(preset, a).yBot)}
              x2={aSx}
              y2={transform.toScreenY(evaluateCurvePair(preset, a).yTop)}
              stroke="var(--math-handle-p)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            <line
              x1={bSx}
              y1={transform.toScreenY(evaluateCurvePair(preset, b).yBot)}
              x2={bSx}
              y2={transform.toScreenY(evaluateCurvePair(preset, b).yTop)}
              stroke="var(--math-handle-q)"
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />

            {/* Representative vertical slice strip at xSlice */}
            <g
              onPointerDown={handlePointerDown('slice')}
              style={{ cursor: dragging === 'slice' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag representative vertical slice position x"
              aria-valuenow={Number(clampedSlice.toFixed(2))}
            >
              <rect
                x={sliceSx - 18}
                y={Math.min(sliceTopSy, sliceBotSy) - 10}
                width={36}
                height={stripHeightPx + 20}
                fill="transparent"
              />
              <rect
                x={sliceSx - stripHalfPx}
                y={Math.min(sliceTopSy, sliceBotSy)}
                width={stripHalfPx * 2}
                height={stripHeightPx}
                fill={sliceColor}
                fillOpacity={0.55}
                stroke={sliceColor}
                strokeWidth={2}
              />
              <circle
                cx={sliceSx}
                cy={sliceTopSy}
                r={4.5}
                fill={sliceIsFTop ? 'var(--math-curve)' : 'var(--math-secant)'}
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <circle
                cx={sliceSx}
                cy={sliceBotSy}
                r={4.5}
                fill={sliceIsFTop ? 'var(--math-secant)' : 'var(--math-curve)'}
                stroke="var(--math-handle-ring)"
                strokeWidth={1.8}
              />
              <circle
                cx={sliceSx}
                cy={sliceMidSy}
                r={7.5}
                fill={sliceColor}
                stroke="var(--math-handle-ring)"
                strokeWidth={2.2}
              />

              {/* Floating slice info box with generous padding */}
              <rect
                x={calloutX}
                y={calloutY}
                width={162}
                height={48}
                rx={7}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.2}
              />
              <text
                x={calloutX + 12}
                y={calloutY + 19}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--text-primary)"
                fontFamily="var(--font-mono)"
              >
                {sliceIsFTop ? 'top: f(x)  bot: g(x)' : 'top: g(x)  bot: f(x)'}
              </text>
              <text
                x={calloutX + 12}
                y={calloutY + 37}
                fontSize="11.5"
                fontWeight="600"
                fill={sliceColor}
                fontFamily="var(--font-mono)"
              >
                {mode === 'naive'
                  ? `f−g = ${formatNum(sliceSample.diff, 2)}`
                  : `|f−g| = ${formatNum(sliceSample.absDiff, 2)}`}
              </text>
            </g>

            {/* Draggable bound handle a */}
            <g
              onPointerDown={handlePointerDown('a')}
              style={{ cursor: dragging === 'a' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag lower bound a"
              aria-valuenow={Number(a.toFixed(2))}
            >
              <circle cx={aSx} cy={yZeroScreen} r={20} fill="transparent" />
              <circle
                cx={aSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-p)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={aSx + aBadgeOffsetX - 38}
                y={yZeroScreen + 12}
                width={76}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={aSx + aBadgeOffsetX}
                y={yZeroScreen + 27}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-curve)"
                fontFamily="var(--font-mono)"
              >
                a={formatNum(a, 2)}
              </text>
            </g>

            {/* Draggable bound handle b */}
            <g
              onPointerDown={handlePointerDown('b')}
              style={{ cursor: dragging === 'b' ? 'grabbing' : 'ew-resize' }}
              role="slider"
              aria-label="Drag upper bound b"
              aria-valuenow={Number(b.toFixed(2))}
            >
              <circle cx={bSx} cy={yZeroScreen} r={20} fill="transparent" />
              <circle
                cx={bSx}
                cy={yZeroScreen}
                r={8.5}
                fill="var(--math-handle-q)"
                stroke="var(--math-handle-ring)"
                strokeWidth={2.5}
              />
              <rect
                x={bSx + bBadgeOffsetX - 38}
                y={yZeroScreen + bBadgeOffsetY}
                width={76}
                height={22}
                rx={5}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1}
              />
              <text
                x={bSx + bBadgeOffsetX}
                y={yZeroScreen + bBadgeOffsetY + 15}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--math-secant)"
                fontFamily="var(--font-mono)"
              >
                b={formatNum(b, 2)}
              </text>
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
            <MathTex tex="f(x)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{
                background: 'transparent',
                borderTop: '2.5px dashed var(--math-secant)',
              }}
            />
            <MathTex tex="g(x)" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: 'var(--math-area)', opacity: 0.45 }}
            />
            <MathTex tex="f \ge g" />
          </span>
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ height: 10, background: gColor, opacity: 0.45 }}
            />
            {mode === 'naive' ? (
              <MathTex tex="g > f \text{ (subtracts } -\text{)}" />
            ) : (
              <MathTex tex="g > f" />
            )}
          </span>
          <span className="legend-item" style={{ marginLeft: 'auto', opacity: 0.88 }}>
            <MathTex tex={presetMeta.formulaTex} />
          </span>
        </div>

        <div className="viz-controls-row">
          <label className="control-field">
            <div className="control-label-row">
              <span>Lower bound a</span>
              <span className="mono-val">{formatNum(a, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={AREAS_VIEWPORT.xMin + 0.1}
              max={Number((b - 0.25).toFixed(2))}
              step={0.02}
              value={a}
              onChange={(e) => {
                const nextA = clamp(Number(e.target.value), AREAS_VIEWPORT.xMin + 0.1, b - 0.25);
                setA(nextA);
                setXSlice((prev) => clamp(prev, nextA, b));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Slice position x</span>
              <span className="mono-val">{formatNum(clampedSlice, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Number(a.toFixed(2))}
              max={Number(b.toFixed(2))}
              step={0.02}
              value={clampedSlice}
              onChange={(e) => {
                setXSlice(clamp(Number(e.target.value), a, b));
                setActivePromptId('');
              }}
            />
          </label>

          <label className="control-field">
            <div className="control-label-row">
              <span>Upper bound b</span>
              <span className="mono-val">{formatNum(b, 2)}</span>
            </div>
            <input
              className="range-slider"
              type="range"
              min={Number((a + 0.25).toFixed(2))}
              max={AREAS_VIEWPORT.xMax - 0.1}
              step={0.02}
              value={b}
              onChange={(e) => {
                const nextB = clamp(Number(e.target.value), a + 0.25, AREAS_VIEWPORT.xMax - 0.1);
                setB(nextB);
                setXSlice((prev) => clamp(prev, a, nextB));
                setActivePromptId('');
              }}
            />
          </label>
        </div>
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Areas Between Curves</h2>
        </div>

        <div className="math-readout-box">
          <div className="readout-row">
            <span>Geometric area</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} |f - g|\,dx = ${formatNum(summary.geometricArea, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Naive integral</span>
            <MathTex
              tex={String.raw`\int_{${formatNum(a, 2)}}^{${formatNum(b, 2)}} (f - g)\,dx = ${formatNum(summary.naiveSignedArea, 4)}`}
            />
          </div>
          <div className="readout-row">
            <span>Slice height</span>
            <MathTex
              tex={String.raw`y_{\text{top}} - y_{\text{bot}} = ${formatNum(sliceSample.absDiff, 3)}`}
            />
          </div>
          <div className="readout-row">
            <span>Crossings in (a, b)</span>
            <span className="mono-val">
              {summary.crossings.length === 0
                ? 'None'
                : summary.crossings.map((xc) => formatNum(xc, 2)).join(', ')}
            </span>
          </div>
        </div>

        <div className="insight-callout">{intuitionText}</div>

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

export default AreasBetweenCurvesViz;
