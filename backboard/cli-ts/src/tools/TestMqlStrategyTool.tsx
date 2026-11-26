import { basename, resolve } from "node:path";
import { z } from "zod";
import {
	type MqlStrategyTestResult,
	runStrategyTest,
} from "../core/mql5/StrategyTester.ts";
import type { PermissionDecision } from "../core/permissions/types.ts";
import { relativizePath } from "../core/tools/inputSummary.ts";
import { Tool } from "../core/tools/Tool.ts";
import type { ToolContext } from "../core/tools/ToolContext.ts";
import type { ToolExecutionMetadata } from "../core/tools/ToolFailure.ts";
import { ok, type ToolResult } from "../core/tools/ToolResult.ts";
import { assertInsideIsolatedWorkspace } from "../core/tools/WorkspaceBoundary.ts";
import type { PromptContext } from "../prompts/PromptModule.ts";
import { getToolPrompt } from "../prompts/tools/index.tsx";

const schema = z.object({
	expert_path: z
		.string()
		.min(1)
		.describe(
			"Path to the compiled expert (.ex5 for MT5, .ex4 for MT4), absolute or relative to the session working directory.",
		),
	symbol: z.string().min(1).describe("Trading symbol to test, e.g. EURUSD."),
	period: z
		.string()
		.optional()
		.describe(
			"Timeframe: M1, M5, M15, M30, H1, H4, D1, W1 or MN1 (default: H1).",
		),
	from_date: z
		.string()
		.optional()
		.describe("Start of the test range as YYYY.MM.DD (default: one year ago)."),
	to_date: z
		.string()
		.optional()
		.describe("End of the test range as YYYY.MM.DD (default: today)."),
	model: z
		.number()
		.int()
		.min(0)
		.max(4)
		.optional()
		.describe(
			"Tester model: 0 every tick, 1 1-minute OHLC (default), 2 open prices, 4 math calculations.",
		),
	deposit: z
		.number()
		.min(100)
		.optional()
		.describe("Initial deposit (default: 10000)."),
	leverage: z.string().optional().describe("Leverage such as 1:100 (default)."),
	optimization: z
		.number()
		.int()
		.min(0)
		.max(2)
		.optional()
		.describe("0 runs a single test (default), 1/2 run an optimization."),
	timeout: z
		.number()
		.int()
		.min(30)
		.max(3600)
		.optional()
		.describe("How long to wait for the report, in seconds (default: 600)."),
});

type Input = z.infer<typeof schema>;

interface AgentStrategyTestPayload {
	success: boolean;
	expert: string;
	symbol: string;
	period: string;
	from_date: string;
	to_date: string;
	metrics: Record<string, string>;
	message: string;
	report_path?: string;
	tester_log_path?: string;
	timed_out?: boolean;
}

function toAgentPayload(
	result: MqlStrategyTestResult,
): AgentStrategyTestPayload {
	return {
		success: result.success,
		expert: result.expert,
		symbol: result.symbol,
		period: result.period,
		from_date: result.fromDate,
		to_date: result.toDate,
		metrics: result.metrics,
		message: result.message,
		...(result.reportPath ? { report_path: result.reportPath } : {}),
		...(result.testerLogPath ? { tester_log_path: result.testerLogPath } : {}),
		...(result.timedOut ? { timed_out: true } : {}),
	};
}

function resultTitle(result: MqlStrategyTestResult): string {
	const name = basename(result.expert);
	if (result.success) {
		const netProfit = result.metrics["Total Net Profit"];
		return netProfit ? `Tested ${name}: ${netProfit}` : `Tested ${name}`;
	}
	if (result.failureCategory === "unavailable") {
		return "MetaTrader terminal unavailable";
	}
	return `Test failed: ${name}`;
}

function resultDetail(result: MqlStrategyTestResult): string {
	const lines = [result.message];
	for (const [key, value] of Object.entries(result.metrics).slice(0, 10)) {
		lines.push(`${key}: ${value}`);
	}
	if (result.reportPath) lines.push(`report: ${result.reportPath}`);
	if (result.testerLogPath) lines.push(`tester log: ${result.testerLogPath}`);
	return lines.join("\n");
}

function executionMetadata(
	result: MqlStrategyTestResult,
): ToolExecutionMetadata {
	return {
		outcome: result.success ? "success" : "failure",
		validation: result.success ? "passed" : "failed",
		mutated: !!result.reportPath,
		retryable: result.retryable ?? false,
		...(result.failureCategory
			? { failureCategory: result.failureCategory }
			: {}),
		...(result.exitCode !== undefined ? { exitCode: result.exitCode } : {}),
		...(result.timedOut ? { timedOut: true } : {}),
	};
}

/**
 * Official MetaTrader strategy tester. Compiling proves the code is valid; this
 * tool proves the strategy actually runs: it launches the session's terminal
 * with a generated `[Tester]` config, waits for the report and returns the
 * metrics. Nothing is downloaded and no shell is involved.
 */
export class TestMqlStrategyTool extends Tool<Input, MqlStrategyTestResult> {
	readonly name = "TestMqlStrategy";
	readonly inputSchema = schema;

	override prompt(context: PromptContext = {}): string {
		return getToolPrompt(this.name, context);
	}

	override isReadOnly(): boolean {
		return false;
	}

	override isConcurrencySafe(): boolean {
		return false;
	}

	override checkPermissions(): PermissionDecision | undefined {
		return {
			behavior: "allow",
			reason:
				"validated MetaTrader strategy tester invocation with the session's own terminal",
		};
	}

	override summarizeInput(input: Input): string | undefined {
		return input.expert_path ? relativizePath(input.expert_path) : undefined;
	}

	override async execute(
		input: Input,
		ctx: ToolContext,
	): Promise<ToolResult<MqlStrategyTestResult>> {
		const filePath = resolve(ctx.cwd, input.expert_path);
		assertInsideIsolatedWorkspace(ctx, [filePath]);
		const result = await runStrategyTest({
			expertPath: filePath,
			cwd: ctx.cwd,
			symbol: input.symbol,
			...(input.period ? { period: input.period } : {}),
			...(input.from_date ? { fromDate: input.from_date } : {}),
			...(input.to_date ? { toDate: input.to_date } : {}),
			...(input.model !== undefined ? { model: input.model } : {}),
			...(input.deposit !== undefined ? { deposit: input.deposit } : {}),
			...(input.leverage ? { leverage: input.leverage } : {}),
			...(input.optimization !== undefined
				? { optimization: input.optimization }
				: {}),
			...(input.timeout ? { timeoutMs: input.timeout * 1000 } : {}),
			signal: ctx.signal,
		});
		const payload = toAgentPayload(result);
		return {
			...ok(
				result,
				JSON.stringify(payload, null, 2),
				resultTitle(result),
				resultDetail(result),
			),
			execution: executionMetadata(result),
		};
	}
}
