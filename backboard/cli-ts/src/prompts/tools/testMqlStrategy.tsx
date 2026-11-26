import { definePrompt, type PromptModule } from "../PromptModule.ts";

export const testMqlStrategy: PromptModule = definePrompt(
	buildTestMqlStrategyPrompt(),
	buildTestMqlStrategyPrompt,
);

function buildTestMqlStrategyPrompt(): string {
	return `Run the official MetaTrader strategy tester against a compiled expert of this session.

Compilation only proves that the code builds; this tool proves the strategy runs and trades. Call it after a successful compile when the user asked for an Expert Advisor or changed its trading logic, and report the real result.

Arguments:
- expert_path (required): the compiled .ex5 (MT5) or .ex4 (MT4) file, absolute or relative to the session working directory (e.g. Experts/MyExpert.ex5).
- symbol (required): e.g. EURUSD. Ask the user when the request does not name one.
- period: M1, M5, M15, M30, H1 (default), H4, D1, W1, MN1.
- from_date / to_date: YYYY.MM.DD. Defaults to the last 12 months.
- model: 0 every tick, 1 1-minute OHLC (default), 2 open prices, 4 math calculations.
- deposit, leverage, optimization, timeout (seconds, default 600).

The tool writes a temporary [Tester] config into <MQL folder>/Files/dquant-tester, launches the terminal that belongs to this session with /config:<file>, waits for the report and returns JSON with success, metrics, message, report_path and tester_log_path.

If success is false:
1. Read message and, when present, the tester log at tester_log_path.
2. MetaTrader can only run one instance per data folder; if the message says the report was not written, ask the user to close the terminal and call the tool again.
3. Do not claim that the strategy was tested if no report was produced.

The metrics come from the localized report (English and Russian labels are recognized). If metrics is empty but report_path is set, read the report with Read and summarise what it contains. Never invent numbers.`;
}
