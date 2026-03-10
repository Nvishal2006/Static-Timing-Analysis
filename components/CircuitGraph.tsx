import React, { useEffect, useRef, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Netlist, TimingResult, LayoutNode, GraphMode } from '../types';

interface CircuitGraphProps {
    netlist: Netlist;
    timing: TimingResult;
    mode: GraphMode;
    onSelectNode: (nodeId: string) => void;
}

const CircuitGraph: React.FC<CircuitGraphProps> = ({ netlist, timing, mode, onSelectNode }) => {
    const svgRef = useRef<SVGSVGElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const gRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);

    // We use a ref for nodes to maintain their positions across re-renders (color updates)
    // without resetting them to their initial positions.
    const nodesRef = useRef<LayoutNode[]>([]);
    const [isInitialized, setIsInitialized] = useState(false);

    // 1. Initial Layout Calculation (Run only when netlist changes)
    useMemo(() => {
        const levels: Record<string, number> = {};
        const nodesMap = new Map(netlist.nodes.map(n => [n.id, n]));
        const adj: Record<string, string[]> = {};
        const inDegree: Record<string, number> = {};

        netlist.nodes.forEach(n => { inDegree[n.id] = 0; adj[n.id] = [] });
        netlist.connections.forEach(c => {
            inDegree[c.to] = (inDegree[c.to] || 0) + 1;
            adj[c.from].push(c.to);
        });

        // Kahn's Algorithm for Levelization
        const queue = netlist.nodes.filter(n => inDegree[n.id] === 0).map(n => n.id);
        queue.forEach(id => levels[id] = 0);

        const bfsQueue = [...queue];
        while (bfsQueue.length > 0) {
            const u = bfsQueue.shift()!;
            const currentLevel = levels[u];
            adj[u].forEach(v => {
                levels[v] = Math.max(levels[v] || 0, currentLevel + 1);
                if (!bfsQueue.includes(v)) bfsQueue.push(v);
            });
        }

        const levelGroups: Record<number, LayoutNode[]> = {};
        let maxLevel = 0;

        const calculatedNodes: LayoutNode[] = [];

        // Group by level
        netlist.nodes.forEach(n => {
            const l = levels[n.id] || 0;
            maxLevel = Math.max(maxLevel, l);
            if (!levelGroups[l]) levelGroups[l] = [];

            // Mock Risk Score
            const risk = Math.min(1, (l * 0.15) + (Math.random() * 0.2));

            const lNode = {
                ...n,
                level: l,
                x: 0,
                y: 0,
                riskScore: risk,
                riskReason: risk > 0.7 ? "High Logic Depth" : "Moderate Fanout"
            } as LayoutNode;

            levelGroups[l].push(lNode);
        });

        const NODE_SPACING_X = 180;
        const NODE_SPACING_Y = 100;

        Object.keys(levelGroups).forEach(lvlStr => {
            const lvl = parseInt(lvlStr);
            const group = levelGroups[lvl];
            // Center vertically based on the largest group
            const totalH = group.length * NODE_SPACING_Y;
            const startY = 300 - (totalH / 2);

            group.forEach((node, idx) => {
                node.x = 80 + lvl * NODE_SPACING_X;
                node.y = startY + idx * NODE_SPACING_Y;
                calculatedNodes.push(node);
            });
        });

        nodesRef.current = calculatedNodes;
        setIsInitialized(false); // Signal that we have new data to render
    }, [netlist]);

    // 2. D3 Rendering & Updates
    useEffect(() => {
        if (!svgRef.current || nodesRef.current.length === 0) return;

        const svg = d3.select(svgRef.current);

        // Setup Zoom Group only once
        if (!gRef.current) {
            svg.selectAll("*").remove();

            // Define Markers/Gradients
            const defs = svg.append("defs");
            const grad = defs.append("linearGradient").attr("id", "heatGradient").attr("x1", "0%").attr("x2", "100%");
            grad.append("stop").attr("offset", "0%").attr("stop-color", "#2563EB");
            grad.append("stop").attr("offset", "100%").attr("stop-color", "#DC2626");

            const createMarker = (id: string, color: string) => {
                defs.append("marker")
                    .attr("id", id)
                    .attr("viewBox", "0 -5 10 10")
                    .attr("refX", 26) // Adjusted for node width
                    .attr("refY", 0)
                    .attr("markerWidth", 6)
                    .attr("markerHeight", 6)
                    .attr("orient", "auto")
                    .append("path")
                    .attr("d", "M0,-5L10,0L0,5")
                    .attr("fill", color);
            };

            createMarker("arrowhead", "#CBD5E1");
            createMarker("arrowhead-crit", "#EA580C");
            createMarker("arrowhead-fail", "#DC2626");

            const g = svg.append("g");
            gRef.current = g;

            // Zoom Behavior
            const zoom = d3.zoom<SVGSVGElement, unknown>()
                .scaleExtent([0.1, 4])
                .on("zoom", (event) => g.attr("transform", event.transform));

            svg.call(zoom);
            // Initial Zoom
            svg.call(zoom.transform, d3.zoomIdentity.translate(40, 40).scale(0.8));
        }

        const g = gRef.current;

        // --- Data Binding ---

        // Links
        const linksData = netlist.connections.map(c => {
            const source = nodesRef.current.find(n => n.id === c.from);
            const target = nodesRef.current.find(n => n.id === c.to);
            return { source, target, id: `${c.from}-${c.to}` };
        }).filter(l => l.source && l.target);

        // Update Links
        const links = g.selectAll<SVGPathElement, any>(".link")
            .data(linksData, d => d.id);

        const linksEnter = links.enter()
            .append("path")
            .attr("class", "link")
            .attr("fill", "none")
            .attr("opacity", 0)
            .transition().duration(500).attr("opacity", 1);

        const allLinks = links.merge(linksEnter as any);

        // Link Styling based on Mode
        allLinks
            .attr("d", d => {
                // S-Curve (EDA Style)
                const sx = d.source.x;
                const sy = d.source.y;
                const tx = d.target.x;
                const ty = d.target.y;
                const dist = Math.abs(tx - sx) * 0.5;
                return `M${sx},${sy} C${sx + dist},${sy} ${tx - dist},${ty} ${tx},${ty}`;
            })
            .attr("stroke", d => {
                if (mode === 'RISK_HEATMAP') return "#E2E8F0";
                const srcIdx = timing.criticalPath.indexOf(d.source.id);
                const tgtIdx = timing.criticalPath.indexOf(d.target.id);
                // Check if sequential in critical path
                const isDirectCrit = srcIdx !== -1 && tgtIdx !== -1 && tgtIdx === srcIdx + 1;
                const isViolating = timing.nodeTimings[d.target.id]?.isViolating;
                if (isDirectCrit && isViolating) return "#DC2626";
                if (isDirectCrit) return "#EA580C";
                return "#CBD5E1";
            })
            .attr("stroke-width", d => {
                if (mode === 'RISK_HEATMAP') return 1.5;
                const srcIdx = timing.criticalPath.indexOf(d.source.id);
                const tgtIdx = timing.criticalPath.indexOf(d.target.id);
                const isDirectCrit = srcIdx !== -1 && tgtIdx !== -1 && tgtIdx === srcIdx + 1;
                return isDirectCrit ? 3 : 1.5;
            })
            .attr("marker-end", d => {
                if (mode === 'RISK_HEATMAP') return "url(#arrowhead)";
                const srcIdx = timing.criticalPath.indexOf(d.source.id);
                const tgtIdx = timing.criticalPath.indexOf(d.target.id);
                const isDirectCrit = srcIdx !== -1 && tgtIdx !== -1 && tgtIdx === srcIdx + 1;
                const isViolating = timing.nodeTimings[d.target.id]?.isViolating;
                if (isDirectCrit && isViolating) return "url(#arrowhead-fail)";
                if (isDirectCrit) return "url(#arrowhead-crit)";
                return "url(#arrowhead)";
            });

        links.exit().remove();

        // Nodes
        const nodes = g.selectAll<SVGGElement, LayoutNode>(".node")
            .data(nodesRef.current, d => d.id);

        const nodesEnter = nodes.enter()
            .append("g")
            .attr("class", "node")
            .attr("cursor", "grab")
            .call(d3.drag<SVGGElement, LayoutNode>()
                .on("start", function (event, d) {
                    d3.select(this).raise().attr("cursor", "grabbing");
                })
                .on("drag", function (event, d) {
                    d.x = event.x;
                    d.y = event.y;
                    d3.select(this).attr("transform", `translate(${d.x},${d.y})`);
                    // Efficiently update links connected to this node
                    allLinks.filter(l => l.source.id === d.id || l.target.id === d.id)
                        .attr("d", l => {
                            const sx = l.source.x;
                            const sy = l.source.y;
                            const tx = l.target.x;
                            const ty = l.target.y;
                            const dist = Math.abs(tx - sx) * 0.5;
                            return `M${sx},${sy} C${sx + dist},${sy} ${tx - dist},${ty} ${tx},${ty}`;
                        });
                })
                .on("end", function (event, d) {
                    d3.select(this).attr("cursor", "grab");
                })
            )
            .on("click", (e, d) => onSelectNode(d.id));

        // Node Visuals (Only append on enter)
        const rects = nodesEnter.append("rect")
            .attr("width", 60)
            .attr("height", 36)
            .attr("x", -30)
            .attr("y", -18)
            .attr("rx", 6)
            .attr("stroke-width", 2);

        nodesEnter.append("text")
            .attr("class", "type-label")
            .attr("dy", 4)
            .attr("text-anchor", "middle")
            .style("font-size", "11px")
            .style("font-weight", "700")
            .style("font-family", "monospace")
            .style("pointer-events", "none")
            .attr("fill", "#0F172A");

        nodesEnter.append("text")
            .attr("class", "name-label")
            .attr("dy", -26)
            .attr("text-anchor", "middle")
            .style("font-size", "10px")
            .style("font-family", "sans-serif")
            .attr("fill", "#64748B");

        nodesEnter.append("text")
            .attr("class", "stat-label")
            .attr("dy", 32)
            .attr("text-anchor", "middle")
            .style("font-size", "9px")
            .style("font-family", "monospace")
            .style("font-weight", "bold");

        // Merge for updates
        const allNodes = nodes.merge(nodesEnter as any);

        // Update positions
        allNodes.attr("transform", d => `translate(${d.x},${d.y})`);

        // Update Visuals based on Mode/Timing
        allNodes.select("rect")
            .attr("fill", d => {
                if (mode === 'RISK_HEATMAP') {
                    return d3.interpolateRgb("#FFFFFF", "#fee2e2")(d.riskScore || 0);
                }
                const t = timing.nodeTimings[d.id];
                if (t?.isViolating) return "#fee2e2";
                if (timing.criticalPath.includes(d.id)) return "#ffedd5";
                return "#FFFFFF";
            })
            .attr("stroke", d => {
                if (mode === 'RISK_HEATMAP') {
                    return d3.interpolateRgb("#CBD5E1", "#DC2626")(d.riskScore || 0);
                }
                const t = timing.nodeTimings[d.id];
                if (t?.isViolating) return "#DC2626";
                if (timing.criticalPath.includes(d.id)) return "#EA580C";
                return "#CBD5E1";
            });

        allNodes.select(".type-label")
            .text(d => d.type === 'INPUT' ? 'IN' : d.type === 'OUTPUT' ? 'OUT' : d.type);

        allNodes.select(".name-label")
            .text(d => d.label);

        allNodes.select(".stat-label")
            .text(d => {
                if (mode === 'RISK_HEATMAP') return `Risk: ${(d.riskScore! * 100).toFixed(0)}%`;
                const slack = timing.nodeTimings[d.id]?.slack;
                return slack !== undefined ? `${slack.toFixed(2)}` : "";
            })
            .attr("fill", d => {
                if (mode === 'RISK_HEATMAP') return d.riskScore! > 0.5 ? "#991b1b" : "#64748B";
                const slack = timing.nodeTimings[d.id]?.slack;
                return slack < 0 ? "#DC2626" : "#16A34A";
            });

        nodes.exit().remove();

        setIsInitialized(true);
    }, [netlist, timing, mode, isInitialized]);

    return (
        <div ref={containerRef} className="w-full h-full bg-[#FFFFFF] overflow-hidden relative shadow-inner rounded-xl border border-[#E2E8F0]">
            <div className="absolute inset-0 opacity-40 pointer-events-none"
                style={{ backgroundImage: 'linear-gradient(#E2E8F0 1px, transparent 1px), linear-gradient(90deg, #E2E8F0 1px, transparent 1px)', backgroundSize: '40px 40px' }}>
            </div>
            <svg ref={svgRef} className="w-full h-full cursor-move" />

            {/* Legend Overlay */}
            <div className="absolute bottom-4 left-4 bg-[#FFFFFF]/95 backdrop-blur p-3 rounded border border-[#E2E8F0] text-[10px] text-slate-700 pointer-events-none shadow-sm">
                {mode === 'TIMING' ? (
                    <>
                        <div className="flex items-center gap-2 mb-2"><div className="w-3 h-3 rounded bg-[#16A34A] border border-[#16A34A]"></div> Passing Gate</div>
                        <div className="flex items-center gap-2 mb-2"><div className="w-3 h-3 rounded bg-[#EA580C] border border-[#EA580C]"></div> Critical Path</div>
                        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded bg-[#DC2626] border border-[#DC2626]"></div> Timing Violation</div>
                    </>
                ) : (
                    <>
                        <div className="font-bold mb-2 text-slate-900">AI Logic Depth Risk</div>
                        <div className="w-32 h-3 bg-gradient-to-r from-[#FFFFFF] via-[#fca5a5] to-[#DC2626] rounded mb-1 border border-[#E2E8F0]"></div>
                        <div className="flex justify-between text-[9px] text-slate-500">
                            <span>Safe</span>
                            <span>Critical</span>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default CircuitGraph;