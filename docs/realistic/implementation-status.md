# Realistic gameplay — specification implementation status

Scope: the nine supplied Ghoraz specification documents. This is a coverage summary, not a claim that all 350 individual acceptance points have passed.

| Specification | Changes in this release | Remaining verification or work |
|---|---|---|
| 01 Polish | Garage/HUD, traffic, road, camera, sound, drift, steering, tests | Per-vehicle visual inspection and subjective feel on real devices |
| 02 3D realism | Curved shared world, lighting, traffic models, skids, dust, wheel steering and quality settings | Higher fidelity individual models and material review |
| 03 Arabic HUD | RTL garage, road warnings, RPM/gear, signals, combo, orange/gold tokens | Manual cross-device layout review |
| 04 Wheels/lights/reverse | Fixed timestep, wheel radius spin, Ackermann-like steering, reverse and lamps | Inspect each individual vehicle model and wheel rig |
| 05 Cockpit | Existing model-derived cockpit, 3D steering wheel, adapted road-following camera and RPM HUD | Live reflected mirror views and fully integrated physical instrument cluster |
| 06 Desert | Curved desert roads and separated service traffic, signs, road fixtures, dust and scenery | Scene-by-scene reference accuracy and art pass |
| 07 NPC/audio | Directional NPCs, lane checks, hazard events, speed matching, procedural engine/gear/traffic audio | Recorded engine sounds and real listening tests across devices |
| 08 Full option / 350 points | Garage tuning/persistence, turbo, paint, rims, glow, exhaust and horns; special NPCs; event modes; motion and audio | Full point-by-point acceptance audit, detailed custom parts for every model, remaining fidelity and balancing tasks |
| 09 Road network | Shared three-road coordinates, actual return road and service road; U-turn and service connectors, barriers, signposting and NPC routes | Network uses arcade road-relative coordinates; validate all entry/exit paths and collision behavior at extreme speeds |

## Tests

`npm run check`, `npm run test:physics`, `npm run build`. Tests include previous steering, keyboard/touch/gamepad, lamps and vehicle physics plus curve projection, junction geometry, simulated U-turn, garage sanitization/tuning, virtual drivetrain and a long seeded traffic run. Build emits a non-fatal bundle-size warning. No FPS or production device performance claim is made.
