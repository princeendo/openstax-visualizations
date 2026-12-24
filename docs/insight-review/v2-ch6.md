# Calculus Volume 2, Chapter 6 — Power Series

Chapter 5 tested one numerical series at a time. Here a moving x selects the numerical series. A second control changes how many powers contribute. The last two exhibits ask what matching derivatives at a single point can tell us about a whole interval.

## Color grammar

The function or original series uses `--math-curve`. Its polynomial or transformed series uses `--math-secant`, also used for the analytical bound in §6.4. The selected point or index uses `--math-parameter`. The gap and sampled errors use `--math-tangent`. The convergence band and accumulated integral use `--math-area`. Rings, dashed lines and open or filled endpoints carry the distinctions across themes.

## §6.1 — Can the two ends behave differently?

Move x on the left and the degree on the right. The two rings share a height. The first is a point on a polynomial and the second is the same value in a sequence of partial sums. The scales change together so the selected sum stays visible even outside the interval.

Predict the endpoints for ln(1 + x). At −1 each doubling subtracts at least ½, as in §5.2. At +1 the alternating steps from §5.5 close on ln 2. The interval appears after both tests. Try the geometric series at −1, where the function is defined but the sums never settle. For the exponential the ratio tends to zero at every fixed nonzero x.

## §6.2 — What happens to a single power?

The two intervals share a probe. At −1 the geometric sums alternate between 1 and 0. Integrating from zero changes each power xᵏ into xᵏ⁺¹/(k+1), producing smaller alternating steps toward −ln 2. The radius stays 1 and the left endpoint becomes part of the interval.

Scrub the original index k. Each lower dot includes the images of the same powers as the upper dot. The rows have independent vertical scales. Differentiation removes the constant and amplifies the later jumps. Substitution of −t² followed by integration gives arctangent and includes both endpoints. Curve view distinguishes a finite partial sum outside the plotting window from a function that is undefined.

## §6.3 — What does one more order buy?

The function and polynomial sit above their selected derivatives on a common horizontal axis. Start with sine at zero and compare third derivatives. Moving from order 1 to 2 leaves the tangent line unchanged because the second derivative vanishes. At order 3 the coefficient −1/6 brings the third derivative to −1. Move the center to test which part depended on symmetry.

Return to order 0 for values and order 1 for slopes. The k-th derivative of (x − a)ᵏ at a is k!, which explains the factorial in the coefficient. With 1/(1 + x²), compare a local derivative match with the error beyond the radius of convergence.

## §6.4 — What certifies the whole interval?

Drag either edge of [−M, M]. The largest of 161 sampled absolute errors shares a vertical scale with Taylor’s bound. A ring links the sample bar to a maximizing dot, which can lie inside the interval. A failing sample disproves the claim. A passing bound certifies every point. A bound above the tolerance leaves the question open.

Try sine with M = 1 and ε = 0.01. At order 3 the largest sample is about 0.00814 while the bound is 1/24. At order 4 the polynomial and samples stay the same, but the bound falls to 1/120. The zero coefficient from §6.3 gives a better guarantee without changing the approximation.

In integral mode, move the endpoint through zero. The shaded region generates the signed integral below. Compare the numerical reference with the integrated polynomial for the Gaussian and sinc. The power rule shows how the last retained term contributes, and a negative endpoint reverses the sign.
