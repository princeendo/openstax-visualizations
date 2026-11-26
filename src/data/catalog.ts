import type { ChapterSpec, SectionSpec, VolumeSpec } from '../visualizations/types';

function s(
  number: string,
  title: string,
  slug: string,
  overrides: Partial<Omit<SectionSpec, 'id' | 'number' | 'title' | 'slug'>> = {},
): SectionSpec {
  return {
    id: number,
    number,
    title,
    slug,
    status: overrides.status ?? 'planned',
    visualizationId: overrides.visualizationId,
    intuitionPrompt: overrides.intuitionPrompt,
    plannedInteraction: overrides.plannedInteraction,
  };
}

function ch(number: number, title: string, sections: SectionSpec[]): ChapterSpec {
  return { number, title, sections };
}

export const CALCULUS_VOLUMES: VolumeSpec[] = [
  {
    id: 'calc-1',
    slug: 'calculus-volume-1',
    shortTitle: 'Calculus Vol. 1',
    title: 'Calculus Volume 1',
    detailsUrl: 'https://openstax.org/details/books/calculus-volume-1',
    summary: 'Limits, derivatives, local linearity, optimization, and the bridge to integration.',
    chapters: [
      ch(1, 'Functions and Graphs', [
        s('1.1', 'Review of Functions', '1-1-review-of-functions'),
        s('1.2', 'Basic Classes of Functions', '1-2-basic-classes-of-functions'),
        s('1.3', 'Trigonometric Functions', '1-3-trigonometric-functions'),
        s('1.4', 'Inverse Functions', '1-4-inverse-functions'),
        s('1.5', 'Exponential and Logarithmic Functions', '1-5-exponential-and-logarithmic-functions'),
      ]),
      ch(2, 'Limits', [
        s('2.1', 'A Preview of Calculus', '2-1-a-preview-of-calculus', {
          status: 'interactive',
          visualizationId: 'secant-to-tangent',
          intuitionPrompt: 'Watch average slopes between two points collapse into an instantaneous slope.',
        }),
        s('2.2', 'The Limit of a Function', '2-2-the-limit-of-a-function', {
          status: 'stub',
          intuitionPrompt: 'Why does the value AT a point not matter for the limit NEAR that point?',
          plannedInteraction: 'Approach a removable hole and a jump discontinuity from left and right simultaneously.',
        }),
        s('2.3', 'The Limit Laws', '2-3-the-limit-laws'),
        s('2.4', 'Continuity', '2-4-continuity'),
        s('2.5', 'The Precise Definition of a Limit', '2-5-the-precise-definition-of-a-limit', {
          status: 'stub',
          intuitionPrompt: 'Turn the epsilon-delta challenge into a game: tighten the horizontal band until every output stays inside the target corridor.',
          plannedInteraction: 'Drag the epsilon band vertically and discover the tightest valid delta window.',
        }),
      ]),
      ch(3, 'Derivatives', [
        s('3.1', 'Defining the Derivative', '3-1-defining-the-derivative', {
          status: 'interactive',
          visualizationId: 'secant-to-tangent',
          intuitionPrompt: 'Zoom in until a smooth curve becomes indistinguishable from its tangent line—and see where a sharp corner refuses to flatten.',
        }),
        s('3.2', 'The Derivative as a Function', '3-2-the-derivative-as-a-function', {
          status: 'stub',
          intuitionPrompt: 'Trace the slope of a tangent slider-by-slider to watch f\'(x) draw itself below f(x).',
          plannedInteraction: 'Scrub x across peaks, valleys, and inflections while the slope trace builds f\'(x) live.',
        }),
        s('3.3', 'Differentiation Rules', '3-3-differentiation-rules'),
        s('3.4', 'Derivatives as Rates of Change', '3-4-derivatives-as-rates-of-change'),
        s('3.5', 'Derivatives of Trigonometric Functions', '3-5-derivatives-of-trigonometric-functions'),
        s('3.6', 'The Chain Rule', '3-6-the-chain-rule', {
          status: 'stub',
          intuitionPrompt: 'See coupled gears or nested number lines multiply their local stretch factors.',
          plannedInteraction: 'Nudge x, watch u = g(x) stretch by g\'(x), and watch y = f(u) amplify that stretch by f\'(u).',
        }),
        s('3.7', 'Derivatives of Inverse Functions', '3-7-derivatives-of-inverse-functions'),
        s('3.8', 'Implicit Differentiation', '3-8-implicit-differentiation'),
        s('3.9', 'Derivatives of Exponential and Logarithmic Functions', '3-9-derivatives-of-exponential-and-logarithmic-functions'),
      ]),
      ch(4, 'Applications of Derivatives', [
        s('4.1', 'Related Rates', '4-1-related-rates'),
        s('4.2', 'Linear Approximations and Differentials', '4-2-linear-approximations-and-differentials'),
        s('4.3', 'Maxima and Minima', '4-3-maxima-and-minima'),
        s('4.4', 'The Mean Value Theorem', '4-4-the-mean-value-theorem', {
          status: 'stub',
          intuitionPrompt: 'If your average trip speed was 60 mph, your speedometer had to hit 60 mph at least once.',
          plannedInteraction: 'Drag endpoints a and b and slide a parallel tangent line until it kisses the curve.',
        }),
        s('4.5', 'Derivatives and the Shape of a Graph', '4-5-derivatives-and-the-shape-of-a-graph'),
        s('4.6', 'Limits at Infinity and Asymptotes', '4-6-limits-at-infinity-and-asymptotes'),
        s('4.7', 'Applied Optimization Problems', '4-7-applied-optimization-problems'),
        s('4.8', 'L’Hôpital’s Rule', '4-8-lhopitals-rule'),
        s('4.9', 'Newton’s Method', '4-9-newtons-method'),
        s('4.10', 'Antiderivatives', '4-10-antiderivatives'),
      ]),
      ch(5, 'Integration', [
        s('5.1', 'Approximating Areas', '5-1-approximating-areas', {
          status: 'stub',
          intuitionPrompt: 'Watch chunky rectangles tighten into a smooth curtain as n increases.',
          plannedInteraction: 'Switch Left, Right, and Midpoint sums and drag n from 2 to 100.',
        }),
        s('5.2', 'The Definite Integral', '5-2-the-definite-integral'),
        s('5.3', 'The Fundamental Theorem of Calculus', '5-3-the-fundamental-theorem-of-calculus', {
          status: 'stub',
          intuitionPrompt: 'Why does the rate at which area accumulates equal the height of the boundary curve?',
          plannedInteraction: 'Drag the upper limit x and watch the thin area sliver dA = f(x) dx appear.',
        }),
        s('5.4', 'Integration Formulas and the Net Change Theorem', '5-4-integration-formulas-and-the-net-change-theorem'),
        s('5.5', 'Substitution', '5-5-substitution'),
        s('5.6', 'Integrals Involving Exponential and Logarithmic Functions', '5-6-integrals-involving-exponential-and-logarithmic-functions'),
        s('5.7', 'Integrals Resulting in Inverse Trigonometric Functions', '5-7-integrals-resulting-in-inverse-trigonometric-functions'),
      ]),
      ch(6, 'Applications of Integration', [
        s('6.1', 'Areas between Curves', '6-1-areas-between-curves'),
        s('6.2', 'Determining Volumes by Slicing', '6-2-determining-volumes-by-slicing'),
        s('6.3', 'Volumes of Revolution: Cylindrical Shells', '6-3-volumes-of-revolution-cylindrical-shells'),
        s('6.4', 'Arc Length of a Curve and Surface Area', '6-4-arc-length-of-a-curve-and-surface-area'),
        s('6.5', 'Physical Applications', '6-5-physical-applications'),
        s('6.6', 'Moments and Centers of Mass', '6-6-moments-and-centers-of-mass'),
        s('6.7', 'Integrals, Exponential Functions, and Logarithms', '6-7-integrals-exponential-functions-and-logarithms'),
        s('6.8', 'Exponential Growth and Decay', '6-8-exponential-growth-and-decay'),
        s('6.9', 'Calculus of the Hyperbolic Functions', '6-9-calculus-of-the-hyperbolic-functions'),
      ]),
    ],
  },
  {
    id: 'calc-2',
    slug: 'calculus-volume-2',
    shortTitle: 'Calculus Vol. 2',
    title: 'Calculus Volume 2',
    detailsUrl: 'https://openstax.org/details/books/calculus-volume-2',
    summary: 'Integration techniques, differential equations, infinite series, Taylor polynomials, and polar curves.',
    chapters: [
      ch(1, 'Integration', [
        s('1.1', 'Approximating Areas', '1-1-approximating-areas', {
          status: 'stub',
          intuitionPrompt: 'Watch Riemann rectangles converge toward true signed area.',
          plannedInteraction: 'Compare Left, Right, Midpoint, and Trapezoid slices live.',
        }),
        s('1.2', 'The Definite Integral', '1-2-the-definite-integral'),
        s('1.3', 'The Fundamental Theorem of Calculus', '1-3-the-fundamental-theorem-of-calculus'),
        s('1.4', 'Integration Formulas and the Net Change Theorem', '1-4-integration-formulas-and-the-net-change-theorem'),
        s('1.5', 'Substitution', '1-5-substitution'),
        s('1.6', 'Integrals Involving Exponential and Logarithmic Functions', '1-6-integrals-involving-exponential-and-logarithmic-functions'),
        s('1.7', 'Integrals Resulting in Inverse Trigonometric Functions', '1-7-integrals-resulting-in-inverse-trigonometric-functions'),
      ]),
      ch(2, 'Applications of Integration', [
        s('2.1', 'Areas between Curves', '2-1-areas-between-curves'),
        s('2.2', 'Determining Volumes by Slicing', '2-2-determining-volumes-by-slicing', {
          status: 'stub',
          intuitionPrompt: 'Spin a 2D silhouette and pull out a single disk/washer cross-section.',
          plannedInteraction: 'Scrub the slice position along the axis and inspect its cross-sectional radius.',
        }),
        s('2.3', 'Volumes of Revolution: Cylindrical Shells', '2-3-volumes-of-revolution-cylindrical-shells'),
        s('2.4', 'Arc Length of a Curve and Surface Area', '2-4-arc-length-of-a-curve-and-surface-area'),
        s('2.5', 'Physical Applications', '2-5-physical-applications'),
        s('2.6', 'Moments and Centers of Mass', '2-6-moments-and-centers-of-mass'),
        s('2.7', 'Integrals, Exponential Functions, and Logarithms', '2-7-integrals-exponential-functions-and-logarithms'),
        s('2.8', 'Exponential Growth and Decay', '2-8-exponential-growth-and-decay'),
        s('2.9', 'Calculus of the Hyperbolic Functions', '2-9-calculus-of-the-hyperbolic-functions'),
      ]),
      ch(3, 'Techniques of Integration', [
        s('3.1', 'Integration by Parts', '3-1-integration-by-parts', {
          status: 'stub',
          intuitionPrompt: 'See uv as the full rectangle split along a parametric curve into u dv + v du.',
          plannedInteraction: 'Drag a parameter t along (u(t), v(t)) and watch the two complementary areas tile the rectangle.',
        }),
        s('3.2', 'Trigonometric Integrals', '3-2-trigonometric-integrals'),
        s('3.3', 'Trigonometric Substitution', '3-3-trigonometric-substitution'),
        s('3.4', 'Partial Fractions', '3-4-partial-fractions'),
        s('3.5', 'Other Strategies for Integration', '3-5-other-strategies-for-integration'),
        s('3.6', 'Numerical Integration', '3-6-numerical-integration'),
        s('3.7', 'Improper Integrals', '3-7-improper-integrals'),
      ]),
      ch(4, 'Introduction to Differential Equations', [
        s('4.1', 'Basics of Differential Equations', '4-1-basics-of-differential-equations'),
        s('4.2', 'Direction Fields and Numerical Methods', '4-2-direction-fields-and-numerical-methods', {
          status: 'stub',
          intuitionPrompt: 'Drop a particle into a slope field and watch Euler steps hug—or drift from—the flow.',
          plannedInteraction: 'Click anywhere in the plane to seed a trajectory and adjust Euler step size h.',
        }),
        s('4.3', 'Separable Equations', '4-3-separable-equations'),
        s('4.4', 'The Logistic Equation', '4-4-the-logistic-equation'),
        s('4.5', 'First-Order Linear Equations', '4-5-first-order-linear-equations'),
      ]),
      ch(5, 'Sequences and Series', [
        s('5.1', 'Sequences', '5-1-sequences'),
        s('5.2', 'Infinite Series', '5-2-infinite-series'),
        s('5.3', 'The Divergence and Integral Tests', '5-3-the-divergence-and-integral-tests'),
        s('5.4', 'Comparison Tests', '5-4-comparison-tests'),
        s('5.5', 'Alternating Series', '5-5-alternating-series'),
        s('5.6', 'Ratio and Root Tests', '5-6-ratio-and-root-tests'),
      ]),
      ch(6, 'Power Series', [
        s('6.1', 'Power Series and Functions', '6-1-power-series-and-functions'),
        s('6.2', 'Properties of Power Series', '6-2-properties-of-power-series'),
        s('6.3', 'Taylor and Maclaurin Series', '6-3-taylor-and-maclaurin-series', {
          status: 'stub',
          intuitionPrompt: 'Add one derivative-matched term at a time and watch the polynomial hug more of the curve.',
          plannedInteraction: 'Step degree n from 0 to 11 and drag the expansion center a.',
        }),
        s('6.4', 'Working with Taylor Series', '6-4-working-with-taylor-series'),
      ]),
      ch(7, 'Parametric Equations and Polar Coordinates', [
        s('7.1', 'Parametric Equations', '7-1-parametric-equations'),
        s('7.2', 'Calculus of Parametric Curves', '7-2-calculus-of-parametric-curves'),
        s('7.3', 'Polar Coordinates', '7-3-polar-coordinates', {
          status: 'stub',
          intuitionPrompt: 'See how sweeping angle theta and radius r turns simple waves into roses and cardioids.',
          plannedInteraction: 'Scrub theta and watch the polar spoke paint the curve simultaneously alongside r(theta).',
        }),
        s('7.4', 'Area and Arc Length in Polar Coordinates', '7-4-area-and-arc-length-in-polar-coordinates'),
        s('7.5', 'Conic Sections', '7-5-conic-sections'),
      ]),
    ],
  },
  {
    id: 'calc-3',
    slug: 'calculus-volume-3',
    shortTitle: 'Calculus Vol. 3',
    title: 'Calculus Volume 3',
    detailsUrl: 'https://openstax.org/details/books/calculus-volume-3',
    summary: 'Vectors, space curves, gradients, multiple integrals, vector fields, and Stokes/Divergence theorems.',
    chapters: [
      ch(1, 'Parametric Equations and Polar Coordinates', [
        s('1.1', 'Parametric Equations', '1-1-parametric-equations'),
        s('1.2', 'Calculus of Parametric Curves', '1-2-calculus-of-parametric-curves'),
        s('1.3', 'Polar Coordinates', '1-3-polar-coordinates'),
        s('1.4', 'Area and Arc Length in Polar Coordinates', '1-4-area-and-arc-length-in-polar-coordinates'),
        s('1.5', 'Conic Sections', '1-5-conic-sections'),
      ]),
      ch(2, 'Vectors in Space', [
        s('2.1', 'Vectors in the Plane', '2-1-vectors-in-the-plane'),
        s('2.2', 'Vectors in Three Dimensions', '2-2-vectors-in-three-dimensions'),
        s('2.3', 'The Dot Product', '2-3-the-dot-product', {
          status: 'stub',
          intuitionPrompt: 'Rotate two vectors and feel projection length shrink to zero at 90 degrees.',
          plannedInteraction: 'Drag vector heads in 2D/3D and watch shadow projection and cos(theta) update.',
        }),
        s('2.4', 'The Cross Product', '2-4-the-cross-product', {
          status: 'stub',
          intuitionPrompt: 'See why |u × v| equals the parallelogram area and reverses direction when swapped.',
          plannedInteraction: 'Drag u and v in 3D space while the spanned parallelogram and normal vector scale live.',
        }),
        s('2.5', 'Equations of Lines and Planes in Space', '2-5-equations-of-lines-and-planes-in-space'),
        s('2.6', 'Quadric Surfaces', '2-6-quadric-surfaces'),
        s('2.7', 'Cylindrical and Spherical Coordinates', '2-7-cylindrical-and-spherical-coordinates'),
      ]),
      ch(3, 'Vector-Valued Functions', [
        s('3.1', 'Vector-Valued Functions and Space Curves', '3-1-vector-valued-functions-and-space-curves'),
        s('3.2', 'Calculus of Vector-Valued Functions', '3-2-calculus-of-vector-valued-functions'),
        s('3.3', 'Arc Length and Curvature', '3-3-arc-length-and-curvature'),
        s('3.4', 'Motion in Space', '3-4-motion-in-space', {
          status: 'stub',
          intuitionPrompt: 'Split acceleration into the part changing speed (tangential) and the part bending the path (normal).',
          plannedInteraction: 'Animate a particle along a helix/curve with live T, N, and a vectors.',
        }),
      ]),
      ch(4, 'Differentiation of Functions of Several Variables', [
        s('4.1', 'Functions of Several Variables', '4-1-functions-of-several-variables'),
        s('4.2', 'Limits and Continuity', '4-2-limits-and-continuity'),
        s('4.3', 'Partial Derivatives', '4-3-partial-derivatives'),
        s('4.4', 'Tangent Planes and Linear Approximations', '4-4-tangent-planes-and-linear-approximations'),
        s('4.5', 'The Chain Rule', '4-5-the-chain-rule'),
        s('4.6', 'Directional Derivatives and the Gradient', '4-6-directional-derivatives-and-the-gradient', {
          status: 'stub',
          intuitionPrompt: 'Rotate your compass heading on a 3D terrain and feel why steepest ascent is perpendicular to level contours.',
          plannedInteraction: 'Spin direction u on the contour map while slicing the 3D surface and reading D_u f = grad f · u.',
        }),
        s('4.7', 'Maxima/Minima Problems', '4-7-maxima-minima-problems'),
        s('4.8', 'Lagrange Multipliers', '4-8-lagrange-multipliers', {
          status: 'stub',
          intuitionPrompt: 'Walk along a constraint path until the level-curve contour kisses the path tangentially.',
          plannedInteraction: 'Slide along the constraint curve and watch grad f and grad g align at extrema.',
        }),
      ]),
      ch(5, 'Multiple Integration', [
        s('5.1', 'Double Integrals over Rectangular Regions', '5-1-double-integrals-over-rectangular-regions'),
        s('5.2', 'Double Integrals over General Regions', '5-2-double-integrals-over-general-regions'),
        s('5.3', 'Double Integrals in Polar Coordinates', '5-3-double-integrals-in-polar-coordinates'),
        s('5.4', 'Triple Integrals', '5-4-triple-integrals'),
        s('5.5', 'Triple Integrals in Cylindrical and Spherical Coordinates', '5-5-triple-integrals-in-cylindrical-and-spherical-coordinates'),
        s('5.6', 'Calculating Centers of Mass and Moments of Inertia', '5-6-calculating-centers-of-mass-and-moments-of-inertia'),
        s('5.7', 'Change of Variables in Multiple Integrals', '5-7-change-of-variables-in-multiple-integrals'),
      ]),
      ch(6, 'Vector Calculus', [
        s('6.1', 'Vector Fields', '6-1-vector-fields'),
        s('6.2', 'Line Integrals', '6-2-line-integrals'),
        s('6.3', 'Conservative Vector Fields', '6-3-conservative-vector-fields'),
        s('6.4', 'Green’s Theorem', '6-4-greens-theorem'),
        s('6.5', 'Divergence and Curl', '6-5-divergence-and-curl', {
          status: 'stub',
          intuitionPrompt: 'Drop a tiny paddlewheel or expanding ring into a vector field to see local spin (curl) vs. net outflow (divergence).',
          plannedInteraction: 'Move a probe ring/paddlewheel across sources, sinks, and vortices.',
        }),
        s('6.6', 'Surface Integrals', '6-6-surface-integrals'),
        s('6.7', 'Stokes’ Theorem', '6-7-stokes-theorem'),
        s('6.8', 'The Divergence Theorem', '6-8-the-divergence-theorem'),
      ]),
      ch(7, 'Second-Order Differential Equations', [
        s('7.1', 'Second-Order Linear Equations', '7-1-second-order-linear-equations'),
        s('7.2', 'Nonhomogeneous Linear Equations', '7-2-nonhomogeneous-linear-equations'),
        s('7.3', 'Applications', '7-3-applications'),
        s('7.4', 'Series Solutions of Differential Equations', '7-4-series-solutions-of-differential-equations'),
      ]),
    ],
  },
];

export function openStaxSectionUrl(volumeSlug: VolumeSpec['slug'], sectionSlug: string): string {
  return `https://openstax.org/books/${volumeSlug}/pages/${sectionSlug}`;
}

export function findVolume(volumeSlug: string): VolumeSpec | undefined {
  return CALCULUS_VOLUMES.find((v) => v.slug === volumeSlug || v.id === volumeSlug);
}

export interface SectionLookupResult {
  volume: VolumeSpec;
  chapter: ChapterSpec;
  section: SectionSpec;
  prev?: SectionSpec;
  next?: SectionSpec;
}

export function findSection(volumeSlug: string, sectionSlug: string): SectionLookupResult | undefined {
  const volume = findVolume(volumeSlug);
  if (!volume) return undefined;

  const flat: Array<{ chapter: ChapterSpec; section: SectionSpec }> = [];
  for (const chapter of volume.chapters) {
    for (const section of chapter.sections) {
      flat.push({ chapter, section });
    }
  }

  const idx = flat.findIndex((item) => item.section.slug === sectionSlug);
  if (idx === -1) return undefined;

  return {
    volume,
    chapter: flat[idx].chapter,
    section: flat[idx].section,
    prev: idx > 0 ? flat[idx - 1].section : undefined,
    next: idx < flat.length - 1 ? flat[idx + 1].section : undefined,
  };
}

export function getCatalogStats(): {
  volumes: number;
  chapters: number;
  sections: number;
  interactive: number;
  stub: number;
} {
  let chapters = 0;
  let sections = 0;
  let interactive = 0;
  let stub = 0;

  for (const vol of CALCULUS_VOLUMES) {
    chapters += vol.chapters.length;
    for (const chapter of vol.chapters) {
      sections += chapter.sections.length;
      for (const sec of chapter.sections) {
        if (sec.status === 'interactive') interactive += 1;
        if (sec.status === 'stub') stub += 1;
      }
    }
  }

  return {
    volumes: CALCULUS_VOLUMES.length,
    chapters,
    sections,
    interactive,
    stub,
  };
}
