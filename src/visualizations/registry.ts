import { lazy } from 'react';
import type { VisualizationMeta } from './types';

export const VISUALIZATION_REGISTRY: Record<string, VisualizationMeta> = {
  'function-domain-range': {
    id: 'function-domain-range',
    title: 'Domain, Range & Vertical Line Test',
    subtitle:
      'Flatten a curve onto the x-axis to find its domain and onto the y-axis to find its range. Compare curves to see what makes one a function.',
    component: lazy(() => import('./function-domain-range')),
  },
  'function-transformations': {
    id: 'function-transformations',
    title: 'Transformations: Slide the Sheet',
    subtitle:
      'Slide, stretch and turn over a clear sheet with a graph on it. Compare its rulers with the paper’s to see why changes inside f look backwards.',
    component: lazy(() => import('./function-transformations')),
  },
  'function-families': {
    id: 'function-families',
    title: 'Roots, Signs and Power Functions',
    subtitle:
      'Multiply the signs of three factors to see where a cubic crosses the axis, where it turns back, and what it looks like up close and far away.',
    component: lazy(() => import('./function-families')),
  },
  'unit-circle-trig': {
    id: 'unit-circle-trig',
    title: 'Unroll the Circle: Sine & Cosine as Heights',
    subtitle:
      'Turn a point around the unit circle. Its rim unrolls into the θ-axis, and two heights draw the sine and cosine waves.',
    component: lazy(() => import('./unit-circle-trig')),
  },
  'inverse-reflection': {
    id: 'inverse-reflection',
    title: 'Inverses: Read the Same Graph Backwards',
    subtitle:
      'Walk from a to b on one graph, then walk back. Turn the sheet over and the way back becomes a graph of its own.',
    component: lazy(() => import('./inverse-reflection')),
  },
  'exp-log-duality': {
    id: 'exp-log-duality',
    title: 'Exponential Staircase & Its Other Side',
    subtitle:
      'Take equal steps along x and watch each one multiply the height. Then turn the sheet over to read the same staircase as a logarithm.',
    component: lazy(() => import('./exp-log-duality')),
  },
  'secant-to-tangent': {
    id: 'secant-to-tangent',
    title: 'Secant to Tangent: Slope as a Height',
    subtitle:
      'Slide Q toward P until the triangle between them disappears. A wall one unit from P turns its slope into a height, so you can see where that height is heading.',
    component: lazy(() => import('./secantToTangent/SecantToTangentViz')),
  },
  'limit-explorer': {
    id: 'limit-explorer',
    title: 'Shrink the Window, Close the Shadow',
    subtitle:
      'Narrow a window around x = 1 and watch the shadow of the graph on the y-axis. A limit is the one height that both sides close on.',
    component: lazy(() => import('./limit-explorer')),
  },
  'squeeze-theorem': {
    id: 'squeeze-theorem',
    title: 'Limit Laws and the Squeeze Theorem',
    subtitle:
      'Multiply two factors and see where the product goes as x → 0, even when one factor never settles.',
    component: lazy(() => import('./squeeze-theorem')),
  },
  'continuity-ivt': {
    id: 'continuity-ivt',
    title: 'Continuity and the Shadow of a Graph',
    subtitle:
      'Four graphs share the same two ends. Compare the shadows they cast on the y-axis, and find the heights that a graph skips.',
    component: lazy(() => import('./continuity-ivt')),
  },
  'epsilon-delta-game': {
    id: 'epsilon-delta-game',
    title: 'They Name ε, You Answer with δ',
    subtitle:
      'Another player sets a band around L. Choose a window around a so that every output lands in the band, then see how the curve gives you δ.',
    component: lazy(() => import('./epsilon-delta-game')),
  },
  'derivative-grapher': {
    id: 'derivative-grapher',
    title: 'Slopes Draw a New Graph',
    subtitle:
      'At each x, stand the slope of f as a bar. Predict the graph the bars will draw, then sweep to check it.',
    component: lazy(() => import('./derivative-grapher')),
  },
  'product-rule-geometry': {
    id: 'product-rule-geometry',
    title: 'A Growing Box',
    subtitle:
      'Let a box grow by one small step, then divide the new area by Δx. Which pieces are left when Δx shrinks?',
    component: lazy(() => import('./product-rule-geometry')),
  },
  'position-velocity-accel': {
    id: 'position-velocity-accel',
    title: 'Speeding Up and Slowing Down',
    subtitle:
      'Turn the slope of a position graph into a velocity arrow, and find out when acceleration makes the arrow longer.',
    component: lazy(() => import('./position-velocity-accel')),
  },
  'trig-derivative-compass': {
    id: 'trig-derivative-compass',
    title: 'Trig Slopes as Quarter Turns',
    subtitle:
      'Take a small step around the unit circle and enlarge it. The step becomes an arrow a quarter turn ahead, and its height is the slope of the wave.',
    component: lazy(() => import('./trig-derivative-compass')),
  },
  'chain-rule-gears': {
    id: 'chain-rule-gears',
    title: 'Chain Rule: One Stretch After Another',
    subtitle:
      'Carry one small step from x to u and from u to y. Each function stretches, shrinks or reverses it, and the graph shows what is left as a slope.',
    component: lazy(() => import('./chain-rule-gears')),
  },
  'inverse-derivative-reciprocal': {
    id: 'inverse-derivative-reciprocal',
    title: 'One Tangent, Read from Both Axes',
    subtitle:
      'Go 1 right, then 1 up, and read the same tangent line each time. Turn the sheet over to see which reading is the slope of the inverse.',
    component: lazy(() => import('./inverse-derivative-reciprocal')),
  },
  'implicit-curves': {
    id: 'implicit-curves',
    title: 'Two Areas That Must Cancel',
    subtitle:
      'On x² + y² = 4, two squares share a fixed area. Turn a small step until one loses what the other gains. Which way does it point?',
    component: lazy(() => import('./implicit-curves')),
  },
  'exp-self-derivative': {
    id: 'exp-self-derivative',
    title: 'Why eˣ Is Its Own Derivative',
    subtitle:
      'Drag a tangent along bˣ and watch the triangle under it. Which parts change, and which base makes slope equal height?',
    component: lazy(() => import('./exp-self-derivative')),
  },
  'riemann-sums': {
    id: 'riemann-sums',
    title: 'Riemann Sums: Where Does the Error Go?',
    subtitle: 'Trap an area between two sets of rectangles, then slide everything they disagree on into one stack.',
    component: lazy(() => import('./riemann-sums')),
  },
  'related-rates': {
    id: 'related-rates',
    title: 'Related Rates: Sliding Ladder & Conical Tank',
    subtitle:
      'Drag the base of a leaning ladder or the water height in a cone and watch coupled rates diverge nonlinearly.',
    component: lazy(() => import('./related-rates')),
  },
  'linear-approximation': {
    id: 'linear-approximation',
    title: 'Linear Approximation & Differentials',
    subtitle:
      "Compare exact curve rise Δy against tangent-line differential dy = f'(a)·dx, and watch error shrink quadratically.",
    component: lazy(() => import('./linear-approximation')),
  },
  'maxima-minima': {
    id: 'maxima-minima',
    title: 'Critical Points & Extreme Value Theorem',
    subtitle:
      'Drag closed endpoints [a, b] to watch absolute extrema jump between critical points and endpoints—or open the interval to break EVT.',
    component: lazy(() => import('./maxima-minima')),
  },
  'mean-value-theorem': {
    id: 'mean-value-theorem',
    title: 'Mean Value Theorem: Parallel Tangent Hunter',
    subtitle:
      'Drag endpoints a and b to tilt the average-rate chord, then slide a tangent probe until it turns parallel—or break it with a corner.',
    component: lazy(() => import('./mean-value-theorem')),
  },
  'graph-shape-concavity': {
    id: 'graph-shape-concavity',
    title: 'First & Second Derivative Shape Lab',
    subtitle:
      'Color-code a curve by slope sign and concavity, and watch the tangent line sit below concave-up bowls and above concave-down arches.',
    component: lazy(() => import('./graph-shape-concavity')),
  },
  'limits-infinity-asymptotes': {
    id: 'limits-infinity-asymptotes',
    title: 'Limits at Infinity & Asymptotes',
    subtitle:
      'Zoom out horizontally from x = ±6 to ±60 to watch noisy low-degree terms fade away and the end-behavior lock onto its asymptote.',
    component: lazy(() => import('./limits-infinity-asymptotes')),
  },
  'applied-optimization': {
    id: 'applied-optimization',
    title: 'Applied Optimization Workshop',
    subtitle:
      "Reshape a physical box, river fence, or inscribed rectangle on the left while riding the objective curve to its flat peak f'(x) = 0 on the right.",
    component: lazy(() => import('./applied-optimization')),
  },
  'lhopitals-rule': {
    id: 'lhopitals-rule',
    title: 'L’Hôpital’s Rule: Local Ratio Zoom',
    subtitle:
      "Zoom 1× to 30× into a 0/0 point to watch numerator f(x) and denominator g(x) straighten into tangent lines with ratio f'(a)/g'(a).",
    component: lazy(() => import('./lhopitals-rule')),
  },
  'newtons-method': {
    id: 'newtons-method',
    title: 'Newton’s Method Tangent Cobweb',
    subtitle:
      'Drag starting guess x₀ along the x-axis and step down tangent slides toward a root—or land near a flat peak to watch it fly away.',
    component: lazy(() => import('./newtons-method')),
  },
  'antiderivatives-family': {
    id: 'antiderivatives-family',
    title: 'Antiderivative Family (+C) & Slope Field',
    subtitle:
      'Drag initial point (x₀, y₀) through the slope field of f(x) to select one unique antiderivative curve F(x) + C out of the parallel family.',
    component: lazy(() => import('./antiderivatives-family')),
  },
  'definite-integral-signed': {
    id: 'definite-integral-signed',
    title: 'Signed Area & Definite Integral Properties',
    subtitle:
      'Drag bounds a, b (even swapping b < a!) and split point c across positive and negative lobes to feel signed cancellation and additivity.',
    component: lazy(() => import('./definite-integral-signed')),
  },
  'ftc-accumulation': {
    id: 'ftc-accumulation',
    title: "Fundamental Theorem of Calculus: A'(x) = f(x)",
    subtitle:
      'Drag the upper limit x on f(t) above while watching the thin area sliver dA = f(x)·dx drive the slope of A(x) = ∫ₐˣ f(t) dt below.',
    component: lazy(() => import('./ftc-accumulation')),
  },
  'net-change-theorem': {
    id: 'net-change-theorem',
    title: 'Net Displacement vs. Total Distance',
    subtitle:
      'Watch positive and negative velocity areas cancel into net displacement while |v(t)| folds negative lobes upward for total distance.',
    component: lazy(() => import('./net-change-theorem')),
  },
  'u-substitution-stretch': {
    id: 'u-substitution-stretch',
    title: 'u-Substitution Area Warp',
    subtitle:
      "See how u = g(x) stretches and flips the domain horizontally while 1/g'(x) rescales the height so the shaded area stays identical.",
    component: lazy(() => import('./u-substitution-stretch')),
  },
  'exp-log-integrals': {
    id: 'exp-log-integrals',
    title: 'Area Under 1/t & Exponential Accumulation',
    subtitle:
      'Sweep x from 1 rightward (or backward toward 0!) on 1/t to watch signed area trace ln(x)—and compare with e^{kx} area.',
    component: lazy(() => import('./exp-log-integrals')),
  },
  'inverse-trig-integrals': {
    id: 'inverse-trig-integrals',
    title: 'Geometry of Arcsine & Arctangent Integrals',
    subtitle:
      'Drag x along 1/√(1−t²) or 1/(1+t²) and watch the shaded area match an exact geometric angle θ in radians.',
    component: lazy(() => import('./inverse-trig-integrals')),
  },
  'areas-between-curves': {
    id: 'areas-between-curves',
    title: 'Areas Between Intersecting Curves',
    subtitle:
      'Drag bounds a and b across crossing curves and slide a representative vertical slice (y_top − y_bot)·dx to see why crossings split the integral.',
    component: lazy(() => import('./areas-between-curves')),
  },
  'volumes-slicing-disks': {
    id: 'volumes-slicing-disks',
    title: 'Volumes by Slicing: Disks, Washers & Cross-Sections',
    subtitle:
      'Scrub the slice position x along a solid of revolution to pull out a single 2.5D disk, washer, or square cross-section.',
    component: lazy(() => import('./volumes-slicing-disks')),
  },
  'cylindrical-shells': {
    id: 'cylindrical-shells',
    title: 'Cylindrical Shells: Unroll a Shell!',
    subtitle:
      'Slide radius x and peel open a cylindrical shell 0% → 100% into a flat rectangular slab of volume 2πx · f(x) · dx.',
    component: lazy(() => import('./cylindrical-shells')),
  },
  'arc-length-polygonal': {
    id: 'arc-length-polygonal',
    title: 'Arc Length Polygonal Unbender',
    subtitle:
      'Increase segment count n from 2 to 40 to watch straight chords hug the curve—and unbend total length onto a straight comparison ruler.',
    component: lazy(() => import('./arc-length-polygonal')),
  },
  'surface-area-frustums': {
    id: 'surface-area-frustums',
    title: 'Surface Area of Revolution: Frustum Bands',
    subtitle:
      "Compare tapered conical frustums (slant factor √(1 + f'²)) against flat cylinder rings to see why slant width matters even as n → ∞.",
    component: lazy(() => import('./surface-area-frustums')),
  },
  'physical-work-force': {
    id: 'physical-work-force',
    title: 'Work & Variable Force: Springs and Pumping',
    subtitle:
      "Stretch a Hooke's Law spring or slice a water tank / hanging chain to feel why work is the integral of variable force or slice lift.",
    component: lazy(() => import('./physical-work-force')),
  },
  'moments-center-of-mass': {
    id: 'moments-center-of-mass',
    title: 'Center of Mass & Balance Fulcrum',
    subtitle:
      'Slide the triangular fulcrum beneath a 2D lamina until left and right torques cancel and the balance beam snaps level.',
    component: lazy(() => import('./moments-center-of-mass')),
  },
  'log-integral-definition': {
    id: 'log-integral-definition',
    title: 'Area Proof of ln(ab) = ln a + ln b',
    subtitle:
      'Drag a and b on 1/t and watch the shaded region on [a, ab] stretch horizontally by a while squishing vertically by 1/a—preserving exact area ln b.',
    component: lazy(() => import('./log-integral-definition')),
  },
  'exponential-growth-decay': {
    id: 'exponential-growth-decay',
    title: 'Exponential Growth, Half-Life & Newton Cooling',
    subtitle:
      'Adjust rate k and ambient temperature Tₐ to see equal time steps multiply by equal factors—giving constant doubling time or half-life.',
    component: lazy(() => import('./exponential-growth-decay')),
  },
  'hyperbolic-functions': {
    id: 'hyperbolic-functions',
    title: 'Hyperbolic Functions & The Unit Hyperbola',
    subtitle:
      'Slide parameter t along x² − y² = 1 to sweep a hyperbolic sector of area t/2—and peel cosh(t) into its hanging catenary components.',
    component: lazy(() => import('./hyperbolic-functions')),
  },
  'integration-by-parts': {
    id: 'integration-by-parts',
    title: 'Integration by Parts: Complementary Areas',
    subtitle:
      'Drag parameter t along (u(t), v(t)) and watch the uv rectangle split cleanly into ∫u dv + ∫v du.',
    component: lazy(() => import('./integration-by-parts')),
  },
  'trigonometric-integrals': {
    id: 'trigonometric-integrals',
    title: 'Trigonometric Integrals: Power Reduction vs. Peeling',
    subtitle:
      'See why even powers oscillate around a positive average (half-angle) while odd powers peel off one factor for u-substitution.',
    component: lazy(() => import('./trigonometric-integrals')),
  },
  'trig-substitution': {
    id: 'trig-substitution',
    title: 'Trigonometric Substitution & The Reference Triangle',
    subtitle:
      'Drag x on the integrand curve and watch the synced right triangle convert algebraic radicals into clean angle θ geometry.',
    component: lazy(() => import('./trig-substitution')),
  },
  'partial-fractions': {
    id: 'partial-fractions',
    title: 'Partial Fractions: Pole Decomposition Lab',
    subtitle:
      'Tune residues A and B on two simple poles until A/(x−r₁) + B/(x−r₂) reconstructs the target rational curve height-for-height.',
    component: lazy(() => import('./partial-fractions')),
  },
  'integration-strategies': {
    id: 'integration-strategies',
    title: 'Integration Strategy Spotlight',
    subtitle:
      'Compare look-alike integrands side-by-side and see why one small tweak flips a problem from u-sub to arctan, partial fractions, or parts.',
    component: lazy(() => import('./integration-strategies')),
  },
  'numerical-integration': {
    id: 'numerical-integration',
    title: 'Numerical Integration: Midpoint, Trapezoid & Simpson',
    subtitle:
      "Watch Simpson's Rule replace flat tops and straight chords with osculating parabolas—crushing error at O(n⁻⁴).",
    component: lazy(() => import('./numerical-integration')),
  },
  'improper-integrals': {
    id: 'improper-integrals',
    title: 'Improper Integrals: The p = 1 Knife-Edge',
    subtitle:
      'Slide exponent p across 1.0 for both infinite tails ∫₁^∞ x⁻ᵖ dx and vertical blow-ups ∫₀¹ x⁻ᵖ dx to see why convergence flips sides.',
    component: lazy(() => import('./improper-integrals')),
  },
  'diff-eq-basics': {
    id: 'diff-eq-basics',
    title: 'Differential Equations: Slope Verification & Solution Families',
    subtitle:
      "Drag initial point (x₀, y₀) anywhere on the plane and watch y'(x₀) match F(x₀, y₀) tangent tick for tangent tick.",
    component: lazy(() => import('./diff-eq-basics')),
  },
  'direction-fields-euler': {
    id: 'direction-fields-euler',
    title: "Direction Fields & Euler's Method",
    subtitle:
      'Drag initial point (x₀, y₀) and adjust Euler step size h to watch discrete tangent hops hug—or drift off—the true flow curve.',
    component: lazy(() => import('./direction-fields-euler')),
  },
  'separable-equations': {
    id: 'separable-equations',
    title: 'Separable ODEs: Equilibria & Finite-Time Blow-Up',
    subtitle:
      "Drag initial height y₀ across equilibrium barriers where dy/dx = 0—and see why y' = k y² escapes to infinity in finite time.",
    component: lazy(() => import('./separable-equations')),
  },
  'logistic-equation': {
    id: 'logistic-equation',
    title: 'The Logistic Equation & Phase Line',
    subtitle:
      'Connect the phase parabola dy/dt = r·y(1 − y/K) on the left to S-curves on the right—and see why growth peaks at K/2.',
    component: lazy(() => import('./logistic-equation')),
  },
  'first-order-linear': {
    id: 'first-order-linear',
    title: 'First-Order Linear ODEs: Transient + Steady State',
    subtitle:
      'Watch every initial value y₀ shed its transient C·e^(−at) and funnel onto the single particular forcing response.',
    component: lazy(() => import('./first-order-linear')),
  },
  'sequences-convergence': {
    id: 'sequences-convergence',
    title: 'Sequences & The ε-Tail Corridor',
    subtitle:
      'Tighten the horizontal ε-band around limit L and find threshold N beyond which every discrete term (n, aₙ) lives inside the band.',
    component: lazy(() => import('./sequences-convergence')),
  },
  'infinite-series-partials': {
    id: 'infinite-series-partials',
    title: 'Infinite Series: Terms aₙ vs. Partial Sums S_N',
    subtitle:
      'Compare term size aₙ against running partial sums S_N—tile a unit square for geometric series, watch telescoping cancel, and see harmonic diverge.',
    component: lazy(() => import('./infinite-series-partials')),
  },
  'divergence-integral-tests': {
    id: 'divergence-integral-tests',
    title: 'Divergence & Integral Tests: Staircase Sandwich',
    subtitle:
      'Slide rectangles left vs. right against ∫₁ᴺ x⁻ᵖ dx to trap the p-series sum between exact integrals—and spot non-zero tails.',
    component: lazy(() => import('./divergence-integral-tests')),
  },
  'comparison-tests': {
    id: 'comparison-tests',
    title: 'Direct & Limit Comparison Tests',
    subtitle:
      'Trap target terms aₙ beneath a convergent benchmark bₙ—or use Limit Comparison when Direct Comparison points the wrong way.',
    component: lazy(() => import('./comparison-tests')),
  },
  'alternating-series': {
    id: 'alternating-series',
    title: 'Alternating Series & Ping-Pong Error Bounds',
    subtitle:
      'Watch partial sums hop left and right by shrinking steps bₙ, trapping the true infinite sum inside [S₂ₖ, S₂ₖ₋₁].',
    component: lazy(() => import('./alternating-series')),
  },
  'ratio-root-tests': {
    id: 'ratio-root-tests',
    title: 'Ratio & Root Tests: The L = 1 Threshold',
    subtitle:
      'Plot |a_{n+1}/aₙ| and |aₙ|^(1/n) across n against the horizontal L = 1 line to see why factorials beat exponentials while p-series hit L = 1.',
    component: lazy(() => import('./ratio-root-tests')),
  },
  'power-series-convergence': {
    id: 'power-series-convergence',
    title: 'Power Series & Interval of Convergence',
    subtitle:
      'Increase polynomial degree N while dragging x across the interval (a − R, a + R) to see convergence inside, divergence outside, and boundary drama.',
    component: lazy(() => import('./power-series-convergence')),
  },
  'power-series-operations': {
    id: 'power-series-operations',
    title: 'Term-by-Term Power Series Operations',
    subtitle:
      'Start from 1/(1−x) = ∑ xⁿ and watch substitution, differentiation, and integration generate arctan(x), ln(1−x), and 1/(1−x)².',
    component: lazy(() => import('./power-series-operations')),
  },
  'taylor-polynomials': {
    id: 'taylor-polynomials',
    title: 'Taylor & Maclaurin Polynomial Approximations',
    subtitle:
      'Add one derivative-matched term at a time (degree 0 → 11) and drag the expansion center a to watch Tₙ(x) hug the curve.',
    component: lazy(() => import('./taylor-polynomials')),
  },
  'working-with-taylor-series': {
    id: 'working-with-taylor-series',
    title: 'Taylor Remainder & Non-Elementary Integrals',
    subtitle:
      'Design a polynomial meeting a target tolerance ε on [−M, M], or integrate e^(−t²) and sin(t)/t where no elementary antiderivative exists.',
    component: lazy(() => import('./working-with-taylor-series')),
  },
  'parametric-curves': {
    id: 'parametric-curves',
    title: 'Parametric Curves: Two Graphs, One Moving Point',
    subtitle:
      'One graph sets how far across the point is, the other sets how high. Drag the point or either graph and see how the pair makes the curve.',
    component: lazy(() => import('./parametric-curves')),
  },
  'parametric-calculus': {
    id: 'parametric-calculus',
    title: 'Calculus of Parametric Curves: Slope, Length & Area',
    subtitle:
      'One moving point has a horizontal rate and a vertical rate. Divide them for slope, combine them for length, or use one to sweep out area.',
    component: lazy(() => import('./parametric-calculus')),
  },
  'polar-coordinates': {
    id: 'polar-coordinates',
    title: 'Polar Coordinates: Bend a Graph into a Polar Curve',
    subtitle:
      'Bend the graph of r(θ) until its θ-axis closes to a point. Each bar becomes a spoke of the same length, and negative bars point backward.',
    component: lazy(() => import('./polar-coordinates')),
  },
  'polar-area-wedges': {
    id: 'polar-area-wedges',
    title: 'Polar Area: Every Wedge Is a Bar',
    subtitle:
      'Carry a wedge onto the graph of ½r² and polar area becomes an ordinary Riemann sum.',
    component: lazy(() => import('./polar-area-wedges')),
  },
  'polar-arc-length': {
    id: 'polar-arc-length',
    title: 'Polar Arc Length: Pythagoras on a Polar Grid',
    subtitle:
      'Magnify one small step along a polar curve. Its hypotenuse sets the height of a graph whose area is the curve’s length.',
    component: lazy(() => import('./polar-arc-length')),
  },
  'conic-sections': {
    id: 'conic-sections',
    title: 'Conic Sections: One Cone, One Plane, Four Curves',
    subtitle:
      'Tilt a cone against a level plane and watch the cut change from circle to ellipse, parabola and hyperbola, with its true shape directly below.',
    component: lazy(() => import('./conic-sections')),
  },
  'vectors-2d': {
    id: 'vectors-2d',
    title: '2D Vectors: Tip-to-Tail, Parallelogram & Unit Scaling',
    subtitle:
      'Drag vector heads u and v directly on the plane to see addition, subtraction, and scalar stretch geometrically.',
    component: lazy(() => import('./vectors-2d')),
  },
  'vectors-3d': {
    id: 'vectors-3d',
    title: '3D Vectors, Coordinate Box & Sphere of Radius r',
    subtitle:
      'Orbit in 3D as x, y, z assemble a rectangular prism whose space diagonal √(x²+y²+z²) builds via two Pythagoras steps.',
    component: lazy(() => import('./vectors-3d')),
  },
  'dot-product-projection': {
    id: 'dot-product-projection',
    title: 'Dot Product & Orthogonal Shadow Projection',
    subtitle:
      'Swing v past 90° from u to watch its orthogonal shadow shrink through zero and flip negative.',
    component: lazy(() => import('./dot-product-projection')),
  },
  'cross-product-area': {
    id: 'cross-product-area',
    title: 'Cross Product: Oriented Area & Right-Hand Normal',
    subtitle:
      'Adjust u and v in 3D and swap their order to see |u × v| match parallelogram area while the normal flips sign.',
    component: lazy(() => import('./cross-product-area')),
  },
  'lines-planes-3d': {
    id: 'lines-planes-3d',
    title: 'Lines, Planes & Normal Vectors in Space',
    subtitle:
      'Pivot normal n to tilt a plane in 3D, slide t along a line to pierce it, and drop the perpendicular distance to a point.',
    component: lazy(() => import('./lines-planes-3d')),
  },
  'quadric-surfaces': {
    id: 'quadric-surfaces',
    title: 'Quadric Surfaces & Trace Cross-Sections',
    subtitle:
      'Orbit all six canonical quadric surfaces and slide a horizontal or vertical cutting plane to reveal their conic traces.',
    component: lazy(() => import('./quadric-surfaces')),
  },
  'cylindrical-spherical-coords': {
    id: 'cylindrical-spherical-coords',
    title: 'Cylindrical (r, θ, z) vs. Spherical (ρ, θ, φ) Coordinates',
    subtitle:
      'Move a single point P in 3D space and toggle coordinate cages to see how cylinders and spheres address the same location.',
    component: lazy(() => import('./cylindrical-spherical-coords')),
  },
  'space-curves-3d': {
    id: 'space-curves-3d',
    title: 'Space Curves & Coordinate-Plane Shadows',
    subtitle:
      'Trace a 3D space curve r(t) while projecting its shadows onto the floor (xy) and walls (xz, yz) to see 1D harmonics weave into 3D.',
    component: lazy(() => import('./space-curves-3d')),
  },
  'vector-func-calculus': {
    id: 'vector-func-calculus',
    title: 'Calculus of Vector-Valued Functions: Secant Chord → Tangent',
    subtitle:
      "Shrink Δt toward 0 along a space curve and watch the scaled chord (r(t+Δt) − r(t))/Δt align with velocity r'(t).",
    component: lazy(() => import('./vector-func-calculus')),
  },
  'curvature-osculating': {
    id: 'curvature-osculating',
    title: 'Arc Length & Curvature: The Osculating Circle',
    subtitle:
      'Slide along curves to feel tight bends shrink the kissing osculating circle radius R = 1/κ while straight stretches send R → ∞.',
    component: lazy(() => import('./curvature-osculating')),
  },
  'motion-tnb-frame': {
    id: 'motion-tnb-frame',
    title: 'Motion in Space: Tangential vs. Normal Acceleration',
    subtitle:
      'Watch a moving particle split total acceleration a into speed-changing a_T T and path-bending a_N N inside its Frenet TNB frame.',
    component: lazy(() => import('./motion-tnb-frame')),
  },
  'multivariable-surfaces-contours': {
    id: 'multivariable-surfaces-contours',
    title: 'Surfaces z = f(x, y) & Topographic Level Curves',
    subtitle:
      'Sweep a horizontal plane z = c through a 3D terrain and watch its intersection slice light up live on the 2D contour map.',
    component: lazy(() => import('./multivariable-surfaces-contours')),
  },
  'multivariable-limits-paths': {
    id: 'multivariable-limits-paths',
    title: '2D Limits: Why Path-Dependence Breaks a Limit',
    subtitle:
      "Approach the origin along rays y = mx or parabolas y = kx² to discover why matching along every straight line still isn't enough.",
    component: lazy(() => import('./multivariable-limits-paths')),
  },
  'partial-derivatives-slices': {
    id: 'partial-derivatives-slices',
    title: 'Partial Derivatives as Freeze-Frame Slope Slices',
    subtitle:
      'Freeze y = y₀ to slice a 3D surface lengthwise and measure f_x, or freeze x = x₀ to slice sideways for f_y.',
    component: lazy(() => import('./partial-derivatives-slices')),
  },
  'tangent-plane-approx': {
    id: 'tangent-plane-approx',
    title: 'Tangent Planes & Linear Approximation dz vs. Δz',
    subtitle:
      'Compare exact surface jump Δz against tangent-plane prediction dz = f_x Δx + f_y Δy, then zoom in until curvature melts away.',
    component: lazy(() => import('./tangent-plane-approx')),
  },
  'multivariable-chain-rule': {
    id: 'multivariable-chain-rule',
    title: 'Multivariable Chain Rule Along a Moving Path',
    subtitle:
      'Scrub parameter t along a path (x(t), y(t)) crossing level contours and split dz/dt into x-channel and y-channel contributions.',
    component: lazy(() => import('./multivariable-chain-rule')),
  },
  'directional-derivative-gradient': {
    id: 'directional-derivative-gradient',
    title: 'Directional Derivatives & Steepest Ascent (Gradient)',
    subtitle:
      'Spin your compass heading u on the 2D contour map to slice the 3D terrain and feel why ∇f points straight up the steepest grade.',
    component: lazy(() => import('./directional-derivative-gradient')),
  },
  'multivariable-extrema-saddle': {
    id: 'multivariable-extrema-saddle',
    title: 'Local Extrema, Saddle Points & Second Derivative Test D',
    subtitle:
      'Inspect curvature along two axes and watch how D = f_xx f_yy − f_xy² classifies bowls, domes, and saddle passes.',
    component: lazy(() => import('./multivariable-extrema-saddle')),
  },
  'lagrange-multipliers': {
    id: 'lagrange-multipliers',
    title: 'Lagrange Multipliers: Tangent Contours & Collinear Gradients',
    subtitle:
      'Slide point P directly along a constraint curve g(x,y) = k until level contours kiss the path tangentially and ∇f = λ∇g.',
    component: lazy(() => import('./lagrange-multipliers')),
  },
  'double-integral-rect': {
    id: 'double-integral-rect',
    title: 'Double Integrals & Fubini Riemann Volume Boxes',
    subtitle:
      "Subdivide a rectangle into m × n pillars under z = f(x,y) and slice along x vs. y to feel Fubini's iterated equality.",
    component: lazy(() => import('./double-integral-rect')),
  },
  'double-integral-general': {
    id: 'double-integral-general',
    title: 'General Regions D: Flipping dy dx ↔ dx dy',
    subtitle:
      'Toggle Type I (vertical) and Type II (horizontal) scan strips across the same region D to see the bounds invert while the area/integral holds.',
    component: lazy(() => import('./double-integral-general')),
  },
  'double-integral-polar': {
    id: 'double-integral-polar',
    title: 'Polar Double Integrals: Why dA = r dr dθ',
    subtitle:
      'Drag a polar sector patch radially outward to watch outer arcs stretch proportional to r—explaining the extra factor r in r dr dθ.',
    component: lazy(() => import('./double-integral-polar')),
  },
  'triple-integral-box': {
    id: 'triple-integral-box',
    title: 'Triple Integrals: Slicing 3D Solids Into Slabs & Pillars',
    subtitle:
      'Peel a 3D tetrahedron, box, or parabolic dome with a movable z-slab and y-rib to watch nested bounds trace 3D → 2D → 1D.',
    component: lazy(() => import('./triple-integral-box')),
  },
  'triple-integral-cyl-sph': {
    id: 'triple-integral-cyl-sph',
    title: '3D Volume Elements: Cylindrical vs. Spherical Voxels',
    subtitle:
      'Slide (r, θ, z) or (ρ, θ, φ) and watch why cylindrical voxels scale by r while spherical voxels pinch as ρ² sin φ.',
    component: lazy(() => import('./triple-integral-cyl-sph')),
  },
  'center-of-mass-3d': {
    id: 'center-of-mass-3d',
    title: 'Lamina Centers of Mass & Moments of Inertia',
    subtitle:
      'Tilt the variable density ρ(x,y) across triangles, semicircles, and L-plates to pull the balance point (x̄, ȳ) and shift inertia.',
    component: lazy(() => import('./center-of-mass-3d')),
  },
  'jacobian-change-of-vars': {
    id: 'jacobian-change-of-vars',
    title: 'Change of Variables & The Jacobian Area Stretch',
    subtitle:
      'Move a unit-grid square on the (u, v) plane and watch T(u, v) shear, rotate, and scale it into a parallelogram of area |det J|.',
    component: lazy(() => import('./jacobian-change-of-vars')),
  },
  'vector-fields-flow': {
    id: 'vector-fields-flow',
    title: '2D Vector Fields & Interactive Flowline Tracers',
    subtitle:
      'Click anywhere in a vector field to release tracer particles riding F(x, y) and reveal sources, vortices, saddles, and gradients.',
    component: lazy(() => import('./vector-fields-flow')),
  },
  'line-integrals-work': {
    id: 'line-integrals-work',
    title: 'Line Integrals ∫ F · dr as Cumulative Tailwind vs. Headwind',
    subtitle:
      'Shape a path C from A to B through a force field and watch where F helps (F·T > 0) versus fights (F·T < 0) motion.',
    component: lazy(() => import('./line-integrals-work')),
  },
  'conservative-fields-potential': {
    id: 'conservative-fields-potential',
    title: 'Conservative Fields: Path Independence & Potential φ(B) − φ(A)',
    subtitle:
      'Bend two competing paths between A and B: work stays locked at φ(B) − φ(A) in conservative fields, but diverges in a vortex.',
    component: lazy(() => import('./conservative-fields-potential')),
  },
  'greens-theorem-circulation': {
    id: 'greens-theorem-circulation',
    title: "Green's Theorem: Canceling Interior Loops → Boundary Circulation",
    subtitle:
      'Subdivide a region into N × N counter-clockwise micro-cells and watch shared interior edges cancel pair-for-pair until only ∂D remains.',
    component: lazy(() => import('./greens-theorem-circulation')),
  },
  'divergence-curl-probe': {
    id: 'divergence-curl-probe',
    title: 'Divergence & Curl Interactive Probe Lab',
    subtitle:
      'Drag a tiny ring and spinning paddlewheel across sources, sinks, vortices, and shear flows to measure local outflow and spin.',
    component: lazy(() => import('./divergence-curl-probe')),
  },
  'surface-integrals-flux': {
    id: 'surface-integrals-flux',
    title: 'Surface Integrals & Oriented Flux Across 3D Surfaces',
    subtitle:
      'Tilt wind F or curve a 3D surface patch and inspect every normal n · F tile to see how alignment drives total flux.',
    component: lazy(() => import('./surface-integrals-flux')),
  },
  'stokes-theorem-curl-loop': {
    id: 'stokes-theorem-curl-loop',
    title: "Stokes' Theorem: Morph the Dome, Keep the Boundary Fixed",
    subtitle:
      'Inflate a flat disk into a tall dome above a fixed boundary loop C and watch ∬ (curl F)·dS stay locked to ∮ F·dr.',
    component: lazy(() => import('./stokes-theorem-curl-loop')),
  },
  'divergence-theorem-flux': {
    id: 'divergence-theorem-flux',
    title: 'Divergence Theorem: Boundary Shell Flux = Interior Source Sum',
    subtitle:
      'Expand a closed 3D cube or sphere inside a vector field and watch net outward shell flux match the volume integral of div F.',
    component: lazy(() => import('./divergence-theorem-flux')),
  },
  'second-order-homogeneous': {
    id: 'second-order-homogeneous',
    title: 'Second-Order Homogeneous ODEs & Characteristic Root Plane',
    subtitle:
      'Drag damping b from 0 upward and watch roots collide at critical damping b² = 4ac before splitting into underdamped spirals.',
    component: lazy(() => import('./second-order-homogeneous')),
  },
  'nonhomogeneous-resonance': {
    id: 'nonhomogeneous-resonance',
    title: 'Forced Oscillations, Beats & Resonance Blow-Up',
    subtitle:
      'Sweep driving frequency ω toward natural frequency ω₀ to trigger rhythmic beats and unbounded resonance growth when damping vanishes.',
    component: lazy(() => import('./nonhomogeneous-resonance')),
  },
  'harmonic-oscillator-apps': {
    id: 'harmonic-oscillator-apps',
    title: 'Spring-Mass-Damper Lab & Phase Portrait (x, v)',
    subtitle:
      'Pull mass m, spring k, and dashpot c while watching a live mechanical rig sync with displacement x(t) and its phase spiral.',
    component: lazy(() => import('./harmonic-oscillator-apps')),
  },
  'series-solutions-ode': {
    id: 'series-solutions-ode',
    title: 'Power Series Solutions of ODEs: Recurrence Lock-On',
    subtitle:
      'Step degree N upward to watch coefficient recurrence a_{n+2} build Airy waves and oscillators polynomial-term by polynomial-term.',
    component: lazy(() => import('./series-solutions-ode')),
  },
};

export function getVisualization(id: string | undefined): VisualizationMeta | undefined {
  if (!id) return undefined;
  return VISUALIZATION_REGISTRY[id];
}

export function getVisualizations(ids: string[] | undefined): VisualizationMeta[] {
  if (!ids || ids.length === 0) return [];
  return ids
    .map((id) => VISUALIZATION_REGISTRY[id])
    .filter((item): item is VisualizationMeta => Boolean(item));
}
