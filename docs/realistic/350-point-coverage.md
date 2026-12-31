# 350-point implementation coverage (source review)

Scope: requirement numbers 1–350 from the supplied Mega Spec; lists are mutually exclusive. **Code evidence** indicates a relevant implementation exists, not individual acceptance. **Acceptance** means device, visual, listening, performance or scenario validation is still required. **Partial / open** means no complete implementation was established. The audit is intentionally conservative; cross-browser and real-device performance are not claimed.

| IDs | Area | Code evidence | Acceptance | Partial / open |
|---|---|---|---|---|
| 1–50 | Wheels and motion | 1, 2, 3, 4, 5, 6, 10, 12, 13, 17, 18, 19, 20, 21, 22, 24, 25, 26, 31, 32, 33, 36, 37, 38, 39, 40, 41, 42, 47, 49, 50 | 8, 9, 16, 27, 28, 29, 34, 35, 44, 45, 46, 48 | 7, 11, 14, 15, 23, 30, 43 |
| 51–100 | Lighting | 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 75, 79, 80, 81, 83, 84, 85, 86, 87, 88, 92, 96, 100 | 74, 77, 78, 82, 90, 95, 97, 98, 99 | 61, 76, 89, 91, 93, 94 |
| 101–145 | Cockpit | 101, 102, 103, 104, 105, 107, 108, 109, 111, 112, 113, 114, 118, 119, 120, 121, 122, 125, 131, 133, 134, 140, 143, 144 | 115, 116, 117, 123, 126, 127, 128, 129, 130, 132, 135, 136, 137, 138, 141, 142, 145 | 106, 110, 124, 139 |
| 146–200 | Desert | 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 168, 171, 175, 177, 178, 179, 181, 182, 183, 187, 188, 191, 192, 194, 195, 196, 197, 200 | 167, 170, 172, 173, 174, 180, 184, 185, 186, 190, 193, 198, 199 | 169, 176, 189 |
| 201–260 | Traffic and events | 201, 202, 203, 204, 205, 206, 207, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 228, 230, 232, 233, 235, 236, 239, 241, 242, 249, 251, 252, 253, 255, 256, 257, 259, 260 | 208, 226, 227, 229, 231, 238, 243, 244, 245, 246, 247, 248, 250, 258 | 225, 234, 237, 240, 254 |
| 261–310 | Garage and sound | 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 289, 290, 297, 298, 300, 302, 303, 304, 305, 307, 308, 309, 310 | 273, 286, 287, 288, 291, 292, 294, 295, 296, 299, 301, 306 | 293 |
| 311–350 | HUD, tests and architecture | 311, 312, 314, 315, 317, 319, 323, 324, 325, 329, 330, 333, 334, 335, 340, 341, 343, 344, 345, 349 | 313, 318, 320, 321, 322, 326, 327, 328, 331, 332, 336, 337, 338, 339, 342, 346, 347, 348, 350 | 316 |

Counts: **227 code-evidence IDs**, **96 acceptance-check IDs**, **27 partial/open IDs** (350 total). These are review categories, not a percentage of completion.

Evidence map: `src/render/wheels.ts`, `motion.ts`, `lamps.ts`, `cockpit.ts`, `cabinDisplays.ts`, `roadNetwork.ts`, `world.ts`, `src/game/traffic.ts`, `events.ts`, `simulation.ts`, `soundEngine.ts`, `src/ui/garage.ts`, `nearMissTracker.ts`, and automated suites in `tests/`.

Acceptance priorities: actual mobile/desktop GPU responsiveness; full camera/mirror visual alignment on every model; vehicle-specific interior detail and true recordings; full scenario and signal testing; cross-browser audio and control; artwork and difficulty balancing.
