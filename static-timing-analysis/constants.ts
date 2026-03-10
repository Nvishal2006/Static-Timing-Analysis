import { Netlist } from './types';

export const DEFAULT_CLOCK_PERIOD = 10.0; // ns
export const SETUP_TIME = 0.5; // ns
export const HOLD_TIME = 0.2; // ns

export const GATE_DELAYS: Record<string, number> = {
  AND: 1.5,
  OR: 1.5,
  NAND: 1.0,
  NOR: 1.0,
  NOT: 0.5,
  XOR: 2.0,
  DFF: 1.0, // Clock-to-Q delay
  INPUT: 0.0,
  OUTPUT: 0.0
};

export const SAMPLE_CIRCUIT_1: Netlist = {
  nodes: [
    { id: 'in1', type: 'INPUT', label: 'IN_A', delay: 0 },
    { id: 'in2', type: 'INPUT', label: 'IN_B', delay: 0 },
    { id: 'in3', type: 'INPUT', label: 'IN_C', delay: 0 },
    { id: 'g1', type: 'NAND', label: 'NAND_1', delay: 1.0 },
    { id: 'g2', type: 'NOT', label: 'INV_1', delay: 0.5 },
    { id: 'g3', type: 'AND', label: 'AND_1', delay: 1.5 },
    { id: 'g4', type: 'OR', label: 'OR_1', delay: 1.5 },
    { id: 'dff1', type: 'DFF', label: 'REG_1', delay: 1.0 },
    { id: 'out1', type: 'OUTPUT', label: 'OUT_Q', delay: 0 }
  ],
  connections: [
    { from: 'in1', to: 'g1' },
    { from: 'in2', to: 'g1' },
    { from: 'g1', to: 'g3' },
    { from: 'in3', to: 'g2' },
    { from: 'g2', to: 'g3' },
    { from: 'g3', to: 'g4' },
    { from: 'g4', to: 'dff1' },
    { from: 'dff1', to: 'out1' }
  ]
};

export const SAMPLE_CIRCUIT_CRITICAL: Netlist = {
  nodes: [
    { id: 'clk', type: 'INPUT', label: 'CLK', delay: 0 },
    { id: 'reg_a', type: 'DFF', label: 'REG_A', delay: 1.0 },
    { id: 'reg_b', type: 'DFF', label: 'REG_B', delay: 1.0 },
    { id: 'logic1', type: 'AND', label: 'LOGIC_1', delay: 2.5 },
    { id: 'logic2', type: 'OR', label: 'LOGIC_2', delay: 2.5 },
    { id: 'logic3', type: 'XOR', label: 'LOGIC_3', delay: 3.0 },
    { id: 'reg_out', type: 'DFF', label: 'REG_OUT', delay: 1.0 }
  ],
  connections: [
    { from: 'clk', to: 'reg_a' },
    { from: 'clk', to: 'reg_b' },
    { from: 'reg_a', to: 'logic1' },
    { from: 'logic1', to: 'logic2' },
    { from: 'reg_b', to: 'logic3' },
    { from: 'logic2', to: 'logic3' }, // Path convergence
    { from: 'logic3', to: 'reg_out' }
  ]
};
