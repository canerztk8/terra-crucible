export type ElementCategory =
  | 'geology'
  | 'fluids'
  | 'metals'
  | 'gases'
  | 'organics'
  | 'chemicals'
  | 'electronics';

export type ElementState = 'solid' | 'powder' | 'liquid' | 'gas' | 'plasma';

export interface ThermalProps {
  conductivity: number; // 0..1 Fourier thermal transfer rate
  specificHeat: number; // 0.1..5.0 thermal inertia
  defaultTemp?: number; // °C default spawn temp (ambient = 20)
  meltPoint?: number;
  meltInto?: string;
  freezePoint?: number;
  freezeInto?: string;
  boilPoint?: number;
  boilInto?: string;
  condensePoint?: number;
  condenseInto?: string;
  autoIgnite?: number;
  flammability: number; // 0..1
  burnTemp: number;     // °C heat produced during combustion
  burnRate: number;     // 0..1 chance/rate per tick
  burnInto?: string;
  burnGas?: string;
}

export interface ElectricalProps {
  conductivity: number; // 0..1
  resistance: number;   // 0..1 (Joule heating)
  isPowerSource?: boolean;
  isGround?: boolean;
  semiType?: 'p' | 'n' | 'ntc' | 'ptc' | 'switch' | 'fuse';
  emitsOnCharge?: [number, number, number]; // linear HDR RGB when energized
}

export interface MechanicalProps {
  hardness: number;        // 0..10
  blastResistance: number; // 0..10
  porosity: number;        // 0..1
  corrodible: number;      // 0..1
  grainSize?: number;      // 1..5 for granular Brazil-nut segregation
  ferromagnetic?: boolean; // pulled by permanent magnets & electromagnets
  explosivePower?: number;
  explosiveTemp?: number;
  lifeDecay?: number;      // >0: life ticks down and converts when 0
  decayInto?: string;
}

export interface OpticalProps {
  opacity: number; // 0 transparent, 0.2..0.5 translucent fluid/glass, 1 opaque
  emission: [number, number, number]; // linear HDR RGB emission
  metallic: number; // 0..1
  roughness: number; // 0..1
  blackbody: boolean; // glows physically above ~525°C
  uvFluorescence?: [number, number, number]; // glowing tint under UV scan
}

export type MachineryRole =
  | 'conveyor_r'
  | 'conveyor_l'
  | 'piston'
  | 'piston_arm'
  | 'pump'
  | 'magnet'
  | 'electromagnet'
  | 'sprinkler'
  | 'laser'
  | 'lens'
  | 'capacitor'
  | 'blast_gauge'
  | 'oscilloscope'
  | 'gate_and'
  | 'gate_or'
  | 'gate_not'
  | 'gate_xor'
  | 'gate_latch';

export interface ElementDef {
  id: number;
  key: string;
  name: string;
  formula: string;
  category: ElementCategory;
  state: ElementState;
  colors: string[];
  density: number;     // kg/m^3 (air = 1.2)
  viscosity: number;   // 0..1 (higher = slower flow)
  dispersion: number;  // 1..10 horizontal spread steps for liquids/gases
  repose: number;      // 0..1 (higher = steeper pile, lower = flows flat)
  defaultPh?: number;  // 0..140 scaled pH * 10 (70 = neutral 7.0)
  machineryRole?: MachineryRole;
  thermal: ThermalProps;
  electrical: ElectricalProps;
  mechanical: MechanicalProps;
  optical: OpticalProps;
  tags: string[];
  description: string;
}

export type ElementSpec = Omit<ElementDef, 'id'>;

export interface ModPackSpec {
  name: string;
  author?: string;
  version?: string;
  elements: ElementSpec[];
  reactions: ReactionRule[];
}

export interface ReactionRule {
  id?: string;
  a: string; // element key or "@tag"
  b: string; // element key or "@tag"
  outA?: string; // resulting element key for A (undefined = keep A)
  outB?: string; // resulting element key for B (undefined = keep B)
  chance: number;
  tempMin?: number;
  tempMax?: number;
  heatDelta?: number;
  pressureDelta?: number;
  explodePower?: number;
  requiresCharge?: boolean;
  bidirectional?: boolean;
  label?: string;
}

export interface CompiledReaction {
  outA: number; // -1 means keep unchanged
  outB: number; // -1 means keep unchanged
  chance: number;
  tempMin: number;
  tempMax: number;
  heatDelta: number;
  pressureDelta: number;
  explodePower: number;
  requiresCharge: boolean;
  label: string;
}

export const CATEGORY_META: Record<
  ElementCategory,
  { label: string; color: string; short: string }
> = {
  geology: { label: 'Geology', color: '#8e887f', short: 'GEO' },
  fluids: { label: 'Fluids', color: '#4c8fb8', short: 'FLD' },
  metals: { label: 'Metals', color: '#c48f4d', short: 'MTL' },
  gases: { label: 'Gases & Fire', color: '#d87a42', short: 'GAS' },
  organics: { label: 'Organics & Bio', color: '#6b9454', short: 'BIO' },
  chemicals: { label: 'Chemicals', color: '#c9a63c', short: 'CHM' },
  electronics: { label: 'Electronics', color: '#58b4a6', short: 'ELC' },
};
