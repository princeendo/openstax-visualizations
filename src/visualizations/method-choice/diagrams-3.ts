import { project3D } from '../shared/projection3d';
import { arrow, box, circle, dots, graph, line, region, sample, type DiagramSet, type Draw, type Mark, type Point, type Tone } from './diagram';

const xy = ['x', 'y'] as const;
const pi = Math.PI;
type Point3 = readonly [x: number, y: number, z: number];
const camera = { yaw: .92, pitch: .48, scale: 1, cx: 0, cy: 0 };
const origin: Point3 = [0, 0, 0];

function project([x, y, z]: Point3): Point {
  const point = project3D({ x, y, z }, camera);
  return [point.x, -point.y];
}

function edge(points: readonly Point3[], tone?: Tone): Mark {
  return line(points.map(project), tone);
}

function face(points: readonly Point3[], tone?: Tone): Mark {
  return region(points.map(project), tone);
}

function vector(from: Point3, to: Point3, tone?: Tone): Mark {
  return arrow(project(from), project(to), tone);
}

function ring(radius: number, z = 0): Point3[] {
  return sample(0, 2 * pi, t => [radius * Math.cos(t), radius * Math.sin(t)], 48).map(([x, y]) => [x, y, z]);
}

function footprint(fresh: boolean, integrands: boolean): Draw {
  return (selected, slice = .55) => {
    const rectangular = !fresh && !integrands;
    const horizontal = integrands && fresh ? selected !== 1 : selected === 1;
    const x = 2 * slice;
    const y = rectangular ? slice : 2 * slice;
    const left = rectangular ? 0 : y;
    const top = rectangular ? 1 : x;
    return {
      label: horizontal ? `The horizontal strip runs from x = ${left.toFixed(2)} to x = 2.` :
        `The vertical strip runs from y = 0 to y = ${top.toFixed(2)}.`,
      bounds: [-.24, 2.4, -.25, rectangular ? 1.27 : 2.25], axes: xy, square: true,
      marks: [
        rectangular ? box(0, 0, 2, 1) : region([[0, 0], [2, 0], [2, 2]]),
        line([[x, 0], [x, top]], horizontal ? 'axis' : 'secant', integrands && fresh ? 1 : 0),
        line([[left, y], [2, y]], horizontal ? 'secant' : 'axis', integrands && fresh ? 0 : 1),
        dots([[x, Math.min(y, top)]], 'tangent'),
      ],
      control: { label: 'Sample position', minimum: .1, maximum: .9, step: .05, initial: .55 },
    };
  };
}

function gridDisk(fresh: boolean): Draw {
  return (selected, theta = 25) => {
    const polar = selected === 1;
    const marks: Mark[] = [fresh ? box(1, 0, 2, 1) : circle(0, 0, 1)];
    const radians = theta * pi / 180;
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    const far = Math.min(2 / c, 1 / s);
    if (polar && fresh) {
      marks.push(arrow([0, 0], [far * c, far * s], 'secant'), dots([[far * c, far * s]]));
    } else if (polar) {
      for (const r of [.25, .5, .75]) marks.push(circle(0, 0, r, 'axis'));
      for (let t = 0; t < 2 * pi; t += pi / 4) marks.push(line([[0, 0], [Math.cos(t), Math.sin(t)]], 'axis'));
      marks.push(region([...sample(radians, radians + .3, t => [.75 * Math.cos(t), .75 * Math.sin(t)]),
        ...sample(radians + .3, radians, t => [.5 * Math.cos(t), .5 * Math.sin(t)])], 'secant'), arrow([0, 0], [c, s]));
    } else if (selected === 0) {
      if (fresh) {
        for (const step of [.25, .5, .75]) {
          marks.push(line([[1, step], [2, step]], 'axis'), line([[1 + step, 0], [1 + step, 1]], 'axis'));
        }
      } else {
        for (const x of [-.75, -.5, -.25, 0, .25, .5, .75]) {
          const y = Math.sqrt(1 - x * x);
          marks.push(line([[x, -y], [x, y]], 'axis'), line([[-y, x], [y, x]], 'axis'));
        }
      }
      marks.push(fresh ? box(1.25, .25, 1.5, .5, 'secant') : box(.25, .25, .5, .5, 'secant'));
    }
    return {
      label: fresh ? (polar ? `The ray exits through ${2 / c < 1 / s ? 'x = 2' : 'y = 1'}.` : 'The rectangle keeps its four edges as you choose a grid.') :
        'The highlighted cell shows how each grid fits into the same unit disk.',
      bounds: fresh ? [-.2, 2.35, -.23, 1.35] : [-1.4, 1.4, -1.18, 1.18], axes: xy, square: true, marks,
      control: polar ? { label: 'Ray angle in degrees', minimum: fresh ? 5 : 0, maximum: fresh ? 43 : 359, step: 1, initial: 25 } : undefined,
    };
  };
}

const floor: Point3[] = [[0, 0, 0], [2, 0, 0], [2, 1, 0], [0, 1, 0]];

function columnBox(fresh: boolean): Draw {
  return (selected, samplePosition = .5) => {
    const roof = (x: number) => fresh ? 3 - x : 3;
    const top = floor.map(([x, y]): Point3 => [x, y, roof(x)]);
    const theta = pi * (.08 + .18 * samplePosition);
    const x = 2 * samplePosition;
    const bounds = [-1.85, 1.3, -1.8, 3.09] as const;
    const marks: Mark[] = [
      face(floor), face(top, 'curve'),
      ...floor.map((point, index) => edge([point, top[index]], 'axis')),
    ];
    if (!fresh && selected === 1) {
      const r = Math.min(2 / Math.cos(theta), 1 / Math.sin(theta));
      const a = r * Math.cos(theta);
      const b = r * Math.sin(theta);
      marks.push(vector(origin, [a, b, 0]), vector([a, b, 0], [a, b, 3], 'tangent'));
    } else {
      marks.push(vector([x, .5, 0], [x, .5, roof(x)], 'secant'));
    }
    return {
      label: !fresh && selected === 1 ? 'The radial arrow stops at its first footprint edge. The height of the column still stays at 3.' :
        `The chosen column at x = ${x.toFixed(2)} has height ${roof(x).toFixed(2)}.`,
      bounds, square: true, marks,
      control: { label: 'Sample position', minimum: .05, maximum: .95, step: .05, initial: .5 },
    };
  };
}

function solid(fresh: boolean): Draw {
  return (selected, value = fresh ? 0 : .6) => {
    const control = fresh
      ? { label: 'Solid', minimum: 0, maximum: 1, step: 1, initial: 0, options: ['Cylinder', 'Box'] }
      : { label: 'Fraction of base radius', minimum: .1, maximum: .95, step: .05, initial: .6 };
    if (fresh && value === 1) {
      const boxDiagram = columnBox(false)(selected === 0 ? 0 : 1, .55);
      return { ...boxDiagram, control };
    }

    const samplePosition = fresh ? .6 : value;
    const marks: Mark[] = [face(ring(2))];
    const z = fresh ? () => 2 : (r: number) => Math.sqrt(4 - r * r);
    const r = 2 * samplePosition;
    const x = r * Math.cos(pi / 4);
    const y = r * Math.sin(pi / 4);
    const grid = fresh ? selected === 2 ? 2 : selected === 1 ? 0 : 1 : selected;
    if (fresh) {
      marks.push(face(ring(2, 2), 'curve'));
      for (let t = 0; t < 2 * pi; t += pi / 4) {
        const x = 2 * Math.cos(t);
        const y = 2 * Math.sin(t);
        marks.push(edge([[x, y, 0], [x, y, 2]], 'axis'));
      }
    } else {
      for (const z of [.5, 1, 1.5]) marks.push(edge(ring(Math.sqrt(4 - z * z), z), 'axis'));
      for (let t = 0; t < 2 * pi; t += pi / 4) {
        const profile = sample(0, pi / 2, p => [2 * Math.sin(p), 2 * Math.cos(p)], 24);
        marks.push(edge(profile.map(([r, z]) => [r * Math.cos(t), r * Math.sin(t), z]), 'axis'));
      }
    }
    if (grid === 0 || grid === 1) {
      for (const radius of [.5, 1, 1.5]) marks.push(edge(ring(radius), 'curve'));
      for (let t = 0; t < 2 * pi; t += pi / 4) marks.push(edge([origin, [2 * Math.cos(t), 2 * Math.sin(t), 0]], 'curve'));
      if (grid === 0) {
        marks.push(vector(origin, [x, y, z(r)]), dots([project([x, y, z(r)])], 'tangent'));
      } else {
        marks.push(vector(origin, [x, y, 0]), vector([x, y, 0], [x, y, z(r)], 'tangent'));
      }
    }
    if (grid === 2) {
      for (const x of [-1.5, -1, -.5, 0, .5, 1, 1.5]) {
        const k = Math.sqrt(4 - x * x);
        marks.push(edge([[x, -k, 0], [x, k, 0]], 'curve'), edge([[-k, x, 0], [k, x, 0]], 'curve'));
      }
      marks.push(vector([x, y, 0], [x, y, z(r)], 'tangent'));
    }
    return {
      label: 'The view stays fixed as the grid and the chosen probe change. The darker boundary marks the floor.',
      bounds: [-2.5, 2.5, -1.6, 3], marks,
      control,
    };
  };
}

function wire(fresh: boolean): Draw {
  return selected => {
    const end: Point = fresh ? [0, 2] : [2, 0];
    const start: Point = fresh ? [0, 1] : [1, 0];
    const forceEnd: Point = [start[0] + .5, start[1] + 2];
    const parallelEnd: Point = fresh ? [0, 3] : [1.5, 0];
    return {
      label: 'The wire and the applied force retain their lengths when the wire turns.',
      bounds: [-.75, 3, -.6, 3.6], axes: xy, square: true,
      marks: [arrow([0, 0], end, selected === 0 ? 'tangent' : 'curve'),
        arrow(start, forceEnd, 'axis'),
        ...(selected === 1 || fresh && selected === 0 ? [arrow(start, parallelEnd)] : []),
        ...(selected === 2 && !fresh ? [arrow(start, forceEnd)] : [])],
    };
  };
}

function fluxCube(fresh: boolean): Draw {
  return selected => {
    const bottom: Point3[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
    const top = bottom.map(([x, y]): Point3 => [x, y, 1]);
    const marks: Mark[] = [
      ...(fresh ? [] : [face(bottom)]),
      face([bottom[1], bottom[2], top[2], top[1]]),
      face([bottom[2], bottom[3], top[3], top[2]]),
      ...(fresh || selected === 1 || selected === 2 ? [face(top, selected === 1 && !fresh ? 'secant' : 'area')] : [edge([...top, top[0]], 'axis')]),
      ...bottom.map((point, i) => edge([point, top[i]], 'axis')),
    ];
    if (selected !== undefined) {
      marks.push(vector([1, .5, .5], [1.45, .5, .5]), vector([.5, 1, .5], [.5, 1.45, .5]));
      if (fresh || selected > 0) marks.push(vector([.5, .5, 1], [.5, .5, 1.45], 'tangent'));
    }
    return { label: fresh ? 'The bottom is open. The marked outward components cross the three coordinate-one faces.' :
      'The removed face is at z = 1. Closing the surface includes that face’s flux.',
    bounds: [-1.05, 1.05, -.99, 1.58], marks, square: true };
  };
}

export const diagrams3: DiagramSet = {
  '3/2.1': [vectors(false), vectors(true)],
  '3/2.2': [spherePoint(false), spherePoint(true)],
  '3/2.3': [projection(false), projection(true)],
  '3/2.4': [cross(false), cross(true)],
  '3/2.5': [linePlane(false), linePlane(true)],
  '3/2.6': [
    selected => ({
      label: selected === 2 ? 'At height 1, compare a circle with the two branches of a hyperbola.' :
        'Compare the two cross-section profiles in the selected vertical plane.',
      bounds: [-2.05, 2.05, -2.1, 2.1], axes: selected === 2 ? xy : [selected === 0 ? 'x' : 'y', 'z'], square: true,
      marks: selected === 2 ? [circle(0, 0, 1), line(sample(-1.55, 1.55, y => [Math.sqrt(1 + y * y), y]), 'secant'),
        line(sample(-1.55, 1.55, y => [-Math.sqrt(1 + y * y), y]), 'secant')] :
        [graph(x => x * x, -1.44, 1.44), ...(selected === 1 ? [graph(x => -x * x, -1.44, 1.44, 'secant')] : [])],
    }),
  ],
  '3/2.7': [
    (selected, height = .6) => {
      const s = 1.3 * Math.sqrt(1 - (height / 1.3) ** 2);
      const cylinder: Point3 = [1, 0, height];
      const sphere: Point3 = [s, 0, height];
      return {
        label: selected === 0 ? 'Compare the segments reaching from the axis to the two surfaces.' :
          selected === 1 ? 'Compare the segments from the origin to the marked points.' : 'Move the height to compare the two distance measurements.',
        bounds: [-2.08, 2.08, -.45, 1.65], axes: ['distance along x', 'z'], square: true,
        marks: [graph(x => Math.sqrt(1.3 ** 2 - x * x), -1.3, 1.3), line([[-1, 0], [-1, 1.33]], 'axis'), line([[1, 0], [1, 1.33]], 'axis'),
          dots([[cylinder[0], height], [-sphere[0], height]], 'tangent'),
          ...(selected === undefined ? [] : [line([[0, selected === 1 ? 0 : height], [cylinder[0], height]], 'secant'),
            line([[0, selected === 1 ? 0 : height], [-sphere[0], height]], 'secant')])],
        control: { label: 'Height z', minimum: 0, maximum: 1.25, step: .05, initial: .6 },
      };
    },
    selected => ({
      label: 'In the slice through the cone’s axis, rise and distance out are equal.',
      bounds: [-.3, 2.45, -.3, 2.45], axes: ['r', 'z'], square: true,
      marks: [line([[0, 0], [2.1, 2.1]]), dots([[1.5, 1.5]]),
        ...(selected === 0 ? [line([[0, 1.5], [0, 0], [1.5, 1.5]], 'secant')] : [])],
    }),
  ],
  '3/3.1': [helix(false), helix(true)],
  '3/3.2': [
    (selected, step = .35) => {
      const r = (t: number): Point3 => [t, t * t, t ** 3];
      const a = r(1);
      const b = r(1 + step);
      const diff = b.map((value, i) => value - a[i]);
      const divisor = selected === 1 ? step : selected === 2 ? Math.hypot(...diff) : 1;
      const tip: Point3 = [a[0] + diff[0] / divisor, a[1] + diff[1] / divisor, a[2] + diff[2] / divisor];
      return {
        label: selected === undefined ? 'Two points mark the chord on the curve.' :
          selected === 0 ? 'The plain chord shortens as the time step shrinks.' : 'The scaled arrow has the direction of the chord; its length follows the scaling you chose.',
        bounds: [-1.45, 3.35, -.68, 4.88],
        marks: [edge(sample(0, 1.65, t => [t, t ** 3]).map(([t, z]): Point3 => [t, t * t, z])),
          dots([project(a), project(b)]), edge([a, b], 'axis'),
          ...(selected === undefined ? [] : [vector(a, tip)])],
        control: { label: 'Time step h', minimum: .05, maximum: .6, step: .05, initial: .35 },
      };
    },
  ],
  '3/3.3': [
    (selected, speed = 1) => {
      const t = Math.min(speed * .8, 2.4) / 2;
      return {
        label: selected === 0 ? `The turning rate is ${(speed / 2).toFixed(2)} radians per second.` :
          selected === 1 ? 'The turning angle divided by arc length stays 1/2.' : 'The tangent rotates as the point travels around the circle.',
        bounds: [-2.45, 2.6, -2.35, 2.6], axes: xy, square: true,
        marks: [circle(0, 0, 2, 'axis'), line(sample(0, t, a => [2 * Math.cos(a), 2 * Math.sin(a)]), 'curve'),
          arrow([2, 0], [2, .6]), arrow([2 * Math.cos(t), 2 * Math.sin(t)], [2 * Math.cos(t) - .6 * Math.sin(t), 2 * Math.sin(t) + .6 * Math.cos(t)])],
        control: { label: 'Speed', minimum: .5, maximum: 3, step: .25, initial: 1 },
      };
    },
  ],
  '3/3.4': [motion(false), motion(true)],
  '3/4.1': [
    selected => ({
      label: selected === 1 ? 'A line along the x-axis finds only two points on the level curve.' : 'The marked ground points lie at height 4 on the surface.',
      bounds: [-2.5, 2.5, -1.4, 1.4], axes: xy, square: true,
      marks: [line(sample(0, 2 * pi, t => [2 * Math.cos(t), Math.sin(t)]), selected === 0 ? 'curve' : 'axis'),
        ...(selected === 1 ? [line([[-2.3, 0], [2.3, 0]], 'secant'), dots([[-2, 0], [2, 0]])] : [])],
    }),
    selected => ({
      label: 'Trace where the height is zero in the ground plane.',
      bounds: [-2, 2, -2, 2], axes: xy, square: true,
      marks: selected === 0 ? [line([[-1.8, -1.8], [1.8, 1.8]]), line([[-1.8, 1.8], [1.8, -1.8]])] : [dots([[0, 0]])],
    }),
  ],
  '3/4.2': [
    selected => ({
      label: 'All three approaches lead to the origin in the input plane. Compare the heights obtained along them.',
      bounds: [-1.45, 1.45, -1.25, 1.25], axes: xy, square: true,
      marks: [
        arrow([1.25, 0], [.1, 0], selected === 0 ? 'secant' : 'axis', 0),
        arrow([0, 1.05], [0, .1], selected === 1 ? 'secant' : 'axis', 1),
        arrow([1.12, 1.12], [.1, .1], selected === 2 ? 'tangent' : 'axis', 2),
        dots([[0, 0]], 'curve', true),
      ],
    }),
  ],
  '3/4.3': [
    selected => ({
      label: 'Touch an axis-aligned segment to choose the direction of motion from (2, 1).',
      bounds: [-.3, 3.55, -.3, 2.55], axes: xy, square: true,
      marks: [arrow([2, 1], [3, 1], selected === 0 ? 'secant' : 'axis', 0),
        arrow([2, 1], [2, 2], selected === 1 ? 'secant' : 'axis', 1),
        ...(selected === 2 ? [arrow([2, 1], [3, 2], 'tangent')] : []),
        dots([[2, 1]])],
    }),
  ],
  '3/4.4': [
    (selected, tilt = .5) => {
      const plane = (x: number, y: number) => 2 + (selected === 0 ? tilt : 2) * (x - 1) +
        (selected === 2 ? 2 : 3 * tilt) * (y - 1);
      const surface = (x: number, y: number) => x * x + y * y;
      const corners: Point[] = [[.25, .25], [1.55, .25], [1.55, 1.55], [.25, 1.55]];
      return {
        label: 'The plane passes through the marked point. Change the free tilt to see what one slope leaves undetermined.',
        bounds: [-1.5, 1.3, -1.2, 4.7],
        marks: [edge(sample(.2, 1.65, t => [t, surface(t, 1)]).map(([x, z]): Point3 => [x, 1, z])),
          edge(sample(.2, 1.65, t => [t, surface(1, t)]).map(([y, z]): Point3 => [1, y, z])),
          ...(selected === undefined ? [] : [face(corners.map(([x, y]) => [x, y, plane(x, y)]), 'secant')]),
          dots([project([1, 1, 2])])],
        control: selected === 2 ? undefined : { label: 'Free tilt', minimum: -1, maximum: 1, step: .1, initial: .5 },
      };
    },
  ],
  '3/4.5': [
    selected => ({
      label: 'Each arrow shows its contribution to the same total change: 1 through x and 2 through y.',
      bounds: [-.38, 3.65, -.75, .75], axes: ['rate', ''],
      marks: [
        ...(selected === 0 || selected === 2 ? [arrow([0, 0], [1, 0])] : []),
        ...(selected === 1 || selected === 2 ? [arrow([selected === 2 ? 1 : 0, 0], [selected === 2 ? 3 : 2, 0], 'tangent')] : []),
      ],
    }),
  ],
  '3/4.6': [
    (selected, length = 1) => {
      const r = Math.sqrt(5);
      const end: Point = selected === 1 ? [1 + length / r, 2 + 2 * length / r] :
        selected === 2 ? [1 - 2 * length / r, 2 + length / r] : [1 + length, 2];
      return {
        label: 'The contour passes through (1, 2), and the gradient points radially outward. Try changing the raw arrow length.',
        bounds: [-2.65, 3.3, -2.4, 4.1], axes: xy, square: true,
        marks: [circle(0, 0, r), dots([[1, 2]]), ...(selected === undefined ? [] : [arrow([1, 2], end)])],
        control: { label: 'Raw arrow length', minimum: .25, maximum: 2, step: .25, initial: 1 },
      };
    },
  ],
  '3/4.7': [
    selected => ({
      label: 'Compare the y-axis sections at x = 0. These have the same flat point but opposite signs away from the origin.',
      bounds: [-1.3, 1.3, -1.25, 1.25], axes: ['y', 'height'],
      marks: [graph(y => y ** 4, -1.05, 1.05), graph(y => -(y ** 4), -1.05, 1.05, 'tangent'),
        dots(selected === 1 ? [[.8, .8 ** 4], [.8, -(.8 ** 4)]] : [[0, 0]])],
    }),
  ],
  '3/4.8': [constraint(false), constraint(true)],
  '3/5.1': [footprint(false, false), footprint(true, false)],
  '3/5.2': [footprint(false, true), footprint(true, true)],
  '3/5.3': [gridDisk(false), gridDisk(true)],
  '3/5.4': [columnBox(false), columnBox(true)],
  '3/5.5': [solid(false), solid(true)],
  '3/5.6': [density(false), density(true)],
  '3/5.7': [jacobian(false), jacobian(true)],
  '3/6.1': [stream(false), stream(true)],
  '3/6.2': [wire(false), wire(true)],
  '3/6.3': [work(false), work(true)],
  '3/6.4': [green(false), green(true)],
  '3/6.5': [fieldProbes(false), fieldProbes(true)],
  '3/6.6': [surfaceFlux(false), surfaceFlux(true)],
  '3/6.7': [stokes(false), stokes(true)],
  '3/6.8': [fluxCube(false), fluxCube(true)],
  '3/7.2': [
    selected => ({
      label: 'Compare the target forcing with the differential operator’s output on your trial.',
      bounds: [-.25, 6.6, -1.35, 2.45], axes: ['t', 'output'],
      marks: [graph(Math.cos, 0, 2 * pi),
        ...(selected === undefined ? [] : [graph(selected === 0 ? () => 0 : t => 2 * Math.cos(t), 0, 2 * pi, 'tangent')])],
    }),
  ],
  '3/7.3': [oscillator(false), oscillator(true)],
};

function vectors(fresh: boolean): Draw {
  return selected => {
    const sign = fresh ? -1 : 1;
    const start: Point = [0, 0];
    const end: Point = [3, 4 * sign];
    const marks = [arrow(start, [3, 0], 'curve'), dots([end], 'axis', true)];
    if (selected === 1 && !fresh) {
      marks.push(arrow(start, [0, 4], 'curve'), line([[3, 0], [3, 4], [0, 4]], 'axis'));
    } else if (selected === 2) {
      marks.push(arrow(start, [0, 4], 'curve'), arrow([3, 0], [0, 4]));
    } else {
      marks.push(arrow([3, 0], end, 'curve'));
    }
    if (selected !== undefined && selected !== 2) marks.push(arrow(start, end, 'tangent'));
    return { label: 'The resultant connects the start to the finish. The walking distance follows both legs.',
      bounds: [-.8, 3.8, fresh ? -4.6 : -.75, fresh ? .75 : 4.6], axes: xy, square: true, marks };
  };
}

function spherePoint(fresh: boolean): Draw {
  return selected => {
    const point: Point3 = fresh ? [4, 6, 3] : [1, 2, 6];
    const center: Point3 = [1, 2, 3];
    const marks = [
      edge(ring(3).map(([x, y]): Point3 => [x + 1, y + 2, 3]), 'axis'),
      edge(ring(3).map(([x, z]): Point3 => [x + 1, 2, z + 3]), 'axis'),
      edge(ring(3).map(([y, z]): Point3 => [1, y + 2, z + 3]), 'axis'),
      dots([project(center)], 'tangent'), dots([project(point)]),
    ];
    if (selected !== undefined) {
      const from: Point3 = fresh || selected === 0 ? center : selected === 1 ? origin : [0, 2, 6];
      marks.push(vector(from, point));
    }
    return { label: 'The three reference circles mark the sphere centered at the interior dot.', bounds: [-4.8, 5.2, -2.5, 6], marks };
  };
}

function projection(fresh: boolean): Draw {
  return selected => {
    const sign = fresh ? -1 : 1;
    return {
      label: 'The highlighted component is measured relative to the displacement direction.',
      bounds: [-3.1, 4.4, -.9, 4.65], axes: xy, square: true,
      marks: [arrow([0, 0], [2 * sign, 0], 'curve'),
        arrow([0, 0], [3, 4], !fresh && selected === 0 ? 'secant' : 'axis'),
        ...(fresh && selected !== undefined || selected === 1 ? [arrow([0, 0], [3, 0], 'secant'),
          line([[3, 0], [3, 4]], 'axis')] : []),
        ...(!fresh && selected === 2 ? [arrow([0, 0], [0, 4], 'secant'), line([[0, 4], [3, 4]], 'axis')] : [])],
    };
  };
}

function cross(fresh: boolean): Draw {
  return selected => {
    const x = fresh ? 4 : 1;
    return {
      label: selected === 2 ? 'The circle with a dot marks the normal pointing out of the page.' : 'The height drops perpendicularly from the tip of the second vector to the base line.',
      bounds: [-1.2, 6.8, -.8, 3.65], axes: xy, square: true,
      marks: [region([[0, 0], [2, 0], [2 + x, 3], [x, 3]]), arrow([0, 0], [2, 0], 'curve'),
        arrow([0, 0], [x, 3], selected === 0 && !fresh ? 'secant' : 'curve'),
        ...(selected === 1 && !fresh || fresh && selected === 0 ? [line([[x, 0], [x, 3]], 'tangent')] : []),
        ...(selected === 2 ? [dots([[1, 1.4]], 'tangent', true), dots([[1, 1.4]], 'tangent')] : [])],
    };
  };
}

function linePlane(fresh: boolean): Draw {
  return selected => {
    const z = fresh || selected === 2 ? 2 : 1;
    return {
      label: fresh ? 'A descending line cuts the horizontal plane once.' : 'The plane is fixed at height 1. Compare the two anchor heights.',
      bounds: [-2.8, 2.55, -1.4, 2.95], marks: [
        face([[-1, -1, 1], [2, -1, 1], [2, 2, 1], [-1, 2, 1]]),
        edge(fresh ? [[-.55, -.55, 2.55], [1.65, 1.65, .35]] : [[-.75, -.75, z], [1.65, 1.65, z]], 'secant'),
        dots([project([0, 0, z])]),
        ...(fresh && selected === 0 ? [dots([project([1, 1, 1])], 'tangent')] : []),
      ],
    };
  };
}

function helix(fresh: boolean): Draw {
  return selected => {
    const pitch = fresh ? 2 : 1;
    const vertical = fresh ? selected !== 1 : selected === 1;
    return {
      label: vertical ? 'The projected points at the start and after one turn have the same x and different heights.' :
        'Looking down the vertical axis puts successive turns on the same circle.',
      bounds: vertical ? [-1.25, 1.25, -1.15, 4 * pi + 1.1] : [-1.5, 1.5, -1.2, 1.2],
      axes: vertical ? ['x', 'z'] : xy, square: !vertical,
      marks: vertical ? [line(sample(0, 2 * pi, t => [Math.cos(t), pitch * t])), dots([[1, 0], [1, 2 * pi * pitch]])] :
        [circle(0, 0, 1), dots([[1, 0]])],
    };
  };
}

function motion(fresh: boolean): Draw {
  return selected => ({
    label: 'At the marked point, the tangent points up and the inward normal points left.',
    bounds: [-1.35, 1.55, -1.15, 1.25], axes: xy, square: true,
    marks: [circle(0, 0, 1, 'axis'), dots([[1, 0]]),
      arrow([1, 0], [1, .75], 'curve'),
      ...(selected === 1 ? [arrow([1, 0], [.33, 0], 'tangent')] :
        fresh && selected === 0 ? [arrow([1, 0], [1, .35], 'secant')] : [])],
  });
}

function constraint(fresh: boolean): Draw {
  return (selected, angle = 45) => {
    const t = angle * pi / 180;
    const candidate: Point = [Math.cos(t), Math.sin(t)];
    const level = fresh ? candidate[0] : candidate[0] + candidate[1];
    return {
      label: `At the marked point, the objective value is ${level.toFixed(2)}. Move the point along the constraint.`,
      bounds: [-1.55, 1.55, -1.3, 1.3], axes: xy, square: true,
      marks: [circle(0, 0, 1), dots([candidate]),
        ...(selected === 1 && !fresh ? [line([[-1.55, level + 1.55], [1.55, level - 1.55]], 'secant')] :
          selected === 0 && fresh ? [dots([[-1, 0], [1, 0]], 'tangent')] : [])],
      control: { label: 'Angle in degrees', minimum: 0, maximum: 360, step: 5, initial: 45 },
    };
  };
}

function jacobian(fresh: boolean): Draw {
  return selected => {
    const shape = region([[0, 0], [1, 1], [2, 0], [1, -1]]);
    return {
      label: selected === 0 ? 'The tilted cell at left and the square cell at right represent the same set in two coordinate systems.' :
        'The original region is bounded by two families of parallel lines.',
      bounds: [-.45, 5.45, -1.3, 1.65], axes: xy, square: true,
      marks: [shape, ...(selected === 0 ? [box(3, -.9, 5, 1.1, 'secant'),
        arrow([3, -.9], fresh ? [3, 1.1] : [5, -.9]), arrow([3, -.9], fresh ? [5, -.9] : [3, 1.1], 'tangent')] : [])],
    };
  };
}

function stream(fresh: boolean): Draw {
  return (selected, time = .75) => {
    const scaled = fresh && selected === 0 ? 2 * time : time;
    const firstArrow = !fresh && selected === 0;
    const trace = firstArrow ? line([[1, 0], [1, scaled]], 'secant') :
      line(sample(0, scaled, t => [Math.cos(t), Math.sin(t)]), 'secant');
    return {
      label: firstArrow ? 'The initial direction continues in a straight line only if you never check the field again.' :
        'Updating the direction keeps the traced path on the circle.',
      bounds: [-1.45, 1.65, -1.25, 1.85], axes: xy, square: true,
      marks: [circle(0, 0, 1, 'axis'), dots([[1, 0]]), ...(selected === undefined ? [] : [trace])],
      control: { label: 'Elapsed time', minimum: 0, maximum: 1.75, step: .05, initial: .75 },
    };
  };
}

function work(fresh: boolean): Draw {
  return selected => ({
    label: fresh ? 'The marked origin is excluded from the field’s domain.' : 'Two routes connect the same marked endpoints.',
    bounds: fresh ? [-1.4, 1.4, -1.2, 1.2] : [-.65, 1.65, -.4, 2.4], axes: xy, square: true,
    marks: fresh ? [dots([[0, 0]], 'axis', true), circle(0, 0, 1),
      ...(selected === 0 ? [arrow([1, 0], [1, .45]), arrow([0, 1], [-.45, 1]), arrow([-1, 0], [-1, -.45]), arrow([0, -1], [.45, -1])] : [])] :
      [dots([[0, 0], [1, 2]]), line([[0, 0], [1, 2]], selected === 0 ? 'secant' : 'curve'),
        line([[0, 0], [1, 0], [1, 2]], 'axis')],
  });
}

function green(fresh: boolean): Draw {
  return selected => {
    const corners: Point[] = fresh ? [[0, 0], [0, 1], [1, 1], [1, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
    return {
      label: fresh ? 'The clockwise arrows reverse every edge direction.' : 'The unit square stays fixed as you compare the boundary with the interior.',
      bounds: [-.34, 1.44, -.35, 1.34], axes: xy, square: true,
      marks: [box(0, 0, 1, 1, selected === 1 && !fresh ? 'tangent' : 'area'), ...corners.map((point, index) =>
        arrow(point, corners[(index + 1) % 4], selected === 0 ? 'secant' : 'axis'))],
    };
  };
}

function surfaceFlux(fresh: boolean): Draw {
  return selected => {
    const at: Point3 = [.5, .5, 0];
    return {
      label: fresh ? 'Turning the normal over leaves the square’s area fixed.' : 'Compare the slanted field arrow with its vertical projection.',
      bounds: [-1.58, 1.1, fresh ? -.95 : -.85, 1.5], marks: [
        face([origin, [1, 0, 0], [1, 1, 0], [0, 1, 0]]),
        vector(at, [.5, .5, fresh ? -.8 : .95], 'tangent'),
        ...(fresh ? [] : [vector(at, [1.85, .5, .9], selected === 0 ? 'secant' : 'axis'),
          ...(selected === 1 ? [edge([[1.85, .5, .9], [.5, .5, .9]], 'secant'), dots([project([.5, .5, .9])])] : [])]),
      ],
    };
  };
}

function stokes(fresh: boolean): Draw {
  return selected => {
    const marks = [face(ring(1))];
    if (!fresh && selected === 1) {
      for (const z of [.25, .5, .75]) marks.push(edge(ring(Math.sqrt(1 - z * z), z), 'axis'));
      marks.push(vector([.6, 0, .8], [.87, 0, 1.16], 'tangent'));
    } else {
      marks.push(vector(origin, [0, 0, fresh && selected === 0 ? -.7 : .7], 'tangent'));
    }
    const direction = fresh ? -1 : 1;
    for (const angle of [pi / 4, 5 * pi / 4]) {
      marks.push(vector([Math.cos(angle), Math.sin(angle), 0],
        [Math.cos(angle + direction * .35), Math.sin(angle + direction * .35), 0], 'secant'));
    }
    return { label: 'The same unit circle bounds either disk or hemisphere. Its arrows indicate the viewing orientation from above.',
      bounds: [-1.4, 1.4, -1.15, 1.55], square: true, marks };
  };
}

function oscillator(fresh: boolean): Draw {
  return (selected, duration = 2) => {
    const damped = (mass: number, c: number) => {
      const a = c / (2 * mass);
      const discriminant = a * a - 4 / mass;
      const w = Math.sqrt(Math.abs(discriminant));
      return (t: number) => Math.exp(-a * t) * (discriminant < 0 ? Math.cos(w * t) + a / w * Math.sin(w * t) :
        discriminant === 0 ? 1 + a * t : Math.cosh(w * t) + a / w * Math.sinh(w * t));
    };
    const marks = fresh ? [graph(damped(2, 4), 0, duration)] : [
      graph(damped(1, 3), 0, duration), graph(damped(1, 4), 0, duration, 'secant'),
      graph(damped(1, 5), 0, duration, 'tangent'),
    ];
    return {
      label: fresh ? 'The new trace uses twice the original mass.' :
        selected === 0 ? 'The c = 3 trace decays fastest but eventually crosses zero. c = 4 and c = 5 stay above the axis for this start.' :
          'All three traces start at displacement 1 and zero velocity. Extend time to look for a crossing.',
      bounds: [-.3, 7.35, -.28, 1.18], axes: ['t', 'displacement'], marks,
      control: { label: 'Trace duration', minimum: 1, maximum: 7, step: .25, initial: 2 },
    };
  };
}

function density(fresh: boolean): Draw {
  return (selected, position = .65) => {
    const corners: Point3[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
    const roof = corners.map(([x, y]): Point3 => [x, y, 1]);
    const slice: Point3[] = fresh ? [[position, 0, 0], [position, 1, 0], [position, 1, 1], [position, 0, 1]]
      : corners.map(([x, y]) => [x, y, position]);
    return {
      label: selected === undefined ? 'Move the equal-area slice through the cube.' :
        fresh || selected === 1 ? `At this position the slice density is ${(2 * position).toFixed(2)}.` : 'Under uniform density, slice mass stays fixed as the slice moves.',
      bounds: [-.97, .98, -.92, 1.36], marks: [
        face(corners), face(roof, 'curve'), ...corners.map((p, i) => edge([p, roof[i]], 'axis')), face(slice, 'secant'),
      ],
      control: { label: fresh ? 'Slice x' : 'Slice z', minimum: .05, maximum: .95, step: .05, initial: .65 },
    };
  };
}

function fieldProbes(fresh: boolean): Draw {
  return (selected, field = 0) => {
    const marks: Mark[] = [circle(0, 0, .6, 'axis')];
    for (const x of [-1.2, -.6, 0, .6, 1.2]) {
      for (const y of [-1.2, -.6, 0, .6, 1.2]) {
        if (x === 0 && y === 0) continue;
        const dx = !fresh && field ? -y : x;
        const dy = fresh ? -y : field ? x : y;
        marks.push(arrow([x, y], [x + .22 * dx, y + .22 * dy], 'curve'));
      }
    }
    if (selected === 0 || fresh && selected !== undefined) {
      for (const [x, y] of [[.6, 0], [0, .6], [-.6, 0], [0, -.6]]) {
        const scale = fresh && y !== 0 ? .7 : 1.3;
        if (fresh || !field) marks.push(arrow([x, y], [scale * x, scale * y]));
      }
    }
    if (selected === 1 && !fresh && field) {
      marks.push(arrow([.6, 0], [.6, .32], 'tangent'), arrow([0, .6], [-.32, .6], 'tangent'));
    }
    return {
      label: fresh ? 'Compare incoming arrows near the vertical axis with outgoing arrows near the horizontal axis.' :
        field ? 'The rotating field follows the ring. Its arrows have no radial component.' : 'The expanding field sends arrows straight out across the ring.',
      bounds: [-1.65, 1.65, -1.65, 1.65], axes: xy, square: true, marks,
      control: fresh ? undefined : { label: 'Field (0 expanding, 1 rotating)', minimum: 0, maximum: 1, step: 1, initial: 0 },
    };
  };
}
