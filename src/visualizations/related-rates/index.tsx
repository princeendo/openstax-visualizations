import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  CONE_HEIGHT,
  CONE_H_MAX,
  CONE_H_MIN,
  CONE_RADIUS,
  DV_DT_MAX,
  DV_DT_MIN,
  DX_DT_MAX,
  DX_DT_MIN,
  LADDER_LENGTH,
  LADDER_X_MAX,
  LADDER_X_MIN,
  evaluateCone,
  evaluateLadder,
  ladderXFromY,
  sampleConeRateCurve,
  sampleLadderSpeedCurve,
  stepConeAnimation,
  stepLadderAnimation,
  type RelatedRatesSceneId,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

// Ladder physical stage coordinates (1 m = 68 px)
const LADDER_ORIGIN_X = 96;
const LADDER_ORIGIN_Y = 468;
const LADDER_SCALE = 68;

// Cone physical stage coordinates (1 m = 68 px)
const CONE_CX = 258;
const CONE_TIP_Y = 468;
const CONE_SCALE = 68;

// Right-side paired chart box inside SVG
const CHART_X = 500;
const CHART_Y = 38;
const CHART_W = 278;
const CHART_H = 225;
const CHART_INNER_W = CHART_W - 22;
const CHART_INNER_H = CHART_H - 48;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  scene: RelatedRatesSceneId;
  x?: number;
  dxDt?: number;
  h?: number;
  dVdt?: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'ladder-near-floor',
    title: '1. Ladder halfway vs. near floor (x = 4.7 m)',
    description:
      'At x = 2.5 m, the top drops slower than the base. At x = 4.7 m (y ≈ 1.71 m), |dy/dt| surges to 2.75× the pull speed!',
    scene: 'ladder',
    x: 4.7,
    dxDt: 1.0,
  },
  {
    id: 'ladder-45-deg',
    title: '2. Equal speeds at 45° (x = 5/√2)',
    description:
      'When x = y ≈ 3.54 m, the ladder sits at 45° and |dy/dt| equals dx/dt exactly—compare with dragging toward the floor.',
    scene: 'ladder',
    x: LADDER_LENGTH / Math.SQRT2,
    dxDt: 1.0,
  },
  {
    id: 'cone-tip-vs-brim',
    title: '3. Conical tank: fast at tip, slow at brim',
    description:
      'At h = 0.55 m the tiny cross-section makes dh/dt shoot upward; drag up toward h = 4.6 m and watch the widening cone slow dh/dt by ~70×.',
    scene: 'cone',
    h: 0.55,
    dVdt: 2.0,
  },
];

export function RelatedRatesViz() {
  const uid = useId().replace(/:/g, '');
  const waterClipId = `rr-water-clip-${uid}`;

  const [scene, setScene] = useState<RelatedRatesSceneId>('ladder');
  const [ladderX, setLadderX] = useState<number>(3.0);
  const [dxDt, setDxDt] = useState<number>(1.0);
  const [coneH, setConeH] = useState<number>(2.1);
  const [dVdt, setDVdt] = useState<number>(2.0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dragging, setDragging] = useState<'ladder-base' | 'ladder-top' | 'cone-water' | null>(
    null,
  );
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  const stateRef = useRef({ scene, ladderX, dxDt, coneH, dVdt });
  stateRef.current = { scene, ladderX, dxDt, coneH, dVdt };

  const ladderEval = useMemo(() => evaluateLadder(ladderX, dxDt), [ladderX, dxDt]);
  const coneEval = useMemo(() => evaluateCone(coneH, dVdt), [coneH, dVdt]);

  // Paired inset chart transform (top right)
  const ladderChartTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: LADDER_X_MIN, xMax: 5.0, yMin: 0, yMax: 8.5 },
        CHART_INNER_W,
        CHART_INNER_H,
      ),
    [],
  );

  const coneChartTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: CONE_H_MIN, xMax: 5.0, yMin: 0, yMax: 8.0 },
        CHART_INNER_W,
        CHART_INNER_H,
      ),
    [],
  );

  const ladderCurvePath = useMemo(() => {
    const pts = sampleLadderSpeedCurve(dxDt, 110).map((p) => ({ x: p.x, y: p.absDyDt }));
    return buildPolylinePath(pts, ladderChartTransform);
  }, [dxDt, ladderChartTransform]);

  const coneCurvePath = useMemo(() => {
    const pts = sampleConeRateCurve(dVdt, 110).map((p) => ({ x: p.h, y: p.dhDt }));
    return buildPolylinePath(pts, coneChartTransform);
  }, [dVdt, coneChartTransform]);

  const stopPlay = () => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, []);

  const togglePlay = () => {
    if (isPlaying) {
      stopPlay();
      return;
    }
    stopPlay();

    const cur = stateRef.current;
    if (cur.scene === 'ladder' && cur.ladderX >= LADDER_X_MAX - 0.05) {
      setLadderX(0.65);
      stateRef.current.ladderX = 0.65;
    } else if (cur.scene === 'cone' && cur.coneH >= CONE_H_MAX - 0.05) {
      setConeH(0.38);
      stateRef.current.coneH = 0.38;
    }

    setIsPlaying(true);
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const s = stateRef.current;

      if (s.scene === 'ladder') {
        const res = stepLadderAnimation(s.ladderX, s.dxDt, dtSec);
        setLadderX(res.nextX);
        stateRef.current.ladderX = res.nextX;
        if (res.hitEnd) {
          animRef.current = null;
          setIsPlaying(false);
          return;
        }
      } else {
        const res = stepConeAnimation(s.coneH, s.dVdt, dtSec);
        setConeH(res.nextH);
        stateRef.current.coneH = res.nextH;
        if (res.hitTop) {
          animRef.current = null;
          setIsPlaying(false);
          return;
        }
      }

      animRef.current = requestAnimationFrame(tick);
    };

    animRef.current = requestAnimationFrame(tick);
  };

  const switchScene = (nextScene: RelatedRatesSceneId) => {
    stopPlay();
    setScene(nextScene);
    setActivePromptId('');
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    stopPlay();
    setScene(prompt.scene);
    if (prompt.x !== undefined) setLadderX(prompt.x);
    if (prompt.dxDt !== undefined) setDxDt(prompt.dxDt);
    if (prompt.h !== undefined) setConeH(prompt.h);
    if (prompt.dVdt !== undefined) setDVdt(prompt.dVdt);
    setActivePromptId(prompt.id);
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: ((clientX - rect.left) / rect.width) * SVG_WIDTH,
      sy: ((clientY - rect.top) / rect.height) * SVG_HEIGHT,
    };
  };

  const handlePointerDown =
    (target: 'ladder-base' | 'ladder-top' | 'cone-water') =>
    (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      stopPlay();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(target);
      setActivePromptId('');
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = clientToSvg(event.clientX, event.clientY);
    if (dragging === 'ladder-base') {
      const worldX = (sx - LADDER_ORIGIN_X) / LADDER_SCALE;
      setLadderX(clamp(worldX, LADDER_X_MIN, LADDER_X_MAX));
    } else if (dragging === 'ladder-top') {
      const worldY = (LADDER_ORIGIN_Y - sy) / LADDER_SCALE;
      setLadderX(ladderXFromY(worldY));
    } else if (dragging === 'cone-water') {
      const worldH = (CONE_TIP_Y - sy) / CONE_SCALE;
      setConeH(clamp(worldH, CONE_H_MIN, CONE_H_MAX));
    }
  };

  const handleSvgPointerUp = () => setDragging(null);

  // Ladder SVG positions
  const ladderBaseSx = LADDER_ORIGIN_X + ladderEval.x * LADDER_SCALE;
  const ladderBaseSy = LADDER_ORIGIN_Y;
  const ladderTopSx = LADDER_ORIGIN_X;
  const ladderTopSy = LADDER_ORIGIN_Y - ladderEval.y * LADDER_SCALE;

  // Arrow lengths for ladder speeds (capped smoothly so extreme blowup stays inside viewBox)
  const dxArrowLen = clamp(ladderEval.dxDt * 42, 16, 86);
  const dySpeedAbs = Math.abs(ladderEval.dyDt);
  const dyArrowLen = clamp(dySpeedAbs * 42, 14, 155);
  const dyArrowCapped = dySpeedAbs * 42 > 155;

  // Cone SVG positions
  const coneTopY = CONE_TIP_Y - CONE_HEIGHT * CONE_SCALE;
  const coneTopRx = CONE_RADIUS * CONE_SCALE;
  const coneTopRy = 20;
  const waterY = CONE_TIP_Y - coneEval.h * CONE_SCALE;
  const waterRx = coneEval.r * CONE_SCALE;
  const waterRy = clamp(coneEval.r * 9.5, 4, 20);
  const dhArrowLen = clamp(coneEval.dhDt * 34, 14, 125);
  const dhArrowCapped = coneEval.dhDt * 34 > 125;

  const intuitionText = useMemo(() => {
    if (scene === 'ladder') {
      if (ladderEval.speedRatio > 2.0) {
        return `Near the floor (y = ${formatNum(ladderEval.y, 2)} m), every horizontal meter pulled forces the top down ${formatNum(ladderEval.speedRatio, 2)}× faster—as y → 0, |dy/dt| → ∞.`;
      }
      if (Math.abs(ladderEval.speedRatio - 1.0) < 0.06) {
        return `At θ ≈ 45°, x = y so the horizontal and vertical speeds match: |dy/dt| ≈ dx/dt = ${formatNum(ladderEval.dxDt, 2)} m/s.`;
      }
      if (ladderEval.speedRatio < 0.7) {
        return `While the ladder stands steep (x < y), pulling the base moves the top slowly (|dy/dt| = ${formatNum(dySpeedAbs, 2)} < dx/dt).`;
      }
      return `Because x² + y² = 25 is rigid, x·(dx/dt) + y·(dy/dt) = 0 trades horizontal distance for vertical speed nonlinearly.`;
    }

    if (coneEval.h < 1.0) {
      return `Near the pointed tip (r = ${formatNum(coneEval.r, 2)} m), the water disk area πr² = ${formatNum(coneEval.surfaceArea, 2)} m² is tiny—so constant inflow shoots dh/dt up to ${formatNum(coneEval.dhDt, 2)} m/s!`;
    }
    if (coneEval.h > 3.6) {
      return `Near the wide brim (r = ${formatNum(coneEval.r, 2)} m), the surface disk πr² = ${formatNum(coneEval.surfaceArea, 2)} m² absorbs inflow, slowing rise to ${formatNum(coneEval.dhDt, 2)} m/s.`;
    }
    return `Constant dV/dt = ${formatNum(coneEval.dVdt, 2)} m³/s spreads over cross-section πr², so dh/dt shrinks as 1/h² as water climbs.`;
  }, [scene, ladderEval, dySpeedAbs, coneEval]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose physical scene">
            <button
              type="button"
              className={`btn btn-sm ${scene === 'ladder' ? 'is-selected' : ''}`}
              onClick={() => switchScene('ladder')}
            >
              Sliding Ladder
            </button>
            <button
              type="button"
              className={`btn btn-sm ${scene === 'cone' ? 'is-selected' : ''}`}
              onClick={() => switchScene('cone')}
            >
              Filling Conical Tank
            </button>
          </div>

          <div className="preset-pills">
            <button type="button" className="btn btn-sm btn-primary" onClick={togglePlay}>
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                stopPlay();
                setActivePromptId('');
                if (scene === 'ladder') {
                  setLadderX(1.2);
                  setDxDt(1.0);
                } else {
                  setConeH(0.5);
                  setDVdt(2.0);
                }
              }}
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
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label={
              scene === 'ladder'
                ? 'Interactive sliding ladder related rates diagram'
                : 'Interactive filling conical tank related rates diagram'
            }
          >
            <defs>
              <clipPath id={waterClipId}>
                <polygon
                  points={`${CONE_CX},${CONE_TIP_Y} ${CONE_CX - coneTopRx},${coneTopY} ${CONE_CX + coneTopRx},${coneTopY}`}
                />
              </clipPath>
              <clipPath id={`${waterClipId}-chart`}>
                <rect x={0} y={0} width={CHART_INNER_W} height={CHART_INNER_H} />
              </clipPath>
            </defs>

            {scene === 'ladder' ? (
              <g>
                {/* Floor & wall architectural bands */}
                <rect
                  x={28}
                  y={90}
                  width={LADDER_ORIGIN_X - 28}
                  height={LADDER_ORIGIN_Y - 90}
                  fill="var(--bg-subtle)"
                  opacity={0.75}
                />
                <rect
                  x={28}
                  y={LADDER_ORIGIN_Y}
                  width={445}
                  height={44}
                  fill="var(--bg-subtle)"
                  opacity={0.75}
                />

                {/* Grid & meter ticks */}
                {[1, 2, 3, 4, 5].map((m) => {
                  const mx = LADDER_ORIGIN_X + m * LADDER_SCALE;
                  const my = LADDER_ORIGIN_Y - m * LADDER_SCALE;
                  return (
                    <g key={`meter-${m}`}>
                      <line
                        x1={mx}
                        y1={105}
                        x2={mx}
                        y2={LADDER_ORIGIN_Y}
                        stroke="var(--math-grid-major)"
                        strokeWidth={1}
                        strokeDasharray="3 4"
                      />
                      <line
                        x1={LADDER_ORIGIN_X}
                        y1={my}
                        x2={LADDER_ORIGIN_X + 5 * LADDER_SCALE}
                        y2={my}
                        stroke="var(--math-grid-major)"
                        strokeWidth={1}
                        strokeDasharray="3 4"
                      />
                      <text
                        x={mx}
                        y={LADDER_ORIGIN_Y + 18}
                        textAnchor="middle"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-axis-label)"
                      >
                        {m}m
                      </text>
                      <text
                        x={LADDER_ORIGIN_X - 10}
                        y={my + 4}
                        textAnchor="end"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-axis-label)"
                      >
                        {m}m
                      </text>
                    </g>
                  );
                })}

                {/* Wall & floor lines */}
                <line
                  x1={LADDER_ORIGIN_X}
                  y1={88}
                  x2={LADDER_ORIGIN_X}
                  y2={LADDER_ORIGIN_Y}
                  stroke="var(--math-axis)"
                  strokeWidth={2.4}
                />
                <line
                  x1={LADDER_ORIGIN_X}
                  y1={LADDER_ORIGIN_Y}
                  x2={472}
                  y2={LADDER_ORIGIN_Y}
                  stroke="var(--math-axis)"
                  strokeWidth={2.4}
                />

                {/* Quarter-circle locus of midpoint or L=5 arc hint */}
                <path
                  d={`M ${LADDER_ORIGIN_X} ${LADDER_ORIGIN_Y - LADDER_LENGTH * LADDER_SCALE} A ${LADDER_LENGTH * LADDER_SCALE} ${LADDER_LENGTH * LADDER_SCALE} 0 0 1 ${LADDER_ORIGIN_X + LADDER_LENGTH * LADDER_SCALE} ${LADDER_ORIGIN_Y}`}
                  fill="none"
                  stroke="var(--math-grid-major)"
                  strokeWidth={1.2}
                  strokeDasharray="5 5"
                />

                {/* x and y highlight dimensions */}
                <line
                  x1={LADDER_ORIGIN_X}
                  y1={LADDER_ORIGIN_Y + 2}
                  x2={ladderBaseSx}
                  y2={LADDER_ORIGIN_Y + 2}
                  stroke="var(--math-secant)"
                  strokeWidth={3.5}
                />
                <line
                  x1={LADDER_ORIGIN_X - 2}
                  y1={LADDER_ORIGIN_Y}
                  x2={LADDER_ORIGIN_X - 2}
                  y2={ladderTopSy}
                  stroke="var(--math-tangent)"
                  strokeWidth={3.5}
                />

                {/* Angle theta arc at base */}
                {(() => {
                  const rArc = 36;
                  const endX = ladderBaseSx - rArc * Math.cos(ladderEval.angleRad);
                  const endY = ladderBaseSy - rArc * Math.sin(ladderEval.angleRad);
                  return (
                    <g>
                      <path
                        d={`M ${ladderBaseSx - rArc} ${ladderBaseSy} A ${rArc} ${rArc} 0 0 1 ${endX} ${endY}`}
                        fill="none"
                        stroke="var(--math-area)"
                        strokeWidth={2}
                      />
                      <text
                        x={ladderBaseSx - 54}
                        y={ladderBaseSy - 10}
                        textAnchor="end"
                        fontSize="11"
                        fontWeight="600"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-area)"
                      >
                        {formatNum(ladderEval.angleDeg, 0)}°
                      </text>
                    </g>
                  );
                })()}

                {/* Rigid Ladder Beam */}
                <line
                  x1={ladderTopSx}
                  y1={ladderTopSy}
                  x2={ladderBaseSx}
                  y2={ladderBaseSy}
                  stroke="var(--math-curve)"
                  strokeWidth={7}
                  strokeLinecap="round"
                  style={{ filter: 'var(--math-glow)' }}
                />
                <line
                  x1={ladderTopSx}
                  y1={ladderTopSy}
                  x2={ladderBaseSx}
                  y2={ladderBaseSy}
                  stroke="var(--math-handle-ring)"
                  strokeWidth={1.6}
                  strokeDasharray="4 14"
                  strokeLinecap="round"
                />

                {/* Midpoint label L = 5 m */}
                {(() => {
                  const midX = (ladderTopSx + ladderBaseSx) / 2 + 18;
                  const midY = (ladderTopSy + ladderBaseSy) / 2 - 14;
                  return (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-28}
                        y={-13}
                        width={76}
                        height={24}
                        rx={6}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                        strokeWidth={1}
                      />
                      <text
                        x={10}
                        y={3}
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-curve)"
                      >
                        L = 5 m
                      </text>
                    </g>
                  );
                })()}

                {/* Horizontal velocity vector dx/dt at base */}
                <g>
                  <line
                    x1={ladderBaseSx + 10}
                    y1={ladderBaseSy}
                    x2={ladderBaseSx + 10 + dxArrowLen}
                    y2={ladderBaseSy}
                    stroke="var(--math-secant)"
                    strokeWidth={3.2}
                    strokeLinecap="round"
                  />
                  <polygon
                    points={`${ladderBaseSx + 16 + dxArrowLen},${ladderBaseSy} ${ladderBaseSx + 6 + dxArrowLen},${ladderBaseSy - 5.5} ${ladderBaseSx + 6 + dxArrowLen},${ladderBaseSy + 5.5}`}
                    fill="var(--math-secant)"
                  />
                  <g
                    transform={`translate(${clamp(ladderBaseSx + 10, 120, 355)}, ${ladderBaseSy + 38})`}
                  >
                    <rect
                      x={-4}
                      y={-12}
                      width={148}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-secant)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={70}
                      y={3}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-secant)"
                    >
                      dx/dt = +{formatNum(ladderEval.dxDt, 2)} m/s
                    </text>
                  </g>
                </g>

                {/* Vertical velocity vector dy/dt at top (pointing down) */}
                <g>
                  <line
                    x1={ladderTopSx}
                    y1={ladderTopSy + 10}
                    x2={ladderTopSx}
                    y2={Math.min(LADDER_ORIGIN_Y - 6, ladderTopSy + 10 + dyArrowLen)}
                    stroke="var(--math-tangent)"
                    strokeWidth={3.4}
                    strokeLinecap="round"
                  />
                  {(() => {
                    const tipY = Math.min(LADDER_ORIGIN_Y - 2, ladderTopSy + 16 + dyArrowLen);
                    return (
                      <polygon
                        points={`${ladderTopSx},${tipY} ${ladderTopSx - 6},${tipY - 10} ${ladderTopSx + 6},${tipY - 10}`}
                        fill="var(--math-tangent)"
                      />
                    );
                  })()}
                  {(() => {
                    const pillY = clamp(ladderTopSy - 28, 36, LADDER_ORIGIN_Y - 60);
                    return (
                      <g transform={`translate(${ladderTopSx + 16}, ${pillY})`}>
                        <rect
                          x={0}
                          y={-13}
                          width={176}
                          height={24}
                          rx={6}
                          fill="var(--math-callout-bg)"
                          stroke="var(--math-tangent)"
                          strokeWidth={1.3}
                        />
                        <text
                          x={88}
                          y={3}
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                          fill="var(--math-tangent)"
                        >
                          dy/dt = {formatNum(ladderEval.dyDt, 2)} m/s{dyArrowCapped ? '!' : ''}
                        </text>
                      </g>
                    );
                  })()}
                </g>

                {/* Draggable Top Handle (0, y) */}
                <g
                  onPointerDown={handlePointerDown('ladder-top')}
                  style={{ cursor: 'ns-resize' }}
                >
                  <circle cx={ladderTopSx} cy={ladderTopSy} r={20} fill="transparent" />
                  <circle
                    cx={ladderTopSx}
                    cy={ladderTopSy}
                    r={7.5}
                    fill="var(--math-tangent)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.5}
                  />
                  <g transform={`translate(${ladderTopSx - 58}, ${ladderTopSy - 12})`}>
                    <rect
                      x={0}
                      y={0}
                      width={48}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={24}
                      y={15}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      y={formatNum(ladderEval.y, 1)}
                    </text>
                  </g>
                </g>

                {/* Draggable Base Handle (x, 0) */}
                <g
                  onPointerDown={handlePointerDown('ladder-base')}
                  style={{ cursor: 'ew-resize' }}
                >
                  <circle cx={ladderBaseSx} cy={ladderBaseSy} r={24} fill="transparent" />
                  <circle
                    cx={ladderBaseSx}
                    cy={ladderBaseSy}
                    r={9.5}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.8}
                  />
                  <g transform={`translate(${ladderBaseSx - 28}, ${ladderBaseSy - 36})`}>
                    <rect
                      x={0}
                      y={0}
                      width={56}
                      height={22}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={28}
                      y={15}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      x={formatNum(ladderEval.x, 2)}
                    </text>
                  </g>
                </g>
              </g>
            ) : (
              /* CONICAL TANK SCENE */
              <g>
                {/* Inflow faucet & pouring stream */}
                <g>
                  <path
                    d={`M ${CONE_CX - 18} 34 L ${CONE_CX + 6} 34 L ${CONE_CX + 6} 56`}
                    fill="none"
                    stroke="var(--math-axis)"
                    strokeWidth={7}
                    strokeLinecap="round"
                  />
                  <line
                    x1={CONE_CX + 6}
                    y1={60}
                    x2={CONE_CX + 6}
                    y2={waterY}
                    stroke="var(--math-area)"
                    strokeWidth={clamp(coneEval.dVdt * 2.2, 2.5, 9)}
                    strokeDasharray="6 5"
                    opacity={0.75}
                  />
                  <g transform={`translate(${CONE_CX + 18}, 36)`}>
                    <rect
                      x={0}
                      y={0}
                      width={136}
                      height={24}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-area)"
                      strokeWidth={1.1}
                    />
                    <text
                      x={68}
                      y={16}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-area)"
                    >
                      dV/dt = {formatNum(coneEval.dVdt, 2)} m³/s
                    </text>
                  </g>
                </g>

                {/* Cone glass interior background */}
                <polygon
                  points={`${CONE_CX},${CONE_TIP_Y} ${CONE_CX - coneTopRx},${coneTopY} ${CONE_CX + coneTopRx},${coneTopY}`}
                  fill="var(--bg-subtle)"
                  opacity={0.55}
                />

                {/* Water fill inside cone (clipped to cone triangle) */}
                <g clipPath={`url(#${waterClipId})`}>
                  <rect
                    x={CONE_CX - coneTopRx}
                    y={waterY}
                    width={coneTopRx * 2}
                    height={CONE_TIP_Y - waterY + 4}
                    fill="var(--math-area)"
                    opacity={0.34}
                  />
                </g>

                {/* Water surface 2.5D ellipse */}
                <ellipse
                  cx={CONE_CX}
                  cy={waterY}
                  rx={waterRx}
                  ry={waterRy}
                  fill="var(--math-area)"
                  fillOpacity={0.48}
                  stroke="var(--math-area)"
                  strokeWidth={2}
                />

                {/* Cone back rim ellipse + walls */}
                <ellipse
                  cx={CONE_CX}
                  cy={coneTopY}
                  rx={coneTopRx}
                  ry={coneTopRy}
                  fill="none"
                  stroke="var(--math-axis)"
                  strokeWidth={2}
                />
                <line
                  x1={CONE_CX - coneTopRx}
                  y1={coneTopY}
                  x2={CONE_CX}
                  y2={CONE_TIP_Y}
                  stroke="var(--math-curve)"
                  strokeWidth={2.6}
                />
                <line
                  x1={CONE_CX + coneTopRx}
                  y1={coneTopY}
                  x2={CONE_CX}
                  y2={CONE_TIP_Y}
                  stroke="var(--math-curve)"
                  strokeWidth={2.6}
                />

                {/* Similar triangle radius indicator on water surface */}
                <line
                  x1={CONE_CX}
                  y1={waterY}
                  x2={CONE_CX + waterRx}
                  y2={waterY}
                  stroke="var(--math-secant)"
                  strokeWidth={2.4}
                />
                <line
                  x1={CONE_CX}
                  y1={coneTopY}
                  x2={CONE_CX}
                  y2={CONE_TIP_Y}
                  stroke="var(--math-axis)"
                  strokeWidth={1.3}
                  strokeDasharray="4 4"
                />

                {/* Height ruler on left of cone */}
                {[0, 1, 2, 3, 4, 5].map((m) => {
                  const ry = CONE_TIP_Y - m * CONE_SCALE;
                  return (
                    <g key={`h-tick-${m}`}>
                      <line
                        x1={84}
                        y1={ry}
                        x2={94}
                        y2={ry}
                        stroke="var(--math-axis)"
                        strokeWidth={1.4}
                      />
                      <text
                        x={78}
                        y={ry + 4}
                        textAnchor="end"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-axis-label)"
                      >
                        {m}m
                      </text>
                    </g>
                  );
                })}
                <line
                  x1={89}
                  y1={coneTopY}
                  x2={89}
                  y2={CONE_TIP_Y}
                  stroke="var(--math-axis)"
                  strokeWidth={1.4}
                />
                {/* Height bracket indicator */}
                <line
                  x1={98}
                  y1={waterY}
                  x2={98}
                  y2={CONE_TIP_Y}
                  stroke="var(--math-curve)"
                  strokeWidth={3.2}
                />

                {/* Upward dh/dt velocity vector at water surface */}
                <g>
                  <line
                    x1={CONE_CX}
                    y1={waterY}
                    x2={CONE_CX}
                    y2={Math.max(46, waterY - dhArrowLen)}
                    stroke="var(--math-tangent)"
                    strokeWidth={3.4}
                    strokeLinecap="round"
                  />
                  {(() => {
                    const tipY = Math.max(40, waterY - dhArrowLen - 6);
                    return (
                      <polygon
                        points={`${CONE_CX},${tipY} ${CONE_CX - 6},${tipY + 10} ${CONE_CX + 6},${tipY + 10}`}
                        fill="var(--math-tangent)"
                      />
                    );
                  })()}
                  <g
                    transform={`translate(${CONE_CX - 94}, ${clamp(waterY - dhArrowLen - 34, 62, 390)})`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={188}
                      height={24}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-tangent)"
                      strokeWidth={1.3}
                    />
                    <text
                      x={94}
                      y={16}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--math-tangent)"
                    >
                      dh/dt = +{formatNum(coneEval.dhDt, 2)} m/s{dhArrowCapped ? '!' : ''}
                    </text>
                  </g>
                </g>

                {/* Draggable water surface handle */}
                <g
                  onPointerDown={handlePointerDown('cone-water')}
                  style={{ cursor: 'ns-resize' }}
                >
                  <rect
                    x={CONE_CX - Math.max(36, waterRx + 14)}
                    y={waterY - 18}
                    width={Math.max(72, waterRx * 2 + 28)}
                    height={36}
                    fill="transparent"
                  />
                  <circle
                    cx={CONE_CX + waterRx}
                    cy={waterY}
                    r={9}
                    fill="var(--math-handle-p)"
                    stroke="var(--math-handle-ring)"
                    strokeWidth={2.6}
                  />
                  <g
                    transform={`translate(${Math.min(350, CONE_CX + waterRx + 14)}, ${waterY - 12})`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={136}
                      height={24}
                      rx={5}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-handle-p)"
                      strokeWidth={1.2}
                    />
                    <text
                      x={68}
                      y={16}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-primary)"
                    >
                      h={formatNum(coneEval.h, 2)} r={formatNum(coneEval.r, 2)}
                    </text>
                  </g>
                </g>

                {/* Cone top R=2, H=5 label */}
                <text
                  x={CONE_CX}
                  y={coneTopY - 26}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-secondary)"
                >
                  Cone: R = 2 m, H = 5 m (r = 0.4 h)
                </text>
              </g>
            )}

            {/* PAIRED RATE CURVE INSET (TOP RIGHT) */}
            <g transform={`translate(${CHART_X}, ${CHART_Y})`}>
              <rect
                x={0}
                y={0}
                width={CHART_W}
                height={CHART_H}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.3}
              />
              <text
                x={12}
                y={22}
                fontSize="12"
                fontWeight="700"
                fill="var(--text-primary)"
              >
                {scene === 'ladder' ? 'Nonlinear Speed Blow-Up |dy/dt|' : 'Height Rate Slowdown dh/dt'}
              </text>

              <g transform="translate(0, 26)">
                {(() => {
                  const subT = scene === 'ladder' ? ladderChartTransform : coneChartTransform;
                  const subPath = scene === 'ladder' ? ladderCurvePath : coneCurvePath;

                  const curX = scene === 'ladder' ? ladderEval.x : coneEval.h;
                  const curY =
                    scene === 'ladder'
                      ? clamp(dySpeedAbs, 0, 8.5)
                      : clamp(coneEval.dhDt, 0, 8.0);
                  const refY = scene === 'ladder' ? ladderEval.dxDt : coneEval.dVdt;
                  const dotSx = 12 + subT.toScreenX(curX);
                  const dotSy = subT.toScreenY(curY);
                  const refSy = subT.toScreenY(clamp(refY, 0, 8.0));

                  return (
                    <g>
                      {/* Light axes */}
                      <line
                        x1={12}
                        y1={CHART_INNER_H}
                        x2={12 + CHART_INNER_W}
                        y2={CHART_INNER_H}
                        stroke="var(--math-axis)"
                        strokeWidth={1.2}
                      />
                      <line
                        x1={12}
                        y1={4}
                        x2={12}
                        y2={CHART_INNER_H}
                        stroke="var(--math-axis)"
                        strokeWidth={1.2}
                      />

                      {/* Constant input rate reference line */}
                      <line
                        x1={12}
                        y1={refSy}
                        x2={12 + CHART_INNER_W}
                        y2={refSy}
                        stroke="var(--math-secant)"
                        strokeWidth={1.6}
                        strokeDasharray="4 4"
                      />

                      {/* Nonlinear rate curve */}
                      <g transform="translate(12, 0)" clipPath={`url(#${waterClipId}-chart)`}>
                        <path
                          d={subPath}
                          fill="none"
                          stroke="var(--math-tangent)"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                        />
                      </g>

                      {/* Current dot */}
                      <line
                        x1={dotSx}
                        y1={dotSy}
                        x2={dotSx}
                        y2={CHART_INNER_H}
                        stroke="var(--math-grid-major)"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={dotSx}
                        cy={dotSy}
                        r={5.5}
                        fill="var(--math-tangent)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2}
                      />

                      <text
                        x={12 + CHART_INNER_W - 4}
                        y={CHART_INNER_H + 14}
                        textAnchor="end"
                        fontSize="10.5"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-axis-label)"
                      >
                        {scene === 'ladder' ? 'base x (0.4 → 5 m)' : 'height h (0.3 → 5 m)'}
                      </text>
                      <text
                        x={18}
                        y={Math.max(14, refSy - 5)}
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                        fill="var(--math-secant)"
                      >
                        {scene === 'ladder' ? `dx/dt = ${formatNum(dxDt, 1)}` : `dV/dt = ${formatNum(dVdt, 1)}`}
                      </text>
                    </g>
                  );
                })()}
              </g>
            </g>

            {/* PAIRED LIVE COMPARISON CARD (BOTTOM RIGHT) */}
            <g transform={`translate(${CHART_X}, 284)`}>
              <rect
                x={0}
                y={0}
                width={CHART_W}
                height={186}
                rx={10}
                fill="var(--math-callout-bg)"
                stroke="var(--math-callout-border)"
                strokeWidth={1.3}
              />
              <text x={14} y={24} fontSize="12" fontWeight="700" fill="var(--text-primary)">
                {scene === 'ladder'
                  ? 'Coupled Speed Comparison'
                  : 'Cross-Section Dilution'}
              </text>

              {scene === 'ladder' ? (
                <g transform="translate(14, 42)">
                  <text fontSize="11" fontFamily="var(--font-mono)" fill="var(--math-secant)" y={12}>
                    Linear pull dx/dt: {formatNum(ladderEval.dxDt, 2)} m/s
                  </text>
                  <rect
                    x={0}
                    y={20}
                    width={clamp((ladderEval.dxDt / 5) * 240, 8, 240)}
                    height={14}
                    rx={4}
                    fill="var(--math-secant)"
                    opacity={0.85}
                  />

                  <text fontSize="11" fontFamily="var(--font-mono)" fill="var(--math-tangent)" y={58}>
                    Top speed |dy/dt|: {formatNum(dySpeedAbs, 2)} m/s
                  </text>
                  <rect
                    x={0}
                    y={66}
                    width={clamp((dySpeedAbs / 5) * 240, 8, 240)}
                    height={14}
                    rx={4}
                    fill="var(--math-tangent)"
                    opacity={0.9}
                  />

                  <text fontSize="11" fontFamily="var(--font-mono)" fill="var(--text-secondary)" y={104}>
                    Multiplier x/y = {formatNum(ladderEval.speedRatio, 2)}×
                  </text>
                  <text fontSize="10.5" fontFamily="var(--font-mono)" fill="var(--text-muted)" y={124}>
                    Angle θ = {formatNum(ladderEval.angleDeg, 1)}°, dθ/dt ={' '}
                    {formatNum(ladderEval.dThetaDt, 2)} rad/s
                  </text>
                </g>
              ) : (
                <g transform="translate(14, 42)">
                  <text fontSize="11" fontFamily="var(--font-mono)" fill="var(--math-area)" y={12}>
                    Disk area πr²: {formatNum(coneEval.surfaceArea, 2)} m²
                  </text>
                  <rect
                    x={0}
                    y={20}
                    width={clamp((coneEval.surfaceArea / (Math.PI * 4)) * 240, 6, 240)}
                    height={14}
                    rx={4}
                    fill="var(--math-area)"
                    opacity={0.85}
                  />

                  <text fontSize="11" fontFamily="var(--font-mono)" fill="var(--math-tangent)" y={58}>
                    Rise rate dh/dt: {formatNum(coneEval.dhDt, 2)} m/s
                  </text>
                  <rect
                    x={0}
                    y={66}
                    width={clamp((coneEval.dhDt / 6) * 240, 6, 240)}
                    height={14}
                    rx={4}
                    fill="var(--math-tangent)"
                    opacity={0.9}
                  />

                  <text fontSize="11" fontFamily="var(--font-mono)" fill="var(--text-secondary)" y={104}>
                    Volume filled: {formatNum(coneEval.volume, 2)} /{' '}
                    {formatNum(coneEval.capacity, 2)} m³
                  </text>
                  <text fontSize="10.5" fontFamily="var(--font-mono)" fill="var(--text-muted)" y={124}>
                    ({formatNum(coneEval.fillFraction * 100, 1)}% full, dr/dt ={' '}
                    {formatNum(coneEval.drDt, 2)} m/s)
                  </text>
                </g>
              )}
            </g>
          </svg>
        </div>

        <div className="viz-legend">
          {scene === 'ladder' ? (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                Rigid ladder <MathTex tex={String.raw`x^2 + y^2 = 25`} />
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
                Base rate <MathTex tex={String.raw`dx/dt`} />
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
                Top velocity <MathTex tex={String.raw`dy/dt = -\frac{x}{y}\frac{dx}{dt}`} />
              </span>
            </>
          ) : (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-area)' }} />
                Water volume &amp; inflow <MathTex tex={String.raw`dV/dt`} />
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
                Surface radius <MathTex tex={String.raw`r = \frac{2}{5}h`} />
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-tangent)' }} />
                Rise speed <MathTex tex={String.raw`dh/dt`} />
              </span>
            </>
          )}
        </div>

        <div className="viz-controls-row" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {scene === 'ladder' ? (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Base distance x (m)</span>
                  <span className="mono-val">{formatNum(ladderEval.x, 2)} m</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={LADDER_X_MIN}
                  max={LADDER_X_MAX}
                  step={0.02}
                  value={ladderEval.x}
                  onChange={(e) => {
                    stopPlay();
                    setLadderX(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>

              <label className="control-field">
                <div className="control-label-row">
                  <span>Constant pull speed dx/dt (m/s)</span>
                  <span className="mono-val">{formatNum(ladderEval.dxDt, 2)} m/s</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={DX_DT_MIN}
                  max={DX_DT_MAX}
                  step={0.05}
                  value={ladderEval.dxDt}
                  onChange={(e) => {
                    setDxDt(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <label className="control-field">
                <div className="control-label-row">
                  <span>Water height h (m)</span>
                  <span className="mono-val">{formatNum(coneEval.h, 2)} m</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={CONE_H_MIN}
                  max={CONE_H_MAX}
                  step={0.02}
                  value={coneEval.h}
                  onChange={(e) => {
                    stopPlay();
                    setConeH(Number(e.target.value));
                    setActivePromptId('');
                  }}
                />
              </label>

              <label className="control-field">
                <div className="control-label-row">
                  <span>Constant inflow dV/dt (m³/s)</span>
                  <span className="mono-val">{formatNum(coneEval.dVdt, 2)} m³/s</span>
                </div>
                <input
                  className="range-slider"
                  type="range"
                  min={DV_DT_MIN}
                  max={DV_DT_MAX}
                  step={0.1}
                  value={coneEval.dVdt}
                  onChange={(e) => {
                    setDVdt(Number(e.target.value));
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
          <h2 className="panel-heading">
            {scene === 'ladder'
              ? 'Geometric Constraints Couple Rates Nonlinearly'
              : 'Widening Cross-Sections Dilute Constant Inflow'}
          </h2>
        </div>

        <div className="math-readout-box">
          {scene === 'ladder' ? (
            <>
              <div className="readout-row">
                <span>Constraint</span>
                <MathTex tex={String.raw`x^2 + y^2 = 25 \implies 2x\frac{dx}{dt} + 2y\frac{dy}{dt} = 0`} />
              </div>
              <div className="readout-row">
                <span>Position (x, y)</span>
                <span className="mono-val">
                  ({formatNum(ladderEval.x, 2)} m, {formatNum(ladderEval.y, 2)} m)
                </span>
              </div>
              <div className="readout-row">
                <span>Coupled rate</span>
                <MathTex
                  tex={String.raw`\frac{dy}{dt} = -\frac{${formatNum(ladderEval.x, 2)}}{${formatNum(ladderEval.y, 2)}}(${formatNum(ladderEval.dxDt, 2)}) = ${formatNum(ladderEval.dyDt, 2)}`}
                />
              </div>
            </>
          ) : (
            <>
              <div className="readout-row">
                <span>Volume law</span>
                <MathTex tex={String.raw`V = \frac{\pi}{3}\left(\frac{2}{5}h\right)^2 h = \frac{4\pi}{75}h^3`} />
              </div>
              <div className="readout-row">
                <span>Rate equation</span>
                <MathTex tex={String.raw`\frac{dh}{dt} = \frac{dV/dt}{\pi r^2}`} />
              </div>
              <div className="readout-row">
                <span>Instantaneous rise</span>
                <MathTex
                  tex={String.raw`\frac{dh}{dt} = \frac{${formatNum(coneEval.dVdt, 2)}}{${formatNum(coneEval.surfaceArea, 2)}} = ${formatNum(coneEval.dhDt, 2)}\text{ m/s}`}
                />
              </div>
            </>
          )}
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

export default RelatedRatesViz;
