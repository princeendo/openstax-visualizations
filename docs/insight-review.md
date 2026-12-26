# Insight review

The question for every exhibit: does using it change what a student understands, or does it only display information? Volume 2 Chapter 7 is the pilot. The maintainer reviews it before the standard is applied to other chapters.

## Process

- The unit of review is an exhibit. An exhibit shared between volumes is reviewed once, for every section that uses it.
- Two reviewers look at the running page each round, with fresh eyes and the history of earlier findings. A builder makes the requested changes between rounds.
- An exhibit is finished after at least three rounds, when both reviewers ask for no changes in two successive rounds.
- Reviewers separate **required changes** from optional notes. Only required changes block. A required change names what a student would misunderstand, miss or be unable to do.

**Insight reviewer:** questions 1–4. **Craft reviewer:** questions 5–8.

## Standard

1. **Aha.** Name the one idea in a sentence. The student should find it by moving something, before reading the explanation. Numbers confirm it.
2. **Cause is visible.** When one representation generates another, they share an axis, a length or a moving part, so the eye can follow it from one to the other. Two graphs that merely update together do not count. Where it makes sense, both can be dragged.
3. **Prior knowledge.** The picture contains something the student already knows (unit circle, slope triangle, Riemann rectangles, Pythagoras) and the new idea visibly grows from it. A sentence mentioning the old idea is not enough.
4. **Prediction and contrast.** At least one prompt asks for a prediction the exhibit can prove wrong. Presets differ because each teaches something different, including the usual mistake.
5. **Color and shading carry meaning.** One color is one quantity in every view, and shading encodes a quantity, sign or order. Meaning never depends on hue alone. Use the theme tokens and check both themes.
6. **True mathematics.** Text, labels and picture agree in every reachable state, including endpoints and degenerate cases. Equal scales wherever shape, angle or length matters.
7. **Usable.** Works with mouse, touch and keyboard, with named controls. At 390 px wide there is no horizontal scroll and essential plot text is at least 9 CSS px. Labels do not hide the thing being studied.
8. **Restraint.** Every element serves the idea. Remove readouts that repeat the picture. More panels is not more insight.

## Chapter color grammar (V2 Ch. 7 / V3 Ch. 1)

| Quantity | Token |
| --- | --- |
| The curve | `--math-curve` |
| Horizontal: x, dx | `--math-secant` |
| Vertical: y, dy | `--math-area` |
| Radial: r-direction, dr | `--math-secant` |
| Angular: r dθ | `--math-area` |
| Tangent, ds; negative r | `--math-tangent` |
| The current parameter (t or θ) | `--math-parameter` |

An accumulated quantity uses a translucent fill of its own color in every view where it appears.

## Pilot directions

These are starting points. Reviewers may argue for something better.

### §7.1 `parametric-curves`: two graphs, one moving point

Before: x(t) and y(t) are both drawn as heights in a strip below the curve, so nothing visually carries x(t) to the point's horizontal position. The plane has unequal scales.

- Put y(t) to the right of the plane on the same vertical axis. Put x(t) below it on the same horizontal axis, with time running down. A level beam and a plumb beam join each graph to the moving point.
- Open on the unit circle, x = cos t and y = sin t, so the student sees the Volume 1 unroller from a new side. The other presets show what changes when the two graphs change.
- Work both ways: drag the point and the graphs respond; drag time on either graph and the point responds.
- Mark equal time steps on the curve. Bunched marks mean slow, which sets up §7.2.
- At a self-crossing, light both times on both graphs.
- Offer a prediction: show only the two graphs, then reveal the curve they make.

### §7.2 `parametric-calculus`: rates become slope, length and area

Before: only tangents are covered. The section also teaches arc length and area.

- Slope: the velocity's horizontal and vertical legs form the slope triangle, so dy/dx is their ratio. Signs of the two rates explain direction. The two tangents at the crossing stay visible.
- Length: beside the curve, plot speed against t. The area under it is the distance travelled; the same shading marks the travelled arc. This is Volume 1's distance-from-velocity idea.
- Area: on one cycloid arch, sweep strips y dx and compare with the rolling wheel's disc. The arch holds exactly three.

### §7.3 `polar-coordinates`: bend the graph around the pole

Before: the two views are linked by a shared cursor, but the transformation between them is left to the imagination.

- Let the student bend the r(θ) graph into the polar curve with one continuous control: the θ-axis closes to the pole, vertical lines become rays, horizontal lines become circles, and each vertical bar becomes a spoke of the same length.
- Carry sign through the bend: bars below the axis become spokes pointing backward. Keep the forward ray and the reflected point visible together.
- Let one point show several polar names.
- Wrap the landmark buttons and stack the views on a phone.

### §7.4 `polar-area-wedges`: wedges are Riemann rectangles in disguise

Before: midpoint wedges on a full cardioid are exact for n ≥ 3, so the gap reads 0.0000 and refinement shows nothing.

- Bracket the area with inner and outer wedges (smallest and largest radius on each slice). The band between them shrinks as n grows.
- Beside the curve, plot ½r² against θ. Each wedge matches a rectangle of the same area and shade, joining this to Volume 1 Riemann sums.
- Make the ½ visible: a thin wedge is nearly a triangle with base r Δθ and height r.
- On the rose, shade a second traversal differently and tally swept area separately from covered area.

### §7.4 `polar-arc-length`: Pythagoras on a polar grid

Before: the step triangle is good, but the panel beside it is mostly numbers, and the "circle, dr = 0" prompt uses a circle whose r changes.

- Add a centered circle, where dr really is zero. Keep the off-center circle as the contrast.
- Replace the numeric panel with √(r² + r′²) against θ, whose area is the length. Draw r alone beneath it. The shaded gap is the length lost by using only r dθ, the usual mistake.
- Let the student shrink dθ and watch the curved triangle become straight.

### §7.5 `conic-sections`: cut the cone

Before: no cone appears.

- Tilt a plane through a cone beside the flat curve. One control changes both. The cut and the curve share color, and the moving point appears on both. The tilt for each e comes from e = cos β / cos α, with α and β the angles that the cone's side and the plane make with the axis.
- The parabola happens when the plane is parallel to the cone's side; past that, the plane meets the other half.
- Keep focus and directrix. Show PF and e·PD as bars that stay equal while P moves.
- As e approaches 0, replace the departing directrix with an off-screen arrow and its distance.
- Optional: a sphere resting on the plane inside the cone touches it exactly at the focus.

## Review log

Required changes per round are shown as insight + craft.

| Exhibit | Main review | After the parameter color was added |
| --- | --- | --- |
| `parametric-curves` | 4+2, 0+1, 0+0, 0+0 | craft 0, 0 |
| `parametric-calculus` | 2+5, 0+2, then 0+1 for seven rounds | 1+1, 0+0, 0+0 |
| `polar-coordinates` | 5+3, 0+0, 0+1, 0+0, 0+0 | craft 0, 0 |
| `polar-area-wedges` | 4+2, 0+1, 0+0, 0+0 | not changed |
| `polar-arc-length` | 3+4, 0+2, 0+0, 0+0 | craft 0, 0 |
| `conic-sections` | 2+2, 1+0, 0+0, 0+0 | craft 0, 0 |

The last craft change on `parametric-calculus` was a theme color that builders were not allowed to edit. In later chapters, a finding a builder cannot fix goes to the coordinator at once.

Touch was tested by emulation only, not on a real phone.

`--math-parameter` is used only by this chapter's exhibits. Other exhibits still use `--math-handle-q`, which matches `--math-secant` in the dark theme; check this as each chapter is reviewed.

## Later chapters

Each chapter has its own color grammar and directions. Required changes per round are shown as insight + craft.

### [Calculus Volume 1, Chapter 1: Functions and Graphs](insight-review/v1-ch1.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `function-domain-range` | 3+1, 0+0, 0+1, 0+0, 0+0 | complete |
| `function-transformations` | 3+2, 0+0, 0+0 | complete |
| `function-families` | 2+2, 0+0, 0+0 | complete |
| `unit-circle-trig` | 4+5, 0+1, 0+0, 0+0 | complete |
| `inverse-reflection` | 4+2, 0+1, 0+1, 0+0, 0+0 | complete |
| `exp-log-duality` | 3+3, 0+1, 0+0, 0+0 | complete |

### [Calculus Volume 1, Chapter 2: Limits](insight-review/v1-ch2.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `secant-to-tangent` | 3+1, 0+2, 0+0, 0+0 | complete |
| `riemann-sums` | 3+3, 0+1, 0+0, 0+0 | complete |
| `limit-explorer` | 3+3, 0+0, 0+0 | complete |
| `squeeze-theorem` | 2+3, 0+0, 0+0 | complete |
| `continuity-ivt` | 3+3, 0+0, 0+0 | complete |
| `epsilon-delta-game` | 2+3, 0+1, 0+0, 0+0 | complete |

### [Calculus Volume 1, Chapter 3: Derivatives](insight-review/v1-ch3.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `derivative-grapher` | 3+3, 0+0, 0+0 | complete |
| `product-rule-geometry` | 3+3, 0+2, 0+0, 0+0 | complete |
| `position-velocity-accel` | 2+2, 1+0, 0+0, 0+0 | complete |
| `trig-derivative-compass` | 2+2, 0+0, 0+0 | complete |
| `chain-rule-gears` | 3+4, 1+1, 1+1, 0+0, 0+0 | complete |
| `inverse-derivative-reciprocal` | 3+3, 1+0, 0+0, 0+0 | complete |
| `implicit-curves` | 3+3, 0+0, 0+0 | complete |
| `exp-self-derivative` | 3+5, 1+2, 0+0, 0+0 | complete |

### [Calculus Volume 1, Chapter 4: Applications of Derivatives](insight-review/v1-ch4.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `related-rates` | 5+3, 0+1, 0+0, 0+0 | complete |
| `linear-approximation` | 5+5, 0+0, 0+0 | complete |
| `maxima-minima` | 4+3, 0+1, 0+1, 0+0, 0+1, 0+0, 0+0 | complete |
| `mean-value-theorem` | 2+1, 0+0, 0+0 | complete |
| `graph-shape-concavity` | 3+2, 0+0, 0+0 | complete |
| `limits-infinity-asymptotes` | 3+2, 1+0, 0+0, 0+0 | complete |
| `applied-optimization` | 3+1, 0+0, 0+0 | complete |
| `lhopitals-rule` | 3+1, 1+1, 0+1, 0+1, 0+0, 0+0 | complete |
| `newtons-method` | 3+3, 0+3, 0+0, 1+0, 0+1, 0+0, 0+1, 0+1, 0+0, 0+0 | complete |
| `antiderivatives-family` | 3+5, 0+2, 0+0, 0+0 | complete |

### [Calculus Volume 1, Chapter 5: Integration](insight-review/v1-ch5.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `definite-integral-signed` | 3+2, 0+0, 0+0 | complete |
| `ftc-accumulation` | 4+1, 0+1, 0+0, 0+0 | complete |
| `net-change-theorem` | 2+4, 1+1, 0+0, 0+0 | complete |
| `u-substitution-stretch` | 3+2, 0+0, 0+0 | complete |
| `exp-log-integrals` | 4+3, 1+1, 0+0, 0+0 | complete |
| `inverse-trig-integrals` | 4+5, 0+0, 0+0 | complete |

### [Calculus Volume 1, Chapter 6: Applications of Integration](insight-review/v1-ch6.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `areas-between-curves` | 3+3, 0+0, 0+0 | complete |
| `volumes-slicing-disks` | 4+2, 0+1, 0+0, 0+0 | complete |
| `cylindrical-shells` | 3+4, 0+0, 0+0 | complete |
| `arc-length-polygonal` | 4+3, 0+1, 0+0, 0+2, 0+0, 0+0 | complete |
| `surface-area-frustums` | 4+3, 0+1, 0+0, 0+0 | complete |
| `physical-work-force` | 3+2, 0+0, 0+0 | complete |
| `moments-center-of-mass` | 4+2, 0+0, 0+0 | complete |
| `log-integral-definition` | 3+1, 1+1, 0+1, 0+0, 0+0 | complete |
| `exponential-growth-decay` | 3+3, 2+1, 0+0, 0+0 | complete |
| `hyperbolic-functions` | 5+4, 0+4, 0+0, 0+0 | complete |

### [Calculus Volume 2, Chapter 3: Techniques of Integration](insight-review/v2-ch3.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `integration-by-parts` | 3+2, 0+0, 0+0 | complete |
| `trigonometric-integrals` | 4+3, 0+1, 0+0, 0+0 | complete |
| `trig-substitution` | 3+2, 0+1, 0+0, 0+0 | complete |
| `partial-fractions` | 4+3, 1+3, 0+0, 0+0 | complete |
| `integration-strategies` | 3+3, 0+0, 0+0 | complete |
| `numerical-integration` | 4+5, 0+2, 0+1, 0+0, 0+0 | complete |
| `improper-integrals` | 5+3, 1+1, 0+0, 0+0 | complete |

### [Calculus Volume 2, Chapter 4 — Introduction to Differential Equations](insight-review/v2-ch4.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `diff-eq-basics` | 0+1, 0+0, 0+0 | complete |
| `direction-fields-euler` | 0+1, 0+0, 0+0 | complete |
| `separable-equations` | 0+0, 0+0, 0+0 | complete |
| `logistic-equation` | 0+1, 0+0, 0+0 | complete |
| `first-order-linear` | 0+0, 0+0, 0+0 | complete |

### [Calculus Volume 2, Chapter 5 — Sequences and Series](insight-review/v2-ch5.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `sequences-convergence` | 0+1, 0+0, 0+0 | complete |
| `infinite-series-partials` | 0+0, 0+0, 0+0 | complete |
| `divergence-integral-tests` | 0+0, 0+0, 0+0 | complete |
| `comparison-tests` | 0+1, 0+0, 0+0 | complete |
| `alternating-series` | 0+1, 0+0, 0+0 | complete |
| `ratio-root-tests` | 0+1, 0+0, 0+0 | complete |

### [Calculus Volume 2, Chapter 6 — Power Series](insight-review/v2-ch6.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `power-series-convergence` | 0+2, 0+0, 0+0 | complete |
| `power-series-operations` | 0+1, 0+0, 0+0 | complete |
| `taylor-polynomials` | 0+1, 0+0, 0+0 | complete |
| `working-with-taylor-series` | 0+2, 0+0, 0+0 | complete |

### [Calculus Volume 3, Chapter 2 — Vectors in Space](insight-review/v3-ch2.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `vectors-2d` | 0+2, 0+0, 0+0 | complete |
| `vectors-3d` | 0+0, 0+0, 0+0 | complete |
| `dot-product-projection` | 0+1, 0+0, 0+0 | complete |
| `cross-product-area` | 0+0, 0+0, 0+0 | complete |
| `lines-planes-3d` | 0+0, 0+0, 0+0 | complete |
| `quadric-surfaces` | 0+0, 0+0, 0+0 | complete |
| `cylindrical-spherical-coords` | 0+1, 0+0, 0+0 | complete |

### [Calculus Volume 3, Chapter 3 — Vector-Valued Functions](insight-review/v3-ch3.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `space-curves-3d` | 0+0, 0+0, 0+0 | complete |
| `vector-func-calculus` | 0+0, 0+0, 0+0 | complete |
| `curvature-osculating` | 1+0, 0+0, 0+1, 0+0, 0+0 | complete |
| `motion-tnb-frame` | 1+1, 0+0, 0+0 | complete |

### [Calculus Volume 3, Chapter 4 — Differentiation of Functions of Several Variables](insight-review/v3-ch4.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `multivariable-surfaces-contours` | 0+0, 0+0, 0+0 | complete |
| `multivariable-limits-paths` | 0+0, 0+0, 0+0 | complete |
| `partial-derivatives-slices` | 0+0, 0+0, 0+0 | complete |
| `tangent-plane-approx` | 0+0, 0+0, 0+0 | complete |
| `multivariable-chain-rule` | 0+0, 0+0, 0+0, 0+0, 0+0 | complete |
| `directional-derivative-gradient` | 0+0, 0+0, 0+0, 0+0, 0+0 | complete |
| `multivariable-extrema-saddle` | 0+0, 0+0, 0+0 | complete |
| `lagrange-multipliers` | 0+0, 0+0, 0+0 | complete |

Two extra rounds checked restored playback in §4.5. An additional mobile check caught a clipped slope in §4.6 after round three. Both reviewers repeated their checks after the layout fix.

### [Calculus Volume 3, Chapter 5 — Multiple Integration](insight-review/v3-ch5.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `double-integral-rect` | 0+0, 0+0, 0+0 | complete |
| `double-integral-general` | 0+0, 0+0, 0+0 | complete |
| `double-integral-polar` | 0+0, 0+0, 0+0 | complete |
| `triple-integral-box` | 0+0, 0+0, 0+0 | complete |
| `triple-integral-cyl-sph` | 0+1, 0+0, 0+0 | complete |
| `center-of-mass-3d` | 0+0, 0+0, 0+0 | complete |
| `jacobian-change-of-vars` | 0+0, 0+0, 0+0 | complete |

### [Calculus Volume 3, Chapter 6 — Vector Calculus](insight-review/v3-ch6.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `vector-fields-flow` | 0+0, 0+0, 0+0 | complete |
| `line-integrals-work` | 0+0, 0+0, 0+0 | complete |
| `conservative-fields-potential` | 0+0, 0+0, 0+0 | complete |
| `greens-theorem-circulation` | 0+0, 0+0, 0+0, 0+0, 0+0 | complete |
| `divergence-curl-probe` | 0+0, 0+0, 0+0 | complete |
| `surface-integrals-flux` | 2+1, 0+0, 0+0 | complete |
| `stokes-theorem-curl-loop` | 0+0, 0+0, 0+0, 0+0, 0+0 | complete |
| `divergence-theorem-flux` | 0+0, 0+0, 0+0 | complete |

In §6.6 the first round identified prompts that disclosed results, a missing disk comparison and small projection labels. Both reviewers repeated their checks after the revisions. Extra rounds verified the magnified shared edges in §6.4 and the closed-form area readout in §6.7.

### [Calculus Volume 3, Chapter 7 — Second-Order Differential Equations](insight-review/v3-ch7.md)

| Exhibit | Rounds | Result |
| --- | --- | --- |
| `second-order-homogeneous` | 0+0, 0+0, 0+0 | complete |
| `nonhomogeneous-resonance` | 2+1, 0+0, 0+0 | complete |
| `harmonic-oscillator-apps` | 1+1, 0+0, 0+0 | complete |
| `series-solutions-ode` | 0+0, 0+0, 0+0 | complete |

In §§7.2 and 7.3 the first round caught presets that disclosed outcomes and labels that shrank on phones. In §7.2 the short time window and changing scale also obscured the effect of weak damping. Both reviewers checked the revisions in two further rounds.

### Shared interface and teaching tasks

| Task | Rounds | Result |
| --- | --- | --- |
| Narrow-screen plots | 0+0, 0+0, 0+0 | complete |
| Product Rule discovery | 1+1, 0+0, 0+0 | complete |
| Keyboard exploration | 1+1, 0+0, 0+0 | complete |
| Catalog search and assignment | 3+3, 0+0, 0+0 | complete |

- **Narrow screens.** Earlier chapter work put the height profile below the disk and surface. Both reviewers read the path limit and reached 2π without horizontal scrolling at 390 CSS pixels in both themes. Polar Coordinates now also offers wrapping half-π shortcuts through the end of each curve.
- **Product Rule.** The opening square asks students to halve Δx and compare the pieces. Opening “Reveal explanation” immediately shows why the corner shrinks to a quarter while each strip halves. Instructors can open it before moving either slider.
- **Keyboard exploration.** The original sliders had implicit names. Explicit names now stay fixed as their values change. Front, Side and Top buttons extend the existing Vectors 3D views to the other 19 orbit exhibits. Chromium accessibility checks covered slider names and camera buttons.
- **Catalog.** Status filters disappear when every matching section is live. Searching for “squeeze” in Volume 1 finds The Limit Laws. A unique exhibit match opens directly. Selecting a secondary exhibit adds its stable ID to the URL, for example `?exhibit=riemann-sums`. Back, Forward and reload restored the selected exhibit on all six multi-exhibit pages in a production preview.
