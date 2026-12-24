# Calculus Volume 2, Chapter 4 — Introduction to Differential Equations

The chapter starts with the tangent line from Volume 1. Each equation tells us how to turn that line as we move. The remaining sections ask how to follow it, how to measure the time along a solution and how much the starting point matters.

## Color grammar

Use `--math-curve` for the path under test, `--math-tangent` for its slope, `--math-secant` for the slope prescribed by the equation and `--math-parameter` for the initial condition. The prescribed slope is dashed so students can still see the solid tangent underneath when the two coincide.

## §4.1 — Does the tangent line solve the equation?

The previous exhibit checked a known solution only at its starting point. The two slopes always agreed. Start instead with a familiar candidate, the straight tangent line. Slide the ring along it to compare the line's slope with the short field tick extended through the ring. Then switch to the solution at the same x when visible.

For y′ = 0.6y through (0, 1), at x = 1 the line still has slope 0.6 but its height of 1.6 demands 0.96. On the exponential the two slopes agree. Try the horizontal solution through the origin, then the horizontal tangent at the top of a circle. The last example, y′ = x − y, admits a rising straight line. Moving its start breaks the agreement.

## §4.2 — Where do you turn?

Keep the tangent from §4.1 for one unit. With y′ = x − y and a start at (0, 2), the slope is −2. One whole step lands at (1, 0). Predict where two half steps will land, then trace them while the original path stays dashed. Halfway across, the first step lands at (0.5, 1). The field there gives −0.5, so the second step drops only 0.25. The triangle shows the horizontal step and the signed rise. Reveal the solution to check both estimates at a common x.

Try the straight solution from §4.1, where even a large step works. Starting below zero in exponential growth reverses the usual underestimate. A cosine forcing makes students locate the step where the field changes direction.

## §4.3 — Which doubling takes longer?

Fold one integral below the x-axis and the other beside the y-axis. Each unit of area occupies the same number of pixels in both places. Drag on either side and follow the guides to the point on the solution where the two areas agree. Darker shading marks the second doubling.

For y′ = y, each doubling adds ln 2 to x. For y′ = y² the second strip under 1/y² has only half the area of the first, and the total width approaches 1. For y′ = xy, the two strips under 1/y have equal areas again, but the growing triangle underneath the graph needs less extra width. Start at zero to see the constant solution lost in division.

## §4.4 — When does a population grow fastest?

The population axis runs through both pictures. Slide along the solution or up its reachable heights on the rate parabola. The horizontal bar on the left has exactly the length of the vertical rise on the tangent. As in §4.2, the rise is the slope times the time step. For steep decay the display shortens the step on both sides and shows its value.

Predict where growth peaks before revealing the halfway line. The widest positive bar occurs at K/2. A start between K/2 and K grows more slowly as population increases. At K the bar vanishes. Above K the bar points left, the tangent slopes down and the distance to K shrinks.

## §4.5 — Can you undo the shrinking?

Give two solutions different starting heights and the same forcing. Copy their vertical gap to the same time in the lower graph, using the same scale. Change the forcing from constant to wave to ramp. The shapes change together while the gap follows the same decay.

Test three multipliers. The negative exponent shrinks the gap again. The positive exponent restores its starting length at every time. Subtracting the equations gives D′ = −aD for the gap D. The product rule explains why this same multiplier turns the left side of the original equation into a single derivative.

## Reading the marks

In §4.2 the solid tangent segments form Euler’s path. In §§4.3 and 4.5, `--math-area` carries the equal areas and the copied gap. In §4.4 the prescribed rate and the corresponding rise share `--math-secant`. In §4.5 the same accent marks the dashed rescaled gap.
