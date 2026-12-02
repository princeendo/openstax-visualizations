import { activity, problem as p, type Activity } from './types';

export { diagrams1 as diagrams } from './diagrams-1';

export const volume1: Record<string, Activity> = {
  '1.1': activity(
    p('On the circle x² + y² = 4, which probe checks whether each input x has one output?', [
      ['Place a vertical probe', 'At x = 0 it hits (0, −2) and (0, 2). The same input has two outputs.'],
      ['Place a horizontal probe', 'At y = 0 it hits (−2, 0) and (2, 0). That asks how many inputs share an output.'],
      ['Keep the upper semicircle', 'At x = 0 the vertical probe now hits only (0, 2).'],
    ], 'On the upper semicircle y = √(4 − x²) gives exactly one output for every x in [−2, 2].'),
    p('Shift the upper semicircle two units right. What inputs reach it now?', [
      ['[0, 4]', 'Both endpoints move right two units.'],
      ['[−2, 2]', 'These are the input bounds before the shift.'],
    ], 'The new height is √(4 − (x − 2)²), with a single output for every x in [0, 4].'),
  ),
  '1.2': activity(
    p('A measurement reads 2, 6, 18 at equal time intervals. Which operation suggests a simple model?', [
      ['Take successive differences', '6 − 2 = 4 and 18 − 6 = 12. A constant additive step cannot match both.'],
      ['Take successive ratios', '6/2 = 3 and 18/6 = 3. A fixed multiplier matches both steps.'],
    ], 'Multiplying by 3 predicts 54 next. A fourth measurement would test this prediction.'),
    p('The readings now are 2, 6, 10, 14. Find the pattern and predict the next value.', [
      ['Take successive ratios', 'The ratios 3, 5/3, and 7/5 differ.'],
      ['Take successive differences', 'Each step adds 4.'],
    ], 'The constant differences suggest a linear model, which predicts 18 next.'),
  ),
  '1.3': activity(
    p('A point starts at (1, 0) and travels counterclockwise on the unit circle. How would you record its height?', [
      ['Project onto the vertical axis', 'A quarter turn takes the vertical projection from 0 to 1.'],
      ['Project onto the horizontal axis', 'A quarter turn takes this projection from 1 to 0. It records width from the center.'],
    ], 'At angle θ the point is (cos θ, sin θ), so unrolling the vertical projection traces sin θ.'),
    p('Start at the top of the circle. Predict the height now and a quarter turn later.', [
      ['1, then 0', 'The point moves from (0, 1) to (−1, 0).'],
      ['0, then −1', 'Those are the horizontal positions.'],
    ], 'With θ measured from the top, the height is sin(θ + π/2) = cos θ.'),
  ),
  '1.4': activity(
    p('Reflect y = x² across y = x. Which part of the original graph would you keep to get an inverse at 4?', [
      ['Keep the right half', 'The preimage of 4 is 2, giving (4, 2) on the reflected graph.'],
      ['Keep the left half', 'The preimage of 4 is −2, giving (4, −2) on the reflected graph.'],
      ['Keep both halves', 'Both (4, 2) and (4, −2) land on the same vertical probe.'],
    ], 'Either half has a function as its inverse. The domain restriction determines which inverse you get.'),
    p('For y = (x − 1)² on x ≤ 1, which input gives output 9?', [
      ['−2', 'Its displacement from 1 is −3, and the input is in the chosen domain.'],
      ['4', 'Its displacement is 3, outside the permitted half.'],
    ], 'The inverse takes the branch x = 1 − √y, so at y = 9 it gives −2.'),
  ),
  '1.5': activity(
    p('The graph is y = 2ˣ and the output is 8. Which ruler locates the input?', [
      ['Set a horizontal ruler at y = 8', 'The ruler meets the curve at (3, 8).'],
      ['Set a vertical ruler at x = 8', 'This produces y = 256. The ruler treats 8 as an input.'],
    ], 'Reading from the specified output back to the input computes log₂ 8 = 3.'),
    p('On y = (1/2)ˣ, at what input is the output 4?', [
      ['x = −2', 'Moving left two units from x = 0 doubles the height twice.'],
      ['x = 2', 'Moving right two units from x = 0 halves the height twice.'],
    ], 'A base between zero and one makes each step right shrink the output, so (1/2)⁻² = 4.'),
  ),
  '2.1': activity(
    p('Speed is v(t) = 2t. How would you start finding acceleration at t = 2 and distance from t = 0 to 2?', [
      ['Place a secant', 'From (1, 2) to (2, 4), rise/run is 2. Here the line has this slope everywhere.'],
      ['Shade the area under the graph', 'The speed triangle has base 2 and height 4, so its area is 4.'],
    ], 'Slope gives acceleration in distance per time squared. Area gives distance because speed is nonnegative.'),
    p('With constant speed 3 for two seconds, which tool gives zero and which gives six?', [
      ['Slope gives 0, area gives 6', 'The line is flat and the shaded rectangle is 2 by 3.'],
      ['Area gives 0, slope gives 6', 'The line never rises, but the shaded area is positive.'],
    ], 'A steady nonzero speed gives zero acceleration and positive distance traveled.'),
  ),
  '2.2': activity(
    p('The line y = x + 1 has a hole at x = 2 and a filled point at (2, 7). Where would you sample to investigate the limit?', [
      ['At x = 2', 'The filled point reads 7. It gives the function value at one input.'],
      ['Just left', 'At x = 1.99 the height is 2.99.'],
      ['Just right', 'At x = 2.01 the height is 3.01.'],
    ], 'Both sides approach 3. The filled point can move without changing either approach.'),
    p('Change only the right branch to y = x + 2. Can moving the filled point restore a two-sided limit?', [
      ['Move the point to y = 3', 'The left approach is still 3 and the right approach is still 4.'],
      ['Move the point to y = 4', 'The right approach is still 4 and the left approach is still 3.'],
      ['The point cannot fix the mismatch', 'The approaches depend on the two branches.'],
    ], 'The one-sided limits disagree, so the two-sided limit does not exist for any value at x = 2.'),
  ),
  '2.3': activity(
    p('Find the limit of (x² − 1)/(x − 1) as x → 1. What would you try first?', [
      ['Substitute x = 1', 'The quotient gives 0/0. The quotient law requires a nonzero denominator limit.'],
      ['Factor the numerator', 'For x ≠ 1, (x − 1)(x + 1)/(x − 1) simplifies to x + 1.'],
      ['Look for bounds', 'If 0 < |x − 1| < δ, factoring shows the quotient lies between 2 − δ and 2 + δ.'],
    ], 'The punctured graph agrees with x + 1, so continuity of that simpler expression gives limit 2.'),
    p('For x² sin(1/x) as x → 0, which bounds settle the limit?', [
      ['−1 and 1', 'They bound the product near zero, but their limits differ.'],
      ['−x² and x²', 'Since |sin(1/x)| ≤ 1, these bounds both hold and shrink to 0.'],
      ['Use the limit of sin(1/x)', 'The sine factor keeps oscillating and has no limit here.'],
    ], 'The squeeze theorem gives limit 0 because the lower and upper bounds share that limit.'),
  ),
  '2.4': activity(
    p('A function has opposite signs at −1 and 1. What additional fact would guarantee a zero between them?', [
      ['It is continuous on [−1, 1]', 'The graph must pass through every height between its endpoint values.'],
      ['It is strictly increasing', 'A rising step from −1 to 1 can skip the height 0.'],
      ['The endpoint values have equal magnitude', 'A jump from −1 to 1 still has this property.'],
    ], 'Zero lies between the endpoint values, so the intermediate value theorem applies on a continuous interval.'),
    p('For f(x) = x² on [−1, 1], both endpoints are positive. What can you conclude?', [
      ['The endpoints rule out a zero', 'They have the same height, but the graph dips between them.'],
      ['Inspect the vertex', 'At x = 0 the height is 0.'],
    ], 'Opposite signs suffice for the theorem to guarantee a zero. With equal signs, the graph can still touch or cross zero.'),
  ),
  '2.5': activity(
    p('Near x = 1, f(x) = 2x must stay within 0.2 of 2. Set the radius δ of an open input window.', [
      ['δ = 0.05', 'The output error stays below 0.1. The proposed window works.'],
      ['δ = 0.1', 'Doubling the input error keeps the output error strictly below 0.2.'],
      ['δ = 0.2', 'At x = 1.15, inside your window, the output error is 0.3.'],
    ], 'Because |2x − 2| = 2|x − 1|, every positive δ ≤ 0.1 works.'),
    p('Now use f(x) = −4x near x = 1 for the same tolerance. How wide can the radius be?', [
      ['δ = 0.05', 'Multiplying the error by |−4| keeps it below 0.2.'],
      ['δ = 0.1', 'At x = 1.075 the absolute error is 0.3.'],
    ], 'The magnitude of the slope sets the width: any positive δ ≤ 0.05 works.'),
  ),
  '3.1': activity(
    p('At (2, 4) on y = x², how would you place a second point to estimate the instantaneous slope?', [
      ['Approach from the left', 'From x = 1.9 the secant slope is 3.9.'],
      ['Approach from the right', 'From x = 2.1 the secant slope is 4.1.'],
      ['Place it at x = 2', 'The rise and run both vanish.'],
    ], 'For a nonzero step h, the secant slope is 4 + h. Both directions give 4 in the limit.'),
    p('Repeat at the corner of y = |x|. Can the two approaches give one tangent slope?', [
      ['Approach from the left', 'Every left secant has slope −1.'],
      ['Approach from the right', 'Every right secant has slope 1.'],
    ], 'The one-sided derivatives differ. The derivative at the corner does not exist.'),
  ),
  '3.2': activity(
    p('A tangent is pinned to y = x² at x = −1. What height belongs on the derivative graph at that x?', [
      ['Original height', 'The original point is (−1, 1).'],
      ['Signed tangent slope', 'The tangent falls 2 units per unit right. Plot (−1, −2).'],
      ['Slope magnitude', 'The magnitude is 2. It has discarded the direction of change.'],
    ], 'Plotting the signed slope at each x traces f′(x) = 2x.'),
    p('The derivative of y = x³ is zero at x = 0. What does its sign say about a local extremum?', [
      ['Check f′ on both sides', '3x² is positive both to the left and the right.'],
      ['Mark an extremum from f′(0) alone', 'The point has a horizontal tangent. Its location alone gives no sign change.'],
    ], 'The graph keeps increasing through a flat tangent, so the origin is neither a local maximum nor a minimum.'),
  ),
  '3.3': activity(
    p('A square grows from side x to x + h. Which pieces account for the change in area?', [
      ['One edge strip', 'One strip contributes xh, and the adjacent edge also grew.'],
      ['Both edge strips', 'Together they contribute 2xh, leaving the new corner uncovered.'],
      ['Both strips and the corner', 'The exact change is 2xh + h². Dividing by h retains 2x + h.'],
    ], 'As h → 0 the corner contribution h vanishes after division, leaving the product-rule terms 2x.'),
    p('Let q = x²/(x + 1), so (x + 1)q = x². Which factors change as x moves?', [
      ['Only q changes', 'Keeping x + 1 fixed omits the term q·1.'],
      ['Both factors change', 'Differentiating gives (x + 1)q′ + q = 2x.'],
    ], 'Solving gives q′ = (2x − q)/(x + 1) = (x² + 2x)/(x + 1)² for x ≠ −1.'),
  ),
  '3.4': activity(
    p('Position is s(t) = (t − 2)². At t = 1, is the object moving forward, backward, or stopped?', [
      ['Read position', 'The position is 1, telling you where the object is.'],
      ['Measure signed slope', 'The tangent slope is 2(t − 2) = −2 at t = 1.'],
    ], 'Negative velocity means the object is moving backward at that instant.'),
    p('Use s(t) = (t − 2)³. The particle stops at t = 2. Which check decides if it reverses?', [
      ['Check velocity on both sides', '3(t − 2)² is positive immediately before and after.'],
      ['Read the zero velocity alone', 'That shows the instant of rest but gives no direction on either side.'],
    ], 'The particle resumes forward motion. A stop can occur with no change of direction.'),
  ),
  '3.5': activity(
    p('A point moves counterclockwise on the unit circle at one radian per second. At angle zero, which component gives the rate of change of sine?', [
      ['Vertical velocity', 'The tangent points straight up and the vertical component equals 1.'],
      ['Horizontal velocity', 'The horizontal component is 0 at (1, 0).'],
      ['Vertical position', 'The height is 0 while the tangent points upward.'],
    ], 'Height is sin θ, so its time rate is cos θ · θ′. Here both factors equal 1.'),
    p('Double the angular speed and return to angle zero. What is the height rate now?', [
      ['2 units per second', 'The tangent direction is the same and the velocity vector is twice as long.'],
      ['1 unit per second', 'Cosine still equals 1, but the angle covers twice as many radians each second.'],
    ], 'The angle derivative is 1 at this point. Multiplying by 2 radians per second yields 2 units of height per second.'),
  ),
  '3.6': activity(
    p('For y = sin(x²) at x = 1, how should a small change pass through the two operations?', [
      ['Square, then apply sine', 'The squaring step multiplies the change by 2, and sine at input 1 multiplies it by cos 1.'],
      ['Add the two local slopes', 'This gives 2 + cos 1, as if two separate outputs were being added.'],
    ], 'The output of the inner operation becomes the input of the outer one. The chain rule multiplies their slopes.'),
    p('Reverse the nesting to y = (sin x)². Which value enters the squaring step?', [
      ['sin x', 'The outer slope at this input is 2 sin x.'],
      ['x', 'That would give the slope of squaring at the original input.'],
    ], 'Multiplying the outer slope by the inner slope gives 2 sin x cos x.'),
  ),
  '3.7': activity(
    p('The original point on y = x³ is (2, 8). Where do you measure the original slope to find the inverse slope at input 8?', [
      ['Original input 8', 'The original slope there is 192, at a different pair of points.'],
      ['Original input 2', 'At the matching preimage the slope is 12. Reflection exchanges rise and run.'],
    ], 'The inverse slope at (8, 2) is 1/12.'),
    p('Move the pair to the origin. What tangent does the inverse graph have there?', [
      ['Vertical tangent', 'The original tangent is horizontal, and reflection exchanges the axes.'],
      ['Horizontal tangent', 'This is the original graph’s tangent at zero.'],
    ], 'The inverse cube-root graph has a vertical tangent and no finite derivative at zero.'),
  ),
  '3.8': activity(
    p('On x² + y² = 25 at (3, 4), what can move with x while the point stays on the circle?', [
      ['Hold y = 4', 'Moving right raises x² + 16 above 25. The point leaves the circle.'],
      ['Follow the circle', 'As x increases near 3, y must decrease to maintain the same radius.'],
    ], 'Implicit differentiation gives 2x + 2yy′ = 0, so the local slope is −3/4.'),
    p('At (5, 0) the usual slope formula divides by zero. How is the tangent oriented?', [
      ['Vertical', 'The radius is horizontal, and the tangent is perpendicular to it.'],
      ['Horizontal', 'This would be parallel to the radius at that point.'],
    ], 'The tangent line is x = 5 and its slope is undefined.'),
  ),
  '3.9': activity(
    p('At x = 0, both 2ˣ and eˣ have height 1. How would you compare their tangent slopes?', [
      ['Use height alone', 'This predicts slope 1 for both even though their base factors differ.'],
      ['Use height times ln(base)', 'The slopes at zero are ln 2 and ln e = 1.'],
    ], 'Differentiating bˣ multiplies it by ln b. The base e makes the height and slope equal.'),
    p('For y = log₂ x at x = 1, which slope of y = 2ˣ would you invert?', [
      ['At original input 0', 'The point (0, 1) reflects to (1, 0). Its original slope is ln 2.'],
      ['At original input 1', 'The point (1, 2) reflects to (2, 1), which is a different inverse input.'],
    ], 'The inverse slope at x = 1 is 1/ln 2.'),
  ),
  '4.1': activity(
    p('A 5-unit ladder has its foot 3 units out and moving outward at speed 1. What would you do with x² + y² = 25 first?', [
      ['Plug in both positions', '3² + 4² = 25 reduces the equation to numbers and loses the motion.'],
      ['Differentiate in time', 'Both rates appear in 2xx′ + 2yy′ = 0.'],
    ], 'Substituting x = 3, y = 4, and x′ = 1 now gives y′ = −3/4.'),
    p('Move the foot to x = 4 while it still moves at speed 1. How does the top move?', [
      ['It descends faster', 'The ladder height is 3, so the ratio x/y increases to 4/3.'],
      ['It descends at the same rate', 'The original relation still holds, but the ratio of the two legs changed.'],
    ], 'The vertical rate is now −4/3, a greater downward speed.'),
  ),
  '4.2': activity(
    p('Estimate √4.1 with a tangent to y = √x. Where would you anchor it?', [
      ['At x = 4', 'The tangent is 2 + (x − 4)/4 and gives 2.025 at the target.'],
      ['At x = 9', 'The tangent is 3 + (x − 9)/6 and gives about 2.183 at the target.'],
    ], 'Both tangents lie above the concave-down curve. The anchor at 4 is much closer to the target.'),
    p('Now estimate √8.9. Which anchor gives the closer estimate?', [
      ['At x = 9', 'The tangent gives 3 − 0.1/6, about 2.98333.'],
      ['At x = 4', 'The tangent gives 2 + 4.9/4 = 3.225.'],
    ], 'The closer anchor is 9. Its tangent still gives an overestimate because √x is concave down.'),
  ),
  '4.3': activity(
    p('For f(x) = x² on [−1, 2], which points would you pin before comparing absolute extrema?', [
      ['Check the endpoints', 'The heights there are 1 and 4.'],
      ['Check the critical point', 'At x = 0 the derivative and function value are both zero.'],
      ['Check endpoints and critical point', 'Compare the candidate heights 1, 0, and 4.'],
    ], 'The absolute minimum is 0 at x = 0 and the absolute maximum is 4 at x = 2.'),
    p('Open the right endpoint to get [−1, 2). What happens to the maximum?', [
      ['There is no maximum', 'Values approach 4 as closely as desired without attaining it.'],
      ['The height 1 becomes the maximum', 'At x = 1.5 the height is already above 1.'],
    ], 'The number 4 is the supremum. The included vertex still attains the minimum.'),
  ),
  '4.4': activity(
    p('Find a tangent to y = x² on the interior of [0, 2] that matches the average slope. What do you measure first?', [
      ['Draw the endpoint secant', 'It rises 4 over a run of 2, giving target slope 2.'],
      ['Measure the endpoint tangent at 2', 'Its slope is 4, the instantaneous rate at the right endpoint.'],
    ], 'The parabola is continuous and differentiable as required. The interior tangent has slope 2 at x = 1.'),
    p('For y = |x| on [−1, 1], why is there no smooth tangent parallel to the horizontal secant?', [
      ['Check differentiability inside', 'The slope jumps from −1 to 1 at the origin.'],
      ['Check continuity at the endpoints', 'Both endpoints belong to a continuous graph.'],
    ], 'The Mean Value Theorem requires differentiability throughout the open interval. The corner fails that hypothesis.'),
  ),
  '4.5': activity(
    p('For f(x) = x³ − 3x, which derivative tells where the curve changes from rising to falling or changes concavity?', [
      ['Inspect f′', '3x² − 3 changes sign at ±1, locating the switches between rising and falling.'],
      ['Inspect f″', '6x changes sign at 0, locating the switch in concavity.'],
    ], 'The curve has a local maximum at −1, a local minimum at 1, and an inflection at 0.'),
    p('For f(x) = x⁴, f″(0) = 0. Does the origin earn an inflection marker?', [
      ['Check the sign on both sides', '12x² is positive on both sides and the graph stays concave up.'],
      ['Mark every zero of f″', 'That would mark the origin before checking for a change in concavity.'],
    ], 'The origin has no inflection. A zero of f″ is a candidate and needs a concavity change.'),
  ),
  '4.6': activity(
    p('For (2x² + 1)/(x² − 1), how would you investigate the ends and any finite breaks?', [
      ['Compare leading terms', 'Dividing both polynomials by x² gives a ratio tending to 2 at either end.'],
      ['Inspect denominator zeros', 'At x = ±1 the denominator vanishes and the numerator stays 3.'],
    ], 'The graph has a horizontal asymptote y = 2 and vertical asymptotes at x = ±1, where the quotient grows without bound in magnitude.'),
    p('Try (x² − 1)/(x − 1). What should you draw at x = 1?', [
      ['Factor and mark an open point', 'The graph follows y = x + 1 on x ≠ 1.'],
      ['Draw a vertical asymptote', 'The denominator vanishes, but so does the numerator. Check the common factor.'],
    ], 'Canceling for x ≠ 1 leaves a hole at (1, 2) with finite limit 2.'),
  ),
  '4.7': activity(
    p('A rectangle uses 20 units of fence. Which expression stays fixed, and which should you maximize?', [
      ['Fix 2w + 2l', 'This uses the 20 units of fence and gives l = 10 − w.'],
      ['Fix wl', 'Fixing area would remove the quantity the problem asks you to vary.'],
      ['Maximize wl', 'Substitution gives the area w(10 − w), a downward parabola.'],
    ], 'The maximum area is 25 at w = l = 5.'),
    p('Put the rectangle against a wall and fence the other three sides. Which constraint matches the new drawing?', [
      ['2w + l = 20', 'Only one length parallel to the wall needs fencing.'],
      ['2w + 2l = 20', 'This still spends fence along the wall.'],
    ], 'The area w(20 − 2w) is largest at w = 5, l = 10, giving area 50.'),
  ),
  '4.8': activity(
    p('At x → 0, compare sin x/x and (1 + sin x)/(1 + x). What should happen before applying L’Hôpital’s rule?', [
      ['Check the original forms', 'The first has form 0/0. The second gives 1/1 directly.'],
      ['Differentiate both pairs immediately', 'Both derivative quotients tend to 1 here. Their agreement does not check the theorem’s hypotheses.'],
    ], 'L’Hôpital applies to the first form, giving limit cos 0 = 1. Direct substitution already settles the second.'),
    p('For (1 − cos x)/x² as x → 0, what would you do after one differentiation?', [
      ['Check sin x/(2x) at zero', 'It still has form 0/0, so the rule applies again.'],
      ['Declare the limit 0', 'The numerator approaches 0, but the denominator also approaches 0.'],
    ], 'The second derivative quotient is cos x/2 and tends to 1/2.'),
  ),
  '4.9': activity(
    p('On f(x) = x² − 2, draw the tangent at x₀ = 2. Which intercept gives Newton’s next estimate?', [
      ['x-intercept', 'Solving y = 2 + 4(x − 2) = 0 gives x₁ = 1.5.'],
      ['y-intercept', 'At x = 0 the tangent height is −6.'],
    ], 'Newton’s method uses the input where the tangent predicts the function will reach zero.'),
    p('Start at x₀ = 0. What would get the next iteration moving?', [
      ['Try x₀ = 1 or x₀ = 2', 'Both starts have nonhorizontal tangents that cross the x-axis.'],
      ['Keep x₀ = 0', 'The tangent y = −2 is horizontal and has no x-intercept.'],
    ], 'A nonzero derivative is needed to compute the next Newton step from this point.'),
  ),
  '4.10': activity(
    p('Given f′(x) = 2x and f(1) = 4, what adjustment to f(x) = x² preserves the slope at each x?', [
      ['Shift vertically', 'Adding a constant leaves the derivative 2x.'],
      ['Shift horizontally', 'Shifting right by a changes the derivative to 2(x − a).'],
      ['Stretch vertically', 'A stretch rescales every derivative value by the stretch factor.'],
    ], 'At x = 1 the base parabola has height 1, so f(x) = x² + 3 reaches height 4 there.'),
    p('Keep f′(x) = 2x and replace the condition with f(−1) = 0. Which parabola survives?', [
      ['x² − 1', 'The original height 1 at x = −1 drops to 0.'],
      ['(x + 1)²', 'It reaches 0 there, but its derivative is 2(x + 1).'],
    ], 'The constant −1 changes only heights and satisfies the new condition.'),
  ),
  '5.1': activity(
    p('On f(x) = x² over [0, 1], which samples give a guaranteed underestimate with four equal strips?', [
      ['Left endpoints', 'Each strip begins at its lowest height. The total is 7/32.'],
      ['Right endpoints', 'Each strip ends at its highest height. The total is 15/32.'],
    ], 'The left sum is below the exact area 1/3 because x² rises across every strip.'),
    p('Change the graph to f(x) = 1 − x² on the same interval. Which endpoints give a lower sum now?', [
      ['Right endpoints', 'The graph falls across each strip, placing its lowest height at the right edge.'],
      ['Left endpoints', 'Each strip starts at its greatest height.'],
    ], 'Which endpoint gives a lower sum follows from monotonicity on each interval.'),
  ),
  '5.2': activity(
    p('For f(x) = x − 1 from 0 to 2, how should you combine the two triangular contributions?', [
      ['Add with their signs', 'The left triangle contributes −1/2 and the right contributes 1/2.'],
      ['Add both geometric areas', 'The triangles together cover 1 square unit.'],
    ], 'The signed definite integral is zero. Integrating |x − 1| would measure the geometric area 1.'),
    p('Integrate the same graph from 2 back to 1. What does reversing the bounds change?', [
      ['It changes the sign', 'The positive triangle has area 1/2, and the integral goes left.'],
      ['The integral stays positive', 'The height remains positive, but the orientation of the interval changes.'],
    ], 'Reversing the bounds negates the integral, so the result is −1/2.'),
  ),
  '5.3': activity(
    p('Let A(x) accumulate t − 1 from 0 to x. At x = 2, what predicts A′(2)?', [
      ['Read the height of A', 'The two signed triangles cancel, so A(2) = 0.'],
      ['Read the height of the integrand', 'The new thin strip ends where the height is 2 − 1 = 1.'],
      ['Measure the unsigned area', 'The two triangles together have geometric area 1. That measures the whole interval.'],
    ], 'Dividing the new strip area by its width gives the endpoint height in the limit. Thus A′(2) = 1.'),
    p('Change the upper bound to 2x. At x = 1, what two factors give the accumulation rate?', [
      ['Endpoint height × endpoint speed', 'The integrand height is 1 and an input step h moves the endpoint by 2h.'],
      ['Endpoint height alone', 'It gives 1 per unit of endpoint motion. The endpoint moves twice as fast as the input.'],
    ], 'The chain rule gives (2x − 1)·2, which equals 2 at x = 1.'),
  ),
  '5.4': activity(
    p('For velocity v(t) = t − 1 on [0, 3], how would you measure displacement and distance?', [
      ['Split where v = 0', 'The two pieces have signed areas −0.5 and 2.'],
      ['Add signed contributions', 'Adding −0.5 and 2 gives displacement 1.5.'],
      ['Add magnitudes', 'Adding 0.5 and 2 gives distance traveled 2.5.'],
    ], 'The sign of velocity tracks direction. Displacement keeps that sign, while distance counts the lengths of both parts.'),
    p('The particle starts at position 10. Which total gives its final position?', [
      ['Add the displacement', 'The signed change is 1.5.'],
      ['Add the distance traveled', 'The total path length is 2.5 and includes the initial backward segment.'],
    ], 'The final position is 11.5. Changing the starting position leaves the path length 2.5 unchanged.'),
  ),
  '5.5': activity(
    p('Choose u for the integral of x/(1 + x²) from 0 to 1.', [
      ['u = x', 'The new integral is still the integral of u/(1 + u²) from 0 to 1.'],
      ['u = x²', 'Since du = 2x dx, this gives ½ times the integral of 1/(1 + u) from 0 to 1.'],
      ['u = 1 + x²', 'Since du = 2x dx, this gives ½ times the integral of 1/u from 1 to 2.'],
    ], 'Both simplifying choices give (ln 2)/2. The bounds come from applying the chosen u to the original endpoints.'),
    p('For the integral of x² cos(x³) from 0 to 1, which u absorbs the factor x² dx?', [
      ['u = x²', 'Its differential 2x dx leaves an extra factor of x.'],
      ['u = x³', 'Its differential is 3x² dx, and both endpoints remain 0 and 1.'],
    ], 'The integral becomes one third of the integral of cos u from 0 to 1, or sin(1)/3.'),
  ),
  '5.6': activity(
    p('Compare the integrands $e^{2x}$ and 1/(2x + 1) on [0, 1]. Which inside expressions would you track?', [
      ['2x for the exponential', 'du = 2 dx, leaving ½ eᵘ du.'],
      ['2x + 1 for the reciprocal', 'du = 2 dx, leaving ½ du/u with endpoints 1 and 3.'],
      ['Use the inside expression with no factor', 'Differentiating either proposed antiderivative would introduce an extra factor of 2.'],
    ], 'The factor ½ compensates for both inner derivatives. The outer antiderivatives are exponential and logarithmic, respectively.'),
    p('For the integral of 3/(3x − 2) on [1, 2], where does the 3 go?', [
      ['Absorb it in du', 'With u = 3x − 2, du = 3 dx and u runs from 1 to 4.'],
      ['Leave it as a multiplier', 'Then the factor 3 would be counted twice.'],
    ], 'The integral is the logarithmic change ln 4 − ln 1 = ln 4.'),
  ),
  '5.7': activity(
    p('Match 1/√(4 − x²) and 1/(4 + x²) to inverse-trig antiderivatives. Which structural clue would you use?', [
      ['Square root of a difference', 'Scaling x/2 in arcsin gives derivative 1/√(4 − x²) on |x| < 2.'],
      ['Sum of squares without a root', '(1/2) arctan(x/2) has derivative 1/(4 + x²).'],
    ], 'Match the denominator pattern first, then differentiate the scaled candidate to verify its factor.'),
    p('For 1/(9 + x²), which scaling gives the right arctangent derivative?', [
      ['arctan(x/3)', 'Its derivative is 3/(9 + x²).'],
      ['(1/3) arctan(x/3)', 'The outside factor divides the extra 3 out.'],
    ], 'Scaling both the input and the output gives the desired derivative 1/(9 + x²).'),
  ),
  '6.1': activity(
    p('Between y = x and y = x² on [0, 1], where do the ends of a strip land?', [
      ['Place a vertical strip', 'At a given x its bottom is x² and its top is x.'],
      ['Place a horizontal strip', 'At a given y its left endpoint is y and right endpoint is √y.'],
    ], 'Both setups cover the same lens and give area 1/6. Strip thickness determines the integration variable.'),
    p('Between y = x and y = x³ on [−1, 1], where does a vertical setup have to switch top and bottom?', [
      ['At x = 0', 'The cubic is higher at −1/2, and the line is higher at 1/2.'],
      ['Keep the same order throughout', 'The two signed lobes cancel, although both have positive area.'],
    ], 'Split at the intersection x = 0. The integral of the positive height on each side gives total area 1/2.'),
  ),
  '6.2': activity(
    p('Rotate the region 0 ≤ y ≤ x(2 − x), 0 ≤ x ≤ 2 about the y-axis. Draw a horizontal strip and pick the radii of its cross-section.', [
      ['Measure to both ends from the axis', 'The inner radius is 1 − √(1 − y), and the outer is 1 + √(1 − y).'],
      ['Use only the outer radius', 'The resulting disk fills the hole left by the near edge.'],
      ['Use the strip width as the radius', 'The width is 2√(1 − y). It spans the strip, separate from either distance to the axis.'],
    ], 'The washer area is π(R² − r²) = 4π√(1 − y). Integrating from 0 to 1 gives volume 8π/3.'),
    p('Rotate the same region about the x-axis. Which orientation gives disks and where did the hole go?', [
      ['Vertical strips', 'The lower edge y = 0 touches the axis, making the inner radius zero.'],
      ['Horizontal strips', 'These are parallel to the x-axis and form shells.'],
    ], 'A perpendicular strip rotates into a disk of radius x(2 − x), giving area π[x(2 − x)]².'),
  ),
  '6.3': activity(
    p('Rotate the region 0 ≤ y ≤ x(2 − x), 0 ≤ x ≤ 2 about the y-axis. How would a vertical strip become a shell?', [
      ['Use distance x and height x(2 − x)', 'Unrolling the shell gives a rectangle with width 2πx and height x(2 − x).'],
      ['Try the horizontal washer instead', 'Solve for both ends x = 1 ± √(1 − y) to get the two radii.'],
      ['Use the height as the radius', 'The height is parallel to the axis. The distance to the axis is horizontal.'],
    ], 'Shells integrate 2πx·x(2 − x) over 0 ≤ x ≤ 2. Washers integrate 4π√(1 − y) over 0 ≤ y ≤ 1. Both give 8π/3.'),
    p('Move the rotation axis to x = −1. What changes for a shell at x?', [
      ['The radius becomes x + 1', 'The strip sits one more unit from the axis with its height unchanged.'],
      ['The height increases by 1', 'The region stays in place, so the strip endpoints still differ by x(2 − x).'],
      ['Use washers with both radii shifted', 'The horizontal endpoints have new distances 2 ± √(1 − y).'],
    ], 'Either setup now gives 16π/3. For shells, shifting the axis adds 2π times the area of the region to the volume.'),
  ),
  '6.4': activity(
    p('On y = x from 0 to 1, which step gives curve length and the slant of a band rotated about the x-axis?', [
      ['Horizontal step', 'Its length is 1 and measures only the change in x.'],
      ['Vertical step', 'Its length is 1 and measures only the change in y.'],
      ['Slanted chord', 'The chord combines both components and has length √2.'],
    ], 'On this straight segment the chord is exact. Rotation uses this slant length times the circumference at the band’s average radius.'),
    p('Use the horizontal segment y = 2 from x = 0 to 3. Which length enters its surface area?', [
      ['The horizontal length 3', 'The slanted length equals 3 because the vertical change is zero.'],
      ['The vertical change 0', 'The lack of vertical change leaves a cylinder with a lateral surface.'],
    ], 'The circumference is 4π and the length is 3, giving lateral area 12π.'),
  ),
  '6.5': activity(
    p('Water fills a cylindrical tank of height 3. For a thin horizontal layer at height y, what lifting distance reaches the rim?', [
      ['3 − y', 'A layer near the top lifts only a short distance.'],
      ['y', 'This measures height from the bottom and grows as the layer approaches the outlet.'],
      ['3', 'This only matches the distance for water at the bottom.'],
    ], 'Work adds each layer’s weight times its own lifting distance.'),
    p('Raise the outlet from height 3 to 4. Which part of the work increases?', [
      ['Add 1 to every lifting distance', 'Each unchanged layer now travels one extra unit.'],
      ['Add extra water above the rim', 'The change concerns the outlet, while the tank contents are unchanged.'],
    ], 'The extra work equals the weight of all the water times the one-unit increase in lift.'),
  ),
  '6.6': activity(
    p('Put mass 1 at x = 0 and mass 3 at x = 4. Where would you try to balance them?', [
      ['At the midpoint x = 2', 'The torque magnitudes are 2 and 6.'],
      ['Closer to the heavier mass', 'At x = 3 the torque magnitudes are both 3.'],
    ], 'Equal opposing torques give 1·x = 3·(4 − x), so x = 3.'),
    p('Double both masses. What happens to the balance point?', [
      ['It stays at 3', 'Both torque magnitudes double together at the same pivot.'],
      ['It moves to the right', 'Both masses scale by the same factor, keeping the same weight ratio.'],
    ], 'The total mass and the torques double. Their common factor cancels in the balance equation.'),
  ),
  '6.7': activity(
    p('Define ln b as the signed integral of 1/t from 1 to b. For a, b > 1, where would you split the integral from 1 to ab?', [
      ['At a', 'The first part gives ln a. Rescaling t = au carries the second interval from [a, ab] to [1, b].'],
      ['At b', 'The first part gives ln b. Rescaling t = bu carries the second interval to [1, a].'],
      ['At a + b regardless of the endpoints', 'This location can be beyond ab and does not directly expose either logarithm.'],
    ], 'The rescaling cancels between dt and t, proving ln(ab) = ln a + ln b.'),
    p('For a = 2 and b = 1/2, how should the integral run after the split at 2?', [
      ['From 2 back to 1', 'The second integral retraces the first in reverse.'],
      ['From 1 to 2 again', 'That repeats the positive area and would give twice ln 2.'],
    ], 'The signed areas cancel, so ln 2 + ln(1/2) = ln 1 = 0.'),
  ),
  '6.8': activity(
    p('A drink cools from 80° to 50° in one interval in a 20° room. Which quantity should halve over the next equal interval?', [
      ['The drink’s temperature', 'Halving 50° predicts 25°, which ignores the ambient temperature difference.'],
      ['The excess over room temperature', 'The excess was 60° and became 30°. Halving again gives an excess of 15°.'],
    ], 'Newton cooling models the excess exponentially. Add back the ambient 20° to predict 35°.'),
    p('A 10° drink warms in a 30° room. Its temperature difference halves over one interval. What is next?', [
      ['20°, with positive initial rate', 'The signed excess changes from −20° to −10°.'],
      ['5°, with negative initial rate', 'This halves the temperature itself and moves it farther from the room temperature.'],
    ], 'The negative excess moves toward zero, so the drink warms to 20°.'),
  ),
  '6.9': activity(
    p('As (x, y) = (cosh t, sinh t) moves, which quantity stays fixed?', [
      ['x² + y²', 'At t = 0 the value is 1, and it grows for t > 0.'],
      ['x² − y²', 'The exponential terms cancel to leave 1 for every t.'],
    ], 'The identity cosh²t − sinh²t = 1 keeps the point on the right branch of a hyperbola.'),
    p('At t = 0, choose the direction of the initial tangent to (cosh t, sinh t).', [
      ['Upward', 'The velocity is (sinh 0, cosh 0) = (0, 1).'],
      ['Rightward', 'The point is on the positive x-axis, but the x-component of velocity is zero.'],
    ], 'The curve passes (1, 0) moving straight up, perpendicular to the horizontal direction.'),
  ),
};
