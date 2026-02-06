import React, { useState, useEffect, useMemo } from 'react';
import {
    DEFAULT_CLOCK_PERIOD,
    SAMPLE_CIRCUIT_1,
    SAMPLE_CIRCUIT_CRITICAL
} from './constants';
import { analyzeTiming } from './utils/staEngine';
import { analyzeCircuitRisks } from './services/geminiService';
import CircuitGraph from './components/CircuitGraph';
import { Netlist, TimingResult, NodeTiming, ViewPage, GraphMode } from './types';
import {
    LayoutDashboard,
    BarChart3,
    Network,
    Bot,
    BookOpen,
    Settings2,
    Clock,
    AlertTriangle,
    Download,
    CheckCircle2,
    XCircle,
    Activity,
    Cpu,
    Zap,
    Search
} from 'lucide-react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    LineChart,
    Line,
    Cell
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';

// --- Reusable UI Components ---

const MetricCard: React.FC<{ label: string; value: string; unit?: string; status: 'good' | 'bad' | 'neutral'; tooltip: string; delay?: number }> = ({ label, value, unit, status, tooltip, delay = 0 }) => {
    const colorClass = status === 'good' ? 'text-emerald-400' : status === 'bad' ? 'text-rose-500' : 'text-slate-200';
    // Distinct solid background for clarity, not glass
    const bgClass = status === 'good' ? 'bg-[#0f2922] border-emerald-900/50' : status === 'bad' ? 'bg-[#2a1215] border-rose-900/50' : 'bg-[#1e293b] border-slate-700';

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay }}
            className={`flex flex-col px-5 py-4 rounded-xl border ${bgClass} min-w-[150px] shadow-lg relative overflow-hidden group`} title={tooltip}
        >
            <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity">
                {status === 'good' ? <CheckCircle2 size={32} /> : status === 'bad' ? <AlertTriangle size={32} /> : <Activity size={32} />}
            </div>
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1 z-10">{label}</span>
            <div className="flex items-baseline gap-1 z-10">
                <span className={`text-3xl font-mono font-bold ${colorClass} drop-shadow-sm`}>{value}</span>
                {unit && <span className="text-xs text-slate-500 font-semibold">{unit}</span>}
            </div>
        </motion.div>
    );
};

const SectionHeader: React.FC<{ title: string, subtitle?: string }> = ({ title, subtitle }) => (
    <div className="mb-6 pb-2 border-b border-slate-700/50">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <span className="w-1 h-6 bg-indigo-500 rounded-full inline-block"></span>
            {title}
        </h2>
        {subtitle && <p className="text-sm text-slate-400 ml-3 mt-1">{subtitle}</p>}
    </div>
);

// --- VIEW COMPONENTS ---

const DashboardView: React.FC<{
    netlist: Netlist,
    timing: TimingResult | null,
    graphMode: GraphMode,
    setGraphMode: (m: GraphMode) => void,
    onSelectNode: (id: string) => void
}> = ({ netlist, timing, graphMode, setGraphMode, onSelectNode }) => {

    if (!timing) return <div>Loading...</div>;

    const violationCount = Object.values(timing.nodeTimings).filter((n: NodeTiming) => n.isViolating).length;

    return (
        <div className="flex flex-col h-full gap-6">
            {/* Top Metrics Row - Distinct Segment */}
            <div className="p-1 bg-[#0f172a]/0 rounded-xl">
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-indigo-900">
                    <MetricCard
                        label="Worst Neg Slack"
                        value={timing.worstNegativeSlack.toFixed(2)}
                        unit="ns"
                        status={timing.worstNegativeSlack < 0 ? 'bad' : 'good'}
                        tooltip="Worst Negative Slack. If negative, circuit fails."
                        delay={0.1}
                    />
                    <MetricCard
                        label="Total Neg Slack"
                        value={timing.totalNegativeSlack.toFixed(2)}
                        unit="ns"
                        status={timing.totalNegativeSlack < 0 ? 'bad' : 'neutral'}
                        tooltip="Sum of all negative slacks."
                        delay={0.2}
                    />
                    <MetricCard
                        label="Violating Paths"
                        value={violationCount.toString()}
                        status={violationCount > 0 ? 'bad' : 'good'}
                        tooltip="Count of paths failing timing."
                        delay={0.3}
                    />
                    <MetricCard
                        label="Logic Depth"
                        value={timing.criticalPath.length.toString()}
                        unit="gates"
                        status={'neutral'}
                        tooltip="Number of logic stages in critical path."
                        delay={0.4}
                    />
                </div>
            </div>

            {/* Main Graph Area - Distinct Segment */}
            <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4, delay: 0.5 }}
                className="flex-1 relative bg-[#1e293b] border border-slate-700 rounded-xl overflow-hidden flex flex-col shadow-2xl"
            >
                {/* Toolbar */}
                <div className="h-12 border-b border-slate-700 bg-[#0f172a] flex items-center px-4 justify-between">
                    <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-slate-400 uppercase mr-2">View Mode:</span>
                        <div className="flex bg-slate-800 rounded-lg p-1">
                            <button
                                onClick={() => setGraphMode('TIMING')}
                                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${graphMode === 'TIMING' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}
                            >
                                Timing
                            </button>
                            <button
                                onClick={() => setGraphMode('RISK_HEATMAP')}
                                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${graphMode === 'RISK_HEATMAP' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}
                            >
                                AI Risk
                            </button>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Search size={14} />
                        <span>Zoom/Pan Enabled</span>
                    </div>
                </div>

                <div className="flex-1 relative bg-slate-900">
                    {/* Circuit Graph Component */}
                    <CircuitGraph netlist={netlist} timing={timing} mode={graphMode} onSelectNode={onSelectNode} />
                </div>
            </motion.div>
        </div>
    );
}

const AnalyticsView: React.FC<{ netlist: Netlist, timing: TimingResult }> = ({ netlist, timing }) => {

    // Data calculations (same as before)
    const slackData = useMemo(() => {
        const slacks = (Object.values(timing.nodeTimings) as NodeTiming[]).map(n => n.slack);
        const min = Math.floor(Math.min(...slacks));
        const max = Math.ceil(Math.max(...slacks));
        const bins = 10;
        const binSize = (max - min) / bins || 1;

        const histogram = Array(bins).fill(0).map((_, i) => ({
            name: `${(min + i * binSize).toFixed(1)}:${(min + (i + 1) * binSize).toFixed(1)}`,
            rangeStart: min + i * binSize,
            count: 0,
            isNegative: (min + (i + 1) * binSize) < 0
        }));

        slacks.forEach(s => {
            const idx = Math.min(bins - 1, Math.floor((s - min) / binSize));
            if (idx >= 0) histogram[idx].count++;
        });
        return histogram;
    }, [timing]);

    const gateStats = useMemo(() => {
        const stats: Record<string, { count: number, totalDelay: number }> = {};
        netlist.nodes.forEach(n => {
            if (!stats[n.type]) stats[n.type] = { count: 0, totalDelay: 0 };
            stats[n.type].count++;
            stats[n.type].totalDelay += n.delay;
        });
        return Object.entries(stats).map(([type, d]) => ({
            type,
            avgDelay: parseFloat((d.totalDelay / d.count).toFixed(3))
        }));
    }, [netlist]);

    const sweepData = useMemo(() => {
        const points = [];
        for (let p = 2.0; p <= 15.0; p += 1.0) {
            const res = analyzeTiming(netlist, p);
            points.push({ period: p, wns: parseFloat(res.worstNegativeSlack.toFixed(2)) });
        }
        return points;
    }, [netlist]);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="h-full overflow-y-auto pr-2 space-y-6 pb-20 custom-scrollbar"
        >
            <SectionHeader title="Timing Analytics" subtitle="Statistical distribution of circuit performance" />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* Slack Histogram */}
                <motion.div whileHover={{ y: -4 }} className="bg-[#1e293b] p-5 rounded-xl border border-slate-700 shadow-md">
                    <h3 className="text-sm font-bold text-slate-200 mb-6 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-cyan-400" /> Slack Distribution
                    </h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={slackData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                                <XAxis dataKey="name" stroke="#64748b" fontSize={10} tick={{ fill: '#64748b' }} />
                                <YAxis stroke="#64748b" fontSize={10} tick={{ fill: '#64748b' }} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                                    itemStyle={{ color: '#f8fafc' }}
                                    cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                                />
                                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                                    {slackData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.isNegative ? '#f43f5e' : '#10b981'} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>

                {/* Gate Delay Breakdown */}
                <motion.div whileHover={{ y: -4 }} className="bg-[#1e293b] p-5 rounded-xl border border-slate-700 shadow-md">
                    <h3 className="text-sm font-bold text-slate-200 mb-6 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-400" /> Avg Delay by Gate Type (ns)
                    </h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart layout="vertical" data={gateStats}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                                <XAxis type="number" stroke="#64748b" fontSize={10} />
                                <YAxis dataKey="type" type="category" stroke="#64748b" fontSize={10} width={40} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                                    cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                                />
                                <Bar dataKey="avgDelay" fill="#8b5cf6" radius={[0, 4, 4, 0]} barSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>

                {/* Slack vs Freq Line Chart */}
                <motion.div whileHover={{ y: -4 }} className="bg-[#1e293b] p-5 rounded-xl border border-slate-700 shadow-md md:col-span-2">
                    <h3 className="text-sm font-bold text-slate-200 mb-6 flex items-center gap-2">
                        <Network className="w-4 h-4 text-blue-400" /> WNS vs Clock Period
                    </h3>
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={sweepData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                <XAxis
                                    dataKey="period"
                                    label={{ value: 'Period (ns)', position: 'insideBottom', offset: -5, fill: '#64748b', fontSize: 10 }}
                                    stroke="#64748b" fontSize={10}
                                />
                                <YAxis
                                    label={{ value: 'WNS (ns)', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10 }}
                                    stroke="#64748b" fontSize={10}
                                />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                                />
                                <Line
                                    type="monotone"
                                    dataKey="wns"
                                    stroke="#6366f1"
                                    strokeWidth={3}
                                    dot={{ r: 4, strokeWidth: 2, fill: '#1e1b4b' }}
                                    activeDot={{ r: 6, stroke: '#818cf8' }}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>
            </div>
        </motion.div>
    );
};

const PathsView: React.FC<{ netlist: Netlist, timing: TimingResult }> = ({ netlist, timing }) => {

    const sortedNodes = (Object.entries(timing.nodeTimings) as [string, NodeTiming][])
        .sort((a, b) => a[1].slack - b[1].slack)
        .slice(0, 50);

    return (
        <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="h-full flex flex-col pb-6"
        >
            <SectionHeader title="Path Analysis" subtitle="Detailed breakdown of critical paths and endpoints" />

            <div className="bg-[#1e293b] border border-slate-700 rounded-xl overflow-hidden flex-1 shadow-lg">
                <div className="grid grid-cols-12 bg-[#0f172a] p-4 text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-700">
                    <div className="col-span-1">Status</div>
                    <div className="col-span-3">Node Name</div>
                    <div className="col-span-2">Type</div>
                    <div className="col-span-2 text-right">Arr. Time</div>
                    <div className="col-span-2 text-right">Req. Time</div>
                    <div className="col-span-2 text-right">Slack</div>
                </div>
                <div className="overflow-y-auto h-full pb-20 custom-scrollbar">
                    {sortedNodes.map(([id, t], idx) => {
                        const node = netlist.nodes.find(n => n.id === id);
                        return (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.02 }}
                                key={id}
                                className={`grid grid-cols-12 p-3 text-sm border-b border-slate-700/50 hover:bg-slate-700/50 transition-colors ${t.slack < 0 ? 'bg-rose-950/10' : ''}`}
                            >
                                <div className="col-span-1 flex items-center">
                                    {t.slack < 0 ? <XCircle className="w-4 h-4 text-rose-500" /> : <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                                </div>
                                <div className="col-span-3 font-mono text-slate-200">{node?.label}</div>
                                <div className="col-span-2 text-slate-500 text-xs pt-1">{node?.type}</div>
                                <div className="col-span-2 text-right font-mono text-blue-400">{t.arrivalTime.toFixed(2)}</div>
                                <div className="col-span-2 text-right font-mono text-purple-400">{t.requiredTime.toFixed(2)}</div>
                                <div className={`col-span-2 text-right font-mono font-bold ${t.slack < 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                                    {t.slack.toFixed(2)}
                                </div>
                            </motion.div>
                        )
                    })}
                </div>
            </div>
        </motion.div>
    );
};

const EducationView: React.FC = () => (
    <div className="h-full overflow-y-auto pr-4 max-w-4xl mx-auto pb-20 custom-scrollbar">
        <SectionHeader title="STA Explained" subtitle="How Static Timing Analysis calculates circuit performance" />
        <div className="space-y-6">
            <motion.div whileHover={{ scale: 1.01 }} className="bg-[#1e293b] p-6 rounded-xl border-l-4 border-indigo-500 shadow-md">
                <h3 className="text-lg font-bold text-indigo-300 mb-2">1. Graph Construction</h3>
                <p className="text-slate-400 text-sm leading-relaxed">
                    The netlist is converted into a Directed Acyclic Graph (DAG). Logic gates become nodes, and wires become edges.
                    Each node is assigned a delay value (e.g., AND = 1.5ns, XOR = 2.0ns).
                </p>
            </motion.div>
            {/* Same content as before but wrapped in styled cards */}
            <motion.div whileHover={{ scale: 1.01 }} className="bg-[#1e293b] p-6 rounded-xl border-l-4 border-blue-500 shadow-md">
                <h3 className="text-lg font-bold text-blue-300 mb-2">2. Arrival Time (AT)</h3>
                <p className="text-slate-400 text-sm leading-relaxed">
                    The tool traverses the graph <strong>forward</strong> from inputs.
                    <code>AT(current) = max(AT(inputs)) + Delay(gate)</code>.
                    This represents the latest time a stable signal is guaranteed to arrive at a pin.
                </p>
            </motion.div>
            <motion.div whileHover={{ scale: 1.01 }} className="bg-[#1e293b] p-6 rounded-xl border-l-4 border-purple-500 shadow-md">
                <h3 className="text-lg font-bold text-purple-300 mb-2">3. Required Arrival Time (RAT)</h3>
                <p className="text-slate-400 text-sm leading-relaxed">
                    The tool traverses <strong>backward</strong> from outputs/registers.
                    <code>RAT(input) = min(RAT(outputs)) - Delay(gate)</code>.
                    For a flip-flop, <code>RAT = Clock_Period - Setup_Time</code>.
                </p>
            </motion.div>
            <motion.div whileHover={{ scale: 1.01 }} className="bg-[#1e293b] p-6 rounded-xl border-l-4 border-emerald-500 shadow-md">
                <h3 className="text-lg font-bold text-emerald-300 mb-2">4. Slack Calculation</h3>
                <p className="text-slate-400 text-sm leading-relaxed">
                    <code>Slack = RAT - AT</code>.
                    <br />
                    Positive Slack = <span className="text-emerald-400 font-bold">PASSED</span> (Signal arrives early).
                    <br />
                    Negative Slack = <span className="text-rose-400 font-bold">VIOLATION</span> (Signal arrives too late to be captured).
                </p>
            </motion.div>
        </div>
    </div>
);

// --- MAIN APP COMPONENT ---

const App: React.FC = () => {
    const [activePage, setActivePage] = useState<ViewPage>('DASHBOARD');
    const [clockPeriod, setClockPeriod] = useState<number>(DEFAULT_CLOCK_PERIOD);
    const [currentNetlist, setCurrentNetlist] = useState<Netlist>(SAMPLE_CIRCUIT_1);
    const [timingResult, setTimingResult] = useState<TimingResult | null>(null);
    const [graphMode, setGraphMode] = useState<GraphMode>('TIMING');
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [aiAnalysis, setAiAnalysis] = useState<string>("");
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [netlistName, setNetlistName] = useState("Simple Logic");

    useEffect(() => {
        const res = analyzeTiming(currentNetlist, clockPeriod);
        setTimingResult(res);
    }, [currentNetlist, clockPeriod]);

    const handleLoadSample = (type: 'SIMPLE' | 'CRITICAL') => {
        if (type === 'SIMPLE') {
            setCurrentNetlist(SAMPLE_CIRCUIT_1);
            setNetlistName("Simple Logic");
            setClockPeriod(5.0);
        } else {
            setCurrentNetlist(SAMPLE_CIRCUIT_CRITICAL);
            setNetlistName("Critical Path");
            setClockPeriod(6.0);
        }
        setAiAnalysis("");
        setSelectedNode(null);
    };

    const handleAiAnalysis = async () => {
        if (!timingResult) return;
        setIsAnalyzing(true);
        const analysis = await analyzeCircuitRisks(currentNetlist, timingResult);
        setAiAnalysis(analysis);
    };

    // --- Export Function ---
    const handleExport = () => {
        if (!timingResult) return;

        // Create CSV Content
        const headers = "NodeId,Type,Label,ArrivalTime,RequiredTime,Slack,Status\n";
        const rows = Object.entries(timingResult.nodeTimings).map(([id, t]) => {
            const node = currentNetlist.nodes.find(n => n.id === id);
            return [
                id,
                node?.type || 'Unknown',
                node?.label || '',
                t.arrivalTime.toFixed(4),
                t.requiredTime.toFixed(4),
                t.slack.toFixed(4),
                t.isViolating ? 'VIOLATION' : 'PASS'
            ].join(',');
        }).join('\n');

        const csvContent = "data:text/csv;charset=utf-8," + headers + rows;
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `sta_report_${netlistName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="flex h-screen w-screen bg-[#020617] text-slate-300 font-sans overflow-hidden">
            {/* Chips Background (Applied to specific areas if transparent, or keep strictly segregated) */}
            {/* We want explicit segmentation, so: */}

            {/* 1. SIDEBAR - Distinct Background */}
            <aside className="w-72 bg-[#020617] border-r border-slate-800 flex flex-col flex-shrink-0 z-30 relative shadow-[5px_0_30px_rgba(0,0,0,0.5)]">
                {/* Subtle background pattern opacity */}
                <div className="absolute inset-0 bg-[url('/background.png')] opacity-10 mix-blend-overlay z-0 pointer-events-none"></div>

                <div className="p-8 flex items-center gap-4 z-10">
                    <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-[0_0_20px_rgba(79,70,229,0.4)] border border-indigo-400/50">
                        <Zap size={22} className="text-yellow-300 fill-yellow-300" />
                    </div>
                    <div>
                        <h1 className="font-bold text-2xl text-slate-100 tracking-tight">Lumina STA</h1>
                        <p className="text-[10px] text-indigo-400 font-mono tracking-widest uppercase">v2.1 Pro</p>
                    </div>
                </div>

                <nav className="flex-1 px-4 py-6 space-y-2 z-10">
                    {[
                        { id: 'DASHBOARD', icon: LayoutDashboard, label: 'Dashboard' },
                        { id: 'ANALYTICS', icon: BarChart3, label: 'Graphs & Stats' },
                        { id: 'PATHS', icon: Settings2, label: 'Detailed Paths' },
                        { id: 'EDUCATION', icon: BookOpen, label: 'STA Guide' }
                    ].map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActivePage(item.id as ViewPage)}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 relative overflow-hidden group ${activePage === item.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`}
                        >
                            <item.icon size={18} className={activePage === item.id ? 'text-white' : 'text-slate-500 group-hover:text-slate-300'} />
                            <span className="relative z-10">{item.label}</span>
                            {activePage === item.id && <motion.div layoutId="activeTab" className="absolute inset-0 bg-indigo-600 z-0" />}
                        </button>
                    ))}
                </nav>

                {/* Global Configuration */}
                <div className="p-6 bg-[#0f172a] border-t border-slate-800 space-y-6 z-10">
                    <div>
                        <label className="text-[10px] uppercase font-bold text-slate-500 mb-3 block tracking-wider">Circuit Design</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button onClick={() => handleLoadSample('SIMPLE')} className={`text-xs px-2 py-2 rounded-md border transition-all ${netlistName === 'Simple Logic' ? 'bg-indigo-900/50 text-indigo-200 border-indigo-500/50' : 'border-slate-700 bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Simple</button>
                            <button onClick={() => handleLoadSample('CRITICAL')} className={`text-xs px-2 py-2 rounded-md border transition-all ${netlistName === 'Critical Path' ? 'bg-indigo-900/50 text-indigo-200 border-indigo-500/50' : 'border-slate-700 bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Critical</button>
                        </div>
                    </div>
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Clock Period</label>
                            <span className="text-xs font-mono text-cyan-400 font-bold bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-500/30">{clockPeriod.toFixed(1)}ns</span>
                        </div>
                        <input
                            type="range" min="2.0" max="15.0" step="0.1"
                            value={clockPeriod}
                            onChange={(e) => setClockPeriod(parseFloat(e.target.value))}
                            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400 hover:accent-cyan-300"
                        />
                    </div>

                    <button
                        onClick={handleExport}
                        className="w-full flex items-center justify-center gap-2 py-3 border border-slate-600 rounded-lg text-xs font-bold text-slate-300 hover:bg-slate-800 hover:border-slate-500 transition-all active:scale-95"
                    >
                        <Download size={14} /> Export CSV Report
                    </button>
                </div>
            </aside>

            {/* 2. MAIN CONTENT AREA - Distinct Background Color */}
            <div className="flex-1 flex flex-col min-w-0 bg-[#0b101b] relative z-0">

                {/* Background Image mostly obscured but visible in gaps if any */}
                <div className="absolute inset-0 bg-[url('/background.png')] opacity-5 z-0 pointer-events-none mix-blend-screen"></div>

                {/* Header - Transparent/Glass sitting on top of main content */}
                <header className="h-20 border-b border-slate-800/50 flex items-center justify-between px-8 z-10 bg-[#0b101b]/80 backdrop-blur-sm sticky top-0">
                    <div>
                        <h2 className="text-xl font-bold text-slate-100 tracking-tight">
                            {activePage === 'DASHBOARD' && 'Dashboard Overview'}
                            {activePage === 'ANALYTICS' && 'Deep Analytics'}
                            {activePage === 'PATHS' && 'Timing Path Explorer'}
                            {activePage === 'EDUCATION' && 'Knowledge Base'}
                        </h2>
                        <p className="text-xs text-slate-500">Real-time static timing analysis engine</p>
                    </div>
                    <div className="flex items-center gap-4">
                        {timingResult && (
                            <motion.div
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                key={timingResult.worstNegativeSlack}
                                className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold border shadow-lg ${timingResult.worstNegativeSlack >= 0 ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-emerald-500/10' : 'bg-rose-500/10 text-rose-400 border-rose-500/20 shadow-rose-500/10'}`}
                            >
                                {timingResult.worstNegativeSlack >= 0 ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                                {timingResult.worstNegativeSlack >= 0 ? 'TIMING CLEAN' : 'TIMING VIOLATIONS'}
                            </motion.div>
                        )}
                    </div>
                </header>

                {/* Content Body */}
                <main className="flex-1 overflow-hidden relative p-8 z-10">
                    {activePage === 'DASHBOARD' && timingResult && (
                        <div className="h-full grid grid-cols-1 lg:grid-cols-4 gap-6">
                            <div className="lg:col-span-3 h-full min-h-0 flex flex-col">
                                <DashboardView
                                    netlist={currentNetlist}
                                    timing={timingResult}
                                    graphMode={graphMode}
                                    setGraphMode={setGraphMode}
                                    onSelectNode={setSelectedNode}
                                />
                            </div>
                            {/* 3. RIGHT PANEL - Distinct Segement */}
                            <div className="lg:col-span-1 h-full flex flex-col gap-6">
                                {/* Node Details Panel */}
                                <div className="bg-[#1e293b] border border-slate-700 rounded-xl p-5 flex-1 overflow-y-auto shadow-xl flex flex-col">
                                    <h3 className="text-sm font-bold text-slate-200 mb-4 border-b border-slate-700 pb-2 flex justify-between items-center">
                                        <span>{selectedNode ? 'Selected Node' : 'Critical Path Node'}</span>
                                        {selectedNode && <span className="text-[10px] bg-indigo-900/50 text-indigo-200 px-2 py-0.5 rounded border border-indigo-500/30">ID: {selectedNode}</span>}
                                    </h3>
                                    {selectedNode && timingResult.nodeTimings[selectedNode] ? (
                                        <div className="space-y-3 text-xs flex-1">
                                            <div className="flex justify-between items-center p-2 bg-[#0f172a] rounded border border-slate-800"><span className="text-slate-500">Type</span> <span className="text-cyan-300 font-bold">{currentNetlist.nodes.find(n => n.id === selectedNode)?.type}</span></div>
                                            <div className="flex justify-between items-center p-2 bg-[#0f172a] rounded border border-slate-800"><span className="text-slate-500">Label</span> <span className="text-white font-mono">{currentNetlist.nodes.find(n => n.id === selectedNode)?.label}</span></div>
                                            <div className="flex justify-between items-center p-2 bg-[#0f172a] rounded border border-slate-800"><span className="text-slate-500">Arrival</span> <span className="text-blue-400 font-mono font-bold">{timingResult.nodeTimings[selectedNode].arrivalTime.toFixed(2)}ns</span></div>
                                            <div className="flex justify-between items-center p-2 bg-[#0f172a] rounded border border-slate-800"><span className="text-slate-500">Required</span> <span className="text-purple-400 font-mono font-bold">{timingResult.nodeTimings[selectedNode].requiredTime.toFixed(2)}ns</span></div>
                                            <div className="flex justify-between items-center p-2 bg-[#0f172a] rounded border border-slate-800"><span className="text-slate-500">Slack</span> <span className={`${timingResult.nodeTimings[selectedNode].slack < 0 ? 'text-rose-500' : 'text-emerald-400'} font-bold font-mono text-sm`}>{timingResult.nodeTimings[selectedNode].slack.toFixed(2)}ns</span></div>
                                        </div>
                                    ) : (
                                        <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-2 opacity-50">
                                            <Cpu size={48} strokeWidth={1} />
                                            <p className="text-xs text-center">Select a node to view properties</p>
                                        </div>
                                    )}
                                </div>

                                {/* AI Section - Distinct Gradient Panel */}
                                <div className="bg-gradient-to-br from-[#1e1b4b] to-[#312e81] border border-indigo-500/30 rounded-xl p-5 flex flex-col h-1/2 shadow-2xl relative overflow-hidden group">
                                    <div className="absolute top-0 right-0 p-3 opacity-20 group-hover:opacity-40 transition-opacity">
                                        <Bot size={64} />
                                    </div>
                                    <h3 className="text-sm font-bold text-indigo-200 mb-3 flex items-center gap-2 z-10">
                                        <Bot size={16} /> Gemini AI Analysis
                                    </h3>
                                    <div className="flex-1 overflow-y-auto mb-4 pr-2 z-10 custom-scrollbar">
                                        {!aiAnalysis ? (
                                            <p className="text-xs text-indigo-300/60 leading-relaxed italic">
                                                "Click generate to have AI analyze timing paths and suggest physical design optimizations..."
                                            </p>
                                        ) : (
                                            <div className="text-xs text-indigo-100 leading-relaxed markdown-body" dangerouslySetInnerHTML={{ __html: aiAnalysis.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<strong class="text-white">$1</strong>') }}></div>
                                        )}
                                    </div>
                                    <button
                                        onClick={handleAiAnalysis}
                                        disabled={isAnalyzing}
                                        className="w-full py-3 bg-white text-indigo-900 hover:bg-indigo-50 text-xs font-bold rounded-lg shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed z-10 flex items-center justify-center gap-2"
                                    >
                                        {isAnalyzing ? 'Processing...' : 'Generate Optimization Plan'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {activePage === 'ANALYTICS' && timingResult && (
                        <AnalyticsView netlist={currentNetlist} timing={timingResult} />
                    )}

                    {activePage === 'PATHS' && timingResult && (
                        <PathsView netlist={currentNetlist} timing={timingResult} />
                    )}

                    {activePage === 'EDUCATION' && (
                        <EducationView />
                    )}
                </main>
            </div>
        </div>
    );
};

export default App;