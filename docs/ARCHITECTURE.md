# TERRA CRUCIBLE — Technical Architecture

## 1. Simulation Resolution & Spatial Hierarchy
- **World Pixel Grid**: `512 × 320` (`163,840` cells) — chosen for exact integer scaling across every subsystem:
  - **Chunks**: `8 × 5` grid of `64 × 64` px chunks (`40` chunks total). Each chunk tracks double-buffered dirty bounding rectangles (`dirtyMinX/Y, dirtyMaxX/Y`) so sleeping static terrain consumes zero CPU cycles.
  - **Eulerian Pressure & Wind Grid**: `128 × 80` (`1/4` resolution) storing `vx`, `vy`, `pressure`, and `solidFraction`, solved with divergence projection + thermal buoyancy + advection.
  - **2D Radiance Cascades**: `512 × 320` divides cleanly by `2^c` for all 6 cascade levels (`c = 0..5`, spacings `1, 2, 4, 8, 16, 32`).

## 2. Structure-of-Arrays (SoA) Memory Layout (`WorldGrid.ts`)
Preallocated TypedArrays (zero per-frame GC allocation, WASM-compatible linear layout):
- `matId: Uint16Array(N)` — index into compiled Element Registry (`0 = Air`).
- `temp: Float32Array(N)` — temperature in °C (ambient `20.0`).
- `vx: Float32Array(N)`, `vy: Float32Array(N)` — sub-grid velocity for ballistic throw, falling acceleration, and shockwaves.
- `colorVar: Uint8Array(N)` — per-pixel deterministic mineral grain / shade variant.
- `life: Uint8Array(N)` — transient lifetime / fuel / moisture / bio-growth timer.
- `charge: Uint8Array(N)` — electrical pulse (`128..255` active spark, `1..127` refractory cooldown).
- `clock: Uint8Array(N)` — simulation tick parity bit preventing double-updates per scan.
- `rigidMask: Uint8Array(N)` — `0` for cellular world pixels, `>0` for pixels currently rasterized from a `PixelRigidBody` or articulated `PixelRig`.

## 3. Data-Driven Element Registry & O(1) Reaction Compiler (`src/engine/elements/`)
- **125+ Elements** across 7 realistic categories (`geology`, `fluids`, `metals`, `gases`, `organics`, `chemicals`, `electronics`).
- **Compiled Reaction Matrix**: At startup (and whenever modified in **Element Lab**), explicit pair rules and tag-based chemical rules (e.g. `alkali + water`, `acid + metal`, `acid + carbonate`, `oxidizer + fuel`) compile into a fast flat lookup map keyed by `(matA << 16) | matB` for O(1) neighbor interaction checks inside the hot simulation loop.

## 4. Real-Time 2D Global Illumination (`src/engine/render/WebGL2Renderer.ts`)
All lighting is rasterized live on GPU (`GLSL 300 es`) with zero hardcoded sprite shading:
1. **G-Buffer Upload**: `uAlbedoTex` (color + opacity), `uEmissionTex` (HDR radiance / 4.0 including physical blackbody curve >525 °C + occlusion), `uMetaTex` (metallic, roughness, normalized temperature, charge).
2. **Jump Flood Algorithm (JFA) SDF**: 16-bit precision `RGBA8` coordinate packing across `9` passes (`256 → 1` px) computes exact Euclidean distance to nearest opaque shadow caster + interior depth for rock ambient occlusion.
3. **6-Cascade 2D Radiance Cascades**: Ping-pong pass from `c = 5` down to `c = 0` with direction-first probe packing, SDF sphere-traced raymarching, clamped bilinear upper-cascade merging (preventing edge light leaks), and analytical physical sun/sky integration at `c = 5`. Uses `RGBA16F` when `EXT_color_buffer_float`/`half_float` is supported with an automatic `RGBA8` fallback.
4. **Separable HDR Bloom & Deferred Material Composite**: Extracts surface normals from terrain alpha + SDF gradients, applies diffuse GI + metallic/wet specular + translucent water/glass transmission + HDR bloom + ACES filmic tone mapping, plus 7 scientific diagnostic views (`lit`, `gi`, `sdf`, `thermal`, `pressure`, `electric`, `unlit`).

## 5. Destructible Rigid Bodies & Procedural Pixel Rigs
- **Marching Squares + Douglas-Peucker Bridge (`RigidBodyBridge.ts`)**: Extracts simplified collision hulls from arbitrary pixel-element assets, integrates rigid-body gravity/rotation/buoyancy against world terrain, rasterizes intact pixels into `WorldGrid` via nearest-neighbor inverse rotation, and dynamically removes burned/corroded/shattered pixels while updating mass, inertia, and contours.
- **Procedural IK Pixel Rigs (`RigMotionEngine.ts`)**: Renders Dr. Kaya and the Survey Crawler Mk.II out of articulated pixel-material limb grids (two-bone analytic IK legs + Verlet secondary cloth/cables + live headlamp GI light) whose gait curves can be authored in the **Rig & Motion Studio**.
