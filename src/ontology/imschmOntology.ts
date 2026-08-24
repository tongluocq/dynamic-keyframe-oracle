/**
 * IMSCHM Micro-Ontology — small-scale semantic layer
 * ==================================================
 *
 * Purpose. IMSCHM discovers causality with statistics (PC / Granger / TE) and
 * neural heads (CVGG). Those methods emit edges between *anonymous variable
 * strings* such as `hydraulic_pressure`. Separately the app carries a
 * hand-coded FMEA taxonomy. Neither side shares a vocabulary, so a discovered
 * edge can only be drawn next to domain knowledge, never checked against it.
 *
 * This file is that missing middle: a hand-authored, closed vocabulary of TBM
 * terms plus a binding map that grounds every causal variable in a
 * (Sensor, Quantity, Component, Subsystem) tuple.
 *
 * Deliberate constraints (see the pilot plan):
 *  - Pure TypeScript. No RDF/OWL library, no reasoner, no triple store.
 *  - `externalRefs` are *informative* code strings only (ISO-14224 / ISO-13374
 *    / QUDT style). They are not certified mappings and nothing is imported
 *    from a licensed standard.
 *  - Coverage is limited to the five domains the physics simulator models.
 */

// ============= Vocabulary =============

export type OntologyClass =
  | 'Asset'
  | 'Subsystem'
  | 'Component'
  | 'Process'
  | 'Sensor'
  | 'Quantity'
  | 'FailureMode'
  | 'Symptom'
  | 'Action';

/** Closed relation set — validation is graph traversal over these, not inference. */
export type OntologyRelation =
  | 'isA'
  | 'partOf'
  | 'measures'
  | 'hasFailureMode'
  | 'manifestsAs'
  | 'mitigatedBy'
  | 'causallyAffects';

export const RELATION_LABEL: Record<OntologyRelation, string> = {
  isA: 'is a',
  partOf: 'part of',
  measures: 'measures',
  hasFailureMode: 'has failure mode',
  manifestsAs: 'manifests as',
  mitigatedBy: 'mitigated by',
  causallyAffects: 'causally affects',
};

export interface OntologyTerm {
  id: string;
  label: string;
  ontClass: OntologyClass;
  /** Broader term (taxonomic parent). */
  parent?: string;
  /** Informative external codes, e.g. `iso14224:MEC.BRG`, `qudt:DEG_C`. */
  externalRefs?: string[];
  unit?: string;
  definition: string;
}

export interface OntologyAxiom {
  subject: string;
  relation: OntologyRelation;
  object: string;
  /** `seed` = shipped with the ontology, `accepted` = promoted from a discovery. */
  origin: 'seed' | 'accepted';
  note?: string;
}

// ============= Terms (~45) =============

export const ONTOLOGY_TERMS: OntologyTerm[] = [
  // --- Asset ---
  { id: 'asset:TBM', label: 'Tunnel Boring Machine', ontClass: 'Asset',
    externalRefs: ['iso14224:UNIT.TBM'],
    definition: 'The complete tunnel boring machine treated as the top-level monitored asset.' },

  // --- Subsystems ---
  { id: 'sub:Hydraulic', label: 'Hydraulic Subsystem', ontClass: 'Subsystem', parent: 'asset:TBM',
    externalRefs: ['iso14224:HYD'],
    definition: 'Pressurised fluid power circuit driving thrust and clamping.' },
  { id: 'sub:Mechanical', label: 'Mechanical Subsystem', ontClass: 'Subsystem', parent: 'asset:TBM',
    externalRefs: ['iso14224:MEC'],
    definition: 'Rotating and load-bearing drivetrain: main bearing, gearbox, shafts.' },
  { id: 'sub:Thermal', label: 'Thermal Subsystem', ontClass: 'Subsystem', parent: 'asset:TBM',
    externalRefs: ['iso14224:THR'],
    definition: 'Heat generation, conduction and dissipation across the machine.' },
  { id: 'sub:Electrical', label: 'Electrical Subsystem', ontClass: 'Subsystem', parent: 'asset:TBM',
    externalRefs: ['iso14224:ELE'],
    definition: 'Power supply, drive inverters and motor electrical behaviour.' },
  { id: 'sub:Cutting', label: 'Cutting Subsystem', ontClass: 'Subsystem', parent: 'asset:TBM',
    externalRefs: ['iso14224:CUT'],
    definition: 'Cutter head, discs and the rock–tool interaction process.' },

  // --- Components ---
  { id: 'cmp:HydraulicPump', label: 'Hydraulic Pump', ontClass: 'Component', parent: 'sub:Hydraulic',
    externalRefs: ['iso14224:HYD.PMP'],
    definition: 'Positive-displacement pump generating circuit pressure and flow.' },
  { id: 'cmp:HydraulicSeal', label: 'Hydraulic Seal', ontClass: 'Component', parent: 'sub:Hydraulic',
    externalRefs: ['iso14224:HYD.SEA'],
    definition: 'Elastomeric sealing element retaining fluid in cylinders and lines.' },
  { id: 'cmp:MainBearing', label: 'Main Bearing', ontClass: 'Component', parent: 'sub:Mechanical',
    externalRefs: ['iso14224:MEC.BRG'],
    definition: 'Large-diameter rolling bearing supporting the cutter head.' },
  { id: 'cmp:DriveMotor', label: 'Drive Motor', ontClass: 'Component', parent: 'sub:Electrical',
    externalRefs: ['iso14224:ELE.MOT'],
    definition: 'Electric motor converting supply power into shaft torque.' },
  { id: 'cmp:CutterHead', label: 'Cutter Head', ontClass: 'Component', parent: 'sub:Cutting',
    externalRefs: ['iso14224:CUT.HED'],
    definition: 'Rotating face carrying the disc cutters that fracture the rock.' },
  { id: 'cmp:CoolingCircuit', label: 'Cooling Circuit', ontClass: 'Component', parent: 'sub:Thermal',
    externalRefs: ['iso14224:THR.CLG'],
    definition: 'Heat-exchange loop removing thermal energy from oil and bearings.' },

  // --- Processes ---
  { id: 'proc:PowerConversion', label: 'Power Conversion', ontClass: 'Process', parent: 'sub:Electrical',
    definition: 'Electrical energy converted into mechanical torque at the motor.' },
  { id: 'proc:FluidTransmission', label: 'Fluid Power Transmission', ontClass: 'Process', parent: 'sub:Hydraulic',
    definition: 'Transfer of energy through pressurised fluid to actuators.' },
  { id: 'proc:RockCutting', label: 'Rock Cutting', ontClass: 'Process', parent: 'sub:Cutting',
    definition: 'Indentation and chipping of the rock face by disc cutters.' },
  { id: 'proc:HeatDissipation', label: 'Heat Dissipation', ontClass: 'Process', parent: 'sub:Thermal',
    definition: 'Conduction and convection of friction- and loss-generated heat.' },
  { id: 'proc:Tribology', label: 'Wear / Tribology', ontClass: 'Process', parent: 'sub:Mechanical',
    definition: 'Progressive material loss at loaded contact surfaces.' },

  // --- Quantities ---
  { id: 'qty:Pressure', label: 'Pressure', ontClass: 'Quantity', unit: 'bar',
    externalRefs: ['qudt:BAR'], definition: 'Force per unit area in the hydraulic circuit.' },
  { id: 'qty:FlowRate', label: 'Flow Rate', ontClass: 'Quantity', unit: 'L/min',
    externalRefs: ['qudt:L-PER-MIN'], definition: 'Volumetric fluid throughput.' },
  { id: 'qty:Temperature', label: 'Temperature', ontClass: 'Quantity', unit: '°C',
    externalRefs: ['qudt:DEG_C'], definition: 'Thermodynamic temperature of a medium or body.' },
  { id: 'qty:ThermalGradient', label: 'Thermal Gradient', ontClass: 'Quantity', unit: '°C/m',
    definition: 'Spatial rate of temperature change across a body.' },
  { id: 'qty:Vibration', label: 'Vibration Amplitude', ontClass: 'Quantity', unit: 'g',
    externalRefs: ['iso13374:VIB'], definition: 'Acceleration amplitude of structural oscillation.' },
  { id: 'qty:Torque', label: 'Torque', ontClass: 'Quantity', unit: 'kN·m',
    externalRefs: ['qudt:N-M'], definition: 'Rotational moment applied to a shaft.' },
  { id: 'qty:RotationalSpeed', label: 'Rotational Speed', ontClass: 'Quantity', unit: 'rpm',
    externalRefs: ['qudt:REV-PER-MIN'], definition: 'Angular velocity of a rotating element.' },
  { id: 'qty:WearLevel', label: 'Wear Level', ontClass: 'Quantity', unit: '%',
    definition: 'Normalised accumulated material loss of a contact surface.' },
  { id: 'qty:Voltage', label: 'Voltage', ontClass: 'Quantity', unit: 'V',
    externalRefs: ['qudt:V'], definition: 'Electric potential difference at the supply terminals.' },
  { id: 'qty:Current', label: 'Current', ontClass: 'Quantity', unit: 'A',
    externalRefs: ['qudt:A'], definition: 'Electric current drawn by the drive.' },
  { id: 'qty:Power', label: 'Electrical Power', ontClass: 'Quantity', unit: 'kW',
    externalRefs: ['qudt:KiloW'], definition: 'Rate of electrical energy transfer.' },
  { id: 'qty:CuttingForce', label: 'Cutting Force', ontClass: 'Quantity', unit: 'kN',
    externalRefs: ['qudt:KiloN'], definition: 'Normal and rolling force at the disc–rock contact.' },
  { id: 'qty:ToolWear', label: 'Tool Wear', ontClass: 'Quantity', unit: '%',
    definition: 'Normalised disc-cutter degradation.' },
  { id: 'qty:SurfaceQuality', label: 'Surface Quality', ontClass: 'Quantity', unit: 'index',
    definition: 'Qualitative index of the excavated face condition.' },

  // --- Sensors ---
  { id: 'sen:PressureTransducer', label: 'Pressure Transducer', ontClass: 'Sensor', parent: 'sub:Hydraulic',
    externalRefs: ['iso13374:SEN.PRS'], definition: 'Measures hydraulic circuit pressure.' },
  { id: 'sen:Flowmeter', label: 'Flowmeter', ontClass: 'Sensor', parent: 'sub:Hydraulic',
    definition: 'Measures volumetric flow in the hydraulic line.' },
  { id: 'sen:Thermocouple', label: 'Thermocouple', ontClass: 'Sensor', parent: 'sub:Thermal',
    externalRefs: ['iso13374:SEN.TMP'], definition: 'Measures medium or body temperature.' },
  { id: 'sen:Accelerometer', label: 'Accelerometer', ontClass: 'Sensor', parent: 'sub:Mechanical',
    externalRefs: ['iso13374:SEN.ACC'], definition: 'Measures triaxial vibration acceleration.' },
  { id: 'sen:TorqueSensor', label: 'Torque Sensor', ontClass: 'Sensor', parent: 'sub:Mechanical',
    definition: 'Measures shaft torque on the main drive.' },
  { id: 'sen:Tachometer', label: 'Tachometer', ontClass: 'Sensor', parent: 'sub:Mechanical',
    definition: 'Measures rotational speed of the cutter head drive.' },
  { id: 'sen:PowerMeter', label: 'Power Meter', ontClass: 'Sensor', parent: 'sub:Electrical',
    definition: 'Measures voltage, current and active power at the drive.' },
  { id: 'sen:ForceLoadCell', label: 'Force Load Cell', ontClass: 'Sensor', parent: 'sub:Cutting',
    definition: 'Measures thrust and cutting force at the head.' },
  { id: 'sen:WearEstimator', label: 'Wear Estimator', ontClass: 'Sensor', parent: 'sub:Mechanical',
    definition: 'Virtual sensor deriving wear level from load history.' },

  // --- Failure modes ---
  { id: 'fm:HydraulicLeak', label: 'Hydraulic Leak', ontClass: 'FailureMode',
    externalRefs: ['iso14224:FM.LEAK'], definition: 'Loss of fluid containment reducing pressure and flow.' },
  { id: 'fm:BearingWear', label: 'Bearing Wear', ontClass: 'FailureMode',
    externalRefs: ['iso14224:FM.WEAR'], definition: 'Raceway and rolling-element degradation raising vibration.' },
  { id: 'fm:ThermalOverload', label: 'Thermal Overload', ontClass: 'FailureMode',
    externalRefs: ['iso14224:FM.OVHT'], definition: 'Heat generation exceeding dissipation capacity.' },
  { id: 'fm:Overcurrent', label: 'Overcurrent', ontClass: 'FailureMode',
    externalRefs: ['iso14224:FM.ELU'], definition: 'Drive current exceeding rated envelope.' },
  { id: 'fm:CutterDulling', label: 'Cutter Dulling', ontClass: 'FailureMode',
    externalRefs: ['iso14224:FM.WEAR'], definition: 'Loss of disc-cutter edge sharpness raising required force.' },

  // --- Symptoms ---
  { id: 'sym:PressureDrop', label: 'Pressure Drop', ontClass: 'Symptom',
    definition: 'Sustained deviation of circuit pressure below baseline.' },
  { id: 'sym:VibrationRise', label: 'Vibration Rise', ontClass: 'Symptom',
    definition: 'Increase in broadband or defect-frequency vibration energy.' },
  { id: 'sym:TemperatureRise', label: 'Temperature Rise', ontClass: 'Symptom',
    definition: 'Sustained temperature increase above the operating envelope.' },
  { id: 'sym:CurrentSpike', label: 'Current Spike', ontClass: 'Symptom',
    definition: 'Transient or sustained excess drive current.' },
  { id: 'sym:ForceRise', label: 'Cutting Force Rise', ontClass: 'Symptom',
    definition: 'Increase in force required to maintain advance rate.' },

  // --- Actions ---
  { id: 'act:ResealRefill', label: 'Reseal / Refill', ontClass: 'Action',
    definition: 'Replace sealing elements and restore fluid volume.' },
  { id: 'act:LubricateBearing', label: 'Lubricate Bearing', ontClass: 'Action',
    definition: 'Re-grease or flush the main bearing lubrication circuit.' },
  { id: 'act:ReduceLoadCool', label: 'Reduce Load / Cool', ontClass: 'Action',
    definition: 'Lower advance rate and increase cooling duty.' },
  { id: 'act:TripProtection', label: 'Trip Protection', ontClass: 'Action',
    definition: 'Engage electrical protection and de-energise the drive.' },
  { id: 'act:ReplaceCutter', label: 'Replace Cutter', ontClass: 'Action',
    definition: 'Swap worn disc cutters during a face intervention.' },
];

export const TERM_INDEX: Map<string, OntologyTerm> =
  new Map(ONTOLOGY_TERMS.map(t => [t.id, t]));

export const getTerm = (id?: string): OntologyTerm | undefined =>
  id ? TERM_INDEX.get(id) : undefined;

export const termLabel = (id?: string): string => getTerm(id)?.label ?? id ?? '—';

// ============= Seed axioms =============

const partOfAxioms: OntologyAxiom[] = ONTOLOGY_TERMS
  .filter(t => t.parent)
  .map(t => ({ subject: t.id, relation: 'partOf' as const, object: t.parent!, origin: 'seed' as const }));

export const SEED_AXIOMS: OntologyAxiom[] = [
  ...partOfAxioms,

  // Component → failure mode
  { subject: 'cmp:HydraulicPump', relation: 'hasFailureMode', object: 'fm:HydraulicLeak', origin: 'seed' },
  { subject: 'cmp:HydraulicSeal', relation: 'hasFailureMode', object: 'fm:HydraulicLeak', origin: 'seed' },
  { subject: 'cmp:MainBearing', relation: 'hasFailureMode', object: 'fm:BearingWear', origin: 'seed' },
  { subject: 'cmp:MainBearing', relation: 'hasFailureMode', object: 'fm:ThermalOverload', origin: 'seed' },
  { subject: 'cmp:DriveMotor', relation: 'hasFailureMode', object: 'fm:Overcurrent', origin: 'seed' },
  { subject: 'cmp:DriveMotor', relation: 'hasFailureMode', object: 'fm:ThermalOverload', origin: 'seed' },
  { subject: 'cmp:CutterHead', relation: 'hasFailureMode', object: 'fm:CutterDulling', origin: 'seed' },

  // Failure mode → symptom
  { subject: 'fm:HydraulicLeak', relation: 'manifestsAs', object: 'sym:PressureDrop', origin: 'seed' },
  { subject: 'fm:BearingWear', relation: 'manifestsAs', object: 'sym:VibrationRise', origin: 'seed' },
  { subject: 'fm:ThermalOverload', relation: 'manifestsAs', object: 'sym:TemperatureRise', origin: 'seed' },
  { subject: 'fm:Overcurrent', relation: 'manifestsAs', object: 'sym:CurrentSpike', origin: 'seed' },
  { subject: 'fm:CutterDulling', relation: 'manifestsAs', object: 'sym:ForceRise', origin: 'seed' },

  // Failure mode → action
  { subject: 'fm:HydraulicLeak', relation: 'mitigatedBy', object: 'act:ResealRefill', origin: 'seed' },
  { subject: 'fm:BearingWear', relation: 'mitigatedBy', object: 'act:LubricateBearing', origin: 'seed' },
  { subject: 'fm:ThermalOverload', relation: 'mitigatedBy', object: 'act:ReduceLoadCool', origin: 'seed' },
  { subject: 'fm:Overcurrent', relation: 'mitigatedBy', object: 'act:TripProtection', origin: 'seed' },
  { subject: 'fm:CutterDulling', relation: 'mitigatedBy', object: 'act:ReplaceCutter', origin: 'seed' },

  // Quantity-level physical priors (subsystem energy order + within-subsystem physics)
  { subject: 'qty:Voltage', relation: 'causallyAffects', object: 'qty:Current', origin: 'seed',
    note: 'Ohmic / drive-loading relation at the motor terminals.' },
  { subject: 'qty:Current', relation: 'causallyAffects', object: 'qty:Power', origin: 'seed',
    note: 'P = V·I·cosφ.' },
  { subject: 'qty:Power', relation: 'causallyAffects', object: 'qty:Torque', origin: 'seed',
    note: 'Electromechanical conversion at the drive motor.' },
  { subject: 'qty:Power', relation: 'causallyAffects', object: 'qty:Pressure', origin: 'seed',
    note: 'Pump shaft power sets achievable circuit pressure.' },
  { subject: 'qty:Pressure', relation: 'causallyAffects', object: 'qty:FlowRate', origin: 'seed',
    note: 'Orifice / valve characteristic.' },
  { subject: 'qty:FlowRate', relation: 'causallyAffects', object: 'qty:CuttingForce', origin: 'seed',
    note: 'Thrust cylinders convert flow into face force.' },
  { subject: 'qty:Torque', relation: 'causallyAffects', object: 'qty:WearLevel', origin: 'seed',
    note: 'Contact load drives tribological wear.' },
  { subject: 'qty:Torque', relation: 'causallyAffects', object: 'qty:RotationalSpeed', origin: 'seed',
    note: 'Load-speed droop of the drive.' },
  { subject: 'qty:WearLevel', relation: 'causallyAffects', object: 'qty:Vibration', origin: 'seed',
    note: 'Degraded raceways raise defect-frequency vibration.' },
  { subject: 'qty:Vibration', relation: 'causallyAffects', object: 'qty:Temperature', origin: 'seed',
    note: 'Friction losses convert to heat.' },
  { subject: 'qty:WearLevel', relation: 'causallyAffects', object: 'qty:Temperature', origin: 'seed',
    note: 'Increased friction raises bearing temperature.' },
  { subject: 'qty:Temperature', relation: 'causallyAffects', object: 'qty:ThermalGradient', origin: 'seed',
    note: 'Bulk heating establishes a spatial gradient.' },
  { subject: 'qty:Temperature', relation: 'causallyAffects', object: 'qty:Pressure', origin: 'seed',
    note: 'Oil viscosity falls with temperature, changing circuit pressure.' },
  { subject: 'qty:CuttingForce', relation: 'causallyAffects', object: 'qty:ToolWear', origin: 'seed',
    note: 'Contact stress abrades the disc edge.' },
  { subject: 'qty:ToolWear', relation: 'causallyAffects', object: 'qty:Torque', origin: 'seed',
    note: 'Dull cutters demand more rotational effort.' },
  { subject: 'qty:ToolWear', relation: 'causallyAffects', object: 'qty:SurfaceQuality', origin: 'seed',
    note: 'Edge loss degrades the excavated face.' },
];

/**
 * Energy-flow order of subsystems. Used to flag direction violations:
 * an edge that runs strictly backwards along this chain, across subsystems,
 * contradicts the physical order encoded by the simulator.
 */
export const SUBSYSTEM_ORDER: string[] = [
  'sub:Electrical', 'sub:Hydraulic', 'sub:Mechanical', 'sub:Thermal', 'sub:Cutting',
];

/** Cross-subsystem pairs where a feedback (backwards) edge is physically legitimate. */
export const FEEDBACK_PAIRS: Array<[string, string]> = [
  ['sub:Thermal', 'sub:Hydraulic'],   // oil viscosity
  ['sub:Thermal', 'sub:Mechanical'],  // thermal expansion / clearance
  ['sub:Cutting', 'sub:Mechanical'],  // face load back onto the drivetrain
  ['sub:Mechanical', 'sub:Electrical'], // load feedback to the drive
];

// ============= Variable bindings (the semantic layer proper) =============

export interface VariableBinding {
  /** Causal-variable string as used by PC / Granger / TE / CVGG. */
  variable: string;
  sensorTerm: string;
  quantityTerm: string;
  componentTerm: string;
  subsystemTerm: string;
}

const B = (
  variable: string, sensorTerm: string, quantityTerm: string,
  componentTerm: string, subsystemTerm: string,
): VariableBinding => ({ variable, sensorTerm, quantityTerm, componentTerm, subsystemTerm });

export const VARIABLE_BINDINGS: VariableBinding[] = [
  // Hydraulic
  B('hydraulic_pressure',      'sen:PressureTransducer', 'qty:Pressure',        'cmp:HydraulicPump',  'sub:Hydraulic'),
  B('hydraulic_flow',          'sen:Flowmeter',          'qty:FlowRate',        'cmp:HydraulicPump',  'sub:Hydraulic'),
  B('hydraulic_flow_rate',     'sen:Flowmeter',          'qty:FlowRate',        'cmp:HydraulicPump',  'sub:Hydraulic'),
  B('hydraulic_temperature',   'sen:Thermocouple',       'qty:Temperature',     'cmp:HydraulicSeal',  'sub:Hydraulic'),
  // Mechanical
  B('mechanical_vibration_x',  'sen:Accelerometer',      'qty:Vibration',       'cmp:MainBearing',    'sub:Mechanical'),
  B('mechanical_vibration_y',  'sen:Accelerometer',      'qty:Vibration',       'cmp:MainBearing',    'sub:Mechanical'),
  B('mechanical_vibration_z',  'sen:Accelerometer',      'qty:Vibration',       'cmp:MainBearing',    'sub:Mechanical'),
  B('mechanical_torque',       'sen:TorqueSensor',       'qty:Torque',          'cmp:DriveMotor',     'sub:Mechanical'),
  B('mechanical_speed',        'sen:Tachometer',         'qty:RotationalSpeed', 'cmp:DriveMotor',     'sub:Mechanical'),
  B('mechanical_wear_level',   'sen:WearEstimator',      'qty:WearLevel',       'cmp:MainBearing',    'sub:Mechanical'),
  // Thermal
  B('thermal_system_temp',     'sen:Thermocouple',       'qty:Temperature',     'cmp:CoolingCircuit', 'sub:Thermal'),
  B('thermal_ambient_temp',    'sen:Thermocouple',       'qty:Temperature',     'cmp:CoolingCircuit', 'sub:Thermal'),
  B('thermal_gradient',        'sen:Thermocouple',       'qty:ThermalGradient', 'cmp:CoolingCircuit', 'sub:Thermal'),
  B('thermal_heat_dissipation','sen:Thermocouple',       'qty:Temperature',     'cmp:CoolingCircuit', 'sub:Thermal'),
  // Electrical
  B('electrical_voltage',      'sen:PowerMeter',         'qty:Voltage',         'cmp:DriveMotor',     'sub:Electrical'),
  B('electrical_current',      'sen:PowerMeter',         'qty:Current',         'cmp:DriveMotor',     'sub:Electrical'),
  B('electrical_power',        'sen:PowerMeter',         'qty:Power',           'cmp:DriveMotor',     'sub:Electrical'),
  // Cutting
  B('cutting_force',           'sen:ForceLoadCell',      'qty:CuttingForce',    'cmp:CutterHead',     'sub:Cutting'),
  B('cutting_tool_wear',       'sen:WearEstimator',      'qty:ToolWear',        'cmp:CutterHead',     'sub:Cutting'),
  B('cutting_surface_quality', 'sen:ForceLoadCell',      'qty:SurfaceQuality',  'cmp:CutterHead',     'sub:Cutting'),
];

export const BINDING_INDEX: Map<string, VariableBinding> =
  new Map(VARIABLE_BINDINGS.map(b => [b.variable, b]));

/** Resolve a causal variable to its ontology grounding (exact, then normalised). */
export function bindVariable(variable: string): VariableBinding | undefined {
  const direct = BINDING_INDEX.get(variable);
  if (direct) return direct;
  const norm = variable.toLowerCase().replace(/[\s-]+/g, '_');
  if (BINDING_INDEX.has(norm)) return BINDING_INDEX.get(norm);
  // Tolerate axis suffixes and trailing qualifiers, e.g. `mechanical_vibration_x_rms`
  for (const b of VARIABLE_BINDINGS) {
    if (norm.startsWith(b.variable)) return b;
  }
  return undefined;
}

/** Every causal variable bound to a given ontology term (any of its four slots). */
export function variablesForTerm(termId: string): string[] {
  return VARIABLE_BINDINGS
    .filter(b => b.sensorTerm === termId || b.quantityTerm === termId ||
                 b.componentTerm === termId || b.subsystemTerm === termId)
    .map(b => b.variable);
}

/** JSON-LD-shaped serialisation of the ontology plus any accepted axioms. */
export function toJsonLd(extraAxioms: OntologyAxiom[] = []): Record<string, unknown> {
  const axioms = [...SEED_AXIOMS, ...extraAxioms];
  return {
    '@context': {
      imschm: 'https://imschm.local/ontology#',
      label: 'http://www.w3.org/2000/01/rdf-schema#label',
      comment: 'http://www.w3.org/2000/01/rdf-schema#comment',
      unit: 'http://qudt.org/schema/qudt/unit',
      ...Object.fromEntries(Object.keys(RELATION_LABEL).map(r => [r, `imschm:${r}`])),
    },
    '@graph': [
      ...ONTOLOGY_TERMS.map(t => ({
        '@id': `imschm:${t.id}`,
        '@type': `imschm:${t.ontClass}`,
        label: t.label,
        comment: t.definition,
        ...(t.unit ? { unit: t.unit } : {}),
        ...(t.externalRefs?.length ? { 'imschm:externalRef': t.externalRefs } : {}),
        ...(t.parent ? { partOf: { '@id': `imschm:${t.parent}` } } : {}),
      })),
      ...axioms
        .filter(a => a.relation !== 'partOf')
        .map(a => ({
          '@id': `imschm:axiom/${a.subject}/${a.relation}/${a.object}`,
          '@type': 'imschm:Axiom',
          'imschm:subject': { '@id': `imschm:${a.subject}` },
          'imschm:predicate': `imschm:${a.relation}`,
          'imschm:object': { '@id': `imschm:${a.object}` },
          'imschm:origin': a.origin,
          ...(a.note ? { comment: a.note } : {}),
        })),
      ...VARIABLE_BINDINGS.map(b => ({
        '@id': `imschm:var/${b.variable}`,
        '@type': 'imschm:VariableBinding',
        label: b.variable,
        'imschm:sensor': { '@id': `imschm:${b.sensorTerm}` },
        'imschm:quantity': { '@id': `imschm:${b.quantityTerm}` },
        'imschm:component': { '@id': `imschm:${b.componentTerm}` },
        'imschm:subsystem': { '@id': `imschm:${b.subsystemTerm}` },
      })),
    ],
  };
}
