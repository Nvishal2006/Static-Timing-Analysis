import { GoogleGenAI } from "@google/genai";
import { TimingResult, Netlist } from '../types';

export const analyzeCircuitRisks = async (
  netlist: Netlist,
  timingResult: TimingResult
): Promise<string> => {
  // SAFETY CHECK: Prevent crash in browser environments where process is undefined
  const apiKey = (typeof process !== 'undefined' && process.env) ? process.env.API_KEY : undefined;

  if (!apiKey) {
    return "Demo Mode: API Key not configured. Please add your Gemini API Key to use AI features.";
  }

  const ai = new GoogleGenAI({ apiKey });
  
  const criticalPathNodes = timingResult.criticalPath.map(id => {
    const node = netlist.nodes.find(n => n.id === id);
    return `${node?.label || id} (${node?.type})`;
  }).join(' -> ');

  const prompt = `
    You are a Senior Digital Design Engineer and EDA Tool Expert.
    Analyze the following Static Timing Analysis (STA) report for a digital circuit.
    
    **Timing Context:**
    - Clock Period: ${timingResult.clockPeriod} ns
    - Worst Negative Slack (WNS): ${timingResult.worstNegativeSlack.toFixed(2)} ns
    - Critical Path: ${criticalPathNodes}
    
    **Task:**
    1. Briefly explain why the critical path is failing (or barely passing) in simple terms suitable for a junior engineer or student.
    2. Suggest 2-3 concrete optimization techniques to fix this violation (e.g., gate upsizing, pipelining, logic restructuring).
    3. Identify any "High Risk" structures based on the path depth.

    Keep the response concise, professional, and formatted in Markdown.
    Focus on the physics of the propagation delay.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Error generating AI analysis. Please check your API usage.";
  }
};