import { arrow, box, circle, dots, graph, line, region, sample, type DiagramSet, type Draw, type Mark, type Point } from './diagram';

const xy = ['x', 'y'] as const;
const sqrt = Math.sqrt;
const upperCircle = (x: number) => sqrt(Math.max(0, 4 - x * x));
const arch = (x: number) => x * (2 - x);

function speed(constant: boolean): Draw {
  return selected => {
    const v = constant ? () => 3 : (t: number) => 2 * t;
    const marks = [graph(v, 0, 2)];
    if (selected !== undefined) {
      if (constant || selected === 1) {
        marks.unshift(region([[0, 0], [2, 0], [2, v(2)], [0, v(0)]]));
      }
      if (constant || selected === 0) {
        marks.push(dots([[1, v(1)], [2, v(2)]]), line([[1, v(1)], [2, v(2)]], 'secant'));
      }
    }
    return { label: 'On the speed graph, slope measures acceleration and the shaded region measures distance.', bounds: [-.3, 2.6, -.6, 4.9], axes: ['t', 'v'], marks };
  };
}

function endpointSums(fresh: boolean): Draw {
  return (selected, count = 4) => {
    const f = fresh ? (x: number) => 1 - x * x : (x: number) => x * x;
    const useRight = fresh ? selected === 0 : selected === 1;
    const heights = Array.from({ length: count }, (_, index) => f((index + Number(useRight)) / count));
    const sum = heights.reduce((total, height) => total + height, 0) / count;
    return {
      label: selected === undefined ? 'The curve and interval stay fixed when you change the endpoint rule.' : `With ${count} strips, the ${useRight ? 'right' : 'left'} sum is ${sum.toFixed(4)}.`,
      bounds: [-.13, 1.17, -.22, 1.15], axes: xy,
      marks: [
        ...(selected === undefined ? [] : heights.map((height, i) => box(i / count, 0, (i + 1) / count, height))),
        graph(f, 0, 1),
        ...(selected === undefined ? [] : [dots(heights.map((height, i) => [(i + Number(useRight)) / count, height]))]),
      ],
      control: { label: 'Number of strips', minimum: 2, maximum: 12, step: 1, initial: 4 },
    };
  };
}

function rotation(shell: boolean, fresh: boolean): Draw {
  return (selected, slice = .45) => {
    const axisX = shell && fresh ? -1 : 0;
    const horizontalAxis = !shell && fresh;
    const horizontal = selected === undefined
      ? !shell && !fresh
      : shell ? (fresh ? selected === 2 : selected === 1) : !fresh || selected === 1;
    const x = 2 * slice;
    const left = 1 - sqrt(1 - slice);
    const right = 1 + sqrt(1 - slice);
    const washer = !horizontalAxis && horizontal;
    const radii = washer
      ? !shell && selected === 2 ? [right - left] : !shell && selected === 1 ? [right] : [left - axisX, right - axisX]
      : horizontalAxis && !horizontal ? [arch(x)] : [];
    const verticalStrip: [Point, Point] = [[x, 0], [x, arch(x)]];
    const horizontalStrip: [Point, Point] = [[left, slice], [right, slice]];
    const marks: Mark[] = [
      region([[0, 0], ...sample(0, 2, t => [t, arch(t)]), [2, 0]]),
      graph(arch, 0, 2),
      horizontalAxis ? line([[0, 0], [2.2, 0]], 'axis') : line([[axisX, -.2], [axisX, 1.25]], 'axis'),
      line(horizontal ? verticalStrip : horizontalStrip, 'axis'),
      line(horizontal ? horizontalStrip : verticalStrip, 'secant'),
    ];
    if (!washer && !horizontalAxis && selected !== undefined) {
      marks.push(arrow([axisX, 0], [x, 0], 'tangent'));
    }
    if (selected !== undefined) {
      if (radii.length) {
        radii.forEach((radius, index) => marks.push(circle(4.06, .5, .44 * radius, index === 0 ? 'tangent' : 'secant')));
      } else if (!horizontalAxis && !horizontal) {
        marks.push(box(2.7, 0, 2.7 + .13 * 2 * Math.PI * (x - axisX), arch(x), 'secant'));
      }
    }
    const measurement = radii.length ? 'The right side shows the chosen cross-section.'
      : shell && selected !== undefined ? 'The right side shows the shell unrolled to width 2π times the radius.'
        : 'The faint line keeps the alternative strip in view.';
    return {
      label: `${horizontal ? 'Horizontal' : 'Vertical'} strip through the same arch. ${measurement}`,
      bounds: [-1.28, 5.6, -.92, 1.94],
      axes: xy, square: true, marks,
      control: { label: 'Slice position', minimum: .1, maximum: .9, step: .05, initial: .45 },
    };
  };
}

export const diagrams1: DiagramSet = {
  '1/1.1': [
    selected => ({
      label: selected === 2 ? 'The upper half has one hit on the vertical probe.' : 'Try placing a probe across the circle.',
      bounds: [-3.2, 3.2, -2.5, 2.5], axes: xy, square: true,
      marks: [
        selected === 2 ? graph(upperCircle, -2, 2) : circle(0, 0, 2),
        ...(selected === 2 ? [line([[0, -2.3], [0, 2.3]], 'secant', 0), dots([[0, 2]])] : [
          line([[0, -2.3], [0, 2.3]], selected === 0 ? 'secant' : 'axis', 0),
          line([[-2.6, 0], [2.6, 0]], selected === 1 ? 'secant' : 'axis', 1),
          ...(selected === 0 ? [dots([[0, -2], [0, 2]])] : selected === 1 ? [dots([[-2, 0], [2, 0]])] : []),
        ]),
      ],
    }),
    selected => ({
      label: 'The original semicircle stays faint as a reference for the translated graph.',
      bounds: [-2.6, 4.8, -.55, 2.45], axes: xy, square: true,
      marks: [graph(upperCircle, -2, 2, 'axis'), graph(x => upperCircle(x - 2), 0, 4),
        ...(selected === undefined ? [] : [dots(selected === 0 ? [[0, 0], [4, 0]] : [[-2, 0], [2, 0]])])],
    }),
  ],
  '1/1.2': [
    selected => ({
      label: selected === 1 ? 'The three measurements and the fourth value predicted by a fixed multiplier.' : 'Three measurements at equal time intervals.',
      bounds: [-.55, 3.55, -8, 63], axes: ['time', 'value'],
      marks: [
        ...(selected === 1 ? [graph(t => 2 * 3 ** t, 0, 3), dots([[3, 54]], 'tangent', true)] : []),
        ...(selected === 0 ? [line([[0, 2], [1, 6], [2, 18]], 'secant')] : []),
        dots([[0, 2], [1, 6], [2, 18]]),
      ],
    }),
    selected => ({
      label: selected === 1 ? 'The constant step extends this line to a predicted value of 18.' : 'Four readings at equally spaced times.',
      bounds: [-.55, 4.6, -3, 21], axes: ['time', 'value'],
      marks: [
        ...(selected === 1 ? [graph(t => 2 + 4 * t, 0, 4), dots([[4, 18]], 'tangent', true)] : []),
        dots([[0, 2], [1, 6], [2, 10], [3, 14]]),
      ],
    }),
  ],
  '1/1.3': [unitCircle(false), unitCircle(true)],
  '1/1.4': [
    selected => ({
      label: 'The diagonal is the reflection line. The vertical ruler in the reflected graph is at x = 4.',
      bounds: [-4.8, 6.3, -3.2, 5.2], axes: xy, square: true,
      marks: [line([[-3, -3], [5, 5]], 'axis'), graph(x => x ** 2, selected === 0 ? 0 : -2.3, selected === 1 ? 0 : 2.3),
        ...(selected === undefined ? [] : [
          line([[4, -3], [4, 3]], 'secant'),
          ...(selected === 1 ? [] : [graph(sqrt, 0, 5.3, 'tangent'), dots([[4, 2]])]),
          ...(selected === 0 ? [] : [graph(x => -sqrt(x), 0, 5.3, 'tangent'), dots([[4, -2]])]),
        ])],
    }),
  ],
  '1/1.5': [
    selected => ({
      label: 'A horizontal probe keeps output fixed. A vertical one keeps input fixed.',
      bounds: [-1, 9, -1, 10], axes: xy,
      marks: [graph(x => 2 ** x, -1, 3.45), line([[-1, 8], [3, 8]], selected === 0 ? 'secant' : 'axis', 0),
        line([[8, -1], [8, 10]], selected === 1 ? 'secant' : 'axis', 1), ...(selected === 0 ? [dots([[3, 8]])] : [])],
    }),
  ],
  '1/2.1': [speed(false), speed(true)],
  '1/2.2': [
    selected => limitBranch(false, 7, selected),
    selected => limitBranch(true, selected === 0 ? 3 : selected === 1 ? 4 : 7),
  ],
  '1/2.3': [
    selected => ({
      label: selected === 2 ? 'On either side of the hole, the quotient can be trapped within a height band about 2.' : 'The quotient follows the same line on both sides of the hole at (1, 2).',
      bounds: [-.5, 2.65, -.35, 3.9], axes: xy,
      marks: [
        ...(selected === 2 ? [box(.75, 1.75, 1.25, 2.25)] : []),
        graph(x => x + 1, -.4, 2.5, selected === 1 ? 'tangent' : 'curve'),
        dots([[1, 2]], 'curve', true),
      ],
    }),
    selected => ({
      label: 'Compare the oscillating product with the bounds you chose near zero.',
      bounds: [-1.12, 1.12, -1.35, 1.35], axes: xy,
      marks: [
        ...(selected === 0 ? [line([[-1, 1], [1, 1]], 'secant'), line([[-1, -1], [1, -1]], 'secant')] : []),
        ...(selected === 1 ? [graph(x => x * x, -1, 1, 'secant'), graph(x => -x * x, -1, 1, 'secant')] : []),
        graph(x => x === 0 ? 0 : x * x * Math.sin(1 / x), -1, 1),
      ],
    }),
  ],
  '1/2.4': [
    selected => ({
      label: selected === 0 ? 'This continuous example crosses zero between its endpoints.' : 'A jump can have opposite-signed endpoints yet skip zero.',
      bounds: [-1.4, 1.4, -1.4, 1.4], axes: xy,
      marks: selected === 0 ? [graph(x => x ** 3, -1, 1), dots([[-1, -1], [0, 0], [1, 1]])]
        : [line([[-1, -1], [0, -1]]), line([[0, 1], [1, 1]]), dots([[0, -1]], 'curve', true), dots([[-1, -1], [0, 1], [1, 1]], 'curve')],
    }),
  ],
  '1/2.5': [limitWindow(false), limitWindow(true)],
  '1/3.1': [secant(false), secant(true)],
  '1/3.2': [
    selected => ({
      label: 'The same x-coordinate is used in both graphs. The vertical mark depends on what you measure.',
      bounds: [-2.1, 2.1, -3.45, 4.1], axes: xy,
      marks: [graph(x => x * x, -2, 2), line([[-1, -3.2], [-1, 3.55]], 'axis'),
        ...(selected === 1 ? [graph(x => 2 * x, -1.65, 1.9, 'tangent')] : []),
        dots([[-1, selected === 0 ? 1 : selected === 2 ? 2 : selected === 1 ? -2 : 1]])],
    }),
    selected => ({
      label: 'The original curve has a flat tangent at zero. Inspect both sides of the derivative graph.',
      bounds: [-1.6, 1.6, -2.8, 3.5], axes: xy,
      marks: [graph(x => x ** 3, -1.4, 1.4), dots([[0, 0]]),
        ...(selected === 0 ? [graph(x => 3 * x * x, -1, 1, 'tangent')] : [])],
    }),
  ],
  '1/3.3': [
    (selected, h = .6) => ({
      label: 'The original square has side 2. Change the growth on both edges to see how the corner scales.',
      bounds: [-.4, 3.6, -.4, 3.6], axes: xy, square: true,
      marks: [
        box(0, 0, 2, 2, 'curve'),
        { ...box(2, 0, 2 + h, 2, selected === undefined ? 'axis' : 'area'), choice: 0 },
        { ...box(0, 2, 2, 2 + h, selected === undefined || selected === 0 ? 'axis' : 'area'), choice: 1 },
        { ...box(2, 2, 2 + h, 2 + h, selected === 2 ? 'tangent' : 'axis'), choice: 2 },
      ],
      control: { label: 'Edge growth h', minimum: .1, maximum: 1.2, step: .1, initial: .6 },
    }),
  ],
  '1/3.4': [
    selected => ({
      label: 'The marked tangent at one second slopes downward even though the position is above zero.',
      bounds: [-.35, 4.4, -.7, 4.7], axes: ['t', 's'], marks: [
        graph(t => (t - 2) ** 2, 0, 4), dots([[1, 1]]),
        ...(selected === 0 ? [line([[0, 1], [1, 1]], 'secant')] : selected === 1 ? [line([[0, 3], [1.6, -.2]], 'tangent')] : []),
      ],
    }),
  ],
  '1/3.7': [
    selected => ({
      label: 'The cubic and cube root exchange coordinates across the diagonal.',
      bounds: [-2.1, 9, -2.1, 9], axes: xy, square: true,
      marks: [
        line([[-2, -2], [9, 9]], 'axis'), graph(x => x ** 3, -1.3, 2.07), graph(Math.cbrt, -2, 9, 'tangent'),
        dots([[2, 8], [8, 2]]),
        ...(selected === 1 ? [line([[1.55, 2.6], [2.06, 8.72]], 'secant'), line([[2.6, 1.55], [8.72, 2.06]], 'secant')] : []),
      ],
    }),
  ],
  '1/3.8': [
    selected => ({
      label: 'The sample with y held constant leaves the circle. The sample following the circle stays at radius 5.',
      bounds: [-5.8, 5.8, -5.8, 5.8], axes: xy, square: true,
      marks: [circle(0, 0, 5), dots([[3, 4]]),
        ...(selected === 0 ? [arrow([3, 4], [4, 4], 'secant')] : selected === 1
          ? [graph(x => sqrt(25 - x * x), 3, 4, 'tangent'), dots([[4, 3]], 'tangent')] : [])],
    }),
    selected => ({
      label: 'The radius and tangent at (5, 0) meet at a right angle.',
      bounds: [-5.8, 6.8, -5.8, 5.8], axes: xy, square: true,
      marks: [circle(0, 0, 5), line([[0, 0], [5, 0]], 'secant'), dots([[5, 0]]),
        ...(selected === 0 ? [line([[5, -3], [5, 3]], 'tangent')] : [])],
    }),
  ],
  '1/4.1': [ladder(3), ladder(4)],
  '1/4.2': [approximation(false), approximation(true)],
  '1/4.3': [extrema(false), extrema(true)],
  '1/4.4': [
    selected => ({
      label: 'Match the slope between the endpoints to a tangent in the interior.',
      bounds: [-.35, 2.4, -.75, 4.8], axes: xy, marks: [graph(x => x ** 2, 0, 2), dots([[0, 0], [2, 4]]),
        ...(selected === 0 ? [line([[0, 0], [2, 4]], 'secant'), line([[.35, -.3], [1.65, 2.3]], 'tangent')] : []),
        ...(selected === 1 ? [line([[1.4, 1.6], [2.15, 4.6]], 'tangent')] : [])],
    }),
  ],
  '1/4.5': [
    selected => ({
      label: 'The original curve stays visible while you overlay the derivative that answers your question.',
      bounds: [-2.1, 2.1, -4.3, 4.3], axes: xy,
      marks: [graph(x => x ** 3 - 3 * x, -2, 2),
        ...(selected === 0 ? [graph(x => 3 * x * x - 3, -1.55, 1.55, 'secant'), dots([[-1, 0], [1, 0]])] :
          selected === 1 ? [graph(x => 6 * x, -.65, .65, 'tangent'), dots([[0, 0]])] : [])],
    }),
  ],
  '1/4.7': [fence(false), fence(true)],
  '1/4.9': [newton(false), newton(true)],
  '1/4.10': [
    selected => ({
      label: 'The faint curve is the original x². Watch what changes in the graph when you choose an adjustment.',
      bounds: [-2.7, 2.7, -.75, 7.2], axes: xy,
      marks: [graph(x => x * x, -2.5, 2.5, 'axis'), dots([[1, 4]], 'tangent', true),
        ...(selected === undefined ? [] : [
          graph(selected === 0 ? x => x ** 2 + 3 : selected === 1 ? x => (x - 1) ** 2 : x => 4 * x ** 2, -2.5, 2.5),
        ])],
    }),
  ],
  '1/5.1': [endpointSums(false), endpointSums(true)],
  '1/5.2': [signedArea(false), signedArea(true)],
  '1/5.3': [accumulation(false), accumulation(true)],
  '1/5.4': [
    selected => ({
      label: 'The graph crosses zero at t = 1. Compare the signed pieces of the shaded region.',
      bounds: [-.4, 3.6, -1.35, 2.6], axes: ['t', 'v'],
      marks: [region([[0, 0], [1, 0], [0, -1]], selected === 2 ? 'area' : 'secant'), region([[1, 0], [3, 0], [3, 2]]), graph(t => t - 1, 0, 3), dots([[1, 0]])],
    }),
  ],
  '1/6.1': [
    (selected, position = .5) => ({
      label: 'Move the sample position along the two boundaries to compare how each strip enters and exits.',
      bounds: [-.22, 1.25, -.2, 1.25], axes: xy, square: true,
      marks: [
        region([...sample(0, 1, x => [x, x * x]), [0, 0]]),
        graph(x => x * x, 0, 1), graph(x => x, 0, 1),
        line([[position, position * position], [position, position]], selected === 0 ? 'secant' : 'axis', 0),
        line([[position, position], [sqrt(position), position]], selected === 1 ? 'secant' : 'axis', 1),
      ],
      control: { label: 'Sample coordinate', minimum: .1, maximum: .9, step: .05, initial: .5 },
    }),
  ],
  '1/6.2': [rotation(false, false), rotation(false, true)],
  '1/6.3': [rotation(true, false), rotation(true, true)],
  '1/6.4': [segment(false), segment(true)],
  '1/6.5': [tank(false), tank(true)],
  '1/6.6': [balance(false), balance(true)],
  '1/6.8': [cooling(false), cooling(true)],
  '1/6.9': [
    (selected, t = .6) => ({
      label: selected === 0 ? 'The distance to the origin changes with t.' : selected === 1 ? 'The squared horizontal coordinate exceeds the squared vertical coordinate by 1.' : 'Move the point along the right branch.',
      bounds: [-.38, 2.65, -1.85, 1.85], axes: xy, square: true,
      marks: [line(sample(-1.25, 1.25, t => [Math.cosh(t), Math.sinh(t)])),
        line([[0, 0], [Math.cosh(t), Math.sinh(t)]], 'axis'), dots([[Math.cosh(t), Math.sinh(t)]])],
      control: { label: 'Parameter t', minimum: -1.2, maximum: 1.2, step: .1, initial: .6 },
    }),
  ],
};

function unitCircle(fresh: boolean): Draw {
  return (selected, turn = .25) => {
    const theta = turn * 2 * Math.PI + (fresh ? Math.PI / 2 : 0);
    const point: Point = [Math.cos(theta), Math.sin(theta)];
    return {
      label: `At this position, horizontal projection is ${point[0].toFixed(2)} and height is ${point[1].toFixed(2)}.`,
      bounds: [-1.7, 1.7, -1.2, 1.2], axes: xy, square: true,
      marks: [circle(0, 0, 1), arrow([0, 0], point, 'curve'),
        line([point, [0, point[1]]], selected === 0 ? 'secant' : 'axis'),
        line([point, [point[0], 0]], selected === 1 ? 'tangent' : 'axis'),
        dots([point])],
      control: { label: 'Turns from the start', minimum: 0, maximum: 1, step: .025, initial: .25 },
    };
  };
}

function limitBranch(jump: boolean, filled: number, selection?: number) {
  return {
    label: 'The open points show where the branches approach. The filled point records the value at x = 2.',
    bounds: [-.4, 3.6, -.55, 8.1] as const, axes: xy,
    marks: [
      graph(x => x + 1, 0, 2, selection === 1 ? 'secant' : 'curve'),
      graph(x => x + (jump ? 2 : 1), 2, 3.5, selection === 2 ? 'secant' : 'curve'),
      dots(jump ? [[2, 3], [2, 4]] : [[2, 3]], 'curve', true),
      dots([[2, filled]], selection === 0 ? 'secant' : 'curve'),
    ],
  };
}

function limitWindow(fresh: boolean): Draw {
  return (selected, offset = .15) => {
    const m = fresh ? -4 : 2;
    const delta = (fresh ? [.05, .1] : [.05, .1, .2])[selected ?? 1];
    const y = (x: number) => m * (x - 1);
    return {
      label: `At probe offset ${offset.toFixed(2)}, the output error is ${Math.abs(m * offset).toFixed(2)}. The shaded horizontal band is the 0.2 tolerance.`,
      bounds: [.73, 1.27, -.87, .87], axes: ['x', 'error'],
      marks: [box(.73, -.2, 1.27, .2), box(1 - delta, -.87, 1 + delta, .87, 'secant'),
        graph(y, .76, 1.24), dots([[1 + offset, y(1 + offset)]])],
      control: { label: 'Probe offset x − 1', minimum: -.2, maximum: .2, step: .025, initial: .15 },
    };
  };
}

function secant(fresh: boolean): Draw {
  return (selected, step = .1) => {
    const b = fresh ? 0 : 2;
    const f = fresh ? Math.abs : (x: number) => x * x;
    const h = selected === 2 ? 0 : selected === 0 ? -step : step;
    const slope = h ? (f(b + h) - f(b)) / h : undefined;
    const marks = [graph(f, b - .64, b + .64), dots([[b, f(b)]])];
    if (selected !== undefined && slope !== undefined) {
      marks.push(line([[b - .42, f(b) - .42 * slope], [b + .42, f(b) + .42 * slope]], 'secant'),
        dots([[b + h, f(b + h)]]));
    }
    return {
      label: selected === undefined ? 'Choose a side for the second point.' : slope === undefined ? 'The two points coincide.' : `The secant slope for this step is ${slope.toFixed(2)}.`,
      bounds: fresh ? [-.7, .7, -.25, .85] : [1.33, 2.67, 1.4, 7.1], axes: xy, marks,
      control: { label: 'Step magnitude', minimum: .025, maximum: .5, step: .025, initial: .1 },
    };
  };
}

function ladder(x: number): Draw {
  return selected => {
    const y = sqrt(25 - x * x);
    return {
      label: 'The ladder connects the floor and the wall. The arrows indicate the directions of the two ends.',
      bounds: [-.6, 5.7, -.7, 5.2], axes: xy, square: true,
      marks: [line([[0, y], [x, 0]]), dots([[0, y], [x, 0]]),
        ...(selected === undefined ? [] : [arrow([x, 0], [x + .8, 0]), arrow([0, y], [0, y - .8 * x / y], 'tangent')])],
    };
  };
}

function approximation(fresh: boolean): Draw {
  return selected => {
    const base = (fresh ? selected === 1 : selected === 0) ? 4 : 9;
    const target = fresh ? 8.9 : 4.1;
    const tangent = (x: number) => sqrt(base) + (x - base) / (2 * sqrt(base));
    return {
      label: 'The short vertical marker shows the target x-value.',
      bounds: [2.8, 10.3, 1.6, 3.5], axes: xy,
      marks: [graph(sqrt, 2.8, 10.3), line([[target, 1.63], [target, 1.77]], 'secant'),
        ...(selected === undefined ? [] : [graph(tangent, 3, 10.1, 'tangent'), dots([[base, sqrt(base)], [target, tangent(target)]])])],
    };
  };
}

function fence(fresh: boolean): Draw {
  return (selected, width = 4) => {
    const length = fresh ? 20 - 2 * width : 10 - width;
    return {
      label: `Width ${width}, length ${length}, enclosed area ${width * length}. The marked side ${fresh ? 'is backed by the wall' : 'also uses fence'}.`,
      bounds: [-1, 21, -1, 10], axes: xy, square: true,
      marks: [box(0, 0, length, width, !fresh && selected === 2 ? 'tangent' : 'area'),
        line([[0, width], [length, width]], fresh ? 'axis' : 'secant')],
      control: { label: 'Width', minimum: .5, maximum: 9.5, step: .5, initial: 4 },
    };
  };
}

function newton(fresh: boolean): Draw {
  return selected => {
    const x = fresh ? (selected === 0 ? 1 : 0) : 2;
    const f = (t: number) => t * t - 2;
    const tangent = (t: number) => f(x) + 2 * x * (t - x);
    return {
      label: selected === undefined ? 'The curve y = x² − 2 and its tangent at the current estimate.' : fresh ? 'At x = 0 the horizontal tangent never meets the x-axis.' : 'The next estimate is read where the tangent crosses the horizontal axis.',
      bounds: [-.75, 2.85, -6.9, 5.5], axes: xy,
      marks: [graph(f, -.7, 2.65), graph(tangent, -.6, 2.65, 'tangent'), dots([[x, f(x)]]),
        ...(selected === undefined ? [] : fresh && x === 0 ? [] : [dots(!fresh && selected === 1 ? [[0, -6]] : [[x - f(x) / (2 * x), 0]], 'tangent')])],
    };
  };
}

function signedArea(fresh: boolean): Draw {
  return selected => ({
    label: fresh ? 'The arrow shows traversal from 2 back to 1.' : 'Two equal triangles occupy opposite sides of the horizontal axis.',
    bounds: [-.4, 2.6, -1.35, 1.5], axes: xy,
    marks: [
      ...(!fresh ? [region([[0, 0], [1, 0], [0, -1]], selected === 1 ? 'area' : 'secant')] : []),
      region([[1, 0], [2, 0], [2, 1]]),
      graph(x => x - 1, 0, 2),
      ...(fresh ? [arrow([2, 0], [1, 0])] : []),
    ],
  });
}

function segment(fresh: boolean): Draw {
  return selected => {
    const from: Point = [0, fresh ? 2 : 0];
    const to: Point = fresh ? [3, 2] : [1, 1];
    return {
      label: 'Compare the slanted step with its horizontal and vertical components.',
      bounds: [-.5, fresh ? 3.6 : 2, -.45, 2.6], axes: xy, square: true,
      marks: [
        line([from, to], selected === 2 || fresh && selected === 0 ? 'tangent' : 'curve'),
        ...(fresh ? [] : [
          line([[0, 0], [1, 0]], selected === 0 ? 'secant' : 'axis', 0),
          line([[1, 0], [1, 1]], selected === 1 ? 'secant' : 'axis', 1),
        ]),
      ],
    };
  };
}

function tank(fresh: boolean): Draw {
  return (selected, y = 1.5) => {
    const rim = fresh ? 4 : 3;
    return {
      label: `A layer at height ${y} travels ${rim - y} units to an outlet at height ${rim}.`,
      bounds: [-.6, 4.8, -.6, 4.7], axes: xy, square: true,
      marks: [box(0, 0, 2, 3), box(0, y - .06, 2, y + .06, 'secant'), line([[1, 3], [1, rim], [3, rim]], 'curve'),
        ...(selected === undefined ? [] : [arrow([2.6, y], [2.6, rim], 'tangent')])],
      control: { label: 'Layer height', minimum: .25, maximum: 2.75, step: .25, initial: 1.5 },
    };
  };
}

function balance(fresh: boolean): Draw {
  return (selected, pivot = fresh || selected === 1 ? 3 : 2) => ({
    label: `At pivot ${pivot}, the torque magnitudes are ${(fresh ? 2 * pivot : pivot).toFixed(1)} and ${((fresh ? 6 : 3) * (4 - pivot)).toFixed(1)}.`,
    bounds: [-.6, 4.7, -.75, 1.9], axes: ['x', ''],
    marks: [line([[0, 0], [4, 0]]), box(-.17, 0, .17, fresh ? .7 : .35),
      box(3.83, 0, 4.17, fresh ? 1.65 : 1.05),
      region([[pivot, 0], [pivot - .18, -.4], [pivot + .18, -.4]], 'secant')],
    control: { label: 'Pivot position', minimum: 0, maximum: 4, step: .25, initial: fresh || selected === 1 ? 3 : 2 },
  });
}

function cooling(fresh: boolean): Draw {
  return selected => {
    const room = fresh ? 30 : 20;
    const start = fresh ? 10 : 80;
    return {
      label: 'Track the vertical gap between the curve and the ambient-temperature line.',
      bounds: [-.35, 3.7, 0, fresh ? 38 : 94], axes: ['intervals', '°'],
      marks: [line([[0, room], [3.5, room]], 'axis'), graph(t => room + (start - room) * .5 ** t, 0, 3.5),
        ...(selected === undefined ? [] : [dots(fresh ? [[1, 20]] : [[1, 50], [2, 35]])])],
    };
  };
}

function extrema(fresh: boolean): Draw {
  return selected => ({
    label: 'Compare the endpoints and the vertex. A hollow marker indicates a bound excluded from the interval.',
    bounds: [-1.5, 2.5, -.5, 4.65], axes: xy,
    marks: [graph(x => x * x, -1, 2),
      dots([[-1, 1]], selected === 0 || selected === 2 ? 'secant' : 'curve'),
      dots([[2, 4]], selected === 0 || selected === 2 ? 'secant' : 'curve', fresh),
      ...(selected === 1 || selected === 2 || fresh ? [dots([[0, 0]], 'tangent')] : [])],
  });
}

function accumulation(fresh: boolean): Draw {
  return (selected, step = .2) => {
    const width = step * (fresh ? 2 : 1);
    return {
      label: selected === undefined ? 'The shaded pieces show the old accumulation up to the endpoint 2.' :
        fresh && selected === 0 || !fresh && selected === 1
          ? `The added strip has width ${width.toFixed(2)} and starts at height 1.`
          : 'The original integral and the height of its endpoint describe different measurements.',
      bounds: [-.35, 3, -1.25, 2.05], axes: ['t', 'height'],
      marks: [region([[0, 0], [1, 0], [0, -1]], 'secant'), region([[1, 0], [2, 0], [2, 1]], 'area'),
        ...(selected === undefined ? [] : [region([[2, 0], [2 + width, 0], [2 + width, 1 + width], [2, 1]], 'tangent')]),
        graph(t => t - 1, 0, 2 + width), dots([[2, 1]])],
      control: { label: 'Input step h', minimum: .05, maximum: .4, step: .05, initial: .2 },
    };
  };
}
