export type Point = readonly [x: number, y: number];
export type Tone = 'curve' | 'secant' | 'tangent' | 'area' | 'axis';

export interface Mark {
  points: readonly Point[];
  tone: Tone;
  kind: 'line' | 'region' | 'points' | 'open' | 'arrow';
  choice?: number;
}

export interface Diagram {
  label: string;
  bounds: readonly [xMin: number, xMax: number, yMin: number, yMax: number];
  marks: readonly Mark[];
  axes?: readonly [x: string, y: string];
  square?: boolean;
  control?: {
    label: string;
    minimum: number;
    maximum: number;
    step: number;
    initial: number;
    options?: readonly string[];
  };
}

export type Draw = (selection: number | undefined, value: number | undefined) => Diagram;
export type DiagramSet = Record<string, readonly [first: Draw, fresh?: Draw]>;

export function line(points: readonly Point[], tone: Tone = 'curve', choice?: number): Mark {
  return { points, tone, kind: 'line', choice };
}

export function region(points: readonly Point[], tone: Tone = 'area', choice?: number): Mark {
  return { points, tone, kind: 'region', choice };
}

export function dots(points: readonly Point[], tone: Tone = 'secant', open = false): Mark {
  return { points, tone, kind: open ? 'open' : 'points' };
}

export function arrow(from: Point, to: Point, tone: Tone = 'secant', choice?: number): Mark {
  return { points: [from, to], tone, kind: 'arrow', choice };
}

export function sample(start: number, end: number, point: (t: number) => Point, count = 72): Point[] {
  return Array.from({ length: count + 1 }, (_, index) => point(start + (end - start) * index / count));
}

export function graph(fn: (x: number) => number, start: number, end: number, tone?: Tone): Mark {
  return line(sample(start, end, x => [x, fn(x)]), tone);
}

export function circle(x: number, y: number, radius: number, tone?: Tone): Mark {
  return line(sample(0, 2 * Math.PI, t => [x + radius * Math.cos(t), y + radius * Math.sin(t)]), tone);
}

export function box(x1: number, y1: number, x2: number, y2: number, tone?: Tone): Mark {
  return region([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], tone);
}
