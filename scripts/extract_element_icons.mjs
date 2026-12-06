import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const iconsJsonPath = path.join(rootDir, 'node_modules/@iconify-json/game-icons/icons.json');
const elementsDir = path.join(rootDir, 'src/engine/elements');
const outFile = path.join(rootDir, 'src/data/elementIcons.ts');

const iconSet = JSON.parse(fs.readFileSync(iconsJsonPath, 'utf8'));
const iconsMap = iconSet.icons;

const CATEGORY_ICON_KEY = {
  all: 'cube',
  geology: 'mountains',
  fluids: 'water-drop',
  metals: 'anvil',
  gases: 'cloud-ring',
  organics: 'curled-leaf',
  chemicals: 'round-bottom-flask',
  electronics: 'circuitry',
};

const TOOL_ICON_KEY = {
  paint: 'paint-brush',
  line: 'pencil-ruler',
  fill: 'paint-bucket',
  erase: 'broom',
  heat: 'thermometer-hot',
  cool: 'thermometer-cold',
  wind: 'wind-slap',
  blast: 'bright-explosion',
  freeze: 'snowflake-2',
  pan: 'move',
};

const ELEMENT_ICON_KEY = {
  // === GEOLOGY (37) ===
  stone: 'stone-block',
  granite: 'rock',
  basalt: 'mountain-cave',
  limestone: 'minerals',
  sandstone: 'cliff-crossing',
  obsidian: 'prism',
  pumice: 'falling-rocks',
  sand: 'quicksand',
  wet_sand: 'swamp',
  silt: 'powder',
  clay: 'clay-brick',
  ceramic: 'brick-pile',
  gravel: 'rock',
  dirt: 'earth-spit',
  mud: 'swamp',
  concrete: 'brick-wall',
  wet_concrete: 'paint-bucket',
  brick: 'clay-brick',
  firebrick: 'brick-wall',
  glass: 'cracked-glass',
  molten_glass: 'melting-metal',
  quartz: 'crystal-growth',
  salt: 'salt-shaker',
  coal: 'coal-pile',
  graphite: 'pencil',
  sulfur: 'mineral-heart',
  ash: 'powder-bag',
  soot: 'dust-cloud',
  bedrock: 'underground-cave',
  concrete_powder: 'powder-bag',
  asphalt: 'road',
  fiberglass: 'wireframe-globe',
  borosilicate: 'round-bottom-flask',
  charcoal_ember: 'thrown-charcoal',
  water_source: 'flood',
  drain_grate: 'trash-can',
  magma_vent: 'volcano',

  // === FLUIDS (25) ===
  water: 'water-drop',
  saltwater: 'waves',
  ice: 'ice-cube',
  snow: 'snowflake-2',
  slush: 'snowing',
  oil: 'drop',
  crude_oil: 'oil-drum',
  gasoline: 'fuel-tank',
  kerosene: 'lantern-flame',
  tar: 'barrel-leak',
  ethanol: 'water-flask',
  hcl: 'acid',
  h2so4: 'acid-blob',
  hno3: 'acid-tube',
  liquid_nitrogen: 'snow-bottle',
  mercury: 'droplets',
  brine: 'bubbling-flask',
  wax: 'wax-seal',
  molten_wax: 'candle-flame',
  magma: 'lava',
  soap_water: 'soap-experiment',
  h2o2: 'fizzing-flask',
  liquid_oxygen: 'bolt-drop',
  molten_salt: 'candle-light',
  heavy_oil: 'barrel',

  // === METALS (29) ===
  iron: 'anvil',
  molten_iron: 'melting-metal',
  rust: 'iron-cross',
  steel: 'metal-bar',
  molten_steel: 'melting-metal',
  copper: 'wire-coil',
  molten_copper: 'lava',
  copper_patina: 'gold-nuggets',
  gold: 'gold-bar',
  molten_gold: 'gold-mine',
  silver: 'silver-bullet',
  molten_silver: 'melting-metal',
  aluminum: 'metal-scales',
  molten_aluminum: 'melting-metal',
  lead: 'lead-pipe',
  molten_lead: 'melting-metal',
  tin: 'full-metal-bucket',
  bronze: 'crown-coin',
  brass: 'gear-hammer',
  zinc: 'metal-bar',
  titanium: 'cog',
  tungsten: 'spark-plug',
  sodium: 'chemical-drop',
  potassium: 'chemical-bolt',
  magnesium: 'sunbeams',
  lithium: 'battery-50',
  silicon: 'microchip',
  copper_oxide: 'minerals',
  tungsten_carbide: 'diamond-hard',

  // === GASES (20) ===
  air: 'fluffy-cloud',
  steam: 'cloud-ring',
  mist: 'fog',
  oxygen: 'wind-slap',
  hydrogen: 'atom',
  nitrogen: 'molecule',
  co2: 'bottle-vapors',
  co: 'poison-gas',
  methane: 'flame-tunnel',
  propane: 'gas-pump',
  chlorine: 'acid-blob',
  ammonia: 'poison-bottle',
  h2s: 'poison-gas',
  smoke: 'dust-cloud',
  dense_smoke: 'smoke-bomb',
  fire: 'fire',
  blue_flame: 'flame',
  plasma: 'plasma-bolt',
  arc_spark: 'lightning-arc',
  helium: 'air-balloon',

  // === ORGANICS (24) ===
  oak_wood: 'log',
  pine_wood: 'planks',
  wet_wood: 'wood-pile',
  charcoal: 'thrown-charcoal',
  sawdust: 'powder',
  bark: 'dead-wood',
  soil: 'ground-sprout',
  humus: 'spade',
  grass: 'grass',
  vine: 'vines',
  moss: 'stump-regrowth',
  leaf: 'oak-leaf',
  dry_leaf: 'falling-leaf',
  seed: 'plant-seed',
  resin: 'drop',
  rubber: 'rubber-boot',
  cloth: 'towel',
  wet_cloth: 'droplets',
  paper: 'papers',
  bone: 'broken-bone',
  mycelium: 'mushroom-gills',
  spores: 'mushroom',
  algae: 'algae',
  sugar: 'sugar-cane',

  // === CHEMICALS (19) ===
  gunpowder: 'powder-bag',
  tnt: 'dynamite',
  nitroglycerin: 'chemical-drop',
  fuse_cord: 'time-dynamite',
  thermite: 'explosive-materials',
  slag: 'smoking-volcano',
  napalm: 'fire-wave',
  white_phosphorus: 'candle-flame',
  baking_soda: 'salt-shaker',
  vinegar: 'corked-tube',
  lye: 'dripping-tube',
  quicklime: 'powder',
  ammonium_nitrate: 'crystal-growth',
  bleach: 'bottle-cap',
  dry_ice: 'snowflake-1',
  flare_compound: 'lantern-flame',
  c4: 'mine-explosion',
  blasting_cap: 'stick-grenade',
  smoke_flare: 'smoke-bomb',

  // === ELECTRONICS (22) ===
  copper_wire: 'wire-coil',
  insulated_wire: 'plug',
  pvc_insulator: 'lead-pipe',
  battery: 'battery-100',
  ground: 'earth-spit',
  resistor: 'circuitry',
  p_silicon: 'microchip',
  n_silicon: 'microchip',
  ntc_thermistor: 'thermometer-hot',
  ptc_thermistor: 'thermometer-cold',
  tungsten_filament: 'light-bulb',
  amber_led: 'candle-light',
  cyan_led: 'sun-radiations',
  red_led: 'lantern',
  heater_coil: 'campfire',
  peltier_cooler: 'snowflake-2',
  spark_emitter: 'spark-plug',
  fuse_wire: 'lightning-storm',
  solar_cell: 'solar-power',
  wind_turbine: 'wind-turbine',
  sensor_thermal: 'movement-sensor',
  lamp_copper: 'lantern-flame',
  // === WAVE 1 REALISTIC PHYSICS & MACHINERY ELEMENTS (34) ===
  sponge_rock: 'falling-rocks',
  optical_lens: 'magnifying-glass',
  fluorite: 'crystal-bars',
  calcite_speleothem: 'stalagtite',
  pipe_wall: 'factory',
  alumina_slag: 'mineral-heart',
  litmus: 'test-tube-held',
  copper_sulfate: 'fizzing-flask',
  diesel: 'gas-pump',
  liquid_co2: 'snowflake-1',
  high_carbon_steel: 'anvil-impact',
  uranium: 'radioactive',
  control_rod: 'metal-bar',
  permanent_magnet: 'magnet',
  bullet_slug: 'bullets',
  cloud_vapor: 'heavy-rain',
  neutron: 'atom-core',
  root: 'plant-roots',
  laser_emitter: 'laser-precision',
  conveyor_right: 'gears',
  conveyor_left: 'gears',
  hydraulic_piston: 'metal-bar',
  piston_arm: 'anvil-impact',
  fluid_pump: 'manual-water-pump',
  electromagnet: 'magnet-blast',
  gate_and: 'cpu',
  gate_or: 'cpu',
  gate_not: 'cpu',
  gate_xor: 'cpu',
  gate_latch: 'cpu',
  sprinkler_valve: 'water-splash',
  capacitor_cell: 'battery-pack',
  blast_gauge: 'explosion-rays',
  oscilloscope_probe: 'radar-sweep',
};

// Verify every element defined across element modules has a mapping
const elementFiles = [
  'geology.ts',
  'fluids.ts',
  'metals.ts',
  'gases.ts',
  'organics.ts',
  'chemicals.ts',
  'electronics.ts',
];
const allDefinedKeys = [];
for (const file of elementFiles) {
  const txt = fs.readFileSync(path.join(elementsDir, file), 'utf8');
  for (const m of txt.matchAll(/key:\s*'([^']+)'/g)) {
    allDefinedKeys.push(m[1]);
  }
}

const missingElements = allDefinedKeys.filter((k) => !ELEMENT_ICON_KEY[k]);
if (missingElements.length > 0) {
  throw new Error(`Missing ELEMENT_ICON_KEY entries for: ${missingElements.join(', ')}`);
}

// Verify every referenced icon exists in @iconify-json/game-icons
const usedIconNames = new Set([
  'cube',
  ...Object.values(CATEGORY_ICON_KEY),
  ...Object.values(TOOL_ICON_KEY),
  ...Object.values(ELEMENT_ICON_KEY),
]);

const missingIcons = [];
const iconSvgs = {};
for (const name of [...usedIconNames].sort()) {
  const entry = iconsMap[name];
  if (!entry || !entry.body) {
    missingIcons.push(name);
  } else {
    iconSvgs[name] = entry.body;
  }
}

if (missingIcons.length > 0) {
  throw new Error(`Icons not found in @iconify-json/game-icons: ${missingIcons.join(', ')}`);
}

const tsOut = `// Auto-generated by scripts/extract_element_icons.mjs from @iconify-json/game-icons (CC BY 3.0)
// Bundled SVG inner paths on 512x512 viewBox — zero runtime network calls.

export const DEFAULT_ICON_KEY = 'cube';

export const CATEGORY_ICON_KEY: Record<string, string> = ${JSON.stringify(CATEGORY_ICON_KEY, null, 2)};

export const TOOL_ICON_KEY: Record<string, string> = ${JSON.stringify(TOOL_ICON_KEY, null, 2)};

export const ELEMENT_ICON_KEY: Record<string, string> = ${JSON.stringify(ELEMENT_ICON_KEY, null, 2)};

export const ICON_SVGS: Record<string, string> = ${JSON.stringify(iconSvgs, null, 2)};
`;

fs.writeFileSync(outFile, tsOut, 'utf8');
console.log(
  `Generated ${path.relative(rootDir, outFile)}: ${allDefinedKeys.length} elements mapped across ${Object.keys(iconSvgs).length} unique SVG icons (${Buffer.byteLength(tsOut)} bytes).`
);
