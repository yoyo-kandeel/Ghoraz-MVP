# Realistic gameplay — specification implementation status

Scope: the nine supplied Ghoraz specification documents. This is a coverage summary, not a claim that all 350 individual acceptance points have passed.

| Specification | Changes in this release | Remaining verification or work |
|---|---|---|
| 01 Polish | Garage/HUD, traffic, road, camera, sound, drift, steering, tests | Per-vehicle visual inspection and subjective feel on real devices |
| 02 3D realism | Curved shared world, lighting, traffic models, skids, dust, wheel steering and quality settings | Higher fidelity individual models and material review |
| 03 Arabic HUD | RTL garage, road warnings, RPM/gear, signals, combo, orange/gold tokens | Manual cross-device layout review |
| 04 Wheels/lights/reverse | Fixed timestep, wheel radius spin, Ackermann-like steering, reverse and lamps | Inspect each individual vehicle model and wheel rig |
| 05 Cockpit | Existing model-derived cockpit, 3D steering wheel, adapted road-following camera and RPM HUD | Live three-view mirrors and camera-relative instrument fixtures now implemented; per-model physical dashboard placement and visual acceptance remain |
| 06 Desert | Curved desert roads and separated service traffic, signs, road fixtures, dust and scenery | Scene-by-scene reference accuracy and art pass |
| 07 NPC/audio | Directional NPCs, lane checks, hazard events, speed matching, procedural engine/gear/traffic audio | Original generated engine loops with RPM crossfade and class-specific voice now integrated; genuine vehicle recordings and real listening tests remain |
| 08 Full option / 350 points | Garage tuning/persistence, turbo, paint, rims, glow, exhaust and horns; special NPCs; event modes; motion and audio | Full point-by-point acceptance audit, detailed custom parts for every model, remaining fidelity and balancing tasks |
| 09 Road network | Shared three-road coordinates, actual return road and service road; U-turn and service connectors, barriers, signposting and NPC routes | Network uses arcade road-relative coordinates; validate all entry/exit paths and collision behavior at extreme speeds |

## Tests

`npm run check`, `npm run test:physics`, `npm run build`. Tests include previous steering, keyboard/touch/gamepad, lamps and vehicle physics plus curve projection, junction geometry, simulated U-turn, garage sanitization/tuning, virtual drivetrain and a long seeded traffic run. Build emits a non-fatal bundle-size warning. No FPS or production device performance claim is made.

## Follow-up release

- Three mirrored live rear views and illuminated near-field instrument panel rendered in the cockpit. The fixtures use a camera-relative mount to fit all cars, rather than custom dashboard geometry for every car. Mirror targets refresh one at a time without post-processing or shadows.
- Rear glance (hold B), camera shake preference, measured sustained drift rewards and additional lighting on the return/service roads. Street furniture does not occupy open connector gaps.
- Three original generated engine-effect loops (Ogg), layered by RPM and throttle, with class-specific pitch and a procedural fallback. These are generated effects, **not** real microphone recordings.
- Low quality avoids dynamic shadow rendering and culls distant traffic visually and uses inexpensive proxy NPC shapes for distant traffic while retaining simulation. The fixed loop can catch up to 120 ms per visible frame without a large backlog.
- Static GLB audit tests all 18 original vehicle asset containers, wheel/steering nodes and customizable paint/lamp materials.
- Chromium software-rendered smoke test: game boots, garage opens, turbo/paint persistence is observable in localStorage, cockpit fixtures activate, mobile garage layout is bounded, no JS errors observed in that run. The first short software-rendered test did not confirm acceleration. After adaptive traffic and fixed-loop optimizations, a second production-build Chromium smoke test confirmed speed increasing outside (3 km/h) and inside the cockpit (4 km/h), three lives intact, working garage persistence, mobile layout, and zero observed JavaScript errors. This is a smoke test only: real-device FPS, exact geometry placement, audio listening quality and all browser combinations remain unverified.
- See [350-point coverage matrix](350-point-coverage.md) for conservative source-review status. This matrix distinguishes code evidence from partial work and acceptance checks; code evidence is not equivalent to acceptance.

## Steering, road anchoring and mobile controls

- Removed the hard highway heading clamp. Low-speed manoeuvring permits full yaw rotation; the heading aid only applies after release at highway speeds, with speed-dependent curvature limits and physical road boundaries retained. Full-lock low-speed throttle progressively limits speed for tight turns.
- Real simulation tests: 360-degree left and right turns, 4.77 s and 5.63 s respectively; 100 and 200 km/h lane change 1.23 s in the deterministic test (previously 1.53 s), with measured peak lateral acceleration 5.95/5.98 m/s². These are simulation metrics, not real-car specifications.
- Road mesh, rails and lane markings share a translated 24 m render anchor, reducing geometry/instance updates. Asphalt UVs use stable road coordinates instead of scrolling the asphalt maps with the vehicle. Tests cover geometry buffer reuse and texture phase across forward/reverse anchor changes.
- Automatic touch mode, portrait/landscape HUD with safe-area spacing, multi-pointer pedals and steering, selectable arrows or drag wheel, persistent touch preferences, turn signals/hazards, high-beam flash, horn, rear glance and optional browser fullscreen. Keyboard/gamepad controls remain available. Pointer cancellation, blur, orientation change and garage opening release controls.
- Portrait chase camera uses a wider view and extra distance. The game's existing auto/low rendering quality settings remain available.
- TypeScript check, physics/input/render tests, production build and all 18 GLB static asset audits passed. Real Android/iOS device testing and FPS validation are outstanding.
- Chromium mobile-emulation production smoke: game loaded at 390×844 and 844×390 with every touch button inside the viewport and zero observed JavaScript errors. Follow-up HUD refinement moves the instruments and auxiliary buttons away from the vehicle's chase-view centre.

## Mobile rendering and steering revision (after user device feedback)

- Default arcade grip/steering response raised, reversal and release made quicker, and full-lock manoeuvring speed increased. Added persistent steering sensitivity (soft, fast default, extra-fast) in Garage. High-speed chase camera partially follows the road heading rather than immediately rotating the entire view. The game still uses class-specific physics and collision boundaries; no fixed yaw clamp.
- Deterministic tests: lane change at both 100/200 km/h takes 0.90 seconds (formerly 1.23s); peak simulated lateral acceleration 10.40/10.47 m/s². Full turns complete in 3.87s and 4.90s. Tests also verify left/right in both traffic directions, with throttle applied, wheel return and heading settle. These are arcade simulation values, not real-vehicle performance.
- Dedicated mobile profile: selected GLB only at startup; no automatic background download of the other 17 models. NPC class estimates are registered without model downloads and selected vehicles retain measured dimensions. The selected vehicle uses the existing LOD1 if present; compatible primitives are merged without removing wheel/steering motion or paint/lamp materials. Traffic, poles and lamps use instanced batches on phones; close special vehicles retain their original models. Mobile uses diffuse road/sand maps, procedural sky/reflections, simpler desert, adaptive drawing-buffer resolution (mobile avoids expensive multisampling), adaptive original LOD selection and direct rendering without post-processing or dynamic shadow passes. Desktop retains its full graphics path.
- CSS canvas is pinned to dynamic viewport dimensions; camera/backing buffer re-evaluate the actual visible viewport after rotation/resize. Mobile HUD no longer depends on desktop scale; touch controls and safe areas adapt at narrow portrait and landscape widths. Mobile pixel-budget regression tests verify symmetric rotation.
- TypeScript, production build, physics/input/render tests and all 18 GLB static audits pass. Chromium mobile-emulation run (390×844, 320×568, 568×320, 844×390) verified touch gas + steering together, acceleration, canvas aspect and all touch buttons within bounds, zero JS errors on an intermediate build. A measured intermediate rendering pass reduced representative draw calls from 484 to 222 with batches; final pre-refinement boot sample measured 208. Counts depend on what is visible. Only selected GLB was requested. Software-GPU frame rates remain low in the test environment; real Android/iPhone FPS, visual quality and subjective controls must still be checked on physical hardware.

- Final mobile quality refinement: auto starts at a smaller pixel budget and steps down faster under sustained slow frames, uses original LOD2 if needed, and allows explicit High (original LOD0) or Low (LOD2) from the garage. The software-only sample was especially slow with native MSAA, so MSAA remains desktop-only.
