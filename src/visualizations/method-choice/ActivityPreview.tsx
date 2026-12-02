import { useId, useState } from 'react';
import { PlotGrid } from '../shared/PlotGrid';
import { buildPolylinePath, createPlotTransform, type PlotTransform } from '../shared/plot';
import type { Draw, Mark } from './diagram';

function PlotMark({
  mark, transform, onChoose, markerId,
}: {
  mark: Mark;
  transform: PlotTransform;
  onChoose: (index: number) => void;
  markerId: string;
}) {
  const { tone, points, choice, kind } = mark;
  const color = `var(--math-${tone})`;
  const path = buildPolylinePath(points.map(([x, y]) => ({ x, y })), transform, Infinity);

  if (kind === 'points' || kind === 'open') {
    return points.map(([x, y], index) =>
      <circle key={index} cx={transform.toScreenX(x)} cy={transform.toScreenY(y)} r="4"
        stroke={color} strokeWidth="2" fill={kind === 'open' ? 'var(--math-canvas-bg)' : color} />,
    );
  }

  return (
    <g data-choice={choice} onClick={choice === undefined ? undefined : () => onChoose(choice)}>
      {choice !== undefined && <path d={path} stroke="transparent" strokeWidth="24" fill="none" />}
      <path
        d={kind === 'region' ? `${path} Z` : path}
        stroke={color} strokeWidth={tone === 'axis' ? 1.5 : 2.3}
        fill={kind === 'region' ? color : 'none'} fillOpacity={.19}
        markerEnd={kind === 'arrow' ? `url(#${markerId})` : undefined}
      />
    </g>
  );
}

export function ActivityPreview({ draw, selected, onChoose }: {
  draw: Draw;
  selected: number | undefined;
  onChoose: (index: number) => void;
}) {
  const [value, setValue] = useState<number>();
  const id = useId();
  const diagram = draw(selected, value);
  const { axes, control, label, marks, square } = diagram;
  const [xMin, xMax, yMin, yMax] = diagram.bounds;
  const width = 360;
  const height = square ? width * (yMax - yMin) / (xMax - xMin) : 190;
  const transform = createPlotTransform({ xMin, xMax, yMin, yMax }, width, height);
  const markerId = `${id}-arrow`;

  return (
    <figure className="method-preview">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-caption`}>
        <defs>
          <marker id={markerId} viewBox="0 0 9 10" refX="8" refY="5" markerWidth="4"
            markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 9 5 L 0 10 z" fill="context-stroke" />
          </marker>
        </defs>
        {axes && <PlotGrid transform={transform} xLabel={axes[0]} yLabel={axes[1]} />}
        {marks.map((mark, index) => (
          <PlotMark key={index} mark={mark} transform={transform} onChoose={onChoose} markerId={markerId} />
        ))}
      </svg>
      <figcaption id={`${id}-caption`}>{label}</figcaption>
      {control?.options ? (
        <label className="method-parameter">
          <span>{control.label}</span>
          <select value={value ?? control.initial} onChange={event => setValue(Number(event.target.value))}>
            {control.options.map((option, index) => <option key={option} value={index}>{option}</option>)}
          </select>
        </label>
      ) : control && (
        <label className="method-parameter">
          <span>{control.label} = {value ?? control.initial}</span>
          <input className="range-slider" type="range" min={control.minimum} max={control.maximum}
            step={control.step} value={value ?? control.initial} onChange={event => setValue(Number(event.target.value))} />
        </label>
      )}
    </figure>
  );
}
