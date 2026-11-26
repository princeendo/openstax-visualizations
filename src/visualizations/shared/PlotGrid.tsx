import { buildTicks, chooseGridStep, clamp, formatTick, type PlotTransform } from './plot';

interface PlotGridProps {
  transform: PlotTransform;
  xLabel?: string;
  yLabel?: string;
}

export function PlotGrid({ transform, xLabel, yLabel }: PlotGridProps) {
  const { bounds, width, height, toScreenX, toScreenY } = transform;
  const xStep = chooseGridStep(bounds.xMax - bounds.xMin);
  const yStep = chooseGridStep(bounds.yMax - bounds.yMin);
  const xTicks = buildTicks(bounds.xMin, bounds.xMax, xStep);
  const yTicks = buildTicks(bounds.yMin, bounds.yMax, yStep);

  const axisXVisible = bounds.yMin <= 0 && bounds.yMax >= 0;
  const axisYVisible = bounds.xMin <= 0 && bounds.xMax >= 0;
  const axisYScreen = clamp(toScreenY(0), 18, height - 18);
  const axisXScreen = clamp(toScreenX(0), 28, width - 18);

  const xRightEdgeGuard = xLabel ? width - 34 : width - 16;
  const yTopEdgeGuard = yLabel ? 34 : 20;

  return (
    <g>
      {xTicks.map((tx) => {
        const sx = toScreenX(tx);
        const showLabel = sx >= 6 && sx <= xRightEdgeGuard;
        return (
          <g key={`x-${tx.toFixed(5)}`}>
            <line
              x1={sx}
              y1={0}
              x2={sx}
              y2={height}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
            />
            {showLabel && (
              <text
                x={sx + 4}
                y={axisYScreen - 6}
                fill="var(--math-axis-label)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {formatTick(tx, xStep)}
              </text>
            )}
          </g>
        );
      })}

      {yTicks.map((ty) => {
        const sy = toScreenY(ty);
        const showLabel =
          Math.abs(ty) > yStep * 1e-4 && sy >= yTopEdgeGuard && sy <= height - 8;
        return (
          <g key={`y-${ty.toFixed(5)}`}>
            <line
              x1={0}
              y1={sy}
              x2={width}
              y2={sy}
              stroke="var(--math-grid-major)"
              strokeWidth={1}
            />
            {showLabel && (
              <text
                x={axisXScreen + 6}
                y={sy - 4}
                fill="var(--math-axis-label)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {formatTick(ty, yStep)}
              </text>
            )}
          </g>
        );
      })}

      {axisXVisible && (
        <line
          x1={0}
          y1={toScreenY(0)}
          x2={width}
          y2={toScreenY(0)}
          stroke="var(--math-axis)"
          strokeWidth={1.6}
        />
      )}

      {axisYVisible && (
        <line
          x1={toScreenX(0)}
          y1={0}
          x2={toScreenX(0)}
          y2={height}
          stroke="var(--math-axis)"
          strokeWidth={1.6}
        />
      )}

      {xLabel && (
        <text
          x={width - 10}
          y={axisYScreen + 16}
          textAnchor="end"
          fill="var(--math-axis-label)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          {xLabel}
        </text>
      )}

      {yLabel && (
        <text
          x={axisXScreen + 10}
          y={16}
          fill="var(--math-axis-label)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          {yLabel}
        </text>
      )}
    </g>
  );
}
