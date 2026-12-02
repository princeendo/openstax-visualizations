import { activity, problem as p, type Activity } from './types';

export { diagrams2 as diagrams } from './diagrams-2';

export const volume2: Record<string, Activity> = {
  '3.1': activity(
    p('For ∫ x eˣ dx, which factor would you differentiate and which would you integrate?', [
      ['Differentiate x and integrate eˣ', 'The remaining integrand is 1·eˣ, simpler than the original.'],
      ['Differentiate eˣ and integrate x', 'The remaining integrand is (x²/2)eˣ, increasing the polynomial degree.'],
    ], 'Integration by parts gives x eˣ − eˣ + C. Choose a differentiated factor that becomes simpler.'),
    p('For ∫ ln x dx on x > 0, what second factor would you make explicit?', [
      ['Use 1 as the factor to integrate', 'Take u = ln x and dv = dx. Then v du = x·dx/x = dx.'],
      ['Treat ln x as the factor to integrate', 'This starts by requiring the antiderivative you are trying to find.'],
    ], 'The boundary term is x ln x and the remaining integral is x, giving x ln x − x + C.'),
  ),
  '3.2': activity(
    p('For ∫ sin³x cos²x dx, which factor would you peel off for a substitution?', [
      ['Peel off sin x', 'The remaining sin²x becomes 1 − cos²x, and −sin x dx is d(cos x).'],
      ['Peel off cos x', 'With u = sin x, one leftover cosine remains. It does not become a polynomial in u by the same identity.'],
      ['Peel off neither', 'The original product still mixes sine and cosine.'],
    ], 'Choosing u = cos x turns the integral into −∫ (1 − u²)u² du.'),
    p('Switch to ∫ sin²x cos²x dx. What would you try with both powers even?', [
      ['Use double-angle identities', 'The product is sin²(2x)/4, then (1 − cos 4x)/8.'],
      ['Peel off a single sine', 'The remaining sine has odd power, so rewriting sin² in terms of cosine no longer removes it.'],
    ], 'The power-reduction identity gives a constant and a cosine that integrate directly.'),
  ),
  '3.3': activity(
    p('Which substitution makes the radicand of √(9 − x²) a square?', [
      ['x = 3 sin θ', '9 − x² becomes 9(1 − sin²θ) = 9 cos²θ.'],
      ['x = 3 tan θ', 'This gives 9(1 − tan²θ). The secant identity needs a plus sign.'],
    ], 'Choose −π/2 ≤ θ ≤ π/2 so cos θ ≥ 0. The radical is then 3 cos θ.'),
    p('The radicand changes to 9 + x². Which substitution now removes the radical?', [
      ['x = 3 sin θ', 'The radicand becomes 9(1 + sin²θ), without a matching square identity.'],
      ['x = 3 tan θ', '9(1 + tan²θ) becomes 9 sec²θ.'],
    ], 'On −π/2 < θ < π/2, sec θ is positive, giving radical 3 sec θ.'),
  ),
  '3.4': activity(
    p('For 1/[x(x + 1)], which denominators would you try in a partial fraction decomposition?', [
      ['x and x + 1', 'Recombining gives numerator A(x + 1) + Bx. Matching the constant gives A = 1.'],
      ['x² and x + 1', 'A nonzero term with x² would introduce a double pole absent in the target.'],
    ], 'The x coefficient requires A + B = 0, so 1/[x(x + 1)] = 1/x − 1/(x + 1).'),
    p('The denominator is now x²(x + 1). What terms let you match the numerator?', [
      ['A/x + B/(x + 1)', 'Clearing denominators leaves a numerator divisible by x, so it cannot be 1.'],
      ['A/x + B/(x + 1) + C/x²', 'The x² term in the denominator gives C(x + 1) on top, which can supply the constant.'],
    ], 'Matching coefficients gives A = −1, B = 1, and C = 1. Include every power of the repeated linear factor.'),
  ),
  '3.5': activity(
    p('Compare 1/(1 + x²) and x/(1 + x²). Which feature would change the first line of work?', [
      ['Select x dx on the second', 'It supplies half the differential of 1 + x².'],
      ['Use the denominator on the first', 'Its differential contains 2x dx, which the numerator does not supply.'],
      ['Recognize 1/(1 + x²) directly', 'It is the derivative of arctan x.'],
    ], 'The first gives arctan x + C. The second gives ½ ln(1 + x²) + C. The numerator decides which route simplifies.'),
    p('Try exponent substitution for $xe^{-x^2}$ and $xe^{-x}$. Which would you keep?', [
      ['Keep it for the quadratic exponent', 'Its differential is −2x dx, so the integral reduces to a constant times ∫ eᵘ du.'],
      ['Keep it for the linear exponent', 'With u = −x the factor x becomes −u. The product remains.'],
      ['Try parts for the linear exponent', 'Differentiating x gives 1, so only an exponential remains in the next integral.'],
    ], 'The quadratic case gives −$e^{-x^2}/2$ + C. Parts gives −$(x+1)e^{-x}$ + C in the linear case.'),
  ),
  '3.6': activity(
    p('Approximate the area under x² on [0, 2] with two equal subintervals. What would you fit?', [
      ['Midpoint rectangles', 'The heights are 0.25 and 2.25, for total 2.5.'],
      ['Chords', 'The trapezoidal sum is 3. The chords sit above this convex curve.'],
      ['One interpolating parabola', 'Simpson’s sum is (0 + 4·1 + 4)/3 = 8/3.'],
    ], 'Here the interpolating parabola is the original function, so Simpson’s sum is exact.'),
    p('Now fit the Simpson parabola to x³ at 0, 1, and 2. How do the signed errors combine?', [
      ['They cancel', 'The cubic minus the fit is x(x − 1)(x − 2), with opposite signs on the two halves.'],
      ['One sign dominates', 'The two error lobes have equal size by reflection around x = 1.'],
    ], 'Simpson’s sum and the exact integral both give 4. The cancellation here extends Simpson’s exactness to cubics.'),
  ),
  '3.7': activity(
    p('For the integral of 1/x from −1 to 1, how should you shrink a gap around the singularity at zero?', [
      ['Shrink the two sides symmetrically', 'The truncated areas cancel for every equal cutoff. That computes a principal value.'],
      ['Take independent one-sided limits', 'The integral on the left tends to −∞ and the one on the right to +∞.'],
    ], 'An ordinary improper integral requires both one-sided integrals to converge. Here the integral diverges.'),
    p('For the integral of 1/√x on [0, 1], where do you need a cutoff?', [
      ['Only at the lower endpoint', 'The integral from ε to 1 is 2 − 2√ε.'],
      ['At both endpoints', 'The upper endpoint has finite height and needs no limiting process.'],
    ], 'The one required limit is finite, with value 2. An unbounded integrand can have finite area.'),
  ),
  '4.1': activity(
    p('Given y′ = −x/y and y(0) = 2, choose a solution graph from x² + y² = 4.', [
      ['Upper semicircle', 'At x = 0 its y-value is 2. Implicit differentiation gives y′ = −x/y.'],
      ['Lower semicircle', 'It solves the differential equation where y < 0, but passes through (0, −2).'],
      ['Whole circle', 'Most inputs have two heights, so the whole circle is a relation.'],
    ], 'The solution is y = √(4 − x²) on (−2, 2). The equation is undefined where y = 0.'),
    p('Change the initial point to (0, −2). Which graph and interval work now?', [
      ['Lower branch, −2 < x < 2', 'Its value at zero is −2 and its height stays away from 0 in the open interval.'],
      ['Lower branch, including x = ±2', 'At those endpoints y = 0 and the differential equation is undefined.'],
    ], 'The new solution is −√(4 − x²). The maximal open interval stays (−2, 2).'),
  ),
  '4.2': activity(
    p('For y′ = x + y from (0, 1), take one forward Euler step of size 1/2. Which slope tick do you use?', [
      ['The starting tick', 'At (0, 1) the slope is 1, giving the step (0.5, 0.5).'],
      ['The ending tick', 'The ending height is still unknown, so this would require a different update rule.'],
      ['A horizontal tick', 'That gives no rise despite the positive initial slope.'],
    ], 'Forward Euler follows the current tick and lands at (0.5, 1.5).'),
    p('Use two steps of size 1/4 instead. Where is the second slope sampled?', [
      ['At (0.25, 1.25)', 'The first step lands here, giving slope 0.25 + 1.25 = 1.5.'],
      ['At (0, 1) again', 'This reuses slope 1 and misses the change after moving.'],
    ], 'The second rise is 1.5/4 = 0.375, so the final height is 1.625.'),
  ),
  '4.3': activity(
    p('To separate y′ = y(1 − y), divide by y(1 − y). Which solutions should you check before dividing?', [
      ['y = 0 and y = 1', 'Each makes the right side 0 and is a constant solution.'],
      ['Only y = 0', 'The factor 1 − y can also vanish.'],
      ['No special values', 'Dividing by a factor removes any solution where that factor is identically zero.'],
    ], 'Save both equilibria. On intervals where y(1 − y) is nonzero, separate as dy/[y(1 − y)] = dx.'),
    p('Which constant solution could disappear when separating y′ = (y − 2)²?', [
      ['y = 2', 'Substitution makes both sides zero.'],
      ['y = 0', 'Its derivative is 0, but the right side is 4.'],
    ], 'Dividing by (y − 2)² excludes the equilibrium y = 2, which must be restored separately.'),
  ),
  '4.4': activity(
    p('For P′ = kP(1 − P/K) with k, K > 0, predict the next direction at K/2 and 3K/2.', [
      ['Use the sign of P′', 'The final factor is positive at K/2 and negative at 3K/2.'],
      ['Use the sign of P', 'Both populations are positive, but they are on opposite sides of capacity.'],
    ], 'The smaller population increases and the larger one decreases, both toward K.'),
    p('Start exactly at 0 or K. What happens, and how do nearby positive starts behave?', [
      ['Both stay put. Check nearby starts.', 'Near zero a small positive population grows away. Near K the phase arrows point inward.'],
      ['Zero starts growing and K stays put', 'At zero the factor P makes the growth rate exactly zero.'],
    ], 'Both are equilibria. On the nonnegative population domain, 0 is unstable and K is attracting.'),
  ),
  '4.5': activity(
    p('For y′ + 2y = 1, which multiplier makes the left side a single product derivative?', [
      ['Multiply by $e^{2t}$', 'Differentiating $e^{2t}y$ produces $e^{2t}y^\\prime+2e^{2t}y$.'],
      ['Multiply by $e^{-2t}$', 'Its product derivative has a minus sign on the 2y term.'],
    ], 'The equation becomes ($e^{2t}y$)′ = $e^{2t}$, giving y = 1/2 + $Ce^{-2t}$.'),
    p('Change the equation to y′ − 2y = 1. Which multiplier works now?', [
      ['$e^{-2t}$', 'Its derivative supplies −2$e^{-2t}$ and matches the left side.'],
      ['$e^{2t}$', 'The resulting product rule supplies the wrong sign for the y term.'],
    ], 'Integration gives y = −1/2 + $Ce^{2t}$. The homogeneous term now grows as t increases.'),
  ),
  '5.1': activity(
    p('For aₙ = (−1)ⁿ/n, what would show that the tail stays inside the open band |aₙ| < 0.1?', [
      ['Mark the entire tail from n = 11', 'For every n ≥ 11, 1/n ≤ 1/11 < 0.1.'],
      ['Mark a point at n = 10', 'The term is on the excluded boundary with magnitude 0.1.'],
      ['Sample n = 12 only', 'That point is inside, but the single sample supplies no bound for later terms.'],
    ], 'The decreasing bound 1/n controls every term once n ≥ 11.'),
    p('Now take aₙ = (1 + (−1)ⁿ)/n. What index starts a tail entirely within the same band?', [
      ['n = 1', 'The odd term at 1 is zero, but the term at 2 is 1.'],
      ['n = 20', 'The even term at 20 is 0.1, exactly on the boundary.'],
      ['n = 21', 'Odd terms vanish and the remaining even terms are at most 2/22.'],
    ], 'The last violating term is at n = 20, so the first acceptable tail starts at 21.'),
  ),
  '5.2': activity(
    p('For ∑ 1/n starting at n = 1, which observation could prove continued growth arbitrarily far into the series?', [
      ['Inspect one next term', 'The next term is small for large n, a fact shared by convergent positive series.'],
      ['Read a finite running total', 'The displayed sum gives a lower bound, without telling you how much remains.'],
      ['Group between powers of two', 'From 2ᵏ⁻¹ + 1 through 2ᵏ, there are 2ᵏ⁻¹ terms, each at least 1/2ᵏ.'],
    ], 'Every block adds at least 1/2. Infinitely many such blocks make the partial sums unbounded.'),
    p('For ∑ 2⁻ⁿ from n = 1, what structure gives a finite sum?', [
      ['Use the common ratio 1/2', 'The Nth partial sum is 1 − 2⁻ᴺ.'],
      ['Use the fact that each term shrinks', 'That happens in the harmonic series too. It leaves the sum unsettled.'],
    ], 'The leftover 2⁻ᴺ tends to zero, so the geometric series sums to 1.'),
  ),
  '5.4': activity(
    p('Choose a benchmark for ∑ 1/(n² + 2) that can prove convergence.', [
      ['Use 1/n² as an upper bound', 'The target terms sit below the terms of this convergent p-series.'],
      ['Use 1/n as an upper bound', 'The inequality holds, but the larger series diverges and comparison is inconclusive.'],
      ['For 1/(n² − n/2), try a ratio instead', 'These terms sit above 1/n², but their ratio with it tends to 1. An upper bound of 2/n² also works.'],
    ], 'A convergent upper bound or a positive finite limiting ratio with a convergent benchmark proves convergence.'),
    p('For ∑ 1/(2n + 1), which comparison can prove divergence?', [
      ['Upper bound by 1/n', 'The inequality holds, but a smaller series can converge while the larger one diverges.'],
      ['Lower bound by 1/(3n)', 'For n ≥ 1, 2n + 1 ≤ 3n, so the target dominates a divergent series.'],
      ['Limit comparison with 1/n', 'Their term ratio tends to 1/2, positive and finite.'],
    ], 'Either of the last two comparisons ties the result to divergence of the harmonic series.'),
  ),
  '5.5': activity(
    p('Compare ∑ (−1)ⁿ⁻¹/n and ∑ (−1)ⁿ⁻¹/n². Would you keep the signs or take absolute values?', [
      ['Keep their signs', 'Both magnitudes decrease to zero, so the alternating partial sums form shrinking brackets.'],
      ['Take absolute values', 'This gives the divergent harmonic series and the convergent p-series with p = 2.'],
    ], 'Both original series converge. The first converges conditionally and the second absolutely.'),
    p('For ∑ (−1)ⁿ n/(n + 1), what feature of the terms matters before applying the alternating-series test?', [
      ['Check the magnitudes', 'The magnitudes tend to 1. The signed terms fail to approach zero.'],
      ['Check only the alternating signs', 'The signs alternate, but the jumps between partial sums stay large.'],
    ], 'The term test proves divergence. Alternation cannot overcome the failure of the terms to vanish.'),
  ),
  '5.6': activity(
    p('On ∑ 3ⁿ/n! and ∑ (n/(2n + 1))ⁿ, which operation simplifies each term structure?', [
      ['Take successive-term ratios', 'For 3ⁿ/n! the ratio reduces to 3/(n + 1) → 0. The second series still has powers of adjacent fractions.'],
      ['Take nth roots', 'The second becomes n/(2n + 1) → 1/2. The factorial case leaves the root of n! to estimate.'],
    ], 'Both series converge absolutely. Pick the operation that cancels the structure you see.'),
    p('For ∑ 1/n², what would you try if the ratio and root limits both equal 1?', [
      ['Use the p-series rule', 'The exponent 2 exceeds 1, giving convergence.'],
      ['Use the integral test', 'The positive decreasing function 1/x² has a finite improper integral on [1, ∞).'],
      ['Conclude divergence from the ratio limit', 'A ratio limit of 1 leaves convergence open.'],
    ], 'Both the p-series rule and the integral test reach the conclusion the ratio and root tests leave open.'),
  ),
  '6.1': activity(
    p('The ratio test gives |x| < 1 for ∑ (−1)ⁿ⁻¹xⁿ/n. Test each boundary point before marking the interval.', [
      ['Test x = 1', 'The numerical series is alternating harmonic and converges. Mark this endpoint filled.'],
      ['Test x = −1', 'The terms become −1/n, whose sum diverges. Mark this endpoint open.'],
      ['Use the ratio test at both ends', 'The limiting ratio is 1 at both places, leaving both open to further testing.'],
    ], 'The radius is 1 and the interval is (−1, 1]. Each endpoint needs its own numerical-series test.'),
    p('Drop the alternating coefficient to get ∑ xⁿ/n. Which endpoint is included now?', [
      ['x = −1', 'The numerical series alternates at −1 and is harmonic at +1.'],
      ['x = 1', 'The series at +1 now sums 1/n, which diverges.'],
    ], 'The interval becomes [−1, 1). The radius is unchanged because the magnitudes of the coefficients stay the same.'),
  ),
  '6.2': activity(
    p('Start from the geometric series for 1/(1 − x). How would you build a series for −ln(1 − x)?', [
      ['Integrate from 0 to x', 'Each xⁿ becomes xⁿ⁺¹/(n + 1), and the function side becomes −ln(1 − x).'],
      ['Differentiate', 'This builds the series for 1/(1 − x)².'],
      ['Replace x by −x', 'This builds the series for 1/(1 + x).'],
    ], 'On |x| < 1, termwise integration gives the sum of xⁿ/n for n ≥ 1.'),
    p('Build a series for 1/(1 + x²). What substitution and endpoint check would you use?', [
      ['Substitute −x² and test x = ±1', 'The resulting terms are (−1)ⁿx²ⁿ, with magnitude 1 at both endpoints.'],
      ['Substitute x² alone', 'This gives a series for 1/(1 − x²), with a different denominator.'],
    ], 'The terms fail to approach zero at both endpoints, so the interval is (−1, 1).'),
  ),
  '6.3': activity(
    p('Approximate eˣ by a quadratic near x = 1. What must match at the center?', [
      ['Match only value and slope', 'This fixes the constant and linear term but leaves curvature undetermined.'],
      ['Match value, slope, and second derivative', 'Each target equals e at the center. The quadratic coefficient must be e/2.'],
      ['Make every coefficient e', 'The quadratic term would contribute second derivative 2e at the center.'],
    ], 'Centering powers at x = 1 gives e[1 + (x − 1) + (x − 1)²/2].'),
    p('For cos x centered at zero, which terms survive through degree three?', [
      ['Constant and quadratic terms', 'The value is 1, curvature is −1, and both odd derivatives vanish at zero.'],
      ['Constant and linear terms', 'The slope is zero and the curvature is nonzero.'],
    ], 'The degree-three Taylor polynomial is 1 − x²/2, with zero cubic coefficient.'),
  ),
  '6.4': activity(
    p('On [0, 0.5], can you certify error below 0.04 for eˣ ≈ 1 + x + x²/2?', [
      ['Sample errors at a few x-values', 'A single violation can disprove the claim, but small samples do not bound all the gaps.'],
      ['Bound the third derivative', 'It is at most e^0.5, so the error is at most e^0.5(0.5)³/6 < 0.035.'],
    ], 'Taylor’s remainder gives a single bound valid at every x in the interval.'),
    p('Tighten the required error to 0.005. What change would certify it?', [
      ['Use the cubic', 'The fourth derivative is bounded by e^0.5, giving error at most e^0.5(0.5)⁴/24 < 0.0043.'],
      ['Keep the quadratic', 'At x = 0.5 its actual error already exceeds 0.005.'],
    ], 'The cubic approximation satisfies the tighter tolerance over the whole interval.'),
  ),
  '7.1': activity(
    p('For x = t² and y = t on [−2, 2], when does the point reach x = 1 and which way does it travel?', [
      ['Mark both t = −1 and t = 1', 'The point first reaches (1, −1) and later reaches (1, 1).'],
      ['Keep only t = 1', 'This captures the upper point and misses the earlier lower visit.'],
      ['Eliminate the parameter', 'The graph x = y² identifies the locus, but requires time markers for direction.'],
    ], 'Increasing t sends the particle from (4, −2) through (0, 0) to (4, 2).'),
    p('Replace y = t by y = −t on the same interval. What changes?', [
      ['The curve is traversed in reverse', 'The endpoints swap and the point (0, 0) remains in the middle.'],
      ['The curve is a different set of points', 'Eliminating t still gives x = y² with the same height range.'],
    ], 'The new parametrization gives the old point at time −t, so the locus stays fixed and direction reverses.'),
  ),
  '7.2': activity(
    p('For x = t² and y = t³ at t = 1, which quantity gives the tangent slope?', [
      ['dy/dt', 'The vertical rate is 3, with units of height per time.'],
      ['Speed', 'The velocity (2, 3) has length √13.'],
      ['(dy/dt)/(dx/dt)', 'Dividing 3 by 2 removes time and gives rise per unit of horizontal run.'],
    ], 'The tangent slope is 3/2. Doubling both velocity components by changing the clock leaves this slope fixed.'),
    p('At t = 0 the ratio is 0/0. How can you determine the tangent direction?', [
      ['Use neighboring slopes or secants', 'For t ≠ 0 the slope is 3t/2 and the secant from the origin has slope t.'],
      ['Conclude that the tangent must be vertical', 'Both velocity components vanish, so the quotient alone does not decide.'],
    ], 'Both nearby measures approach zero. The cusped curve has a horizontal tangent there.'),
  ),
  '7.3': activity(
    p('Place the point with polar coordinates (−2, π/3). How should you use the negative radius?', [
      ['Reverse the spoke', 'Travel two units along angle π/3 + π = 4π/3.'],
      ['Negate the angle only', 'Angle −π/3 points into a different quadrant.'],
      ['Move two units out along π/3', 'This places the point opposite the required point.'],
    ], 'A negative radius reverses the direction of the spoke: (−2, π/3) and (2, 4π/3) coincide.'),
    p('Which pair of representations both land at (2, −π/2)?', [
      ['(2, 3π/2) and (−2, π/2)', 'Both point down two units after accounting for full rotation or reversed radius.'],
      ['(2, π/2) and (−2, 3π/2)', 'Both land two units above the origin.'],
    ], 'A full turn leaves the spoke fixed. A half turn can be paired with a sign change in radius.'),
  ),
  '7.4': activity(
    p('For r = 2 cos θ, which interval sweeps the circle once, and what goes into a thin step’s area or length?', [
      ['Sweep −π/2 to π/2', 'The radius runs 0 → 2 → 0 and the circle is traced once.'],
      ['Sweep 0 to 2π', 'The positive and negative radius parts together trace the circle twice.'],
      ['Compare wedge area and arc length', 'Area uses r² dθ/2. Arc length combines dr and r dθ by the Pythagorean theorem.'],
    ], 'A single sweep has area π and arc length 2π. The area uses radial sectors and the length follows the moving endpoint.'),
    p('For a quarter turn at radius 2, both the edge length and sector area equal π numerically. What happens when the radius doubles?', [
      ['Length doubles and area quadruples', 'The edge follows radius times angle, and the area follows radius squared times half the angle.'],
      ['Both double', 'Only edge length depends linearly on radius.'],
    ], 'At radius 4 the edge is 2π units and the sector covers 4π square units.'),
  ),
  '7.5': activity(
    p('A focus and directrix are fixed. Which distances would you compare to test a point on the parabola?', [
      ['Focus distance and perpendicular line distance', 'The closest point on the directrix gives the perpendicular segment. Their ratio is 1 on the parabola.'],
      ['Distances to two fixed points', 'A chosen point on the directrix generally gives a longer segment and a different locus.'],
    ], 'A parabola keeps the distance to the focus equal to the shortest distance to the directrix.'),
    p('Change the ratio of focus distance to line distance to 1/2 and then 2. Which loci result?', [
      ['Ellipse, then hyperbola', 'Below 1 the locus is bounded. Above 1 the locus has two unbounded branches.'],
      ['Two differently sized parabolas', 'A parabola requires the ratio to equal 1.'],
    ], 'The focus–directrix ratio is eccentricity. A ratio of 1/2 gives an ellipse, and 2 gives a hyperbola.'),
  ),
};
