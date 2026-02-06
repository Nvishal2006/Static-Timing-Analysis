This project is a software-only Static Timing Analysis (STA) prototype designed to analyze the timing behavior of digital semiconductor circuits.

The tool simulates how industry EDA tools (like Synopsys PrimeTime and Cadence Tempus) evaluate whether a circuit meets its clock timing constraints. It computes arrival times, required times, slack, identifies critical paths, and detects setup/hold violations.

An AI-assisted analysis layer is included to predict high-risk timing paths, while keeping the core STA logic fully deterministic and correct.
## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`
