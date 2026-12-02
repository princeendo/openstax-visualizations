import { activity, problem as p, type Activity } from './types';

export { diagrams3 as diagrams } from './diagrams-3';

export const volume3: Record<string, Activity> = {
  '2.1': activity(
    p('Walk 3 units east and 4 north. How can you construct the displacement arrow?', [
      ['Arrange tip-to-tail', 'The arrow from the first tail to the last tip is (3, 4).'],
      ['Complete the parallelogram', 'With the two tails aligned, the diagonal from their common tail is (3, 4).'],
      ['Connect the two tips with tails aligned', 'From the east tip to the north tip this gives (−3, 4), a difference.'],
    ], 'Both addition constructions have resultant length 5, while the two legs of the walk have total length 7.'),
    p('Reverse only the northward leg. What changes?', [
      ['A new direction with the same length of 5', 'The new resultant is (3, −4). Squaring its components leaves 9 + 16.'],
      ['The direction and length both change', 'The vertical component changes sign but keeps the same magnitude.'],
    ], 'The new arrow reflects across the horizontal axis, preserving its length.'),
  ),
  '2.2': activity(
    p('A sphere of radius 3 is centered at (1, 2, 3). To test (1, 2, 6), where would you start measuring?', [
      ['At the sphere’s center', 'The displacement is (0, 0, 3), whose length matches the radius.'],
      ['At the origin', 'The displacement (1, 2, 6) has length √41 and starts at a different reference point.'],
      ['At the nearest coordinate plane', 'The distance to x = 0 is 1, which measures only one coordinate.'],
    ], 'Points on the sphere are exactly three units from its center. This point lies on the sphere.'),
    p('Test (4, 6, 3) against the same sphere. Is it inside, outside, or on it?', [
      ['Outside', 'From the center the displacement is (3, 4, 0) and its length is 5.'],
      ['Inside because z = 3', 'The heights match, but the horizontal displacement still has length 5.'],
    ], 'All three components belong in the norm. The radius 3 is smaller than the distance 5.'),
  ),
  '2.3': activity(
    p('Force (3, 4) acts during displacement (2, 0). Which measure of the force contributes to work?', [
      ['Full length', 'The force has length 5. Multiplying by 2 assumes the whole force acts along the motion.'],
      ['Signed parallel component', 'The horizontal projection is +3, giving work 3·2 = 6.'],
      ['Perpendicular component', 'The vertical component is 4 and has zero dot product with (2, 0).'],
    ], 'The dot product uses the signed projection along the displacement times the displacement length.'),
    p('Reverse the displacement to (−2, 0). What happens to the projection and work?', [
      ['Projection −3 and work −6', 'The unit direction now points opposite the horizontal force component.'],
      ['Projection 3 and work 6', 'The force length stays 5, but the direction used for projection reverses.'],
    ], 'Reversing one vector negates the dot product. Its length is unchanged.'),
  ),
  '2.4': activity(
    p('Vectors (2, 0, 0) and (1, 3, 0) span a parallelogram. Which height should multiply the base 2?', [
      ['Length of the second side', 'That length is √10 and includes one unit parallel to the base.'],
      ['Perpendicular height 3', 'Dropping to the base line removes the parallel offset, giving area 6.'],
      ['Inspect the right-hand normal', 'The inputs in this order give (0, 0, 6). Swapping them gives (0, 0, −6).'],
    ], 'The norm of the cross product is area. Its sign along the normal encodes the input order.'),
    p('Slide the second endpoint to (4, 3, 0). How does the area change?', [
      ['The area stays 6', 'The perpendicular height remains 3 and the base remains 2.'],
      ['The area grows with the side length', 'The side length grew through its parallel component.'],
    ], 'Sliding parallel to the base shears the parallelogram without changing its area.'),
  ),
  '2.5': activity(
    p('A line with direction (1, 1, 0) is compared with z = 1. What evidence decides whether they intersect?', [
      ['Check the direction only', 'Its dot product with the plane normal is zero. The line stays at a fixed height.'],
      ['Test the anchor (0, 0, 1)', 'Its height matches the plane, so every point along this direction belongs to the plane.'],
      ['Test the anchor (0, 0, 2)', 'Its height is fixed at 2, so the line never reaches the plane.'],
    ], 'An orthogonal direction gives a line parallel to the plane. The anchor distinguishes containment from disjointness.'),
    p('Anchor at (0, 0, 2) and use direction (1, 1, −1). Which parameter yields intersection?', [
      ['t = 1', 'The line height 2 − t now equals 1.'],
      ['t = 0', 'This gives the anchor at height 2.'],
    ], 'At t = 1 the unique intersection is (1, 1, 1). The height changes at a constant nonzero rate.'),
  ),
  '2.6': activity(
    p('Choose a cut that distinguishes z = x² + y² from z = x² − y².', [
      ['Slice at y = 0', 'Both traces are z = x². They agree in this plane.'],
      ['Slice at x = 0', 'The first trace z = y² bends upward and the second z = −y² bends downward.'],
      ['Slice at z = 1', 'The traces are x² + y² = 1 and x² − y² = 1.'],
    ], 'Either the second vertical slice or the horizontal slice distinguishes the paraboloid from the saddle.'),
    p('For x² + y² − z² = 1, which traces support a one-sheet hyperboloid?', [
      ['Cut at z = 0, z = 1, and y = 0', 'The horizontal traces are circles of radii 1 and √2. The vertical trace is x² − z² = 1.'],
      ['Look for horizontal gaps around z = 0', 'The circle x² + y² = 1 + z² exists for every height.'],
    ], 'Every horizontal slice joins around the waist and the radii grow away from zero, matching one connected sheet.'),
  ),
  '2.7': activity(
    p('Move on a circular cylinder centered on the z-axis, then on a sphere centered at the origin. Which distance stays fixed on each surface?', [
      ['Measure r from the axis', 'This distance stays fixed on the cylinder as height changes. It changes along the sphere from equator to pole.'],
      ['Measure ρ from the origin', 'This distance is fixed on the sphere. On the cylinder, varying z changes √(r² + z²).'],
      ['Follow a horizontal circle only', 'Both distances remain fixed there because neither height nor distance to the axis changes.'],
    ], 'Check more than one height to distinguish cylindrical radius r from spherical radius ρ.'),
    p('On the upper cone z = r, away from its apex, which spherical coordinate is constant?', [
      ['φ = π/4', 'The distance out from the axis equals the rise, forming a right triangle with equal legs.'],
      ['ρ', 'A point can move farther from the origin along a generator.'],
      ['θ', 'Going around the cone varies the azimuth.'],
    ], 'The polar angle measured from positive z satisfies tan φ = r/z = 1.'),
  ),
  '3.1': activity(
    p('For the helix (cos t, sin t, t), which projections show the footprint and distinguish successive turns?', [
      ['Project to xy', 'The point traces a circle. At t = 0 and 2π the footprint is (1, 0).'],
      ['Project to xz', 'The x coordinate repeats but the heights 0 and 2π separate consecutive turns.'],
    ], 'The xy shadow shows the footprint. A projection retaining z shows the rise per turn.'),
    p('Change the curve to (cos t, sin t, 2t). Which view detects the doubled pitch?', [
      ['xz', 'Height increases by 4π over one full turn.'],
      ['xy', 'The projected circle is unchanged when only the height changes.'],
    ], 'The radius stays 1. The z displacement over a 2π advance doubles from 2π to 4π.'),
  ),
  '3.2': activity(
    p('For r(t) = (t, t², t³), put markers at times 1 and 1 + h. Which vector estimates velocity as h shrinks?', [
      ['The chord', 'Its length approaches zero as the endpoints merge.'],
      ['Chord divided by elapsed time', 'The components approach (1, 2, 3).'],
      ['The unit chord direction', 'Its norm is 1, so it retains direction and discards speed.'],
    ], 'Velocity is displacement per unit time. Taking the limit gives r′(1) = (1, 2, 3).'),
    p('Run the same path as r(2s). What changes at s = 1/2?', [
      ['Double the velocity and keep the unit tangent', 'The path is at the old t = 1, with twice the progress per unit clock time.'],
      ['The unit tangent doubles too', 'Normalizing any positive multiple returns the same unit vector.'],
    ], 'The new velocity is (2, 4, 6). Its direction matches the old velocity at the shared point.'),
  ),
  '3.3': activity(
    p('On a circle of radius 2, which quotient measures bending independently of travel speed?', [
      ['Tangent angle change per second', 'Doubling the speed doubles the angle turned each second.'],
      ['Tangent angle change per unit length', 'A change of angle Δθ sweeps arc length 2Δθ, giving ratio 1/2.'],
    ], 'Curvature measures turning per unit distance. The osculating circle remains the same under a speed change.'),
    p('Double the circle’s radius and keep the speed. What is its new curvature?', [
      ['1/4', 'The same angle change needs twice the arc distance.'],
      ['1/2', 'That was the ratio for the smaller radius.'],
    ], 'Curvature of a circle is the reciprocal of its radius. The larger circle bends less per unit length.'),
  ),
  '3.4': activity(
    p('For uniform circular motion, which component of acceleration can be present at fixed speed?', [
      ['Tangential component', 'Its magnitude here is the rate of change of speed, which is zero.'],
      ['Inward normal component', 'Successive velocities have equal length but different directions. Their change points inward in the limit.'],
    ], 'Normal acceleration has magnitude v²/R. Constant speed still allows the velocity vector to turn.'),
    p('On the same circle, let speed increase at 1 unit per second squared. Which component becomes 1?', [
      ['Tangential', 'It measures the time rate of the speed.'],
      ['Normal', 'It still measures turning and depends on the instantaneous speed and radius.'],
    ], 'The tangential acceleration is 1 and the normal acceleration remains v²/R at each instant.'),
  ),
  '4.1': activity(
    p('On z = x² + 4y², which slice gives every ground point where the height equals 4?', [
      ['Horizontal slice at z = 4', 'Projecting down gives the ellipse x² + 4y² = 4.'],
      ['Vertical slice along y = 0', 'The slice gives a height profile along the x-axis, hitting height 4 only at x = ±2.'],
    ], 'A level curve holds the output fixed while allowing both input coordinates to vary.'),
    p('For z = x² − y², what does the zero-height contour look like?', [
      ['Two crossing lines', 'Solving x² = y² gives y = x or y = −x.'],
      ['Only the origin', 'For example, (1, 1) also has height zero.'],
    ], 'A level set need not be a closed loop. The two branches here meet at (0, 0).'),
  ),
  '4.2': activity(
    p('For xy/(x² + y²) near the origin, choose an approach path. When have you seen enough to settle the limit?', [
      ['Follow y = 0', 'On the x-axis the function is identically zero away from the origin.'],
      ['Follow x = 0', 'The y-axis also gives zero. Those two paths agree.'],
      ['Follow y = x', 'Along the diagonal the function is identically 1/2 away from the origin.'],
    ], 'Two different path limits rule out one common limit. Agreement on a few paths cannot establish existence.'),
    p('Switch to x²y/(x² + y²). How could you prove that every path gives zero?', [
      ['Bound its magnitude by |y|', '|x²y/(x² + y²)| ≤ |y| because the denominator is at least x².'],
      ['Check one more straight line', 'Another matching path still leaves curved and other paths untested.'],
    ], 'The bound tends to zero for every approach to the origin, so the two-variable limit is zero.'),
  ),
  '4.3': activity(
    p('Find the rate with respect to x at (2, 1) on f(x, y) = xy + y². What should you lock?', [
      ['Lock y = 1', 'The slice is f(x, 1) = x + 1 with slope 1.'],
      ['Lock x = 2', 'The slice is f(2, y) = 2y + y² with slope 4 at y = 1.'],
      ['Move both', 'Both partial contributions can enter the measured rate.'],
    ], 'The x partial varies x alone. The locked coordinate tells which plane slices the surface.'),
    p('Find the y partial at (1, 2). Which coordinate stays fixed?', [
      ['Keep x = 1', 'The profile y + y² has derivative 1 + 2y.'],
      ['Keep y = 2', 'The profile 2x + 4 instead measures the x partial.'],
    ], 'The y partial equals 5 at the selected point.'),
  ),
  '4.4': activity(
    p('On z = x² + y² at (1, 1, 2), which information pins down the tangent plane?', [
      ['The point alone', 'All planes through that point meet this requirement.'],
      ['The point and the x slope', 'The y tilt remains free while the x tilt is fixed.'],
      ['The point and both coordinate slopes', 'Both slopes equal 2, fixing both tilts.'],
    ], 'The tangent plane is z = 2 + 2(x − 1) + 2(y − 1).'),
    p('Take a step (0.1, −0.1) from (1, 1). Compare the predicted and true height changes.', [
      ['Linear change 0 and true change 0.02', 'The first-order contributions +0.2 and −0.2 cancel. Both squared increments are +0.01.'],
      ['Both changes are zero', 'The plane omits the squares of the increments.'],
    ], 'The tangent plane matches value and first-order slopes. The actual graph has a positive second-order change in this direction.'),
  ),
  '4.5': activity(
    p('On f(x, y) = xy, follow (x, y) = (t, t²) at t = 1. Which routes contribute to the total rate?', [
      ['Keep only the x route', 'With y momentarily frozen, contribution y·x′ equals 1.'],
      ['Keep only the y route', 'With x momentarily frozen, contribution x·y′ equals 2.'],
      ['Add both routes', 'The combined change is 1 + 2 = 3.'],
    ], 'Multiplying along each route and adding agrees with differentiating f(t, t²) = t³.'),
    p('Follow (t, 1/t) for t > 0. Why can the height stay constant while both inputs change?', [
      ['The contributions cancel', 'The x route is 1/t and the y route is t·(−1/t²) = −1/t.'],
      ['Both partial derivatives vanish', 'The partials are 1/t and t, each nonzero.'],
    ], 'The two rate contributions sum to zero, consistent with the product staying equal to 1.'),
  ),
  '4.6': activity(
    p('At (1, 2) on f = x² + y², which direction gives the greatest slope per unit distance?', [
      ['Point east', 'The east unit arrow (1, 0) gives dot product 2.'],
      ['Point along the gradient', 'Normalize (2, 4). Its dot product with the gradient is √20, the greatest possible.'],
      ['Point along the contour', 'The tangent unit direction is perpendicular to (2, 4) and gives zero slope.'],
    ], 'Normalize the arrow before comparing directional slopes. Its length does not change the slope per unit of distance.'),
    p('Now walk east at speed 3. What is the height change per second?', [
      ['6', 'The east slope is 2 per unit distance and you cover 3 units each second.'],
      ['2', 'That is the rate per unit of distance, regardless of speed.'],
    ], 'A time rate uses the full velocity vector, so the chain rule multiplies the directional slope by the speed.'),
  ),
  '4.7': activity(
    p('At the stationary origin of x⁴ + y⁴ and x⁴ − y⁴, what would distinguish the two shapes?', [
      ['Evaluate the Hessian determinant', 'Both Hessians vanish at the origin, so the second derivative test is inconclusive.'],
      ['Inspect signs of nearby changes', 'The sum is positive for every nonzero displacement. The difference is positive on one axis and negative on the other.'],
    ], 'The sum has a strict local minimum. The difference has a saddle.'),
    p('For −x⁴ − y⁴, how could you establish a strict maximum at the origin?', [
      ['Check every nonzero displacement', 'At least one fourth power is positive, making the negative sum strictly negative.'],
      ['Rely on the determinant being 0', 'The same determinant occurred at a minimum and a saddle.'],
    ], 'The height at the origin is zero and every other point is lower, so the maximum is strict.'),
  ),
  '4.8': activity(
    p('Maximize f = x + y on x² + y² = 1. Which geometric condition identifies candidates?', [
      ['Find a zero objective gradient', 'The gradient is (1, 1) everywhere, so this search finds no points.'],
      ['Find a tangent level line', 'Tangency makes the objective and constraint gradients parallel at the two antipodal points with x = y.'],
    ], 'Compare ±(1/√2, 1/√2). The positive point gives maximum √2 and the negative point gives minimum −√2.'),
    p('Keep the circle and maximize f = x. Which points should you compare?', [
      ['(1, 0) and (−1, 0)', 'At both points the circle normal lines up with the horizontal objective gradient.'],
      ['(0, 1) and (0, −1)', 'These points have vertical circle normals and objective value 0.'],
    ], 'The objective values are 1 and −1, giving maximum at (1, 0) and minimum at (−1, 0).'),
  ),
  '5.1': activity(
    p('Integrate x + y over [0, 2] × [0, 1]. Which parallel strips cover the full rectangle in one sweep?', [
      ['Sweep vertical strips', 'The inner y bounds are 0 and 1. Integrating in y gives x + 1/2.'],
      ['Sweep horizontal strips', 'The inner x bounds are 0 and 2. Integrating in x gives 2 + 2y.'],
    ], 'Both orders have fixed bounds because the region is rectangular. The remaining integral in either order gives 3.'),
    p('Replace the rectangle with 0 ≤ y ≤ x ≤ 2. Which strip bounds now follow the diagonal?', [
      ['Vertical strips have top y = x', 'At each x the lower endpoint stays at 0 and the upper endpoint rises with x.'],
      ['Horizontal strips have left edge x = y', 'At each y the left endpoint moves along the diagonal and the right stays at 2.'],
      ['Use the old constant bounds', 'Those bounds include points above and to the left of the triangle.'],
    ], 'Either sweep uses the same diagonal, read as y = x or x = y to match the direction of its strips.'),
  ),
  '5.2': activity(
    p('Integrate $e^{x^2}$ over 0 ≤ y ≤ x ≤ 2. Which strip direction sets up an elementary calculation?', [
      ['Vertical, integrate in y first', 'The strip runs from y = 0 to y = x. The height $e^{x^2}$ is constant along it, giving $xe^{x^2}$.'],
      ['Horizontal, integrate in x first', 'The strip runs from x = y to 2, leaving an inner integral of $e^{x^2}$, with no elementary antiderivative.'],
    ], 'Both orders cover the same triangle. The vertical-strip result $xe^{x^2}$ has a direct substitution.'),
    p('Keep the triangle but switch the integrand to $e^{(2-y)^2}$. Which strip direction makes the evaluation elementary now?', [
      ['Horizontal', 'It has width 2 − y, giving $(2-y)e^{(2-y)^2}$ after the inner integral.'],
      ['Vertical', 'The inside integral would have to accumulate $e^{(2-y)^2}$ in y.'],
    ], 'The horizontal route leaves the factor needed for substitution with u = (2 − y)².'),
  ),
  '5.3': activity(
    p('Integrate density x² + y² over the unit disk. Which grid makes the outer edge and density simpler?', [
      ['Cartesian grid', 'A vertical strip ends at y = ±√(1 − x²). The density stays x² + y².'],
      ['Polar grid', 'Each ray ends at r = 1. The density becomes r², and wedge cells have area factor r.'],
    ], 'In polar coordinates the radial integrand is r³. Integrating r from 0 to 1 and θ over a full turn gives π/2.'),
    p('Now cover the rectangle [1, 2] × [0, 1] with density 1. Which grid gives constant bounds?', [
      ['Cartesian', 'Both coordinate intervals come directly from the straight parallel edges.'],
      ['Polar', 'The ray’s direction determines which edge it reaches first, x = 2 or y = 1.'],
    ], 'The rectangle matches the Cartesian grid. Polar rays switch exit edges at the ray through (2, 1).'),
  ),
  '5.4': activity(
    p('Over the box [0, 2] × [0, 1] × [0, 3], choose a grid and read the bounds of an upward column.', [
      ['Rectangular', 'The footprint has constant x and y bounds, and a column always runs from z = 0 to z = 3.'],
      ['Cylindrical', 'Height stays between 0 and 3, but a radial ray meets x = 2 or y = 1 first depending on angle.'],
    ], 'The rectangular grid follows all six faces with constant limits. The volume is 2·1·3 = 6.'),
    p('Tilt the roof to z = 3 − x on the same footprint. Which bound changes?', [
      ['Only the upper z bound', 'The column ends at height 3 when x = 0 and height 1 when x = 2.'],
      ['The upper x bound', 'The footprint still runs to x = 2. Only the roof drops as x increases.'],
    ], 'Keep the four footprint edges and the floor. Use 0 ≤ z ≤ 3 − x for each column.'),
  ),
  '5.5': activity(
    p('Choose coordinates for the volume of the upper half-ball of radius 2. How does your grid describe its roof and base?', [
      ['Spherical', 'The roof is ρ = 2 and the base is φ = π/2. Use 0 ≤ φ ≤ π/2 and volume factor ρ² sin φ.'],
      ['Cylindrical', 'The base is z = 0 and the roof is z = √(4 − r²), with 0 ≤ r ≤ 2 and volume factor r.'],
      ['Rectangular', 'The roof is z = √(4 − x² − y²) above the disk x² + y² ≤ 4. The volume factor is 1.'],
    ], 'Either angular grid uses a full turn in θ. All three setups integrate the same solid and give 16π/3.'),
    p('Compare a radius-2 cylinder with a flat roof at z = 2 and an axis-aligned box. Which grids match their boundaries?', [
      ['Cylindrical for the cylinder and rectangular for the box', 'The cylinder keeps r and z bounded by constants. The box fixes an interval on each axis.'],
      ['Spherical for both', 'Rays hit the tops and sides at distances that depend on their angles.'],
      ['Try rectangular for the cylinder', 'It is valid: choose a disk footprint x² + y² ≤ 4 and 0 ≤ z ≤ 2, with volume factor 1.'],
    ], 'For the cylinder, cylindrical limits 0 ≤ r ≤ 2 and 0 ≤ z ≤ 2 produce the simplest footprint and roof. For a box, Cartesian bounds are constant.'),
  ),
  '5.6': activity(
    p('Compare density ρ = 1 with density ρ = 2z in the unit cube. How do equal-thickness horizontal layers balance?', [
      ['Treat equal volumes as equal masses', 'That works for constant density. With 2z, layers higher up are heavier.'],
      ['Weight each layer by density', 'Under 2z, a thin unit-area layer has mass about 2z dz.'],
    ], 'The weighted balance height moves from 1/2 to 2/3. Symmetry still gives x = y = 1/2.'),
    p('Switch the density to ρ = 2x. Which balance coordinates can you get by symmetry?', [
      ['y and z', 'Reflecting in those midplanes keeps every density unchanged.'],
      ['x and y', 'The density changes under reflection across x = 1/2.'],
    ], 'Only the x balance shifts to 2/3, giving center (2/3, 1/2, 1/2).'),
  ),
  '5.7': activity(
    p('A parallelogram is bounded by x + y = 0, 2 and x − y = 0, 2. How would you build a rectangular coordinate grid for it?', [
      ['Use u = x + y, v = x − y', 'Each boundary fixes one of the new coordinates, so the image is [0, 2]².'],
      ['Use u = x, v = y', 'The boundaries stay slanted and the new coordinate bounds still depend on each other.'],
    ], 'Solving for x and y gives the area scale |∂(x, y)/∂(u, v)| = 1/2. The rectangle of area 4 represents original area 2.'),
    p('Swap the roles of u and v. What happens to orientation and area?', [
      ['Reverse the sign and keep the area', 'Swapping the columns reverses the signed determinant. Its magnitude remains 1/2.'],
      ['The area changes sign', 'Physical area uses the magnitude of the determinant.'],
    ], 'The coordinates reverse orientation, while the original area remains 2.'),
  ),
  '6.1': activity(
    p('Start at (1, 0) in F = (−y, x). Which arrows would you follow to trace the field’s motion?', [
      ['Follow the initial arrow forever', 'That would follow a vertical line. Once y is positive, the field’s x component turns negative.'],
      ['Update the arrow at the current point', 'The velocity stays perpendicular to the radial vector and turns with the point.'],
    ], 'The radius stays fixed because the dot product with the radial vector is zero. The streamline is the unit circle.'),
    p('Replace F by 2F. How do the streamline and travel time change?', [
      ['Same circle in half the time', 'Every arrow keeps its direction and doubles in length.'],
      ['Double the circle radius', 'Changing speed along the path leaves the radial component zero.'],
    ], 'Multiplying by 2 preserves the paths and doubles the rate of progression along them.'),
  ),
  '6.2': activity(
    p('On the wire r(t) = (t, 0), 0 ≤ t ≤ 2, density is 3 and force is (1, 4). Which measurement gives mass and which gives work?', [
      ['Accumulate density against arc length', 'The wire has length 2, so its mass is 3·2 = 6.'],
      ['Accumulate tangential force', 'The force component along the wire is 1, giving work 1·2 = 2.'],
      ['Accumulate force magnitude', 'The vertical force does no work along a horizontal wire, but magnitude includes it.'],
    ], 'Scalar mass uses density times ds. Work uses the dot product of force with the tangent displacement.'),
    p('Rotate the wire to go upward from (0, 0) to (0, 2), keeping the same density and force. What changes?', [
      ['Mass 6, work 8', 'The length is 2 as before, while the force along the new direction is 4.'],
      ['Mass 6, work 2', 'The force vector and wire length are unchanged, but their relative angle changes.'],
    ], 'The scalar integral is insensitive to the wire’s direction here. The work depends on alignment and orientation.'),
  ),
  '6.3': activity(
    p('For F = (2x, 2y), compute the work from (0, 0) to (1, 2). Which route could settle it for every path?', [
      ['Integrate along the straight line', 'With (x, y) = (t, 2t), the dot product is 10t, giving work 5 on that route.'],
      ['Find a potential', 'The gradient of x² + y² is the given field. The endpoint heights are 0 and 5.'],
    ], 'The potential difference gives 5 along every route with these endpoints.'),
    p('On the punctured plane F = (−y, x)/(x² + y²) has zero scalar curl. What would test for a global potential?', [
      ['Integrate counterclockwise around the unit circle', 'The field matches the unit tangent there, giving circulation 2π.'],
      ['Use the zero curl alone', 'The punctured domain has a hole and loops can surround that hole.'],
    ], 'A globally defined potential would yield zero on every closed curve. This circle rules one out.'),
  ),
  '6.4': activity(
    p('For F = (−y, x) around the counterclockwise unit square, how would you calculate circulation?', [
      ['Sum edge integrals', 'The bottom and left contribute 0. The right and top contribute 1 each.'],
      ['Integrate scalar curl', 'The scalar curl is 1 − (−1) = 2 everywhere, so the unit area contributes 2.'],
    ], 'Green’s theorem matches the positively oriented boundary integral to the interior curl integral.'),
    p('Reverse the outer loop. What sign should the area calculation carry?', [
      ['Negative', 'Every boundary contribution changes sign when traversal reverses.'],
      ['Positive', 'The scalar curl stays 2, but the standard theorem uses counterclockwise orientation.'],
    ], 'The clockwise circulation is −2, the negative of the curl integral with ordinary positive area.'),
  ),
  '6.5': activity(
    p('Compare F = (x, y) and F = (−y, x). Which probe detects expansion and which detects local rotation?', [
      ['Use the closed flux probe', 'The first field expands with divergence 2. The rotating field has divergence 0.'],
      ['Use the paddle wheel', 'The first field gives scalar curl 0. The rotating field gives scalar curl 2.'],
    ], 'Divergence measures net outward flow per unit area. Scalar curl measures local signed circulation per unit area.'),
    p('Use F = (x, −y). Predict what the two probes read.', [
      ['Both read zero', 'Expansion in x cancels compression in y, and both off-diagonal derivatives are zero.'],
      ['Flux reads positive, curl reads zero', 'The outward behavior in x comes with inward behavior of the same strength in y.'],
    ], 'The field stretches and compresses along different axes without net local expansion or rotation.'),
  ),
  '6.6': activity(
    p('On a horizontal unit square with upward normal, F = (3, 0, 2). Which field measurement gives flux?', [
      ['Take the field magnitude', 'The magnitude √13 includes the horizontal part that slides along the square.'],
      ['Take the upward component', 'F·(0, 0, 1) = 2. Only this projection crosses the square.'],
    ], 'Integrating the constant normal component over unit area gives flux 2.'),
    p('Now place scalar density 2 on the square and turn the face over. What happens to mass?', [
      ['Mass stays 2', 'The scalar density and the unit area are unchanged.'],
      ['Mass changes sign', 'A normal flip changes oriented flux, but the scalar area element is positive.'],
    ], 'Mass uses density times area. Flux contracts a vector field with the chosen oriented normal.'),
  ),
  '6.7': activity(
    p('For F = (−y/2, x/2, 0), the unit circle is counterclockwise from above. Which surface makes Stokes’ calculation simplest?', [
      ['Use the upward flat disk', 'The curl (0, 0, 1) and unit normal agree everywhere. The flux equals disk area π.'],
      ['Use the upper hemisphere', 'The same boundary orientation works, but its normal changes point by point.'],
    ], 'Either spanning surface gives the same circulation. The upward disk makes the curl flux constant per unit of surface area.'),
    p('Reverse the direction of traversal. How should you orient the disk?', [
      ['Point its normal down', 'The right-hand orientation now matches clockwise traversal as seen from above.'],
      ['Keep its normal up', 'That still induces the original counterclockwise orientation.'],
    ], 'The constant curl now projects as −1 onto the normal, giving circulation −π.'),
  ),
  '6.8': activity(
    p('For F = (x, y, z) on the outward boundary of the unit cube, how would you find flux if the top face is removed?', [
      ['Sum the remaining faces', 'The x = 1 and y = 1 faces each contribute 1. The three coordinate-zero faces contribute 0.'],
      ['Close the box, then subtract the top', 'Divergence is 3 throughout the unit cube. The missing top has flux 1.'],
      ['Use divergence directly on the open boundary', 'The volume calculation includes the flux through all six faces.'],
    ], 'The open surface obtained by removing the top has flux 2. Close the boundary to apply the divergence theorem.'),
    p('Remove the bottom face instead. Does the remaining surface still have flux 3?', [
      ['Yes, the missing face has flux zero', 'On z = 0 the normal component is −z = 0.'],
      ['No, every face carries flux 1', 'Only the three faces where a coordinate equals 1 have unit flux.'],
    ], 'Close the cube to compute the total, then subtract zero for the bottom face. The remaining flux is 3.'),
  ),
  '7.1': activity(
    p('The equation y″ − 2y′ + y = 0 has characteristic root 1 twice. Which pair supplies two independent solutions?', [
      ['eᵗ and eᵗ', 'These are identical, so their two coefficients combine into one.'],
      ['eᵗ and t eᵗ', 'Both solve the equation and have different ratios of initial height to initial slope.'],
    ], 'A repeated characteristic root r yields $e^{rt}$ and $te^{rt}$. Their combination can fit two initial conditions.'),
    p('Switch to y″ + 4y = 0. Which real pair can vary initial displacement and velocity independently?', [
      ['cos 2t and sin 2t', 'Their initial heights are 1 and 0, and their initial slopes are 0 and 2.'],
      ['cos 2t and cos(−2t)', 'Cosine is even, so the two functions are identical.'],
    ], 'The imaginary roots ±2i give the sine and cosine pair with frequency 2.'),
  ),
  '7.2': activity(
    p('For y″ + y = cos t, what happens when you apply the differential operator to a trial solution?', [
      ['Try a plain sine/cosine combination', 'Both sin t and cos t are homogeneous solutions. The operator gives zero for the entire trial.'],
      ['Multiply the trial by t', 'Applying y″ + y to t sin t yields 2 cos t.'],
    ], 'Half of t sin t gives the desired forcing. The t factor avoids the homogeneous resonance.'),
    p('Change the forcing to cos 2t. Does a plain trial now work?', [
      ['Yes: use −cos(2t)/3', 'The operator multiplies cos 2t by −3, so the coefficient makes the output cos 2t.'],
      ['Still multiply by t', 'The forcing frequency 2 is different from the homogeneous frequency 1. The added t is unnecessary.'],
    ], 'Only an overlap with a homogeneous mode requires modification of the plain trigonometric trial.'),
  ),
  '7.3': activity(
    p('For a free oscillator with m = 1 and k = 4, how would you distinguish damping at c = 3, 4, and 5?', [
      ['Inspect c² − 4mk', 'The discriminants are −7, 0, and 9. They give complex, repeated, and distinct real roots.'],
      ['Count early zero crossings', 'A short window can miss zero crossings in an underdamped trace. Initial conditions also influence crossings.'],
    ], 'The three cases are underdamped, critically damped, and overdamped, in that order.'),
    p('Keep c = 4 and k = 4, but double m to 2. What is the new regime?', [
      ['Underdamped', 'The discriminant becomes 16 − 32 = −16.'],
      ['Still critically damped', 'The old equality c² = 4mk is lost when the mass changes.'],
    ], 'Complex roots give oscillations with decay. The critical damping coefficient depends on mass as well as stiffness.'),
  ),
  '7.4': activity(
    p('For y″ + y = 0 with y(0) = 1 and y′(0) = 0, how should you align the two power series?', [
      ['Match equal powers of x', 'The xⁿ term of y″ is (n + 2)(n + 1)aₙ₊₂, so it pairs with aₙ from y.'],
      ['Match coefficients before shifting the index', 'Differentiating twice lowers each original power by two. Equal original indices describe different powers.'],
    ], 'The recurrence aₙ₊₂ = −aₙ/[(n + 2)(n + 1)] gives the even chain 1 − x²/2 + x⁴/24 − ⋯.'),
    p('Exchange the conditions to y(0) = 0 and y′(0) = 1. Which coefficient chain survives?', [
      ['Odd powers', 'The constant coefficient is 0 and the linear coefficient is 1. The recurrence steps by two.'],
      ['Even powers', 'Every even term descends from the now-zero constant.'],
    ], 'The resulting series starts x − x³/6 + x⁵/120, which is sin x.'),
  ),
};
