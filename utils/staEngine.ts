import { Netlist, NodeTiming, TimingResult, CircuitNode } from '../types';
import { SETUP_TIME } from '../constants';

// A simple topological sort and levelization
export const analyzeTiming = (netlist: Netlist, clockPeriod: number): TimingResult => {
  const { nodes, connections } = netlist;
  
  // Adjacency lists
  const adj: Record<string, string[]> = {};
  const revAdj: Record<string, string[]> = {};
  const nodeMap: Record<string, CircuitNode> = {};

  nodes.forEach(n => {
    adj[n.id] = [];
    revAdj[n.id] = [];
    nodeMap[n.id] = n;
  });

  connections.forEach(c => {
    if (adj[c.from]) adj[c.from].push(c.to);
    if (revAdj[c.to]) revAdj[c.to].push(c.from);
  });

  // 1. Topological Sort (Kahn's Algorithm simplified)
  const inDegree: Record<string, number> = {};
  nodes.forEach(n => inDegree[n.id] = 0);
  connections.forEach(c => {
      if (inDegree[c.to] !== undefined) inDegree[c.to]++;
  });

  const queue: string[] = nodes.filter(n => inDegree[n.id] === 0).map(n => n.id);
  const sortedOrder: string[] = [];
  
  while (queue.length > 0) {
    const u = queue.shift()!;
    sortedOrder.push(u);
    adj[u].forEach(v => {
      if (inDegree[v] !== undefined) {
        inDegree[v]--;
        if (inDegree[v] === 0) queue.push(v);
      }
    });
  }
  
  // If cycle detected or not all nodes visited, just append remaining to avoid crash
  // (In real STA, this would be an error)
  if (sortedOrder.length < nodes.length) {
      nodes.forEach(n => {
          if (!sortedOrder.includes(n.id)) sortedOrder.push(n.id);
      });
  }

  // 2. Forward Propagation (Arrival Time - AT)
  const at: Record<string, number> = {};      // Arrival Time at OUTPUT of node
  const inputAt: Record<string, number> = {}; // Arrival Time at INPUT of node (Max of preds)
  
  sortedOrder.forEach(u => {
    const currentNode = nodeMap[u];
    
    // Calculate Arrival Time at INPUT of this node
    let maxPrevAT = -Infinity;
    const preds = revAdj[u] || [];
    
    if (preds.length === 0) {
        // No predecessors (Circuit Input or Floating)
        maxPrevAT = 0; 
    } else {
        preds.forEach(prev => {
            if (at[prev] !== undefined && at[prev] > maxPrevAT) {
                maxPrevAT = at[prev];
            }
        });
        if (maxPrevAT === -Infinity) maxPrevAT = 0;
    }
    
    inputAt[u] = maxPrevAT;

    // Calculate Arrival Time at OUTPUT of this node
    if (currentNode.type === 'INPUT') {
        at[u] = 0;
    } else if (currentNode.type === 'DFF') {
        // For a DFF, the Output AT is determined by Clock-to-Q delay relative to the Clock edge.
        // It starts a NEW timing path.
        at[u] = currentNode.delay; 
    } else {
        // Logic Gate: Output = Input + Delay
        at[u] = maxPrevAT + currentNode.delay;
    }
  });

  // 3. Backward Propagation (Required Arrival Time - RAT)
  const rat: Record<string, number> = {};

  // Initialize outputs / registers(D)
  nodes.forEach(n => {
    if (n.type === 'OUTPUT' || n.type === 'DFF') {
      // For DFF input (D-pin), required time is Clock - Setup
      // For Output, we assume it latches at Clock
      rat[n.id] = clockPeriod - SETUP_TIME; 
    } else {
      rat[n.id] = Infinity;
    }
  });

  // Reverse iterate
  for (let i = sortedOrder.length - 1; i >= 0; i--) {
    const u = sortedOrder[i];
    const currentNode = nodeMap[u];

    // If we are not an endpoint, we propagate back
    if (currentNode.type !== 'OUTPUT') { 
        let minNextRAT = Infinity;
        let drivesSomething = false;
        
        adj[u].forEach(v => {
            drivesSomething = true;
            const nextNode = nodeMap[v];
            
            // If next node is DFF, the path ends at its Input (D-pin). 
            // The requirement at DFF Input is (Clk - Setup).
            
            let reqAtNextInput;
            if (nextNode.type === 'DFF') {
                 reqAtNextInput = clockPeriod - SETUP_TIME;
            } else {
                 // Next is logic. 
                 // We need the RAT at Next's Output, minus Next's Delay to get RAT at Next's Input.
                 reqAtNextInput = rat[v] - nextNode.delay;
            }

            if (reqAtNextInput < minNextRAT) {
                minNextRAT = reqAtNextInput;
            }
        });
        
        if (drivesSomething) {
            // If U is DFF, its RAT is for its D-pin (set in init).
            // We should NOT overwrite it with downstream requirements (which apply to Q-pin).
            // DFF is a sink for the backward propagation of the previous path.
            if (currentNode.type !== 'DFF') {
                 rat[u] = minNextRAT;
            }
        }
    }
  }

  // 4. Slack & Critical Path
  const nodeTimings: Record<string, NodeTiming> = {};
  let worstNegativeSlack = Infinity;
  let totalNegativeSlack = 0;

  nodes.forEach(n => {
    const r = rat[n.id];
    
    // CRITICAL FIX: Slack Calculation
    // For DFF: Slack = Required Time at D (r) - Arrival Time at D (inputAt)
    // For Logic/Output: Slack = Required Time at Output (r) - Arrival Time at Output (at)
    
    let effectiveAT = at[n.id];
    if (n.type === 'DFF') {
        effectiveAT = inputAt[n.id];
    }

    const s = r - effectiveAT;
    
    // For visual clarity, we clamp infinity
    const cleanSlack = Math.abs(s) > 1000 ? 100 : s; 

    if (cleanSlack < worstNegativeSlack) worstNegativeSlack = cleanSlack;
    if (cleanSlack < 0) totalNegativeSlack += cleanSlack;

    nodeTimings[n.id] = {
      arrivalTime: at[n.id], // Display Output AT in UI usually
      requiredTime: r,
      slack: cleanSlack,
      isViolating: cleanSlack < 0
    };
  });

  // Identify Critical Path (Backtracking from worst slack endpoint)
  // Find endpoint with worst slack
  let criticalEndpoint = '';
  let minSlack = Infinity;
  
  nodes.forEach(n => {
      // Critical paths end at DFFs or Outputs
      if ((n.type === 'DFF' || n.type === 'OUTPUT') && nodeTimings[n.id].slack < minSlack) {
          minSlack = nodeTimings[n.id].slack;
          criticalEndpoint = n.id;
      }
  });

  const criticalPath: string[] = [];
  if (criticalEndpoint) {
      let curr = criticalEndpoint;
      criticalPath.push(curr);
      
      // Walk backwards to find the driver causing the delay
      let safetyCounter = 0;
      while(safetyCounter < nodes.length) {
          safetyCounter++;
          const preds = revAdj[curr];
          if (!preds || preds.length === 0) break;
          
          let driver = '';
          let maxAT = -Infinity;
          
          preds.forEach(p => {
              if (at[p] > maxAT) {
                  maxAT = at[p];
                  driver = p;
              }
          });
          
          if (driver) {
              curr = driver;
              criticalPath.unshift(curr);
              // Stop backtracking if we hit a startpoint (Input or DFF Q-pin)
              if (nodeMap[curr].type === 'DFF' || nodeMap[curr].type === 'INPUT') break;
          } else {
              break;
          }
      }
  }

  return {
    nodeTimings,
    criticalPath,
    worstNegativeSlack: worstNegativeSlack > 100 ? 0 : worstNegativeSlack,
    totalNegativeSlack,
    clockPeriod
  };
};