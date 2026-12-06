export interface ReferenceItem {
  id: string;
  group: 'world' | 'protagonist' | 'prop';
  title: string;
  description: string;
  path: string;
  source: string;
  recommended: boolean;
  status: string;
}

export const REFERENCE_CANDIDATES: ReferenceItem[] = [
  {
    id: 'world_ref_a',
    group: 'world',
    title: 'World Ref A — Golden-Hour Hydro Dam & Basalt Cavern',
    description:
      'Sunlit alpine pine watershed, clear stream, concrete hydro dam & wooden crates above; dark basalt subterranean cavern lit by molten magma veins and copper work lamp below.',
    path: '/references/candidates/world_ref_a.jpg',
    source: 'ai_generated',
    recommended: true,
    status: 'candidate',
  },
  {
    id: 'world_ref_b',
    group: 'world',
    title: 'World Ref B — Highland Station & Foundry Furnace',
    description:
      'Crisp overcast highland science outpost with timber/steel bridge over a misty waterfall and exposed limestone strata above an underground cherry-orange blast furnace.',
    path: '/references/candidates/world_ref_b.jpg',
    source: 'ai_generated',
    recommended: false,
    status: 'candidate',
  },
  {
    id: 'world_ref_c',
    group: 'world',
    title: 'World Ref C — Twilight Storm Cliff & Electric Substation',
    description:
      'Indigo storm clouds over coastal sandstone cliff, copper high-voltage tower arc, and submerged aquifer above a geothermal fissure (contains minor diagram callout labels).',
    path: '/references/candidates/world_ref_c.jpg',
    source: 'ai_generated',
    recommended: false,
    status: 'candidate',
  },
  {
    id: 'protagonist_ref_a',
    group: 'protagonist',
    title: 'Protagonist A — Dr. Kaya (Ochre Parka & Brass Headlamp)',
    description:
      'High-vis ochre-amber insulated parka, slate utility pants, steel-toed boots, brass headlamp, copper belt lantern, and brass sampling probe. Palette-matched pixel prototype.',
    path: '/references/candidates/protagonist_ref_a.png',
    source: 'palette_pixel_prototype',
    recommended: true,
    status: 'candidate',
  },
  {
    id: 'protagonist_ref_b',
    group: 'protagonist',
    title: 'Protagonist B — Geophysicist Explorer (Olive Coat & Copper Pack)',
    description:
      'Olive-drab waxed field coat, amber scarf, forehead welding goggles, copper-piped backpack with pressure gauge, rubber boots. Palette-matched pixel prototype.',
    path: '/references/candidates/protagonist_ref_b.png',
    source: 'palette_pixel_prototype',
    recommended: false,
    status: 'candidate',
  },
  {
    id: 'protagonist_ref_c',
    group: 'protagonist',
    title: 'Protagonist C — Volcanologist / Thermal Chemist',
    description:
      'Titanium-gray & rust-orange insulated thermal suit, glass-visored helmet with internal glow, heavy rubber gloves, and steel thermal probe. Palette-matched pixel prototype.',
    path: '/references/candidates/protagonist_ref_c.png',
    source: 'palette_pixel_prototype',
    recommended: false,
    status: 'candidate',
  },
  {
    id: 'prop_rover_a',
    group: 'prop',
    title: 'Entity A — Survey Crawler Mk.II',
    description:
      '4-legged autonomous inspection rover built of weathered steel plates, exposed copper wiring, rubber footpads, and glass camera eye with amber LED.',
    path: '/references/candidates/prop_rover_a.png',
    source: 'palette_pixel_prototype',
    recommended: true,
    status: 'candidate',
  },
  {
    id: 'prop_crate_a',
    group: 'prop',
    title: 'Prop — Oak Supply Crate (Iron Cornered)',
    description:
      'Single oak wood crate with iron corner brackets — ideal 1-click Asset Forge destructible rigid-body target.',
    path: '/references/candidates/prop_crate_a.png',
    source: 'palette_pixel_prototype',
    recommended: true,
    status: 'candidate',
  },
  {
    id: 'prop_lantern_a',
    group: 'prop',
    title: 'Prop — Copper & Glass Storm Lantern',
    description:
      'Copper frame, borosilicate glass chimney, and glowing kerosene flame core for dynamic Radiance Cascades light emission.',
    path: '/references/candidates/prop_lantern_a.png',
    source: 'palette_pixel_prototype',
    recommended: false,
    status: 'candidate',
  },
  {
    id: 'prop_propane_a',
    group: 'prop',
    title: 'Prop — Pressurized Propane Cylinder',
    description:
      'Red painted steel tank with brass valve — ruptures and detonates when overheated or pierced.',
    path: '/references/candidates/prop_propane_a.png',
    source: 'palette_pixel_prototype',
    recommended: false,
    status: 'candidate',
  },
  {
    id: 'prop_lab_objects_a',
    group: 'prop',
    title: 'Prop Sheet — Station Hardware & Flora',
    description:
      'Combined reference sheet containing Oak Crate, Propane Cylinder, Storm Lantern, Alpine Pine, Cast-Iron Anvil, and Brick Foundry Furnace.',
    path: '/references/candidates/prop_lab_objects_a.png',
    source: 'palette_pixel_prototype',
    recommended: false,
    status: 'candidate',
  },
];
