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
    visualizationIds: overrides.visualizationIds,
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
        s('1.1', 'Review of Functions', '1-1-review-of-functions', {
          status: 'interactive',
          visualizationIds: ['function-domain-range', 'function-transformations'],
          intuitionPrompt: 'Explore domain shadows, the vertical line test, and how shifts/stretches transform a parent graph.',
        }),
        s('1.2', 'Basic Classes of Functions', '1-2-basic-classes-of-functions', {
          status: 'interactive',
          visualizationIds: ['function-families'],
          intuitionPrompt: 'Sculpt cubic polynomials by dragging their roots and race function families as x grows.',
        }),
        s('1.3', 'Trigonometric Functions', '1-3-trigonometric-functions', {
          status: 'interactive',
          visualizationIds: ['unit-circle-trig'],
          intuitionPrompt: 'Unroll circular height and width directly into sine and cosine waves.',
        }),
        s('1.4', 'Inverse Functions', '1-4-inverse-functions', {
          status: 'interactive',
          visualizationIds: ['inverse-reflection'],
          intuitionPrompt: 'Reflect points across y = x and see why non-one-to-one curves need domain restrictions.',
        }),
        s('1.5', 'Exponential and Logarithmic Functions', '1-5-exponential-and-logarithmic-functions', {
          status: 'interactive',
          visualizationIds: ['exp-log-duality'],
          intuitionPrompt: 'Pivot base b to see bˣ and log_b(x) mirror across y = x and hit unit slope at b = e.',
        }),
      ]),
      ch(2, 'Limits', [
        s('2.1', 'A Preview of Calculus', '2-1-a-preview-of-calculus', {
          status: 'interactive',
          visualizationIds: ['secant-to-tangent', 'riemann-sums'],
          intuitionPrompt: 'Explore the twin engines of calculus: secant slopes collapsing to tangents and rectangles converging to area.',
        }),
        s('2.2', 'The Limit of a Function', '2-2-the-limit-of-a-function', {
          status: 'interactive',
          visualizationIds: ['limit-explorer'],
          intuitionPrompt: 'Approach x = a from both sides and move f(a) independently to see why the limit ignores the dot.',
        }),
        s('2.3', 'The Limit Laws', '2-3-the-limit-laws', {
          status: 'interactive',
          visualizationIds: ['squeeze-theorem'],
          intuitionPrompt: 'Pinch an oscillating curve between two smooth envelopes to trap its limit.',
        }),
        s('2.4', 'Continuity', '2-4-continuity', {
          status: 'interactive',
          visualizationIds: ['continuity-ivt'],
          intuitionPrompt: 'See why a continuous curve cannot cross from below L to above L without hitting L.',
        }),
        s('2.5', 'The Precise Definition of a Limit', '2-5-the-precise-definition-of-a-limit', {
          status: 'interactive',
          visualizationIds: ['epsilon-delta-game'],
          intuitionPrompt: 'Tighten the horizontal ε corridor and discover how small δ must be to trap every point inside.',
        }),
      ]),
      ch(3, 'Derivatives', [
        s('3.1', 'Defining the Derivative', '3-1-defining-the-derivative', {
          status: 'interactive',
          visualizationIds: ['secant-to-tangent'],
          intuitionPrompt: 'Zoom in until a smooth curve becomes indistinguishable from its tangent line—and see where a sharp corner refuses to flatten.',
        }),
        s('3.2', 'The Derivative as a Function', '3-2-the-derivative-as-a-function', {
          status: 'interactive',
          visualizationIds: ['derivative-grapher'],
          intuitionPrompt: 'Scrub along f(x) and watch its tangent slope draw f\'(x) live underneath.',
        }),
        s('3.3', 'Differentiation Rules', '3-3-differentiation-rules', {
          status: 'interactive',
          visualizationIds: ['product-rule-geometry'],
          intuitionPrompt: 'See why (uv)\' equals two edge strips u·v\' + v·u\' as the corner term vanishes.',
        }),
        s('3.4', 'Derivatives as Rates of Change', '3-4-derivatives-as-rates-of-change', {
          status: 'interactive',
          visualizationIds: ['position-velocity-accel'],
          intuitionPrompt: 'Connect motion along a line with s(t), v(t), and a(t) to see when velocity and acceleration agree.',
        }),
        s('3.5', 'Derivatives of Trigonometric Functions', '3-5-derivatives-of-trigonometric-functions', {
          status: 'interactive',
          visualizationIds: ['trig-derivative-compass'],
          intuitionPrompt: 'Spin around the unit circle and read the perpendicular tangent velocity (−sin θ, cos θ).',
        }),
        s('3.6', 'The Chain Rule', '3-6-the-chain-rule', {
          status: 'interactive',
          visualizationIds: ['chain-rule-gears'],
          intuitionPrompt: 'Watch nested number lines multiply their local stretch factors g\'(x) and f\'(u).',
        }),
        s('3.7', 'Derivatives of Inverse Functions', '3-7-derivatives-of-inverse-functions', {
          status: 'interactive',
          visualizationIds: ['inverse-derivative-reciprocal'],
          intuitionPrompt: 'Flip a rise/run slope triangle across y = x to see why (f⁻¹)\'(b) = 1 / f\'(a).',
        }),
        s('3.8', 'Implicit Differentiation', '3-8-implicit-differentiation', {
          status: 'interactive',
          visualizationIds: ['implicit-curves'],
          intuitionPrompt: 'Slide around closed loops and find tangents without ever solving for y = f(x).',
        }),
        s('3.9', 'Derivatives of Exponential and Logarithmic Functions', '3-9-derivatives-of-exponential-and-logarithmic-functions', {
          status: 'interactive',
          visualizationIds: ['exp-self-derivative'],
          intuitionPrompt: 'Slide base b until (ln b)·bˣ snaps directly onto bˣ at b = e.',
        }),
      ]),
      ch(4, 'Applications of Derivatives', [
        s('4.1', 'Related Rates', '4-1-related-rates', {
          status: 'interactive',
          visualizationIds: ['related-rates'],
          intuitionPrompt: 'Drag a sliding ladder or conical water level to feel coupled rates diverge nonlinearly.',
        }),
        s('4.2', 'Linear Approximations and Differentials', '4-2-linear-approximations-and-differentials', {
          status: 'interactive',
          visualizationIds: ['linear-approximation'],
          intuitionPrompt: 'Compare tangent differential dy against exact rise Δy and watch error shrink quadratically.',
        }),
        s('4.3', 'Maxima and Minima', '4-3-maxima-and-minima', {
          status: 'interactive',
          visualizationIds: ['maxima-minima'],
          intuitionPrompt: 'Drag interval bounds [a, b] to see global extrema swap between critical points and endpoints—or open the interval to break EVT.',
        }),
        s('4.4', 'The Mean Value Theorem', '4-4-the-mean-value-theorem', {
          status: 'interactive',
          visualizationIds: ['mean-value-theorem'],
          intuitionPrompt: 'Tilt the secant chord across [a, b] and hunt for a parallel tangent inside (a, b).',
        }),
        s('4.5', 'Derivatives and the Shape of a Graph', '4-5-derivatives-and-the-shape-of-a-graph', {
          status: 'interactive',
          visualizationIds: ['graph-shape-concavity'],
          intuitionPrompt: 'See why tangent lines sit below concave-up bowls and above concave-down arches.',
        }),
        s('4.6', 'Limits at Infinity and Asymptotes', '4-6-limits-at-infinity-and-asymptotes', {
          status: 'interactive',
          visualizationIds: ['limits-infinity-asymptotes'],
          intuitionPrompt: 'Zoom out horizontally to ±60 and watch low-degree noise vanish onto the asymptote.',
        }),
        s('4.7', 'Applied Optimization Problems', '4-7-applied-optimization-problems', {
          status: 'interactive',
          visualizationIds: ['applied-optimization'],
          intuitionPrompt: 'Reshape a physical box, river fence, or inscribed rectangle while riding the objective peak.',
        }),
        s('4.8', 'L’Hôpital’s Rule', '4-8-lhopitals-rule', {
          status: 'interactive',
          visualizationIds: ['lhopitals-rule'],
          intuitionPrompt: 'Zoom 30× into a 0/0 point to watch f(x) and g(x) straighten into tangent lines with ratio f\'(a)/g\'(a).',
        }),
        s('4.9', 'Newton’s Method', '4-9-newtons-method', {
          status: 'interactive',
          visualizationIds: ['newtons-method'],
          intuitionPrompt: 'Slide down successive tangent lines to converge quadratically toward a root—or trap near a flat peak.',
        }),
        s('4.10', 'Antiderivatives', '4-10-antiderivatives', {
          status: 'interactive',
          visualizationIds: ['antiderivatives-family'],
          intuitionPrompt: 'Drag initial point (x₀, y₀) through a slope field to pick one curve F(x) + C out of the vertical family.',
        }),
      ]),
      ch(5, 'Integration', [
        s('5.1', 'Approximating Areas', '5-1-approximating-areas', {
          status: 'interactive',
          visualizationIds: ['riemann-sums'],
          intuitionPrompt: 'Watch chunky Riemann rectangles tighten into true signed area as n increases.',
        }),
        s('5.2', 'The Definite Integral', '5-2-the-definite-integral', {
          status: 'interactive',
          visualizationIds: ['definite-integral-signed'],
          intuitionPrompt: 'Drag bounds a, b (even swapping b < a) and split point c to feel signed cancellation.',
        }),
        s('5.3', 'The Fundamental Theorem of Calculus', '5-3-the-fundamental-theorem-of-calculus', {
          status: 'interactive',
          visualizationIds: ['ftc-accumulation'],
          intuitionPrompt: 'Watch the thin area sliver dA = f(x) dx drive the slope of accumulated area A(x).',
        }),
        s('5.4', 'Integration Formulas and the Net Change Theorem', '5-4-integration-formulas-and-the-net-change-theorem', {
          status: 'interactive',
          visualizationIds: ['net-change-theorem'],
          intuitionPrompt: 'Compare signed net displacement against folded |v(t)| total distance traveled.',
        }),
        s('5.5', 'Substitution', '5-5-substitution', {
          status: 'interactive',
          visualizationIds: ['u-substitution-stretch'],
          intuitionPrompt: 'Watch u = g(x) warp the horizontal axis while 1/g\'(x) rescales height so area stays unchanged.',
        }),
        s('5.6', 'Integrals Involving Exponential and Logarithmic Functions', '5-6-integrals-involving-exponential-and-logarithmic-functions', {
          status: 'interactive',
          visualizationIds: ['exp-log-integrals'],
          intuitionPrompt: 'Sweep signed area under 1/t from 1 to x (including backward into 0 < x < 1) to trace ln(x).',
        }),
        s('5.7', 'Integrals Resulting in Inverse Trigonometric Functions', '5-7-integrals-resulting-in-inverse-trigonometric-functions', {
          status: 'interactive',
          visualizationIds: ['inverse-trig-integrals'],
          intuitionPrompt: 'Match shaded area under 1/√(1−t²) or 1/(1+t²) to an exact geometric angle θ.',
        }),
      ]),
      ch(6, 'Applications of Integration', [
        s('6.1', 'Areas between Curves', '6-1-areas-between-curves', {
          status: 'interactive',
          visualizationIds: ['areas-between-curves'],
          intuitionPrompt: 'Slide a vertical slice (y_top − y_bot) across crossing curves to see why intersections split the integral.',
        }),
        s('6.2', 'Determining Volumes by Slicing', '6-2-determining-volumes-by-slicing', {
          status: 'interactive',
          visualizationIds: ['volumes-slicing-disks'],
          intuitionPrompt: 'Pull out a 2.5D disk, washer, or square cross-section along a solid.',
        }),
        s('6.3', 'Volumes of Revolution: Cylindrical Shells', '6-3-volumes-of-revolution-cylindrical-shells', {
          status: 'interactive',
          visualizationIds: ['cylindrical-shells'],
          intuitionPrompt: 'Unroll a cylindrical shell 0% → 100% into a flat 2πx · f(x) · dx slab.',
        }),
        s('6.4', 'Arc Length of a Curve and Surface Area', '6-4-arc-length-of-a-curve-and-surface-area', {
          status: 'interactive',
          visualizationIds: ['arc-length-polygonal', 'surface-area-frustums'],
          intuitionPrompt: 'Unbend polygonal chords onto a ruler and compare tapered frustums against flat cylinders.',
        }),
        s('6.5', 'Physical Applications', '6-5-physical-applications', {
          status: 'interactive',
          visualizationIds: ['physical-work-force'],
          intuitionPrompt: 'Stretch Hooke\'s spring or lift water slices up a tank to integrate variable force.',
        }),
        s('6.6', 'Moments and Centers of Mass', '6-6-moments-and-centers-of-mass', {
          status: 'interactive',
          visualizationIds: ['moments-center-of-mass'],
          intuitionPrompt: 'Slide a fulcrum beneath a 2D lamina until left and right torques snap level at x̄.',
        }),
        s('6.7', 'Integrals, Exponential Functions, and Logarithms', '6-7-integrals-exponential-functions-and-logarithms', {
          status: 'interactive',
          visualizationIds: ['log-integral-definition'],
          intuitionPrompt: 'Stretch [1, b] by factor a into [a, ab] under 1/t to prove ln(ab) = ln a + ln b by area.',
        }),
        s('6.8', 'Exponential Growth and Decay', '6-8-exponential-growth-and-decay', {
          status: 'interactive',
          visualizationIds: ['exponential-growth-decay'],
          intuitionPrompt: 'See constant doubling-time / half-life intervals and Newton cooling approach ambient temperature.',
        }),
        s('6.9', 'Calculus of the Hyperbolic Functions', '6-9-calculus-of-the-hyperbolic-functions', {
          status: 'interactive',
          visualizationIds: ['hyperbolic-functions'],
          intuitionPrompt: 'Sweep a hyperbolic sector of area t/2 on x² − y² = 1 and decompose the catenary cosh(t).',
        }),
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
          status: 'interactive',
          visualizationIds: ['riemann-sums'],
          intuitionPrompt: 'Watch Riemann rectangles and trapezoids converge toward true signed area.',
        }),
        s('1.2', 'The Definite Integral', '1-2-the-definite-integral', {
          status: 'interactive',
          visualizationIds: ['definite-integral-signed'],
          intuitionPrompt: 'Drag bounds a, b (even swapping b < a) and split point c to feel signed cancellation.',
        }),
        s('1.3', 'The Fundamental Theorem of Calculus', '1-3-the-fundamental-theorem-of-calculus', {
          status: 'interactive',
          visualizationIds: ['ftc-accumulation'],
          intuitionPrompt: 'Watch the thin area sliver dA = f(x) dx drive the slope of accumulated area A(x).',
        }),
        s('1.4', 'Integration Formulas and the Net Change Theorem', '1-4-integration-formulas-and-the-net-change-theorem', {
          status: 'interactive',
          visualizationIds: ['net-change-theorem'],
          intuitionPrompt: 'Compare signed net displacement against folded |v(t)| total distance traveled.',
        }),
        s('1.5', 'Substitution', '1-5-substitution', {
          status: 'interactive',
          visualizationIds: ['u-substitution-stretch'],
          intuitionPrompt: 'Watch u = g(x) warp the horizontal axis while 1/g\'(x) rescales height so area stays unchanged.',
        }),
        s('1.6', 'Integrals Involving Exponential and Logarithmic Functions', '1-6-integrals-involving-exponential-and-logarithmic-functions', {
          status: 'interactive',
          visualizationIds: ['exp-log-integrals'],
          intuitionPrompt: 'Sweep signed area under 1/t from 1 to x (including backward into 0 < x < 1) to trace ln(x).',
        }),
        s('1.7', 'Integrals Resulting in Inverse Trigonometric Functions', '1-7-integrals-resulting-in-inverse-trigonometric-functions', {
          status: 'interactive',
          visualizationIds: ['inverse-trig-integrals'],
          intuitionPrompt: 'Match shaded area under 1/√(1−t²) or 1/(1+t²) to an exact geometric angle θ.',
        }),
      ]),
      ch(2, 'Applications of Integration', [
        s('2.1', 'Areas between Curves', '2-1-areas-between-curves', {
          status: 'interactive',
          visualizationIds: ['areas-between-curves'],
          intuitionPrompt: 'Slide a vertical slice (y_top − y_bot) across crossing curves to see why intersections split the integral.',
        }),
        s('2.2', 'Determining Volumes by Slicing', '2-2-determining-volumes-by-slicing', {
          status: 'interactive',
          visualizationIds: ['volumes-slicing-disks'],
          intuitionPrompt: 'Pull out a 2.5D disk, washer, or square cross-section along a solid.',
        }),
        s('2.3', 'Volumes of Revolution: Cylindrical Shells', '2-3-volumes-of-revolution-cylindrical-shells', {
          status: 'interactive',
          visualizationIds: ['cylindrical-shells'],
          intuitionPrompt: 'Unroll a cylindrical shell 0% → 100% into a flat 2πx · f(x) · dx slab.',
        }),
        s('2.4', 'Arc Length of a Curve and Surface Area', '2-4-arc-length-of-a-curve-and-surface-area', {
          status: 'interactive',
          visualizationIds: ['arc-length-polygonal', 'surface-area-frustums'],
          intuitionPrompt: 'Unbend polygonal chords onto a ruler and compare tapered frustums against flat cylinders.',
        }),
        s('2.5', 'Physical Applications', '2-5-physical-applications', {
          status: 'interactive',
          visualizationIds: ['physical-work-force'],
          intuitionPrompt: 'Stretch Hooke\'s spring or lift water slices up a tank to integrate variable force.',
        }),
        s('2.6', 'Moments and Centers of Mass', '2-6-moments-and-centers-of-mass', {
          status: 'interactive',
          visualizationIds: ['moments-center-of-mass'],
          intuitionPrompt: 'Slide a fulcrum beneath a 2D lamina until left and right torques snap level at x̄.',
        }),
        s('2.7', 'Integrals, Exponential Functions, and Logarithms', '2-7-integrals-exponential-functions-and-logarithms', {
          status: 'interactive',
          visualizationIds: ['log-integral-definition'],
          intuitionPrompt: 'Stretch [1, b] by factor a into [a, ab] under 1/t to prove ln(ab) = ln a + ln b by area.',
        }),
        s('2.8', 'Exponential Growth and Decay', '2-8-exponential-growth-and-decay', {
          status: 'interactive',
          visualizationIds: ['exponential-growth-decay'],
          intuitionPrompt: 'See constant doubling-time / half-life intervals and Newton cooling approach ambient temperature.',
        }),
        s('2.9', 'Calculus of the Hyperbolic Functions', '2-9-calculus-of-the-hyperbolic-functions', {
          status: 'interactive',
          visualizationIds: ['hyperbolic-functions'],
          intuitionPrompt: 'Sweep a hyperbolic sector of area t/2 on x² − y² = 1 and decompose the catenary cosh(t).',
        }),
      ]),
      ch(3, 'Techniques of Integration', [
        s('3.1', 'Integration by Parts', '3-1-integration-by-parts', {
          status: 'interactive',
          visualizationIds: ['integration-by-parts'],
          intuitionPrompt: 'See uv as the full rectangle split along (u(t), v(t)) into ∫u dv + ∫v du.',
        }),
        s('3.2', 'Trigonometric Integrals', '3-2-trigonometric-integrals', {
          status: 'interactive',
          visualizationIds: ['trigonometric-integrals'],
          intuitionPrompt: 'Contrast even-power half-angle midlines against odd-power factor peeling.',
        }),
        s('3.3', 'Trigonometric Substitution', '3-3-trigonometric-substitution', {
          status: 'interactive',
          visualizationIds: ['trig-substitution'],
          intuitionPrompt: 'Connect algebraic radicals directly to a synced right triangle in θ.',
        }),
        s('3.4', 'Partial Fractions', '3-4-partial-fractions', {
          status: 'interactive',
          visualizationIds: ['partial-fractions'],
          intuitionPrompt: 'Adjust residues A and B until two simple 1/(x−r) poles reconstruct the rational curve.',
        }),
        s('3.5', 'Other Strategies for Integration', '3-5-other-strategies-for-integration', {
          status: 'interactive',
          visualizationIds: ['integration-strategies'],
          intuitionPrompt: 'Spot the structural clue separating look-alike integrands across techniques.',
        }),
        s('3.6', 'Numerical Integration', '3-6-numerical-integration', {
          status: 'interactive',
          visualizationIds: ['numerical-integration'],
          intuitionPrompt: 'Watch Simpson parabolic arches crush error at O(n⁻⁴) compared to Midpoint and Trapezoid.',
        }),
        s('3.7', 'Improper Integrals', '3-7-improper-integrals', {
          status: 'interactive',
          visualizationIds: ['improper-integrals'],
          intuitionPrompt: 'Cross the p = 1 knife-edge for both infinite tails and vertical blow-ups.',
        }),
      ]),
      ch(4, 'Introduction to Differential Equations', [
        s('4.1', 'Basics of Differential Equations', '4-1-basics-of-differential-equations', {
          status: 'interactive',
          visualizationIds: ['diff-eq-basics'],
          intuitionPrompt: 'Drag initial point (x₀, y₀) to verify y\'(x₀) matches F(x₀, y₀) tangent tick for tick.',
        }),
        s('4.2', 'Direction Fields and Numerical Methods', '4-2-direction-fields-and-numerical-methods', {
          status: 'interactive',
          visualizationIds: ['direction-fields-euler'],
          intuitionPrompt: 'Seed a trajectory in a slope field and watch Euler steps hug—or drift from—the flow.',
        }),
        s('4.3', 'Separable Equations', '4-3-separable-equations', {
          status: 'interactive',
          visualizationIds: ['separable-equations'],
          intuitionPrompt: 'See equilibrium barriers trap trajectories—and watch y\' = k y² escape in finite time.',
        }),
        s('4.4', 'The Logistic Equation', '4-4-the-logistic-equation', {
          status: 'interactive',
          visualizationIds: ['logistic-equation'],
          intuitionPrompt: 'Link the phase-line parabola directly to logistic S-curves peaking at K/2.',
        }),
        s('4.5', 'First-Order Linear Equations', '4-5-first-order-linear-equations', {
          status: 'interactive',
          visualizationIds: ['first-order-linear'],
          intuitionPrompt: 'Watch every initial value shed its transient Ce^(−at) and funnel onto the steady state.',
        }),
      ]),
      ch(5, 'Sequences and Series', [
        s('5.1', 'Sequences', '5-1-sequences', {
          status: 'interactive',
          visualizationIds: ['sequences-convergence'],
          intuitionPrompt: 'Tighten the ε-band around L and push N past every stray term.',
        }),
        s('5.2', 'Infinite Series', '5-2-infinite-series', {
          status: 'interactive',
          visualizationIds: ['infinite-series-partials'],
          intuitionPrompt: 'Compare shrinking terms aₙ against running partial sums S_N for geometric, telescoping, and harmonic series.',
        }),
        s('5.3', 'The Divergence and Integral Tests', '5-3-the-divergence-and-integral-tests', {
          status: 'interactive',
          visualizationIds: ['divergence-integral-tests'],
          intuitionPrompt: 'Sandwich p-series rectangles beneath and above ∫₁ᴺ x⁻ᵖ dx.',
        }),
        s('5.4', 'Comparison Tests', '5-4-comparison-tests', {
          status: 'interactive',
          visualizationIds: ['comparison-tests'],
          intuitionPrompt: 'Trap aₙ against benchmark bₙ—or use Limit Comparison when Direct Comparison points the wrong way.',
        }),
        s('5.5', 'Alternating Series', '5-5-alternating-series', {
          status: 'interactive',
          visualizationIds: ['alternating-series'],
          intuitionPrompt: 'Watch ping-pong partial sums trap the infinite limit inside [S₂ₖ, S₂ₖ₋₁].',
        }),
        s('5.6', 'Ratio and Root Tests', '5-6-ratio-and-root-tests', {
          status: 'interactive',
          visualizationIds: ['ratio-root-tests'],
          intuitionPrompt: 'Compare consecutive term ratios and nth roots against the L = 1 threshold.',
        }),
      ]),
      ch(6, 'Power Series', [
        s('6.1', 'Power Series and Functions', '6-1-power-series-and-functions', {
          status: 'interactive',
          visualizationIds: ['power-series-convergence'],
          intuitionPrompt: 'Probe interior, boundary, and exterior x values to feel the interval of convergence.',
        }),
        s('6.2', 'Properties of Power Series', '6-2-properties-of-power-series', {
          status: 'interactive',
          visualizationIds: ['power-series-operations'],
          intuitionPrompt: 'Substitute, differentiate, and integrate 1/(1−x) term-by-term while preserving R.',
        }),
        s('6.3', 'Taylor and Maclaurin Series', '6-3-taylor-and-maclaurin-series', {
          status: 'interactive',
          visualizationIds: ['taylor-polynomials'],
          intuitionPrompt: 'Step degree n from 0 to 11 and drag center a to watch Tₙ(x) hug the curve.',
        }),
        s('6.4', 'Working with Taylor Series', '6-4-working-with-taylor-series', {
          status: 'interactive',
          visualizationIds: ['working-with-taylor-series'],
          intuitionPrompt: 'Design Taylor bounds to meet tolerance ε and integrate e^(−t²) term-by-term.',
        }),
      ]),
      ch(7, 'Parametric Equations and Polar Coordinates', [
        s('7.1', 'Parametric Equations', '7-1-parametric-equations', {
          status: 'interactive',
          visualizationIds: ['parametric-curves'],
          intuitionPrompt: 'Watch x(t) and y(t) paint loops, cycloids, and Lissajous knots over time.',
        }),
        s('7.2', 'Calculus of Parametric Curves', '7-2-calculus-of-parametric-curves', {
          status: 'interactive',
          visualizationIds: ['parametric-calculus'],
          intuitionPrompt: 'Track velocity (dx/dt, dy/dt) to spot horizontal vs. vertical tangents and cusps.',
        }),
        s('7.3', 'Polar Coordinates', '7-3-polar-coordinates', {
          status: 'interactive',
          visualizationIds: ['polar-coordinates'],
          intuitionPrompt: 'Scrub θ to watch Cartesian r(θ) paint roses, cardioids, and negative-r inner loops.',
        }),
        s('7.4', 'Area and Arc Length in Polar Coordinates', '7-4-area-and-arc-length-in-polar-coordinates', {
          status: 'interactive',
          visualizationIds: ['polar-area-wedges', 'polar-arc-length'],
          intuitionPrompt: 'Tile polar curves with pie wedges ½ r² dθ and split ds into dr + r dθ.',
        }),
        s('7.5', 'Conic Sections', '7-5-conic-sections', {
          status: 'interactive',
          visualizationIds: ['conic-sections'],
          intuitionPrompt: 'Slide eccentricity e from 0 to 2 to morph circle → ellipse → parabola → hyperbola.',
        }),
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
        s('1.1', 'Parametric Equations', '1-1-parametric-equations', {
          status: 'interactive',
          visualizationIds: ['parametric-curves'],
          intuitionPrompt: 'Watch x(t) and y(t) paint loops, cycloids, and Lissajous knots over time.',
        }),
        s('1.2', 'Calculus of Parametric Curves', '1-2-calculus-of-parametric-curves', {
          status: 'interactive',
          visualizationIds: ['parametric-calculus'],
          intuitionPrompt: 'Track velocity (dx/dt, dy/dt) to spot horizontal vs. vertical tangents and cusps.',
        }),
        s('1.3', 'Polar Coordinates', '1-3-polar-coordinates', {
          status: 'interactive',
          visualizationIds: ['polar-coordinates'],
          intuitionPrompt: 'Scrub θ to watch Cartesian r(θ) paint roses, cardioids, and negative-r inner loops.',
        }),
        s('1.4', 'Area and Arc Length in Polar Coordinates', '1-4-area-and-arc-length-in-polar-coordinates', {
          status: 'interactive',
          visualizationIds: ['polar-area-wedges', 'polar-arc-length'],
          intuitionPrompt: 'Tile polar curves with pie wedges ½ r² dθ and split ds into dr + r dθ.',
        }),
        s('1.5', 'Conic Sections', '1-5-conic-sections', {
          status: 'interactive',
          visualizationIds: ['conic-sections'],
          intuitionPrompt: 'Slide eccentricity e from 0 to 2 to morph circle → ellipse → parabola → hyperbola.',
        }),
      ]),
      ch(2, 'Vectors in Space', [
        s('2.1', 'Vectors in the Plane', '2-1-vectors-in-the-plane', {
          status: 'interactive',
          visualizationIds: ['vectors-2d'],
          intuitionPrompt:
            'Drag u and v to see addition as tip-to-tail vs. parallelogram diagonal and u − v point from v to u.',
        }),
        s('2.2', 'Vectors in Three Dimensions', '2-2-vectors-in-three-dimensions', {
          status: 'interactive',
          visualizationIds: ['vectors-3d'],
          intuitionPrompt:
            'Orbit the 3D coordinate box to watch floor diagonal √(x²+y²) combine with height z.',
        }),
        s('2.3', 'The Dot Product', '2-3-the-dot-product', {
          status: 'interactive',
          visualizationIds: ['dot-product-projection'],
          intuitionPrompt:
            'Rotate v past 90° from u and watch its orthogonal shadow shrink to zero and flip negative.',
        }),
        s('2.4', 'The Cross Product', '2-4-the-cross-product', {
          status: 'interactive',
          visualizationIds: ['cross-product-area'],
          intuitionPrompt:
            'See |u × v| match the spanned parallelogram area while swapping u and v flips the normal.',
        }),
        s(
          '2.5',
          'Equations of Lines and Planes in Space',
          '2-5-equations-of-lines-and-planes-in-space',
          {
            status: 'interactive',
            visualizationIds: ['lines-planes-3d'],
            intuitionPrompt:
              'Tilt a normal vector n to pivot a 3D plane, pierce it with a line, and measure orthogonal distance.',
          },
        ),
        s('2.6', 'Quadric Surfaces', '2-6-quadric-surfaces', {
          status: 'interactive',
          visualizationIds: ['quadric-surfaces'],
          intuitionPrompt:
            'Orbit all six quadric surfaces while sliding a cutting plane to reveal their conic traces.',
        }),
        s(
          '2.7',
          'Cylindrical and Spherical Coordinates',
          '2-7-cylindrical-and-spherical-coordinates',
          {
            status: 'interactive',
            visualizationIds: ['cylindrical-spherical-coords'],
            intuitionPrompt:
              'Toggle cylindrical (r, θ, z) and spherical (ρ, θ, φ) cages around the same 3D point.',
          },
        ),
      ]),
      ch(3, 'Vector-Valued Functions', [
        s(
          '3.1',
          'Vector-Valued Functions and Space Curves',
          '3-1-vector-valued-functions-and-space-curves',
          {
            status: 'interactive',
            visualizationIds: ['space-curves-3d'],
            intuitionPrompt:
              'Trace helices and twisted cubics alongside their xy, xz, and yz coordinate shadows.',
          },
        ),
        s(
          '3.2',
          'Calculus of Vector-Valued Functions',
          '3-2-calculus-of-vector-valued-functions',
          {
            status: 'interactive',
            visualizationIds: ['vector-func-calculus'],
            intuitionPrompt:
              'Shrink Δt → 0 along a 3D curve and watch (r(t+Δt) − r(t))/Δt lock onto velocity r′(t).',
          },
        ),
        s('3.3', 'Arc Length and Curvature', '3-3-arc-length-and-curvature', {
          status: 'interactive',
          visualizationIds: ['curvature-osculating'],
          intuitionPrompt:
            'Slide along curves to feel sharp bends shrink the kissing osculating circle radius R = 1/κ.',
        }),
        s('3.4', 'Motion in Space', '3-4-motion-in-space', {
          status: 'interactive',
          visualizationIds: ['motion-tnb-frame'],
          intuitionPrompt:
            'Split acceleration into speed-changing tangential a_T T and curve-bending normal a_N N.',
        }),
      ]),
      ch(4, 'Differentiation of Functions of Several Variables', [
        s('4.1', 'Functions of Several Variables', '4-1-functions-of-several-variables', {
          status: 'interactive',
          visualizationIds: ['multivariable-surfaces-contours'],
          intuitionPrompt:
            'Sweep a horizontal plane z = c through a 3D surface and watch the matching 2D contour glow.',
        }),
        s('4.2', 'Limits and Continuity', '4-2-limits-and-continuity', {
          status: 'interactive',
          visualizationIds: ['multivariable-limits-paths'],
          intuitionPrompt:
            'Approach (0, 0) along straight lines vs. parabolas to expose path-dependent multivariable limits.',
        }),
        s('4.3', 'Partial Derivatives', '4-3-partial-derivatives', {
          status: 'interactive',
          visualizationIds: ['partial-derivatives-slices'],
          intuitionPrompt:
            'Freeze y or x to slice a 3D terrain into single-variable cross-section curves with tangent slopes.',
        }),
        s(
          '4.4',
          'Tangent Planes and Linear Approximations',
          '4-4-tangent-planes-and-linear-approximations',
          {
            status: 'interactive',
            visualizationIds: ['tangent-plane-approx'],
            intuitionPrompt:
              'Compare Δz against tangent-plane prediction dz and zoom in until smooth curvature flattens.',
          },
        ),
        s('4.5', 'The Chain Rule', '4-5-the-chain-rule', {
          status: 'interactive',
          visualizationIds: ['multivariable-chain-rule'],
          intuitionPrompt:
            'Follow a parametric path across contours to see dz/dt split into x- and y-channel contributions.',
        }),
        s(
          '4.6',
          'Directional Derivatives and the Gradient',
          '4-6-directional-derivatives-and-the-gradient',
          {
            status: 'interactive',
            visualizationIds: ['directional-derivative-gradient'],
            intuitionPrompt:
              'Spin your compass heading on a 2D map to slice the 3D terrain and see why ∇f points steepest uphill.',
          },
        ),
        s('4.7', 'Maxima/Minima Problems', '4-7-maxima-minima-problems', {
          status: 'interactive',
          visualizationIds: ['multivariable-extrema-saddle'],
          intuitionPrompt:
            'Twist cross-curvature f_xy and watch D = f_xx f_yy − f_xy² carry a bowl through a saddle pass.',
        }),
        s('4.8', 'Lagrange Multipliers', '4-8-lagrange-multipliers', {
          status: 'interactive',
          visualizationIds: ['lagrange-multipliers'],
          intuitionPrompt:
            'Slide along a constraint path until level contours kiss tangentially and ∇f aligns with λ∇g.',
        }),
      ]),
      ch(5, 'Multiple Integration', [
        s(
          '5.1',
          'Double Integrals over Rectangular Regions',
          '5-1-double-integrals-over-rectangular-regions',
          {
            status: 'interactive',
            visualizationIds: ['double-integral-rect'],
            intuitionPrompt:
              'Subdivide a rectangle into m × n volume pillars and toggle x- vs. y-slices for Fubini equality.',
          },
        ),
        s(
          '5.2',
          'Double Integrals over General Regions',
          '5-2-double-integrals-over-general-regions',
          {
            status: 'interactive',
            visualizationIds: ['double-integral-general'],
            intuitionPrompt:
              'Flip Type I (dy dx) and Type II (dx dy) scan strips across a curved region while holding value constant.',
          },
        ),
        s(
          '5.3',
          'Double Integrals in Polar Coordinates',
          '5-3-double-integrals-in-polar-coordinates',
          {
            status: 'interactive',
            visualizationIds: ['double-integral-polar'],
            intuitionPrompt:
              'Move a polar sector outward and watch outer arcs stretch proportional to r in dA = r dr dθ.',
          },
        ),
        s('5.4', 'Triple Integrals', '5-4-triple-integrals', {
          status: 'interactive',
          visualizationIds: ['triple-integral-box'],
          intuitionPrompt:
            'Peel a 3D solid with z-slabs and vertical sticks to trace triple integral bounds 3D → 2D → 1D.',
        }),
        s(
          '5.5',
          'Triple Integrals in Cylindrical and Spherical Coordinates',
          '5-5-triple-integrals-in-cylindrical-and-spherical-coordinates',
          {
            status: 'interactive',
            visualizationIds: ['triple-integral-cyl-sph'],
            intuitionPrompt:
              'Compare cylindrical dV = r dz dr dθ with spherical voxels that pinch toward zero at the poles (ρ² sin φ).',
          },
        ),
        s(
          '5.6',
          'Calculating Centers of Mass and Moments of Inertia',
          '5-6-calculating-centers-of-mass-and-moments-of-inertia',
          {
            status: 'interactive',
            visualizationIds: ['center-of-mass-3d'],
            intuitionPrompt:
              'Tilt lamina density ρ(x, y) to pull the center of mass (x̄, ȳ) away from the geometric centroid.',
          },
        ),
        s(
          '5.7',
          'Change of Variables in Multiple Integrals',
          '5-7-change-of-variables-in-multiple-integrals',
          {
            status: 'interactive',
            visualizationIds: ['jacobian-change-of-vars'],
            intuitionPrompt:
              'Drag a probe cell in (u, v) and watch its warped (x, y) image stretch by area factor |det J|.',
          },
        ),
      ]),
      ch(6, 'Vector Calculus', [
        s('6.1', 'Vector Fields', '6-1-vector-fields', {
          status: 'interactive',
          visualizationIds: ['vector-fields-flow'],
          intuitionPrompt:
            'Drop animated tracer particles anywhere in F(x, y) to reveal sources, vortices, saddles, and sinks.',
        }),
        s('6.2', 'Line Integrals', '6-2-line-integrals', {
          status: 'interactive',
          visualizationIds: ['line-integrals-work'],
          intuitionPrompt:
            'Bend a path from A to B through a vector field and track positive tailwind vs. negative headwind work.',
        }),
        s('6.3', 'Conservative Vector Fields', '6-3-conservative-vector-fields', {
          status: 'interactive',
          visualizationIds: ['conservative-fields-potential'],
          intuitionPrompt:
            'Pull two paths into wildly different detours to test path independence φ(B) − φ(A) vs. swirl loops.',
        }),
        s('6.4', 'Green’s Theorem', '6-4-greens-theorem', {
          status: 'interactive',
          visualizationIds: ['greens-theorem-circulation'],
          intuitionPrompt:
            'Subdivide a region into CCW micro-cells and watch shared interior walls cancel down to boundary ∂D.',
        }),
        s('6.5', 'Divergence and Curl', '6-5-divergence-and-curl', {
          status: 'interactive',
          visualizationIds: ['divergence-curl-probe'],
          intuitionPrompt:
            'Drag an expanding ring and spinning paddlewheel across sources, sinks, vortices, and shear flows.',
        }),
        s('6.6', 'Surface Integrals', '6-6-surface-integrals', {
          status: 'interactive',
          visualizationIds: ['surface-integrals-flux'],
          intuitionPrompt:
            'Tilt a 3D vector flow against surface normals n to see outward vs. inward patch alignment sum into flux.',
        }),
        s('6.7', 'Stokes’ Theorem', '6-7-stokes-theorem', {
          status: 'interactive',
          visualizationIds: ['stokes-theorem-curl-loop'],
          intuitionPrompt:
            'Inflate a flat disk into a tall dome above a fixed loop C while ∬ (curl F)·dS stays locked to ∮ F·dr.',
        }),
        s('6.8', 'The Divergence Theorem', '6-8-the-divergence-theorem', {
          status: 'interactive',
          visualizationIds: ['divergence-theorem-flux'],
          intuitionPrompt:
            'Expand a closed cube or sphere in a 3D field to watch outward shell flux equal interior divergence volume.',
        }),
      ]),
      ch(7, 'Second-Order Differential Equations', [
        s('7.1', 'Second-Order Linear Equations', '7-1-second-order-linear-equations', {
          status: 'interactive',
          visualizationIds: ['second-order-homogeneous'],
          intuitionPrompt:
            'Raise damping b to watch characteristic roots collide at b² = 4ac and split across real vs. complex regimes.',
        }),
        s('7.2', 'Nonhomogeneous Linear Equations', '7-2-nonhomogeneous-linear-equations', {
          status: 'interactive',
          visualizationIds: ['nonhomogeneous-resonance'],
          intuitionPrompt:
            'Tune forcing frequency ω toward ω₀ to watch rhythmic interference beats blow up into pure resonance.',
        }),
        s('7.3', 'Applications', '7-3-applications', {
          status: 'interactive',
          visualizationIds: ['harmonic-oscillator-apps'],
          intuitionPrompt:
            'Drive a live spring-mass-damper rig while tracking displacement x(t) and its (x, v) phase spiral.',
        }),
        s(
          '7.4',
          'Series Solutions of Differential Equations',
          '7-4-series-solutions-of-differential-equations',
          {
            status: 'interactive',
            visualizationIds: ['series-solutions-ode'],
            intuitionPrompt:
              'Step degree N upward to watch recurrence a_{n+2} lock onto Airy waves and oscillatory ODE solutions.',
          },
        ),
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
  totalVisualizations: number;
} {
  let chapters = 0;
  let sections = 0;
  let interactive = 0;
  let stub = 0;
  const uniqueVizIds = new Set<string>();

  for (const vol of CALCULUS_VOLUMES) {
    chapters += vol.chapters.length;
    for (const chapter of vol.chapters) {
      sections += chapter.sections.length;
      for (const sec of chapter.sections) {
        if (sec.status === 'interactive') interactive += 1;
        if (sec.status === 'stub') stub += 1;
        for (const id of sec.visualizationIds ?? []) {
          uniqueVizIds.add(id);
        }
      }
    }
  }

  return {
    volumes: CALCULUS_VOLUMES.length,
    chapters,
    sections,
    interactive,
    stub,
    totalVisualizations: uniqueVizIds.size,
  };
}
