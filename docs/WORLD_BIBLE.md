# TERRA CRUCIBLE — World Bible & Visual Direction

## 1. Core Premise & Realistic Pillars
**Terra Crucible** is a 100% realistic Earth-science, engineering, and natural-history destructible pixel-element simulation set at the **Crucible Valley Research Station** — a coastal volcanic and hydrological peninsula where every single pixel on screen is a real physical substance governed by density, fluid dispersion, Fourier heat conduction, phase change, stoichiometry, electrical conductivity, pressure shockwaves, and dynamic global illumination.

### Non-Negotiable Rules
1. **Zero Fantasy, Zero Magic**: No mana, potions, spells, neon sci-fi crystals, or purple-void clichés. Every luminous, explosive, or biological effect comes from authentic physics and chemistry (blackbody radiation above 525 °C, tungsten incandescence, LED electroluminescence, exothermic alkali/thermite reactions, arc discharge, combustion, plant growth).
2. **Every Pixel Is Real Matter**: Characters, rovers, crates, propane canisters, lanterns, trees, dams, and mountains are never static painted sprites — every piece is rasterized into live pixel elements (`iron`, `copper`, `oak_wood`, `cloth`, `rubber`, `glass`, `tungsten`, `lithium`, `water`, `stone`) that react, heat, burn, rust, melt, short-circuit, and fracture pixel-by-pixel.
3. **Rasterized Global Illumination**: No baked highlights or fake circular gradient overlays. Lighting and penumbra shadows come from real-time GPU 2D Radiance Cascades over a Jump-Flood Signed Distance Field, driving sunlit shafts, bounce illumination off colored terrain, submerged light transmission through water/glass, and thermal blackbody glow.
4. **Reference-Locked Consistency**: Every visual asset, biome palette, character silhouette, and mechanical rover starts from locked visual reference sheets and feeds directly through our in-browser **Asset Forge** and **Rig & Motion Studio**.

---

## 2. World Locations & Biomes (Crucible Valley Peninsula)

### Biome 1: Timberline Watershed & Hydro Dam
- **Geology & Matter**: Layered granite bedrock, topsoil, humus, river sand, gravel, pine/oak timber, concrete retaining dam, copper turbine busbars, clear freshwater stream.
- **Atmosphere & Lighting**: Golden-hour low-angle sunlight filtering through alpine pine canopies, casting sharp surface highlights on dam concrete and soft shadows into an underlying equipment bunker lit by a warm tungsten work lamp.
- **Interactive Science**: Breaching the dam sends kinetic water flooding downslope, soaking dry soil into mud, watering seeds, and shorting exposed copper lines or energizing water-cooled electrolysis cells.

### Biome 2: Geothermal Basalt Caldera
- **Geology & Matter**: Columnar basalt walls, deep magma chamber (~1250 °C), pumice crusts, crystalline sulfur fumaroles, obsidian seams, superheated steam vents.
- **Atmosphere & Lighting**: Stark underground darkness pierced solely by intense blackbody thermal radiation (deep cherry red → amber orange → blinding yellow-white) bouncing off rough basalt ledges.
- **Interactive Science**: Water seeping through fractured rock meets magma, flash-quenching molten rock into glassy obsidian and blasting high-pressure steam up through chimneys.

### Biome 3: Limestone Karst & Underground Aquifer
- **Geology & Matter**: Porous limestone strata, stalactite formations, wet clay beds, submerged brine/freshwater caverns, trapped methane pockets, dry soot.
- **Atmosphere & Lighting**: Pitch-dark subterranean chambers illuminated dynamically by flare compounds, helmet lamps, or methane ignition flashes that cast sweeping shadows across stalactites.
- **Interactive Science**: Hydrochloric or sulfuric acid dissolves limestone into fizzing CO₂ gas bubbles, opening hidden flooded passages; sparks ignite methane pockets.

### Biome 4: Abandoned Foundry & High-Voltage Substation
- **Geology & Matter**: Weathered steel I-beams, firebrick blast furnace, coal beds, copper busbars, PVC insulation, iron anvils, propane cylinders, crude oil drums, glass gauges.
- **Atmosphere & Lighting**: Overcast slate daylight outside contrasting with high-temperature furnace fire, flying sparks, and cyan-white electrical arcs.
- **Interactive Science**: Thermite ignitions reach 2500 °C to melt steel girders; DC battery banks drive copper circuits, NTC/PTC thermistors, tungsten filaments, and high-voltage arc gaps.

### Biome 5: Coastal Salt Marsh & Storm Cliff
- **Geology & Matter**: Sedimentary sandstone cliffs, saltwater tides, dense brine pools, iron silt, rusting pier pilings, peat, drifting mist clouds.
- **Atmosphere & Lighting**: Atmospheric dusk indigo sky punctuated by high-altitude lightning discharges and reflective water surfaces.
- **Interactive Science**: Saltwater conducts electricity cleanly (splitting into hydrogen + oxygen via electrolysis), rusts submerged iron structures, and depresses ice freezing points.

---

## 3. Protagonist & Field Entities

### Protagonist: Dr. Kaya (Field Environmental Engineer)
- **Role**: Geologist and field systems engineer surveying Crucible Valley's thermal and hydrological anomalies.
- **Material Anatomy (Pixel-Element Composition)**:
  - **Helmet & Headlamp**: Titanium/steel shell + borosilicate glass lens + tungsten filament emitting directional Radiance Cascade light.
  - **Jacket & Scarf**: High-visibility ochre-amber insulated weatherproof cloth + flexible Verlet-simulated canvas scarf/lanyard.
  - **Trousers & Boots**: Slate heavy-duty fabric + vulcanized rubber soles + steel toe caps (insulates minor ground currents, resists wet mud).
  - **Field Tool**: Brass & copper matter-sampler / thermal probe.
- **Procedural Motion**: Two-bone analytic IK legs stepping realistically over dynamic sand slopes and broken rubble, torso lean proportional to horizontal velocity, Verlet secondary motion on scarf/cables, crouch/jump impulses coupled to the terrain collision field.

### Autonomous Entity: Survey Crawler Mk.II
- **Role**: Rugged 4-legged autonomous field inspection rover built for hazardous volcanic and chemical zones.
- **Material Anatomy**: Riveted weathered steel chassis, articulated 4-leg copper-and-steel IK suspension, vulcanized rubber footpads, glass optical sensor eye with amber LED emitter, internal lithium-ion battery cell.
- **Physical Vulnerabilities**: Submerging its exposed wiring in saltwater shorts the Li-ion cell; prolonged extreme heat (>650 °C) overheats the lithium core into violent thermal runaway; acid corrodes its leg struts.

### Interactive Field Props & Hazards
- **Wooden Supply Crates** (`oak_wood` + `iron` corners): Buoyant in water, flammable, splinters under blast shockwaves.
- **Pressurized Propane & Fuel Cylinders** (`steel` shell + `propane`/`gasoline` core): Conductive metal exterior; ruptures and detonates when overheated or pierced by high-velocity debris.
- **Oil & Copper Storm Lanterns** (`copper` frame + `glass` chimney + `kerosene`/`fire` core): Movable dynamic light sources that spill burning fuel if shattered.
- **Structural Truss Beams & Furnaces** (`steel`, `brick`, `firebrick`, `concrete`): Load-bearing engineering elements for building bridges, dams, reactors, and chemical vats.

---

## 4. Visual & Material Palette Guidelines
- **Surface Micro-Texture**: Every material uses a 3-to-5 tone natural mineral/organic color ramp combined with deterministic per-pixel grain (`colorVar`) and moisture darkening (wet materials shift darker and gain specular sheen).
- **Thermal Color Law (Blackbody Curve)**: Solids and metals do NOT use fake red overlays when hot — any `blackbody: true` pixel smoothly transitions along true Planckian incandescence starting around 525 °C (dull cherry → bright red-orange → amber → yellow-white above 1800 °C) and automatically injects linear HDR light into the Radiance Cascades GI buffer.
- **UI & Workbench Aesthetic**: Precision geological field instrument panel — matte basalt charcoal (`#121417`, `#1a1d22`), hairline machined dividers (`#2b3038`), brushed brass active accents (`#d99b38`), `Space Grotesk` headings, and `JetBrains Mono` chemical formulas & SI telemetry.
