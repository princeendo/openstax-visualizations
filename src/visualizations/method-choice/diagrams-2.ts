import { arrow, box, circle, dots, graph, line, region, sample, type DiagramSet, type Draw, type Mark, type Point } from './diagram';

const xy = ['x', 'y'] as const;
const pi = Math.PI;

function seriesPoints(term: (n: number) => number, end: number): Point[] {
  return Array.from({ length: end }, (_, i) => [i + 1, term(i + 1)]);
}

function seriesControl(label: string, initial = 8, maximum = 24) {
  return { label, minimum: 2, maximum, step: 1, initial };
}

function sums(fresh: boolean): Draw {
  return (selected, end = 8) => {
    let sum = 0;
    const term = (n: number) => fresh ? 2 ** -n : 1 / n;
    const partials = seriesPoints(n => sum += term(n), end);
    const terms = seriesPoints(term, end);
    const marks = [dots(selected === undefined || !fresh && selected === 0 ? terms : partials)];
    if (!fresh && selected === 2) {
      for (let start = 1; start * 2 <= end; start *= 2) {
        marks.unshift(box(start, partials[start - 1][1], 2 * start, partials[start - 1][1] + .5));
      }
    }
    return {
      label: !fresh && selected === 2 ? 'Each shaded half-unit fits below the rise of one complete block.' :
        selected === undefined || !fresh && selected === 0 ? 'These are individual term heights.' : `The last partial sum shown is ${sum.toFixed(3)}.`,
      bounds: [0, 25, -.4, fresh ? 1.28 : 4.15], axes: ['n', 'value'],
      marks, control: seriesControl('Last term index'),
    };
  };
}

function comparison(fresh: boolean): Draw {
  return (selected, end = 8) => {
    const switched = !fresh && selected === 2;
    const target = fresh ? (n: number) => 1 / (2 * n + 1) : switched
      ? (n: number) => 1 / (n ** 2 - .5 * n)
      : (n: number) => 1 / (n ** 2 + 2);
    const benchmark = fresh ? (n: number) => 1 / (selected === 1 ? 3 * n : n)
      : selected === 1 ? (n: number) => 1 / n : (n: number) => 1 / n ** 2;
    return {
      label: selected === undefined ? 'Choose a benchmark to overlay at the same term indices.' :
        'Compare the two term heights at each index. The target is shown with filled marks and the benchmark with open marks.',
      bounds: [0, 15, -.19, switched ? 2.24 : 1.28], axes: ['n', 'term'],
      marks: [dots(seriesPoints(target, end), 'curve'),
        ...(selected === undefined ? [] : [dots(seriesPoints(benchmark, end), 'secant', true)])],
      control: seriesControl('Last term index', 8, 14),
    };
  };
}

function alternating(fresh: boolean): Draw {
  return (selected, end = 8) => {
    let s1 = 0;
    let s2 = 0;
    return {
      label: fresh ? 'The magnitudes grow toward 1 even as the signed terms jump from side to side.' :
        selected === 1 ? 'Removing the signs gives two sequences of increasing partial sums.' :
          'Filled and open marks show the partial sums for powers one and two.',
      bounds: [0, 25, fresh ? -1.23 : -.4, fresh ? 1.23 : selected === 1 ? 4.1 : 1.25], axes: ['n', fresh ? 'term' : 'sum'],
      marks: fresh
        ? [dots(seriesPoints(n => selected === 0 ? n / (n + 1) : (-1) ** n * n / (n + 1), end))]
        : [dots(seriesPoints(n => s1 += (selected === 1 ? 1 : (-1) ** (n - 1)) / n, end)),
          dots(seriesPoints(n => s2 += (selected === 1 ? 1 : (-1) ** (n - 1)) / n ** 2, end), 'tangent', true)],
      control: seriesControl('Last term index'),
    };
  };
}

function endpoint(fresh: boolean): Draw {
  return selected => {
    const marks = [line([[-1.45, 0], [1.45, 0]], 'axis'), line([[-1, 0], [1, 0]], 'curve')];
    if (fresh ? selected !== undefined : selected === 1) {
      marks.push(dots([[-1, 0]], 'secant', !(fresh && selected === 0)));
    }
    if (fresh ? selected !== undefined : selected === 0) {
      marks.push(dots([[1, 0]], 'tangent', fresh));
    }
    if (!fresh) {
      marks.push(line([[-1, -.25], [-1, .25]], 'axis', 1), line([[1, -.25], [1, .25]], 'axis', 0));
    }
    return { label: 'The radius test covers the interior. Try both boundary points on the line.', bounds: [-1.6, 1.6, -.55, .55], axes: ['x', ''], marks };
  };
}

export const diagrams2: DiagramSet = {
  '2/3.1': [
    selected => {
      const u = selected === 1 ? Math.exp : (x: number) => x;
      const v = selected === 1 ? (x: number) => x * x / 2 : Math.exp;
      const path = sample(0, 1, x => [u(x), v(x)]);
      return {
        label: 'The outline is the u–v path on the sample interval from x = 0 to x = 1. The shaded area measures v du.',
        bounds: [-.25, 3.1, -.4, 3.13], axes: ['u', 'v'],
        marks: [
          ...(selected === undefined ? [] : [region([[u(0), 0], ...path, [u(1), 0]])]),
          line(path), dots([path[0], path[path.length - 1]]),
        ],
      };
    },
  ],
  '2/3.3': [trigTriangle(false), trigTriangle(true)],
  '2/3.4': [
    (selected, a = .5) => ({
      label: selected === 0
        ? `When B = −A, the x terms cancel. A = ${a} gives numerator ${a} after recombination.`
        : 'The horizontal reference shows the target numerator 1.',
      bounds: [-1.45, 1.45, -.8, 3.2], axes: ['x', 'numerator'],
      marks: [line([[-1.4, 1], [1.4, 1]], 'axis'),
        ...(selected !== 0 ? [] : [graph(x => a * (x + 1), -1.4, 1.4), graph(x => -a * x, -1.4, 1.4, 'secant'),
          graph(() => a, -1.4, 1.4, 'tangent')])],
      control: selected === 0 ? { label: 'Residue A', minimum: 0, maximum: 2, step: .25, initial: .5 } : undefined,
    }),
  ],
  '2/3.6': [numerical(false), numerical(true)],
  '2/3.7': [improper(false), improper(true)],
  '2/4.1': [
    selected => ({
      label: 'The two branches share their excluded endpoints, but only one reaches the specified starting point.',
      bounds: [-2.6, 2.6, -2.35, 2.35], axes: xy, square: true,
      marks: [graph(x => Math.sqrt(4 - x * x), -2, 2, selected === 1 ? 'axis' : 'curve'),
        graph(x => -Math.sqrt(4 - x * x), -2, 2, selected === 0 ? 'axis' : 'curve'),
        dots([[0, 2]]), dots([[-2, 0], [2, 0]], 'curve', true)],
    }),
  ],
  '2/4.2': [euler(false), euler(true)],
  '2/4.4': [
    selected => ({
      label: 'The two markers are at half and one-and-a-half times carrying capacity. Read the sign of the rate at each.',
      bounds: [-.2, 1.95, -1.3, .5], axes: ['P/K', 'scaled rate'],
      marks: [graph(p => p * (1 - p), 0, 1.85), dots([[.5, .25], [1.5, -.75]]),
        ...(selected === 0 ? [arrow([.5, 0], [.86, 0]), arrow([1.5, 0], [1.14, 0], 'tangent')] : [])],
    }),
  ],
  '2/5.1': [sequence(false), sequence(true)],
  '2/5.2': [sums(false), sums(true)],
  '2/5.4': [comparison(false), comparison(true)],
  '2/5.5': [alternating(false), alternating(true)],
  '2/5.6': [
    (selected, n = 8) => {
      const factorialRatio = 3 / (n + 1);
      const powerRoot = n / (2 * n + 1);
      let nthFactorialRoot = 0;
      for (let i = 1; i <= n; i++) nthFactorialRoot += Math.log(i) / n;
      const factorialRoot = 3 * Math.exp(-nthFactorialRoot);
      const powerRatio = ((n + 1) / (2 * n + 3)) ** (n + 1) / powerRoot ** n;
      return {
        label: selected === undefined ? 'Choose an operation to compare both series at the same index.'
          : `At n = ${n}, your operation gives ${(selected === 0 ? factorialRatio : factorialRoot).toFixed(3)} on the factorial and ${(selected === 0 ? powerRatio : powerRoot).toFixed(3)} on the nth-power series.`,
        bounds: [-.2, 2.2, -.38, 2.22], axes: ['', 'test value'],
        marks: [line([[0, 1], [2, 1]], 'axis'),
          ...(selected === undefined ? [] : [
            box(.3, 0, .8, selected === 0 ? factorialRatio : factorialRoot, 'secant'),
            box(1.2, 0, 1.7, selected === 0 ? powerRatio : powerRoot),
          ])],
        control: seriesControl('Term index', 8, 28),
      };
    },
  ],
  '2/6.1': [endpoint(false), endpoint(true)],
  '2/6.3': [
    selected => ({
      label: 'The approximating curve can share the value and slope near the center while differing in curvature.',
      bounds: [-.75, 2.5, -.7, 11.9], axes: xy, marks: [
        graph(Math.exp, -.72, 2.45), dots([[1, Math.E]]),
        ...(selected === undefined ? [] : [
          graph(x => Math.E * (1 + x - 1 + (selected === 0 ? 0 : selected === 1 ? .5 : 1) * (x - 1) ** 2), -.7, 2.4, 'secant'),
        ]),
      ],
    }),
  ],
  '2/6.4': [remainder(false), remainder(true)],
  '2/7.1': [parametric(false), parametric(true)],
  '2/7.2': [
    selected => ({
      label: 'Velocity points along the curve. Its vertical and horizontal components give the rise and run of the tangent.',
      bounds: [-.45, 2.4, -.4, 2.65], axes: xy, square: true,
      marks: [line(sample(0, 1.36, t => [t * t, t ** 3])), dots([[1, 1]]),
        ...(selected === 0 ? [arrow([1, 1], [1, 2.2])] :
          selected === 1 ? [arrow([1, 1], [1.8, 2.2])] :
            selected === 2 ? [line([[.5, .25], [1.87, 2.305]], 'tangent'), arrow([1, 1], [1.8, 1]), arrow([1.8, 1], [1.8, 2.2])] : [])],
    }),
  ],
  '2/7.3': [polarPoint(false), polarPoint(true)],
  '2/7.4': [polarSweep(false), polarSweep(true)],
  '2/7.5': [conic(false), conic(true)],
};

function trigTriangle(fresh: boolean): Draw {
  return (selected, angle = 35) => {
    const theta = angle * pi / 180;
    const x = 3;
    const y = selected === 1 ? 3 * Math.tan(theta) : 3 * Math.sin(theta);
    const horizontal = selected === 1 ? x : 3 * Math.cos(theta);
    return {
      label: selected === undefined ? 'An angle and two legs define the substitution triangle.' :
        fresh && selected === 1 ? 'A fixed adjacent leg of 3 and opposite leg x give hypotenuse √(9 + x²).' :
          !fresh && selected === 0 ? 'A fixed hypotenuse of 3 and opposite leg x give adjacent leg √(9 − x²).' :
            'This triangle represents the chosen substitution. Compare which line is the radical in the given expression.',
      bounds: [-.5, 4.7, -.5, 5.4], axes: xy, square: true,
      marks: [
        region([[0, 0], [horizontal, 0], [horizontal, y]], 'area'),
        line([[horizontal, 0], [horizontal, y]], 'secant'),
        fresh && selected === 1 ? line([[0, 0], [horizontal, y]], 'tangent') : line([[0, 0], [horizontal, 0]], 'tangent'),
      ],
      control: { label: 'Angle in degrees', minimum: 10, maximum: 55, step: 5, initial: 35 },
    };
  };
}

function numerical(fresh: boolean): Draw {
  return selected => {
    const f = fresh ? (x: number) => x ** 3 : (x: number) => x ** 2;
    const fit = fresh ? (x: number) => 3 * x ** 2 - 2 * x : f;
    const marks: Mark[] = [graph(f, 0, 2), dots([[0, 0], [1, 1], [2, f(2)]])];
    if (selected !== undefined) {
      if (fresh) {
        marks.unshift(...[[0, 1], [1, 2]].map(([a, b], i) =>
          region([...sample(a, b, x => [x, f(x)]), ...sample(b, a, x => [x, fit(x)])], i ? 'secant' : 'area')));
        marks.push(graph(fit, 0, 2, 'tangent'));
      } else if (selected === 0) {
        marks.unshift(box(0, 0, 1, .25), box(1, 0, 2, 2.25));
      } else if (selected === 1) {
        marks.unshift(region([[0, 0], [1, 1], [2, 4], [2, 0]]));
        marks.push(line([[0, 0], [1, 1], [2, 4]], 'secant'));
      } else {
        marks.unshift(region([[0, 0], [2, 0], ...sample(2, 0, x => [x, f(x)])]));
        marks.push(graph(fit, 0, 2, 'tangent'));
      }
    }
    return {
      label: fresh ? 'Compare the cubic with the parabola through the three marked sample points.' : 'Each fit uses the same integration interval.',
      bounds: [-.22, 2.27, -.6, fresh ? 9 : 4.9], axes: xy, marks,
    };
  };
}

function improper(fresh: boolean): Draw {
  return (selected, cutoff = .25) => {
    const f = fresh ? (x: number) => 1 / Math.sqrt(x) : (x: number) => 1 / x;
    const leftCutoff = selected === 1 ? .5 : cutoff;
    const area = (a: number, b: number, tone: 'area' | 'secant') =>
      region([[a, 0], ...sample(a, b, x => [x, f(x)]), [b, 0]], tone);
    return {
      label: fresh ? `The truncated area is ${(2 - 2 * Math.sqrt(cutoff)).toFixed(3)}.` :
        `The left cutoff is ${leftCutoff} from zero; the right cutoff is ${cutoff} from zero.`,
      bounds: fresh ? [-.12, 1.14, -.38, 5] : [-1.12, 1.12, -5.4, 5.4], axes: xy,
      marks: [...(fresh ? [] : [area(-1, -leftCutoff, 'secant'), graph(f, -1, -.04)]),
        area(cutoff, 1, 'area'), graph(f, .04, 1)],
      control: { label: 'Right cutoff distance from zero', minimum: .05, maximum: .8, step: .05, initial: .25 },
    };
  };
}

function euler(fresh: boolean): Draw {
  return selected => {
    const marks = [dots([[0, 1]])];
    for (let x = -.25; x <= .76; x += .25) {
      for (let y = .75; y <= 1.76; y += .25) {
        marks.unshift(line([[x - .04, y - .04 * (x + y)], [x + .04, y + .04 * (x + y)]], 'axis'));
      }
    }
    if (selected !== undefined) {
      const midY = selected === 0 ? 1.625 : 1.5;
      marks.push(...(fresh ? [line([[0, 1], [.25, 1.25], [.5, midY]], 'secant'), dots([[.25, 1.25], [.5, midY]])] :
        [arrow([0, 1], [.5, selected === 0 ? 1.5 : selected === 1 ? 2.5 : 1])]));
    }
    return {
      label: fresh ? 'Compare where each segment starts and which direction tick supplies its slope.' :
        selected === 1 ? 'Using the ending tick would require solving for the unknown endpoint first.' : 'Direction ticks belong to specific locations.',
      bounds: [-.37, .91, .56, !fresh && selected === 1 ? 2.7 : 2.05], axes: xy, marks,
    };
  };
}

function sequence(fresh: boolean): Draw {
  return (selected, end = 26) => {
    const start = (fresh ? [1, 20, 21] : [11, 10, 12])[selected ?? 0];
    const values = seriesPoints(n => fresh ? (1 + (-1) ** n) / n : (-1) ** n / n, end);
    return {
      label: selected === undefined ? 'The shaded band excludes its boundaries.' : `The vertical marker is at n = ${start}. Check the terms on and beyond it.`,
      bounds: [-1, 32, -.48, fresh ? 1.19 : .55], axes: ['n', 'term'],
      marks: [box(0, -.1, 32, .1), dots(values.filter(([n]) => selected === undefined || n < start), 'curve'),
        ...(selected === undefined ? [] : [line([[start, -.44], [start, fresh ? 1.1 : .5]], 'axis'),
          dots(values.filter(([n]) => n >= start))])],
      control: { label: 'Last displayed term', minimum: 10, maximum: 30, step: 1, initial: 26 },
    };
  };
}

function remainder(fresh: boolean): Draw {
  return selected => {
    const error = (x: number) => Math.exp(x) - (1 + x + x * x / 2 + (fresh && selected === 0 ? x ** 3 / 6 : 0));
    return {
      label: 'The error curve is shown against the horizontal tolerance line. A remainder bound certifies the whole interval.',
      bounds: [-.06, .55, -.005, .049], axes: ['x', 'error'],
      marks: [line([[0, fresh ? .005 : .04], [.5, fresh ? .005 : .04]], 'secant'),
        graph(error, 0, .5), ...(selected === 0 && !fresh ? [dots([.1, .2, .3, .4].map(x => [x, error(x)]))] : [])],
    };
  };
}

function parametric(fresh: boolean): Draw {
  return (selected, t = 0) => {
    const sign = fresh ? -1 : 1;
    const point: Point = [t * t, sign * t];
    const marks = [line(sample(-2, 2, v => [v * v, sign * v])), dots([point], 'tangent')];
    if (!fresh && (selected === 0 || selected === 1)) {
      marks.push(line([[1, -2], [1, 2]], 'axis'), dots(selected === 0 ? [[1, -1], [1, 1]] : [[1, 1]]));
    }
    if (selected === 0) {
      marks.push(arrow([2.25, -1.5 * sign], [1, -sign]), arrow([1, sign], [2.25, 1.5 * sign]));
    }
    return {
      label: `At t = ${t}, the point is (${point[0].toFixed(2)}, ${point[1].toFixed(2)}).`,
      bounds: [-.48, 4.55, -2.25, 2.25], axes: xy, square: true, marks,
      control: { label: 'Time t', minimum: -2, maximum: 2, step: .1, initial: 0 },
    };
  };
}

function polarPoint(fresh: boolean): Draw {
  return selected => {
    const angle = fresh ? -pi / 2 : pi / 3;
    const radius = fresh ? 2 : -2;
    const t = fresh ? (selected === 1 ? pi / 2 : angle) : selected === 0 ? angle + pi : selected === 1 ? -angle : angle;
    const target: Point = [radius * Math.cos(angle), radius * Math.sin(angle)];
    const candidate: Point = [2 * Math.cos(t), 2 * Math.sin(t)];
    return {
      label: 'The faint ring sets distance 2. Compare your chosen spoke with the required point.',
      bounds: [-2.65, 2.65, -2.42, 2.42], axes: xy, square: true,
      marks: [circle(0, 0, 2, 'axis'), ...(selected === undefined ? [] : [arrow([0, 0], candidate), dots([target], 'tangent', true)])],
    };
  };
}

function polarSweep(fresh: boolean): Draw {
  return (selected, progress = .75) => {
    const [start, end] = fresh ? [0, pi / 2] : selected === 1 ? [0, 2 * pi] : [-pi / 2, pi / 2];
    const radius = (t: number) => fresh ? selected === undefined ? 2 : 4 : 2 * Math.cos(t);
    const point = (t: number): Point => [radius(t) * Math.cos(t), radius(t) * Math.sin(t)];
    const reached = start + (end - start) * progress;
    return {
      label: fresh ? 'The radius and angle determine both the curved edge and sector area.' :
        selected === 1 ? 'A full turn of the angle traces this same circle twice.' : 'The endpoint traces the circle while the spoke sweeps its area.',
      bounds: fresh ? [-.45, 4.55, -.45, 4.55] : [-.45, 2.5, -1.18, 1.18], axes: xy, square: true,
      marks: [region([[0, 0], ...sample(start, reached, point)]), line(sample(start, end, point), 'axis'),
        line(sample(start, reached, point)), arrow([0, 0], point(reached), 'secant'), dots([point(reached)])],
      control: { label: 'Fraction of selected sweep', minimum: 0, maximum: 1, step: .025, initial: .75 },
    };
  };
}

function conic(fresh: boolean): Draw {
  return (selected, t = .6) => {
    const eccentricities = fresh && selected === 0 ? [.5, 2] : [1];
    const marks: Mark[] = [line([[-1, -2.2], [-1, 2.2]], 'axis'), dots([[0, 0]], 'tangent')];
    for (const e of eccentricities) {
      const point = (angle: number): Point => {
        const radius = e / (1 - e * Math.cos(angle));
        return Math.abs(radius) > 7 || !Number.isFinite(radius) ? [NaN, NaN] : [radius * Math.cos(angle), radius * Math.sin(angle)];
      };
      const edge = e === 2 ? Math.acos(1 / e) : 0;
      marks.push(line(sample(edge + .02, 2 * pi - edge - .02, point, 128), e === .5 ? 'tangent' : 'curve'));
      if (e === 2) marks.push(line(sample(-edge + .02, edge - .02, point, 128)));
      if (!fresh) {
        const candidate = point(pi + t);
        marks.push(dots([candidate]), line([candidate, [0, 0]], 'tangent'),
          line([candidate, [-1, selected === 1 ? 1.75 : candidate[1]]], 'secant'));
      }
    }
    return {
      label: 'The marked focus is at the origin and the vertical directrix is x = −1.',
      bounds: [-4, 2.6, -2.3, 2.3], axes: xy, square: true, marks,
      control: fresh ? undefined : { label: 'Point parameter', minimum: -1.8, maximum: 1.8, step: .1, initial: .6 },
    };
  };
}
