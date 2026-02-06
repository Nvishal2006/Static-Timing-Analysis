export type GateType = 'AND' | 'OR' | 'NAND' | 'NOR' | 'NOT' | 'XOR' | 'DFF' | 'INPUT' | 'OUTPUT';

export interface CircuitNode {
  id: string;
  type: GateType;
  label: string;
  delay: number; // Intrinsic delay in ns
  // Simulated AI metadata
  riskScore?: number; // 0 to 1
  riskReason?: string; 
}

export interface CircuitConnection {
  from: string;
  to: string;
}

export interface Netlist {
  nodes: CircuitNode[];
  connections: CircuitConnection[];
}

export interface NodeTiming {
  arrivalTime: number; // Forward propagation
  requiredTime: number; // Backward propagation
  slack: number;
  isViolating: boolean;
}

export interface TimingResult {
  nodeTimings: Record<string, NodeTiming>;
  criticalPath: string[]; // List of Node IDs
  worstNegativeSlack: number;
  totalNegativeSlack: number;
  clockPeriod: number;
}

export interface LayoutNode extends CircuitNode {
  x: number;
  y: number;
  level: number;
}

export type ViewPage = 'DASHBOARD' | 'ANALYTICS' | 'PATHS' | 'EDUCATION' | 'AI_INSIGHTS';
export type GraphMode = 'TIMING' | 'RISK_HEATMAP';
