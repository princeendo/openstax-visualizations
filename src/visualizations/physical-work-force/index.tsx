import { useMemo, useRef, useState } from 'react';
import { MathTex } from '../../components/MathTex';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, clamp, createPlotTransform, formatNum } from '../shared/plot';
import {
  SPRING_MAX_K,
  SPRING_MAX_X,
  SPRING_MIN_K,
  TANK_HEIGHT,
  TANK_TOP_RADIUS,
  computePumpSummary,
  computeSpringSummary,
  evaluatePumpWorkDensity,
  evaluateTankRadius,
  type TankShape,
  type WorkMode,
} from './math';

const SVG_WIDTH = 800;
const SVG_HEIGHT = 550;

const GRAPH_OX = 405;
const GRAPH_OY = 55;
const GRAPH_W = 375;
const GRAPH_H = 425;

interface DiscoveryPrompt {
  id: string;
  title: string;
  description: string;
  mode: WorkMode;
  k?: number;
  x?: number;
  tankShape?: TankShape;
  fillHeight?: number;
  sliceY?: number;
}

const DISCOVERY_PROMPTS: DiscoveryPrompt[] = [
  {
    id: 'quadruple-work',
    title: '1. Double spring stretch = 4× work!',
    description:
      'Notice the dashed divider at x/2: the first half of the stretch holds only 1/4 of the triangle area, while the second half holds 3/4 because force keeps growing!',
    mode: 'spring',
    k: 6,
    x: 4.0,
  },
  {
    id: 'bottom-slices',
    title: '2. Bottom slices cost more lift than top slices',
    description:
      'In a cylindrical tank, every water disk has the same area πR², but a slice near the bottom (y = 0.5 m) must be lifted 3.5 m—7× farther than a slice at y = 3.5 m!',
    mode: 'pump',
    tankShape: 'cylinder',
    fillHeight: 4.0,
    sliceY: 0.5,
  },
  {
    id: 'cone-vs-cylinder',
    title: '3. Tapered tank vs cylinder',
    description:
      'In an inverted cone, bottom slices are tiny (r ∝ y) while top slices have short lift. Slice work density peaks in the upper middle at y = 2.67 m and total work is only 1/6 of the cylinder!',
    mode: 'pump',
    tankShape: 'cone',
    fillHeight: 4.0,
    sliceY: 2.67,
  },
];

function buildSpringCoilPath(xStart: number, xEnd: number, cy: number, coils = 11): string {
  const lead = 14;
  const span = Math.max(24, xEnd - xStart - 2 * lead);
  const pts: string[] = [`M ${xStart.toFixed(1)} ${cy.toFixed(1)}`];
  const bodyStart = xStart + lead;
  pts.push(`L ${bodyStart.toFixed(1)} ${cy.toFixed(1)}`);
  const step = span / (coils * 2);
  const amp = 16;
  for (let i = 0; i < coils * 2; i += 1) {
    const px = bodyStart + (i + 0.5) * step;
    const py = cy + (i % 2 === 0 ? -amp : amp);
    pts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  pts.push(`L ${(xEnd - lead).toFixed(1)} ${cy.toFixed(1)}`);
  pts.push(`L ${xEnd.toFixed(1)} ${cy.toFixed(1)}`);
  return pts.join(' ');
}

export function PhysicalWorkForceViz() {
  const [mode, setMode] = useState<WorkMode>('spring');
  const [springK, setSpringK] = useState<number>(6);
  const [springX, setSpringX] = useState<number>(3.0);

  const [tankShape, setTankShape] = useState<TankShape>('cylinder');
  const [fillHeight, setFillHeight] = useState<number>(4.0);
  const [sliceY, setSliceY] = useState<number>(1.2);

  const [dragging, setDragging] = useState<
    'spring-mass' | 'spring-graph' | 'tank-slice' | 'tank-fill' | 'pump-graph' | null
  >(null);
  const [activePromptId, setActivePromptId] = useState<string>('');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const springSummary = useMemo(
    () => computeSpringSummary(springK, springX),
    [springK, springX],
  );
  const pumpSummary = useMemo(
    () => computePumpSummary(tankShape, fillHeight, sliceY),
    [tankShape, fillHeight, sliceY],
  );

  // Transforms for right-hand graphs
  const springGraphTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: -0.2, xMax: 4.3, yMin: -4, yMax: 52 },
        GRAPH_W,
        GRAPH_H,
      ),
    [],
  );

  const pumpGraphTransform = useMemo(
    () =>
      createPlotTransform(
        { xMin: -0.25, xMax: 4.35, yMin: -25, yMax: 300 },
        GRAPH_W,
        GRAPH_H,
      ),
    [],
  );

  // Spring physical geometry on left half (x: 20..365)
  const wallX = 46;
  const eqX = 124;
  const maxMassX = 316;
  const springCy = 250;
  const xToSpringPx = (xVal: number) =>
    eqX + (clamp(xVal, 0, SPRING_MAX_X) / SPRING_MAX_X) * (maxMassX - eqX);
  const springPxToX = (px: number) =>
    clamp(((px - eqX) / (maxMassX - eqX)) * SPRING_MAX_X, 0, SPRING_MAX_X);

  // Tank physical geometry on left half (x: 20..365)
  const tankCx = 186;
  const tankTopY = 115;
  const tankBottomY = 465;
  const tankHalfW = 104;
  const yWorldToTankPx = (yVal: number) =>
    tankBottomY - (clamp(yVal, 0, TANK_HEIGHT) / TANK_HEIGHT) * (tankBottomY - tankTopY);
  const tankPxToYWorld = (py: number) =>
    clamp(((tankBottomY - py) / (tankBottomY - tankTopY)) * TANK_HEIGHT, 0, TANK_HEIGHT);
  const rWorldToTankPx = (rVal: number) => (rVal / TANK_TOP_RADIUS) * tankHalfW;

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { sx: 0, sy: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      sx: clamp(((clientX - rect.left) / rect.width) * SVG_WIDTH, 0, SVG_WIDTH),
      sy: clamp(((clientY - rect.top) / rect.height) * SVG_HEIGHT, 0, SVG_HEIGHT),
    };
  };

  const handlePointerDown =
    (which: NonNullable<typeof dragging>) => (event: React.PointerEvent<SVGGElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(which);
    };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const { sx, sy } = toSvgCoords(event.clientX, event.clientY);
    setActivePromptId('');

    if (dragging === 'spring-mass') {
      setSpringX(springPxToX(sx));
    } else if (dragging === 'spring-graph') {
      const wx = springGraphTransform.toWorldX(sx - GRAPH_OX);
      setSpringX(clamp(wx, 0, SPRING_MAX_X));
    } else if (dragging === 'tank-slice') {
      const wy = tankPxToYWorld(sy);
      setSliceY(clamp(wy, 0.1, fillHeight - 0.1));
    } else if (dragging === 'tank-fill') {
      const wy = clamp(tankPxToYWorld(sy), 0.5, TANK_HEIGHT);
      setFillHeight(wy);
      setSliceY((prev) => clamp(prev, 0.1, wy - 0.1));
    } else if (dragging === 'pump-graph') {
      const wy = pumpGraphTransform.toWorldX(sx - GRAPH_OX);
      setSliceY(clamp(wy, 0.1, fillHeight - 0.1));
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const applyPrompt = (prompt: DiscoveryPrompt) => {
    setMode(prompt.mode);
    if (prompt.mode === 'spring') {
      if (prompt.k !== undefined) setSpringK(prompt.k);
      if (prompt.x !== undefined) setSpringX(prompt.x);
    } else {
      if (prompt.tankShape !== undefined) setTankShape(prompt.tankShape);
      if (prompt.fillHeight !== undefined) setFillHeight(prompt.fillHeight);
      if (prompt.sliceY !== undefined) setSliceY(prompt.sliceY);
    }
    setActivePromptId(prompt.id);
  };

  // Spring graphics
  const massCenterX = xToSpringPx(springSummary.x);
  const halfCenterX = xToSpringPx(springSummary.x * 0.5);
  const springCoilPath = buildSpringCoilPath(wallX, massCenterX - 20, springCy, 11);
  const forceArrowLen = Math.min(80, springSummary.force * 1.45);

  const springLinePts = useMemo(
    () => [
      { x: 0, y: 0 },
      { x: 4.2, y: springK * 4.2 },
    ],
    [springK],
  );
  const springLinePath = useMemo(
    () => buildPolylinePath(springLinePts, springGraphTransform),
    [springLinePts, springGraphTransform],
  );

  // Pump graph curve & shaded area
  const pumpCurvePts = useMemo(() => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 120; i += 1) {
      const yVal = (i / 120) * TANK_HEIGHT;
      pts.push({ x: yVal, y: evaluatePumpWorkDensity(tankShape, yVal) });
    }
    return pts;
  }, [tankShape]);
  const pumpCurvePath = useMemo(
    () => buildPolylinePath(pumpCurvePts, pumpGraphTransform),
    [pumpCurvePts, pumpGraphTransform],
  );

  const pumpAreaPolygon = useMemo(() => {
    const pts: string[] = [];
    const y0Px = pumpGraphTransform.toScreenY(0);
    pts.push(`${pumpGraphTransform.toScreenX(0).toFixed(1)},${y0Px.toFixed(1)}`);
    for (let i = 0; i <= 80; i += 1) {
      const yVal = (i / 80) * pumpSummary.fillHeight;
      const wVal = evaluatePumpWorkDensity(tankShape, yVal);
      pts.push(
        `${pumpGraphTransform.toScreenX(yVal).toFixed(1)},${pumpGraphTransform.toScreenY(wVal).toFixed(1)}`,
      );
    }
    pts.push(
      `${pumpGraphTransform.toScreenX(pumpSummary.fillHeight).toFixed(1)},${y0Px.toFixed(1)}`,
    );
    return pts.join(' ');
  }, [tankShape, pumpSummary.fillHeight, pumpGraphTransform]);

  const intuitionMessage = useMemo(() => {
    if (mode === 'spring') {
      return `Because force F(x) = kx grows linearly with stretch, work is the triangle area ½kx² = ${formatNum(springSummary.work, 2)} J—4× as much for the full stretch as for the first half (${formatNum(springSummary.halfStretchWork, 2)} J)!`;
    }
    if (tankShape === 'cylinder') {
      return `At height y = ${formatNum(pumpSummary.slice.y, 2)} m, the water disk must climb ${formatNum(pumpSummary.slice.liftDistance, 2)} m to the rim, giving slice work density ${formatNum(pumpSummary.slice.workDensityKjPerM, 1)} kJ/m.`;
    }
    return `In the tapered cone, cross-section A(y) shrinks toward the bottom tip while lift (4 − y) grows, so slice work density peaks at y = 2.67 m and total work is ${formatNum(pumpSummary.totalWorkKj, 1)} kJ.`;
  }, [mode, springSummary, tankShape, pumpSummary]);

  return (
    <div className="viz-workspace">
      <div className="surface-card viz-stage-card">
        <div className="viz-toolbar">
          <div className="preset-pills" role="group" aria-label="Choose physical work mode">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'spring' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('spring');
                setActivePromptId('');
              }}
            >
              Hooke’s Law Spring
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'pump' ? 'is-selected' : ''}`}
              onClick={() => {
                setMode('pump');
                setActivePromptId('');
              }}
            >
              Pumping a Tank
            </button>
          </div>

          {mode === 'pump' && (
            <div className="preset-pills" role="group" aria-label="Choose tank shape">
              <button
                type="button"
                className={`btn btn-sm ${tankShape === 'cylinder' ? 'is-selected' : ''}`}
                onClick={() => {
                  setTankShape('cylinder');
                  setActivePromptId('');
                }}
              >
                Cylinder Tank
              </button>
              <button
                type="button"
                className={`btn btn-sm ${tankShape === 'cone' ? 'is-selected' : ''}`}
                onClick={() => {
                  setTankShape('cone');
                  setActivePromptId('');
                }}
              >
                Conical Tank
              </button>
            </div>
          )}
        </div>

        <div className="svg-stage-wrap">
          <svg
            ref={svgRef}
            className="viz-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            aria-label="Interactive work and variable force visualizer"
          >
            {/* Divider between physical scene and integral graph */}
            <line
              x1={380}
              y1={16}
              x2={380}
              y2={SVG_HEIGHT - 16}
              stroke="var(--math-grid-major)"
              strokeWidth={1.2}
            />

            {mode === 'spring' ? (
              <>
                {/* LEFT: Physical Spring */}
                <g>
                  <text
                    x={24}
                    y={34}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    PHYSICAL SPRING (F = kx)
                  </text>

                  {/* Fixed wall */}
                  <rect
                    x={wallX - 14}
                    y={springCy - 65}
                    width={14}
                    height={130}
                    fill="var(--bg-subtle)"
                    stroke="var(--math-axis)"
                    strokeWidth={1.5}
                  />
                  {/* Floor track */}
                  <line
                    x1={wallX}
                    y1={springCy + 30}
                    x2={360}
                    y2={springCy + 30}
                    stroke="var(--math-axis)"
                    strokeWidth={1.6}
                  />
                  {/* Equilibrium line x = 0 */}
                  <line
                    x1={eqX}
                    y1={springCy - 75}
                    x2={eqX}
                    y2={springCy + 65}
                    stroke="var(--math-axis)"
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={eqX}
                    y={springCy - 82}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--math-axis-label)"
                    fontFamily="var(--font-mono)"
                  >
                    x = 0 (eq)
                  </text>

                  {/* Halfway marker */}
                  {springSummary.x > 0.5 && (
                    <g>
                      <line
                        x1={halfCenterX}
                        y1={springCy + 24}
                        x2={halfCenterX}
                        y2={springCy + 48}
                        stroke="var(--math-secant)"
                        strokeWidth={1.3}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={halfCenterX}
                        y={springCy + 62}
                        textAnchor="middle"
                        fontSize="10.5"
                        fill="var(--math-secant)"
                        fontFamily="var(--font-mono)"
                      >
                        x/2
                      </text>
                    </g>
                  )}

                  {/* Coiled spring */}
                  <path
                    d={springCoilPath}
                    fill="none"
                    stroke="var(--math-curve)"
                    strokeWidth={2.6}
                    strokeLinejoin="round"
                  />

                  {/* Displacement bracket from eqX to massCenterX */}
                  {massCenterX - eqX > 8 && (
                    <g>
                      <line
                        x1={eqX}
                        y1={springCy + 84}
                        x2={massCenterX}
                        y2={springCy + 84}
                        stroke="var(--math-area)"
                        strokeWidth={2}
                      />
                      <line
                        x1={eqX}
                        y1={springCy + 78}
                        x2={eqX}
                        y2={springCy + 90}
                        stroke="var(--math-area)"
                        strokeWidth={2}
                      />
                      <line
                        x1={massCenterX}
                        y1={springCy + 78}
                        x2={massCenterX}
                        y2={springCy + 90}
                        stroke="var(--math-area)"
                        strokeWidth={2}
                      />
                      <rect
                        x={(eqX + massCenterX) / 2 - 44}
                        y={springCy + 94}
                        width={88}
                        height={22}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                        strokeWidth={1}
                      />
                      <text
                        x={(eqX + massCenterX) / 2}
                        y={springCy + 109}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--math-area)"
                        fontFamily="var(--font-mono)"
                      >
                        x = {formatNum(springSummary.x, 2)} m
                      </text>
                    </g>
                  )}

                  {/* Force vector arrow pulling mass */}
                  {forceArrowLen > 6 && (
                    <g>
                      <line
                        x1={massCenterX + 20}
                        y1={springCy}
                        x2={massCenterX + 20 + forceArrowLen}
                        y2={springCy}
                        stroke="var(--math-tangent)"
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                      <polygon
                        points={`${massCenterX + 20 + forceArrowLen},${springCy} ${massCenterX + 12 + forceArrowLen},${springCy - 5} ${massCenterX + 12 + forceArrowLen},${springCy + 5}`}
                        fill="var(--math-tangent)"
                      />
                      <rect
                        x={clamp(massCenterX + 10, 140, 265)}
                        y={springCy - 52}
                        width={106}
                        height={22}
                        rx={5}
                        fill="var(--math-callout-bg)"
                        stroke="var(--math-callout-border)"
                        strokeWidth={1}
                      />
                      <text
                        x={clamp(massCenterX + 63, 193, 318)}
                        y={springCy - 37}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--math-tangent)"
                        fontFamily="var(--font-mono)"
                      >
                        F = {formatNum(springSummary.force, 1)} N
                      </text>
                    </g>
                  )}

                  {/* Draggable mass handle */}
                  <g
                    onPointerDown={handlePointerDown('spring-mass')}
                    style={{ cursor: 'ew-resize' }}
                  >
                    <rect
                      x={massCenterX - 24}
                      y={springCy - 26}
                      width={48}
                      height={56}
                      fill="transparent"
                    />
                    <rect
                      x={massCenterX - 20}
                      y={springCy - 22}
                      width={40}
                      height={50}
                      rx={6}
                      fill="var(--math-handle-p)"
                      stroke="var(--math-handle-ring)"
                      strokeWidth={2.5}
                    />
                    <text
                      x={massCenterX}
                      y={springCy + 7}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="700"
                      fill="var(--math-handle-label)"
                      fontFamily="var(--font-mono)"
                    >
                      m
                    </text>
                  </g>

                  <text
                    x={24}
                    y={495}
                    fontSize="11"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono)"
                  >
                    Drag mass m or graph dot to stretch spring
                  </text>
                </g>

                {/* RIGHT: Force vs Displacement Graph */}
                <g>
                  <text
                    x={GRAPH_OX}
                    y={34}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    FORCE vs DISPLACEMENT (Work = Area)
                  </text>

                  <g transform={`translate(${GRAPH_OX}, ${GRAPH_OY})`}>
                    <PlotGrid
                      transform={springGraphTransform}
                      xLabel="x (m)"
                      yLabel="F (N)"
                    />

                    {/* Shaded work triangle */}
                    <polygon
                      points={`${springGraphTransform.toScreenX(0)},${springGraphTransform.toScreenY(0)} ${springGraphTransform.toScreenX(springSummary.x)},${springGraphTransform.toScreenY(0)} ${springGraphTransform.toScreenX(springSummary.x)},${springGraphTransform.toScreenY(springSummary.force)}`}
                      fill="var(--math-area)"
                      fillOpacity={0.28}
                      stroke="var(--math-area)"
                      strokeWidth={1.5}
                    />

                    {/* Halfway comparison divider */}
                    {springSummary.x > 0.4 && (
                      <line
                        x1={springGraphTransform.toScreenX(springSummary.x * 0.5)}
                        y1={springGraphTransform.toScreenY(0)}
                        x2={springGraphTransform.toScreenX(springSummary.x * 0.5)}
                        y2={springGraphTransform.toScreenY(springSummary.force * 0.5)}
                        stroke="var(--math-secant)"
                        strokeWidth={1.6}
                        strokeDasharray="4 3"
                      />
                    )}

                    {/* F(s) = ks line */}
                    <path
                      d={springLinePath}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth="var(--math-curve-width)"
                      style={{ filter: 'var(--math-glow)' }}
                    />

                    {/* Work callout inside or near triangle */}
                    {springSummary.x > 0.5 && (
                      <g pointerEvents="none">
                        <rect
                          x={clamp(
                            springGraphTransform.toScreenX(springSummary.x * 0.65) - 62,
                            8,
                            GRAPH_W - 134,
                          )}
                          y={clamp(
                            springGraphTransform.toScreenY(springSummary.force * 0.3) - 16,
                            12,
                            GRAPH_H - 42,
                          )}
                          width={126}
                          height={24}
                          rx={5}
                          fill="var(--math-callout-bg)"
                          stroke="var(--math-callout-border)"
                          strokeWidth={1}
                        />
                        <text
                          x={clamp(
                            springGraphTransform.toScreenX(springSummary.x * 0.65) + 1,
                            71,
                            GRAPH_W - 71,
                          )}
                          y={clamp(
                            springGraphTransform.toScreenY(springSummary.force * 0.3),
                            28,
                            GRAPH_H - 26,
                          )}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="var(--math-area)"
                          fontFamily="var(--font-mono)"
                        >
                          W = {formatNum(springSummary.work, 2)} J
                        </text>
                      </g>
                    )}

                    {/* Draggable handle at (x, kx) */}
                    <g
                      onPointerDown={handlePointerDown('spring-graph')}
                      style={{ cursor: 'ew-resize' }}
                    >
                      <circle
                        cx={springGraphTransform.toScreenX(springSummary.x)}
                        cy={springGraphTransform.toScreenY(springSummary.force)}
                        r={14}
                        fill="transparent"
                      />
                      <circle
                        cx={springGraphTransform.toScreenX(springSummary.x)}
                        cy={springGraphTransform.toScreenY(springSummary.force)}
                        r={7}
                        fill="var(--math-handle-q)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2}
                      />
                    </g>
                  </g>
                </g>
              </>
            ) : (
              <>
                {/* LEFT: Pumping a Tank */}
                <g>
                  <text
                    x={24}
                    y={34}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    {tankShape === 'cylinder' ? 'CYLINDER TANK' : 'CONICAL TANK'} (H = 4 m)
                  </text>

                  {/* Spout pipe at top rim */}
                  <path
                    d={`M ${tankCx + tankHalfW} ${tankTopY + 12} L ${tankCx + tankHalfW + 36} ${tankTopY + 12} L ${tankCx + tankHalfW + 36} ${tankTopY + 34}`}
                    fill="none"
                    stroke="var(--math-axis)"
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text
                    x={tankCx + tankHalfW + 10}
                    y={tankTopY + 3}
                    fontSize="10.5"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono)"
                  >
                    Spout y=4m
                  </text>

                  {/* Water body */}
                  {(() => {
                    const fillTopY = yWorldToTankPx(pumpSummary.fillHeight);
                    const fillTopRx = rWorldToTankPx(
                      evaluateTankRadius(tankShape, pumpSummary.fillHeight),
                    );
                    const bottomRx =
                      tankShape === 'cylinder' ? tankHalfW : 1;

                    const waterPoly = `${tankCx - bottomRx},${tankBottomY} ${tankCx - fillTopRx},${fillTopY} ${tankCx + fillTopRx},${fillTopY} ${tankCx + bottomRx},${tankBottomY}`;

                    const slicePy = yWorldToTankPx(pumpSummary.slice.y);
                    const sliceRx = Math.max(
                      6,
                      rWorldToTankPx(pumpSummary.slice.radius),
                    );

                    return (
                      <>
                        <polygon
                          points={waterPoly}
                          fill="var(--math-curve)"
                          fillOpacity={0.18}
                        />
                        {/* Water surface ellipse */}
                        <ellipse
                          cx={tankCx}
                          cy={fillTopY}
                          rx={fillTopRx}
                          ry={Math.max(4, fillTopRx * 0.14)}
                          fill="var(--math-curve)"
                          fillOpacity={0.28}
                          stroke="var(--math-curve)"
                          strokeWidth={1.6}
                        />

                        {/* Tank outer walls */}
                        {tankShape === 'cylinder' ? (
                          <>
                            <ellipse
                              cx={tankCx}
                              cy={tankTopY}
                              rx={tankHalfW}
                              ry={14}
                              fill="none"
                              stroke="var(--math-axis)"
                              strokeWidth={2}
                            />
                            <line
                              x1={tankCx - tankHalfW}
                              y1={tankTopY}
                              x2={tankCx - tankHalfW}
                              y2={tankBottomY}
                              stroke="var(--math-axis)"
                              strokeWidth={2.2}
                            />
                            <line
                              x1={tankCx + tankHalfW}
                              y1={tankTopY}
                              x2={tankCx + tankHalfW}
                              y2={tankBottomY}
                              stroke="var(--math-axis)"
                              strokeWidth={2.2}
                            />
                            <path
                              d={`M ${tankCx - tankHalfW} ${tankBottomY} A ${tankHalfW} 14 0 0 0 ${tankCx + tankHalfW} ${tankBottomY}`}
                              fill="none"
                              stroke="var(--math-axis)"
                              strokeWidth={2.2}
                            />
                          </>
                        ) : (
                          <>
                            <ellipse
                              cx={tankCx}
                              cy={tankTopY}
                              rx={tankHalfW}
                              ry={14}
                              fill="none"
                              stroke="var(--math-axis)"
                              strokeWidth={2}
                            />
                            <line
                              x1={tankCx - tankHalfW}
                              y1={tankTopY}
                              x2={tankCx}
                              y2={tankBottomY}
                              stroke="var(--math-axis)"
                              strokeWidth={2.2}
                            />
                            <line
                              x1={tankCx + tankHalfW}
                              y1={tankTopY}
                              x2={tankCx}
                              y2={tankBottomY}
                              stroke="var(--math-axis)"
                              strokeWidth={2.2}
                            />
                          </>
                        )}

                        {/* Highlighted horizontal slice disk at sliceY */}
                        <ellipse
                          cx={tankCx}
                          cy={slicePy}
                          rx={sliceRx}
                          ry={Math.max(4, sliceRx * 0.14)}
                          fill="var(--math-secant)"
                          fillOpacity={0.55}
                          stroke="var(--math-secant)"
                          strokeWidth={2.2}
                        />

                        {/* Lift distance arrow from slicePy to tankTopY */}
                        <line
                          x1={tankCx}
                          y1={slicePy}
                          x2={tankCx}
                          y2={tankTopY + 4}
                          stroke="var(--math-tangent)"
                          strokeWidth={2.4}
                          strokeDasharray="4 3"
                        />
                        <polygon
                          points={`${tankCx},${tankTopY} ${tankCx - 5},${tankTopY + 10} ${tankCx + 5},${tankTopY + 10}`}
                          fill="var(--math-tangent)"
                        />

                        {/* Lift callout badge */}
                        <rect
                          x={tankCx - 66}
                          y={clamp((slicePy + tankTopY) / 2 - 12, tankTopY + 18, slicePy - 30)}
                          width={132}
                          height={22}
                          rx={5}
                          fill="var(--math-callout-bg)"
                          stroke="var(--math-callout-border)"
                          strokeWidth={1}
                        />
                        <text
                          x={tankCx}
                          y={clamp((slicePy + tankTopY) / 2 + 3, tankTopY + 33, slicePy - 15)}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="var(--math-tangent)"
                          fontFamily="var(--font-mono)"
                        >
                          lift = {formatNum(pumpSummary.slice.liftDistance, 2)} m
                        </text>

                        {/* Draggable slice handle on left edge */}
                        <g
                          onPointerDown={handlePointerDown('tank-slice')}
                          style={{ cursor: 'ns-resize' }}
                        >
                          <circle cx={tankCx - sliceRx} cy={slicePy} r={14} fill="transparent" />
                          <circle
                            cx={tankCx - sliceRx}
                            cy={slicePy}
                            r={7}
                            fill="var(--math-handle-q)"
                            stroke="var(--math-handle-ring)"
                            strokeWidth={2}
                          />
                          <rect
                            x={12}
                            y={slicePy - 11}
                            width={68}
                            height={22}
                            rx={5}
                            fill="var(--math-callout-bg)"
                            stroke="var(--math-callout-border)"
                            strokeWidth={1}
                          />
                          <text
                            x={46}
                            y={slicePy + 4}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="700"
                            fill="var(--math-handle-q)"
                            fontFamily="var(--font-mono)"
                          >
                            y={formatNum(pumpSummary.slice.y, 2)}
                          </text>
                        </g>

                        {/* Draggable water level handle on right edge */}
                        <g
                          onPointerDown={handlePointerDown('tank-fill')}
                          style={{ cursor: 'ns-resize' }}
                        >
                          <circle cx={tankCx + fillTopRx} cy={fillTopY} r={14} fill="transparent" />
                          <circle
                            cx={tankCx + fillTopRx}
                            cy={fillTopY}
                            r={7}
                            fill="var(--math-handle-p)"
                            stroke="var(--math-handle-ring)"
                            strokeWidth={2}
                          />
                          <rect
                            x={tankCx + tankHalfW + 8}
                            y={Math.max(tankTopY + 38, fillTopY - 11)}
                            width={68}
                            height={22}
                            rx={5}
                            fill="var(--math-callout-bg)"
                            stroke="var(--math-callout-border)"
                            strokeWidth={1}
                          />
                          <text
                            x={tankCx + tankHalfW + 42}
                            y={Math.max(tankTopY + 53, fillTopY + 4)}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="700"
                            fill="var(--math-handle-p)"
                            fontFamily="var(--font-mono)"
                          >
                            H={formatNum(pumpSummary.fillHeight, 2)}
                          </text>
                        </g>
                      </>
                    );
                  })()}

                  <text
                    x={24}
                    y={505}
                    fontSize="11"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono)"
                  >
                    Drag orange slice y or blue water level H
                  </text>
                </g>

                {/* RIGHT: Work Density Graph */}
                <g>
                  <text
                    x={GRAPH_OX}
                    y={34}
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--text-primary)"
                    fontFamily="var(--font-mono)"
                  >
                    SLICE WORK DENSITY w(y) (kJ/m)
                  </text>

                  <g transform={`translate(${GRAPH_OX}, ${GRAPH_OY})`}>
                    <PlotGrid
                      transform={pumpGraphTransform}
                      xLabel="y (m)"
                      yLabel="kJ/m"
                    />

                    {/* Shaded work integral [0, H] */}
                    <polygon
                      points={pumpAreaPolygon}
                      fill="var(--math-area)"
                      fillOpacity={0.25}
                      stroke="var(--math-area)"
                      strokeWidth={1.4}
                    />

                    {/* Curve w(y) */}
                    <path
                      d={pumpCurvePath}
                      fill="none"
                      stroke="var(--math-curve)"
                      strokeWidth="var(--math-curve-width)"
                      style={{ filter: 'var(--math-glow)' }}
                    />

                    {/* Highlighted slice strip */}
                    <line
                      x1={pumpGraphTransform.toScreenX(pumpSummary.slice.y)}
                      y1={pumpGraphTransform.toScreenY(0)}
                      x2={pumpGraphTransform.toScreenX(pumpSummary.slice.y)}
                      y2={pumpGraphTransform.toScreenY(pumpSummary.slice.workDensityKjPerM)}
                      stroke="var(--math-secant)"
                      strokeWidth={4}
                      strokeLinecap="round"
                    />

                    {/* Total work callout */}
                    <rect
                      x={GRAPH_W - 168}
                      y={12}
                      width={156}
                      height={26}
                      rx={6}
                      fill="var(--math-callout-bg)"
                      stroke="var(--math-callout-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={GRAPH_W - 90}
                      y={29}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--math-area)"
                      fontFamily="var(--font-mono)"
                    >
                      W = {formatNum(pumpSummary.totalWorkKj, 1)} kJ
                    </text>

                    {/* Draggable handle on graph */}
                    <g
                      onPointerDown={handlePointerDown('pump-graph')}
                      style={{ cursor: 'ew-resize' }}
                    >
                      <circle
                        cx={pumpGraphTransform.toScreenX(pumpSummary.slice.y)}
                        cy={pumpGraphTransform.toScreenY(pumpSummary.slice.workDensityKjPerM)}
                        r={14}
                        fill="transparent"
                      />
                      <circle
                        cx={pumpGraphTransform.toScreenX(pumpSummary.slice.y)}
                        cy={pumpGraphTransform.toScreenY(pumpSummary.slice.workDensityKjPerM)}
                        r={7}
                        fill="var(--math-handle-q)"
                        stroke="var(--math-handle-ring)"
                        strokeWidth={2}
                      />
                    </g>
                  </g>
                </g>
              </>
            )}
          </svg>
        </div>

        <div className="viz-legend">
          {mode === 'spring' ? (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                <MathTex tex={String.raw`F(x) = ${formatNum(springK, 1)}x`} />
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ height: 10, background: 'var(--math-area)', opacity: 0.45 }}
                />
                Work <MathTex tex={String.raw`W = \int_0^x kx\,dx`} />
              </span>
            </>
          ) : (
            <>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-curve)' }} />
                Work density <MathTex tex={String.raw`w(y) = \rho g A(y)(4-y)`} />
              </span>
              <span className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--math-secant)' }} />
                Water slice at <MathTex tex={String.raw`y = ${formatNum(pumpSummary.slice.y, 2)}\text{ m}`} />
              </span>
            </>
          )}
        </div>

        {mode === 'spring' ? (
          <div className="viz-controls-row">
            <label className="control-field">
              <div className="control-label-row">
                <span>Stretch x</span>
                <span className="mono-val">{formatNum(springSummary.x, 2)} m</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0}
                max={SPRING_MAX_X}
                step={0.05}
                value={springSummary.x}
                onChange={(e) => {
                  setSpringX(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>

            <label className="control-field">
              <div className="control-label-row">
                <span>Spring constant k</span>
                <span className="mono-val">{formatNum(springSummary.k, 1)} N/m</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={SPRING_MIN_K}
                max={SPRING_MAX_K}
                step={0.5}
                value={springSummary.k}
                onChange={(e) => {
                  setSpringK(Number(e.target.value));
                  setActivePromptId('');
                }}
              />
            </label>

            <div className="control-field">
              <div className="control-label-row">
                <span>Half-stretch ratio</span>
                <span className="mono-val">
                  {springSummary.halfStretchWork > 1e-6
                    ? `${formatNum(springSummary.work / springSummary.halfStretchWork, 2)}×`
                    : '—'}
                </span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                W(x) / W(x/2) is always 4.00×
              </span>
            </div>
          </div>
        ) : (
          <div className="viz-controls-row">
            <label className="control-field">
              <div className="control-label-row">
                <span>Water fill height H</span>
                <span className="mono-val">{formatNum(pumpSummary.fillHeight, 2)} m</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0.5}
                max={TANK_HEIGHT}
                step={0.05}
                value={pumpSummary.fillHeight}
                onChange={(e) => {
                  const nextH = Number(e.target.value);
                  setFillHeight(nextH);
                  setSliceY((prev) => clamp(prev, 0.1, nextH - 0.1));
                  setActivePromptId('');
                }}
              />
            </label>

            <label className="control-field">
              <div className="control-label-row">
                <span>Inspect slice y</span>
                <span className="mono-val">{formatNum(pumpSummary.slice.y, 2)} m</span>
              </div>
              <input
                className="range-slider"
                type="range"
                min={0.1}
                max={Number((pumpSummary.fillHeight - 0.1).toFixed(2))}
                step={0.05}
                value={pumpSummary.slice.y}
                onChange={(e) => {
                  setSliceY(clamp(Number(e.target.value), 0.1, pumpSummary.fillHeight - 0.1));
                  setActivePromptId('');
                }}
              />
            </label>

            <div className="control-field">
              <div className="control-label-row">
                <span>Water volume</span>
                <span className="mono-val">{formatNum(pumpSummary.waterVolumeM3, 2)} m³</span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Top radius R = 1.50 m
              </span>
            </div>
          </div>
        )}
      </div>

      <aside className="surface-card viz-guide-panel">
        <div>
          <span className="eyebrow">Explore → Notice → Connect</span>
          <h2 className="panel-heading">Work &amp; Variable Force</h2>
        </div>

        {mode === 'spring' ? (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Restoring force</span>
              <MathTex
                tex={String.raw`F(${formatNum(springSummary.x, 2)}) = ${formatNum(springSummary.k, 1)}(${formatNum(springSummary.x, 2)}) = ${formatNum(springSummary.force, 2)}\text{ N}`}
              />
            </div>
            <div className="readout-row">
              <span>Work integral</span>
              <MathTex
                tex={String.raw`W = \int_0^{${formatNum(springSummary.x, 2)}} kx\,dx = \frac{1}{2}kx^2 = ${formatNum(springSummary.work, 2)}\text{ J}`}
              />
            </div>
            <div className="readout-row">
              <span>Work on first half</span>
              <MathTex
                tex={String.raw`W(x/2) = ${formatNum(springSummary.halfStretchWork, 2)}\text{ J}`}
              />
            </div>
          </div>
        ) : (
          <div className="math-readout-box">
            <div className="readout-row">
              <span>Slice lift</span>
              <MathTex
                tex={String.raw`d(y) = 4 - ${formatNum(pumpSummary.slice.y, 2)} = ${formatNum(pumpSummary.slice.liftDistance, 2)}\text{ m}`}
              />
            </div>
            <div className="readout-row">
              <span>Slice area</span>
              <MathTex
                tex={String.raw`A(y) = \pi r(y)^2 = ${formatNum(pumpSummary.slice.crossSectionArea, 2)}\text{ m}^2`}
              />
            </div>
            <div className="readout-row">
              <span>Total pumping work</span>
              <MathTex
                tex={String.raw`W = \int_0^{${formatNum(pumpSummary.fillHeight, 2)}} \rho g A(y)(4-y)\,dy = ${formatNum(pumpSummary.totalWorkKj, 1)}\text{ kJ}`}
              />
            </div>
          </div>
        )}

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

export default PhysicalWorkForceViz;
