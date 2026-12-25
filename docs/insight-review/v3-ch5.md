# Calculus Volume 3, Chapter 5 — Multiple Integration

## Color grammar

The surface or grid uses `--math-curve` and the active selection uses `--math-parameter`. The pinned polar cell and reference lengths use `--math-secant`. In the midpoint comparison, `--math-tangent` marks excess and `--math-secant` marks the gap. In the volume element, radial thickness, the meridian or vertical edge, and the azimuthal arc use `--math-secant`, `--math-area` and `--math-tangent`. Lengths, numbered corners and signed readouts keep the comparisons visible independently of hue.

## §5.1 — Why can one box get the volume exactly right?

Rotate a single midpoint column under the tilted plane. A half-turn about the center of the footprint exchanges equal excess and missing heights. The two wedges therefore have equal volume. Choose the lower-left corner and compare again before adding all columns. Change to the dome to see why the same cancellation need not hold for a curved roof.

## §5.2 — Which strip makes the height constant?

Use the triangle 0 ≤ y ≤ x ≤ 2 with exp(x²). A horizontal strip requires integrating exp(x²) in x, which has no elementary antiderivative. A vertical strip has constant height and length x. Integrating first in y produces x exp(x²). The substitution u = x² gives the total (e⁴ − 1)/2. Drag the strip in each order to see where the extra x comes from.

## §5.3 — What does moving outward multiply?

Pin a cell and drag outward while keeping Δr and Δθ fixed. Compare the two middle arcs. Each has length r_mid Δθ, so multiplying it by the common radial thickness gives the exact annular sector area. On the origin wedge the inner arc vanishes while the middle arc still has length. Move around one ring to separate area from integrand weight.

## §5.4 — How tall can a stick be?

Choose x on the floor plan and then y along the highlighted segment. On the sloping roof the stick spans 0 ≤ z ≤ 2.4 − x − y. Compare the origin and the far edge, then repeat with the block. Pass a horizontal slice through the roof dot. Its shaded footprint collects the sticks that reach that height. Split the volume equally and increase density with z to compare mass shares.

## §5.5 — Which edge shrinks at a pole?

Follow the same spherical cell from the equator into a polar cap. The inset reorients the cell while keeping its scale fixed. The three estimates use Δρ, ρ Δφ and ρ sin φ Δθ at the inner radius and middle polar angle. A finite cap has a positive volume even though the horizontal circle at the pole has radius zero. Compare the product with the integrated volume as the increments shrink.

In cylindrical coordinates the comparison uses r Δθ at the same inner radius as the volume estimate. Changing z leaves all edge lengths unchanged. The first craft round found that the largest spherical inset touched the product readout. Extra space separates them, including at maximum radius and thickness.

## §5.6 — Which axis feels the moving layer?

Move the dense half-unit layer from bottom to top in a 2 × 2 × 3 box. The mass stays 20 and the balance height rises from 1 to 2. Every horizontal distance to the z-axis stays fixed, so I_z stays 40/3. The squared distances to the floor x-axis grow, increasing I_x by 60. In the uniform L-bracket, compare the centroid in the cutout with the balance point after dragging a hotspot toward one arm.

## §5.7 — What does the sign of the determinant tell us?

Follow corners 1, 2 and 3 in the lower pair at a common scale. Preserve and Reverse give determinants +0.14 and −0.14. Their areas match. Collapse maps the corners onto a line.

For nonlinear maps, compare the dashed derivative parallelogram at corner 1 with the finite curved image. The parabolic example uses the first quadrant to keep the map one-to-one. Place the first corner at the origin. Its derivative vanishes while the rest of the square still covers positive area.
