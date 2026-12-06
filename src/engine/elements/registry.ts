import {
  CompiledReaction,
  ElementCategory,
  ElementDef,
  ElementSpec,
  ElementState,
  MachineryRole,
  ModPackSpec,
  ReactionRule,
} from './types';
import { GEOLOGY_ELEMENTS } from './geology';
import { FLUID_ELEMENTS } from './fluids';
import { METAL_ELEMENTS } from './metals';
import { GAS_ELEMENTS } from './gases';
import { ORGANIC_ELEMENTS } from './organics';
import { CHEMICAL_ELEMENTS } from './chemicals';
import { ELECTRONICS_ELEMENTS } from './electronics';
import { BASE_REACTIONS } from './reactions';

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export class ElementRegistry {
  public readonly elements: ElementDef[] = [];
  public readonly byKey = new Map<string, ElementDef>();
  public readonly idByKey = new Map<string, number>();
  public readonly rules: ReactionRule[] = [];

  // Compiled O(1) interaction lookup: key = (idA << 16) | idB
  public readonly compiledReactions = new Map<number, CompiledReaction>();

  // Fast SoA lookup tables indexed by element ID (0..count-1)
  public stateCode = new Uint8Array(512); // 0:solid, 1:powder, 2:liquid, 3:gas, 4:plasma
  public density = new Float32Array(512);
  public viscosity = new Float32Array(512);
  public dispersion = new Uint8Array(512);
  public repose = new Float32Array(512);
  public thermalCond = new Float32Array(512);
  public specificHeat = new Float32Array(512);
  public defaultTemp = new Float32Array(512);
  public meltPoint = new Float32Array(512);
  public meltInto = new Int32Array(512);
  public freezePoint = new Float32Array(512);
  public freezeInto = new Int32Array(512);
  public boilPoint = new Float32Array(512);
  public boilInto = new Int32Array(512);
  public condensePoint = new Float32Array(512);
  public condenseInto = new Int32Array(512);
  public autoIgnite = new Float32Array(512);
  public flammability = new Float32Array(512);
  public burnTemp = new Float32Array(512);
  public burnRate = new Float32Array(512);
  public burnInto = new Int32Array(512);
  public burnGas = new Int32Array(512);
  public elecCond = new Float32Array(512);
  public elecRes = new Float32Array(512);
  public isPowerSource = new Uint8Array(512);
  public isGround = new Uint8Array(512);
  public semiCode = new Uint8Array(512); // 0:none,1:p,2:n,3:ntc,4:ptc,5:switch,6:fuse
  public emitChargeR = new Float32Array(512);
  public emitChargeG = new Float32Array(512);
  public emitChargeB = new Float32Array(512);
  public hardness = new Float32Array(512);
  public blastRes = new Float32Array(512);
  public corrodible = new Float32Array(512);
  public explosivePower = new Float32Array(512);
  public explosiveTemp = new Float32Array(512);
  public lifeDecay = new Uint16Array(512);
  public decayInto = new Int32Array(512);
  public opacity = new Float32Array(512);
  public emitR = new Float32Array(512);
  public emitG = new Float32Array(512);
  public emitB = new Float32Array(512);
  public metallic = new Float32Array(512);
  public roughness = new Float32Array(512);
  public blackbody = new Uint8Array(512);
  public isWater = new Uint8Array(512);
  public isIgnitingSource = new Uint8Array(512);
  public isExtinguisher = new Uint8Array(512);
  public isConductiveFluid = new Uint8Array(512);
  public grainSize = new Uint8Array(512);
  public defaultPh = new Uint8Array(512);
  public uvR = new Float32Array(512);
  public uvG = new Float32Array(512);
  public uvB = new Float32Array(512);
  public isFerromagnetic = new Uint8Array(512);
  public isPorous = new Uint8Array(512);
  public machineryCode = new Uint8Array(512); // 0=none, 1..18 match MachineryRole

  // Precomputed RGB color palette per element ID (up to 4 shades * 3 bytes = 12 bytes/ID)
  public paletteRGB = new Uint8Array(512 * 4 * 3);
  private builtinCount = 0;

  constructor() {
    this.initDefaults();
  }

  private initDefaults() {
    // Ensure Air is strictly ID 0
    const airSpec = GAS_ELEMENTS.find((e) => e.key === 'air');
    if (!airSpec) throw new Error('Air element definition missing');
    this.addElementSpec(airSpec);

    const allSpecs: ElementSpec[] = [
      ...GEOLOGY_ELEMENTS,
      ...FLUID_ELEMENTS,
      ...METAL_ELEMENTS,
      ...GAS_ELEMENTS.filter((e) => e.key !== 'air'),
      ...ORGANIC_ELEMENTS,
      ...CHEMICAL_ELEMENTS,
      ...ELECTRONICS_ELEMENTS,
    ];
    for (const spec of allSpecs) {
      this.addElementSpec(spec);
    }
    this.builtinCount = this.elements.length;

    for (const rule of BASE_REACTIONS) {
      this.rules.push({ ...rule });
    }

    this.compileAll();
  }

  private addElementSpec(spec: ElementSpec): ElementDef {
    if (this.byKey.has(spec.key)) {
      throw new Error(`Duplicate element key: ${spec.key}`);
    }
    const id = this.elements.length;
    const def: ElementDef = { ...spec, id };
    this.elements.push(def);
    this.byKey.set(def.key, def);
    this.idByKey.set(def.key, id);
    return def;
  }

  public registerElement(spec: ElementSpec): ElementDef {
    const existing = this.byKey.get(spec.key);
    if (existing) {
      const updated: ElementDef = { ...spec, id: existing.id };
      this.elements[existing.id] = updated;
      this.byKey.set(updated.key, updated);
      this.compileAll();
      return updated;
    }
    const created = this.addElementSpec(spec);
    this.compileAll();
    return created;
  }

  public updateElement(id: number, patch: Partial<ElementSpec>): ElementDef | undefined {
    const cur = this.elements[id];
    if (!cur) return undefined;
    const merged: ElementDef = {
      ...cur,
      ...patch,
      thermal: { ...cur.thermal, ...(patch.thermal ?? {}) },
      electrical: { ...cur.electrical, ...(patch.electrical ?? {}) },
      mechanical: { ...cur.mechanical, ...(patch.mechanical ?? {}) },
      optical: { ...cur.optical, ...(patch.optical ?? {}) },
      id,
    };
    this.elements[id] = merged;
    this.byKey.set(merged.key, merged);
    this.compileAll();
    return merged;
  }

  public registerReaction(rule: ReactionRule): void {
    this.rules.push({ ...rule });
    this.compileReactions();
  }

  public exportModPack(name = 'Terra Crucible Custom Mod'): ModPackSpec {
    const customElements: ElementSpec[] = this.elements
      .slice(this.builtinCount)
      .map(({ id: _id, ...spec }) => spec);
    const baseLen = BASE_REACTIONS.length;
    const customReactions = this.rules.slice(baseLen);
    return {
      name,
      author: 'Lab Engineer',
      version: '1.0.0',
      elements: customElements,
      reactions: customReactions,
    };
  }

  public importModPack(pack: ModPackSpec): { addedElements: number; addedReactions: number } {
    let addedElements = 0;
    let addedReactions = 0;
    if (Array.isArray(pack.elements)) {
      for (const raw of pack.elements) {
        if (!raw || !raw.key || !raw.name) continue;
        const exists = this.byKey.has(raw.key);
        if (exists) {
          const id = this.getId(raw.key);
          this.elements[id] = { ...raw, id };
          this.byKey.set(raw.key, this.elements[id]);
        } else {
          this.addElementSpec(raw);
          addedElements++;
        }
      }
    }
    if (Array.isArray(pack.reactions)) {
      for (const r of pack.reactions) {
        if (!r || !r.a || !r.b) continue;
        this.rules.push({ ...r });
        addedReactions++;
      }
    }
    this.compileAll();
    return { addedElements, addedReactions };
  }

  public getId(key: string): number {
    return this.idByKey.get(key) ?? 0;
  }

  public get(id: number): ElementDef {
    return this.elements[id] ?? this.elements[0];
  }

  public getByKey(key: string): ElementDef | undefined {
    return this.byKey.get(key);
  }

  public listByCategory(category: ElementCategory | 'all'): ElementDef[] {
    if (category === 'all') return this.elements.filter((e) => e.id !== 0);
    return this.elements.filter((e) => e.id !== 0 && e.category === category);
  }

  public compileAll(): void {
    const cap = Math.max(512, this.elements.length + 16);
    if (this.stateCode.length < cap) {
      this.stateCode = new Uint8Array(cap);
      this.density = new Float32Array(cap);
      this.viscosity = new Float32Array(cap);
      this.dispersion = new Uint8Array(cap);
      this.repose = new Float32Array(cap);
      this.thermalCond = new Float32Array(cap);
      this.specificHeat = new Float32Array(cap);
      this.defaultTemp = new Float32Array(cap);
      this.meltPoint = new Float32Array(cap);
      this.meltInto = new Int32Array(cap);
      this.freezePoint = new Float32Array(cap);
      this.freezeInto = new Int32Array(cap);
      this.boilPoint = new Float32Array(cap);
      this.boilInto = new Int32Array(cap);
      this.condensePoint = new Float32Array(cap);
      this.condenseInto = new Int32Array(cap);
      this.autoIgnite = new Float32Array(cap);
      this.flammability = new Float32Array(cap);
      this.burnTemp = new Float32Array(cap);
      this.burnRate = new Float32Array(cap);
      this.burnInto = new Int32Array(cap);
      this.burnGas = new Int32Array(cap);
      this.elecCond = new Float32Array(cap);
      this.elecRes = new Float32Array(cap);
      this.isPowerSource = new Uint8Array(cap);
      this.isGround = new Uint8Array(cap);
      this.semiCode = new Uint8Array(cap);
      this.emitChargeR = new Float32Array(cap);
      this.emitChargeG = new Float32Array(cap);
      this.emitChargeB = new Float32Array(cap);
      this.hardness = new Float32Array(cap);
      this.blastRes = new Float32Array(cap);
      this.corrodible = new Float32Array(cap);
      this.explosivePower = new Float32Array(cap);
      this.explosiveTemp = new Float32Array(cap);
      this.lifeDecay = new Uint16Array(cap);
      this.decayInto = new Int32Array(cap);
      this.opacity = new Float32Array(cap);
      this.emitR = new Float32Array(cap);
      this.emitG = new Float32Array(cap);
      this.emitB = new Float32Array(cap);
      this.metallic = new Float32Array(cap);
      this.roughness = new Float32Array(cap);
      this.blackbody = new Uint8Array(cap);
      this.isWater = new Uint8Array(cap);
      this.isIgnitingSource = new Uint8Array(cap);
      this.isExtinguisher = new Uint8Array(cap);
      this.isConductiveFluid = new Uint8Array(cap);
      this.grainSize = new Uint8Array(cap);
      this.defaultPh = new Uint8Array(cap);
      this.uvR = new Float32Array(cap);
      this.uvG = new Float32Array(cap);
      this.uvB = new Float32Array(cap);
      this.isFerromagnetic = new Uint8Array(cap);
      this.isPorous = new Uint8Array(cap);
      this.machineryCode = new Uint8Array(cap);
      this.paletteRGB = new Uint8Array(cap * 4 * 3);
    }

    const stateMap: Record<ElementState, number> = {
      solid: 0,
      powder: 1,
      liquid: 2,
      gas: 3,
      plasma: 4,
    };
    const semiMap: Record<string, number> = {
      p: 1,
      n: 2,
      ntc: 3,
      ptc: 4,
      switch: 5,
      fuse: 6,
    };
    const machineryMap: Record<MachineryRole, number> = {
      conveyor_r: 1,
      conveyor_l: 2,
      piston: 3,
      piston_arm: 4,
      pump: 5,
      magnet: 6,
      electromagnet: 7,
      sprinkler: 8,
      laser: 9,
      lens: 10,
      capacitor: 11,
      blast_gauge: 12,
      oscilloscope: 13,
      gate_and: 14,
      gate_or: 15,
      gate_not: 16,
      gate_xor: 17,
      gate_latch: 18,
    };

    for (const el of this.elements) {
      const i = el.id;
      this.stateCode[i] = stateMap[el.state];
      this.density[i] = el.density;
      this.viscosity[i] = el.viscosity;
      this.dispersion[i] = el.dispersion;
      this.repose[i] = el.repose;
      this.thermalCond[i] = el.thermal.conductivity;
      this.specificHeat[i] = el.thermal.specificHeat;
      this.defaultTemp[i] = el.thermal.defaultTemp ?? 20;

      this.meltPoint[i] = el.thermal.meltPoint ?? 1e9;
      this.meltInto[i] = el.thermal.meltInto ? this.resolveTarget(el.thermal.meltInto, el.key, 'meltInto') : -1;

      this.freezePoint[i] = el.thermal.freezePoint ?? -1e9;
      this.freezeInto[i] = el.thermal.freezeInto ? this.resolveTarget(el.thermal.freezeInto, el.key, 'freezeInto') : -1;

      this.boilPoint[i] = el.thermal.boilPoint ?? 1e9;
      this.boilInto[i] = el.thermal.boilInto ? this.resolveTarget(el.thermal.boilInto, el.key, 'boilInto') : -1;

      this.condensePoint[i] = el.thermal.condensePoint ?? -1e9;
      this.condenseInto[i] = el.thermal.condenseInto ? this.resolveTarget(el.thermal.condenseInto, el.key, 'condenseInto') : -1;

      this.autoIgnite[i] = el.thermal.autoIgnite ?? 1e9;
      this.flammability[i] = el.thermal.flammability;
      this.burnTemp[i] = el.thermal.burnTemp;
      this.burnRate[i] = el.thermal.burnRate;
      this.burnInto[i] = el.thermal.burnInto ? this.resolveTarget(el.thermal.burnInto, el.key, 'burnInto') : this.getId('ash');
      this.burnGas[i] = el.thermal.burnGas ? this.resolveTarget(el.thermal.burnGas, el.key, 'burnGas') : this.getId('smoke');

      this.elecCond[i] = el.electrical.conductivity;
      this.elecRes[i] = el.electrical.resistance;
      this.isPowerSource[i] = el.electrical.isPowerSource ? 1 : 0;
      this.isGround[i] = el.electrical.isGround ? 1 : 0;
      this.semiCode[i] = el.electrical.semiType ? semiMap[el.electrical.semiType] ?? 0 : 0;
      const ec = el.electrical.emitsOnCharge ?? [0, 0, 0];
      this.emitChargeR[i] = ec[0];
      this.emitChargeG[i] = ec[1];
      this.emitChargeB[i] = ec[2];

      this.hardness[i] = el.mechanical.hardness;
      this.blastRes[i] = el.mechanical.blastResistance;
      this.corrodible[i] = el.mechanical.corrodible;
      this.explosivePower[i] = el.mechanical.explosivePower ?? 0;
      this.explosiveTemp[i] = el.mechanical.explosiveTemp ?? 1e9;
      this.lifeDecay[i] = el.mechanical.lifeDecay ?? 0;
      this.decayInto[i] = el.mechanical.decayInto ? this.resolveTarget(el.mechanical.decayInto, el.key, 'decayInto') : 0;

      this.opacity[i] = el.optical.opacity;
      this.emitR[i] = el.optical.emission[0];
      this.emitG[i] = el.optical.emission[1];
      this.emitB[i] = el.optical.emission[2];
      this.metallic[i] = el.optical.metallic;
      this.roughness[i] = el.optical.roughness;
      this.blackbody[i] = el.optical.blackbody ? 1 : 0;

      this.isWater[i] = el.tags.includes('water') ? 1 : 0;
      this.isIgnitingSource[i] = el.tags.includes('fire') || el.tags.includes('molten') || el.tags.includes('plasma') ? 1 : 0;
      this.isExtinguisher[i] = el.tags.includes('extinguish') ? 1 : 0;
      this.isConductiveFluid[i] = el.state === 'liquid' && el.electrical.conductivity >= 0.15 ? 1 : 0;

      // Feature #10 grain size (gravel/concrete_powder larger, silt/ash smaller)
      this.grainSize[i] =
        el.mechanical.grainSize ??
        (el.key === 'gravel' || el.key === 'salt' || el.key === 'sugar'
          ? 4
          : el.key === 'silt' || el.key === 'ash' || el.key === 'soot' || el.key === 'sawdust'
            ? 1
            : 2);

      // Feature #11 pH assignment (0..140)
      if (el.defaultPh !== undefined) {
        this.defaultPh[i] = el.defaultPh;
      } else if (el.key === 'hcl' || el.key === 'h2so4' || el.key === 'hno3') {
        this.defaultPh[i] = 10;
      } else if (el.tags.includes('acid') || el.key === 'vinegar') {
        this.defaultPh[i] = 28;
      } else if (el.key === 'lye') {
        this.defaultPh[i] = 135;
      } else if (el.key === 'bleach' || el.key === 'quicklime') {
        this.defaultPh[i] = 120;
      } else if (el.tags.includes('base') || el.key === 'soap_water' || el.key === 'ammonia') {
        this.defaultPh[i] = 98;
      } else {
        this.defaultPh[i] = 70;
      }

      // Feature #47 UV Fluorescence signature
      if (el.optical.uvFluorescence) {
        this.uvR[i] = el.optical.uvFluorescence[0];
        this.uvG[i] = el.optical.uvFluorescence[1];
        this.uvB[i] = el.optical.uvFluorescence[2];
      } else if (el.key === 'uranium' || el.key === 'neutron') {
        this.uvR[i] = 0.45;
        this.uvG[i] = 1.0;
        this.uvB[i] = 0.12;
      } else if (el.key === 'spores' || el.key === 'mycelium' || el.key === 'algae') {
        this.uvR[i] = 0.15;
        this.uvG[i] = 0.85;
        this.uvB[i] = 0.55;
      } else if (el.key === 'quartz' || el.key === 'calcite_speleothem' || el.key === 'sulfur') {
        this.uvR[i] = 0.35;
        this.uvG[i] = 0.72;
        this.uvB[i] = 0.95;
      } else if (el.key === 'petroleum' || el.key === 'crude_oil' || el.key === 'diesel' || el.key === 'oil') {
        this.uvR[i] = 0.65;
        this.uvG[i] = 0.78;
        this.uvB[i] = 0.22;
      } else {
        this.uvR[i] = 0;
        this.uvG[i] = 0;
        this.uvB[i] = 0;
      }

      // Feature #33 ferromagnetism & #2 porosity & #28-35 machinery roles
      this.isFerromagnetic[i] =
        el.mechanical.ferromagnetic ||
        el.key === 'iron' ||
        el.key === 'steel' ||
        el.key === 'high_carbon_steel' ||
        el.key === 'rust' ||
        el.key === 'bullet_slug' ||
        el.tags.includes('magnetic')
          ? 1
          : 0;
      this.isPorous[i] =
        el.mechanical.porosity >= 0.35 || el.tags.includes('porous') ? 1 : 0;
      this.machineryCode[i] = el.machineryRole ? machineryMap[el.machineryRole] ?? 0 : 0;

      // Build 4-variant color table
      const cols = el.colors.length > 0 ? el.colors : ['#808080'];
      for (let s = 0; s < 4; s++) {
        const [r, g, b] = hexToRgb(cols[s % cols.length]);
        const base = (i * 4 + s) * 3;
        this.paletteRGB[base] = r;
        this.paletteRGB[base + 1] = g;
        this.paletteRGB[base + 2] = b;
      }
    }

    this.compileReactions();
  }

  private resolveTarget(targetKey: string, ownerKey: string, field: string): number {
    const id = this.idByKey.get(targetKey);
    if (id === undefined) {
      throw new Error(`Broken element reference: ${ownerKey}.${field} -> "${targetKey}"`);
    }
    return id;
  }

  public compileReactions(): void {
    this.compiledReactions.clear();
    const resolveSelector = (sel: string): ElementDef[] => {
      if (sel.startsWith('@')) {
        const tag = sel.slice(1);
        return this.elements.filter((e) => e.tags.includes(tag));
      }
      const el = this.byKey.get(sel);
      if (!el) throw new Error(`Broken reaction selector: "${sel}"`);
      return [el];
    };

    for (const rule of this.rules) {
      const listA = resolveSelector(rule.a);
      const listB = resolveSelector(rule.b);
      const outAId = rule.outA !== undefined ? this.resolveTarget(rule.outA, rule.a, 'outA') : -1;
      const outBId = rule.outB !== undefined ? this.resolveTarget(rule.outB, rule.b, 'outB') : -1;

      for (const ea of listA) {
        for (const eb of listB) {
          if (ea.id === eb.id && rule.a !== rule.b) continue;
          const packedAB = (ea.id << 16) | eb.id;
          if (!this.compiledReactions.has(packedAB)) {
            this.compiledReactions.set(packedAB, {
              outA: outAId,
              outB: outBId,
              chance: rule.chance,
              tempMin: rule.tempMin ?? -1e9,
              tempMax: rule.tempMax ?? 1e9,
              heatDelta: rule.heatDelta ?? 0,
              pressureDelta: rule.pressureDelta ?? 0,
              explodePower: rule.explodePower ?? 0,
              requiresCharge: rule.requiresCharge ?? false,
              label: rule.label ?? `${ea.key} + ${eb.key}`,
            });
          }
          if (rule.bidirectional !== false && ea.id !== eb.id) {
            const packedBA = (eb.id << 16) | ea.id;
            if (!this.compiledReactions.has(packedBA)) {
              this.compiledReactions.set(packedBA, {
                outA: outBId,
                outB: outAId,
                chance: rule.chance,
                tempMin: rule.tempMin ?? -1e9,
                tempMax: rule.tempMax ?? 1e9,
                heatDelta: rule.heatDelta ?? 0,
                pressureDelta: rule.pressureDelta ?? 0,
                explodePower: rule.explodePower ?? 0,
                requiresCharge: rule.requiresCharge ?? false,
                label: rule.label ?? `${eb.key} + ${ea.key}`,
              });
            }
          }
        }
      }
    }
  }

  public getReactionsForElement(key: string): ReactionRule[] {
    const el = this.byKey.get(key);
    if (!el) return [];
    return this.rules.filter((r) => {
      const matchSide = (sel: string) =>
        sel === key || (sel.startsWith('@') && el.tags.includes(sel.slice(1)));
      return matchSide(r.a) || matchSide(r.b);
    });
  }
}

export const defaultRegistry = new ElementRegistry();
