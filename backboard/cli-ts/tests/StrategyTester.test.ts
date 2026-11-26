import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buildStrategyTestConfig,
	decodeStrategyReport,
	discoverStrategyTerminal,
	parseStrategyReport,
	resolveTerminalDataDir,
	runStrategyTest,
} from "../src/core/mql5/StrategyTester.ts";
import { createDefaultTools } from "../src/tools/index.ts";
import type { TestMqlStrategyTool } from "../src/tools/TestMqlStrategyTool.tsx";

function abortSignal(): AbortSignal {
	return new AbortController().signal;
}

describe("test_mql_strategy registration", () => {
	it("is part of the default agent tool set", () => {
		const tool = createDefaultTools().find(
			(candidate): candidate is TestMqlStrategyTool =>
				candidate.agentName === "test_mql_strategy",
		);
		expect(tool).toBeDefined();
		expect(tool?.checkPermissions()?.behavior).toBe("allow");
		expect(tool?.prompt()).toContain("strategy tester");
		expect(JSON.stringify(tool?.toJSONSchema())).toContain("expert_path");
	});
});

describe("strategy report parsing", () => {
	it("reads English metrics from a report table", () => {
		const html =
			"<table><tr><td>Total Net Profit:</td><td>1 234.50</td></tr>" +
			"<tr><td>Profit Factor:</td><td>1.42</td></tr>" +
			"<tr><td>Total Trades:</td><td>128</td></tr></table>";
		const metrics = parseStrategyReport(html);
		expect(metrics["Total Net Profit"]).toBe("1 234.50");
		expect(metrics["Profit Factor"]).toBe("1.42");
		expect(metrics["Total Trades"]).toBe("128");
	});

	it("reads the Russian labels MetaTrader actually prints", () => {
		const html =
			"<table>" +
			'<tr align="right"><td colspan="3">Чистая прибыль:</td><td><b>0.00</b></td></tr>' +
			'<tr><td>Прибыльность:</td><td><b>1.20</b></td><td colspan="3">Матожидание выигрыша:</td><td><b>0.50</b></td></tr>' +
			'<tr><td>Всего трейдов:</td><td><b>64</b></td><td colspan="3">Прибыльные трейды (% от всех):</td><td><b>40 (62.50%)</b></td></tr>' +
			'<tr><td>Бары:</td><td><b>1008</b></td><td colspan="3">Тики:</td><td><b>3974</b></td></tr>' +
			"</table>";
		const metrics = parseStrategyReport(html);
		expect(metrics["Total Net Profit"]).toBe("0.00");
		expect(metrics["Profit Factor"]).toBe("1.20");
		expect(metrics["Expected Payoff"]).toBe("0.50");
		expect(metrics["Total Trades"]).toBe("64");
		expect(metrics["Profit Trades"]).toBe("40 (62.50%)");
		expect(metrics.Bars).toBe("1008");
		expect(metrics.Ticks).toBe("3974");
	});

	it("does not invent a Result metric from the localized report", () => {
		const html =
			"<table><tr><td>Результат OnTester:</td><td><b>0</b></td></tr></table>";
		expect(parseStrategyReport(html).Result).toBeUndefined();
	});

	it("decodes the UTF-16LE report MetaTrader writes", () => {
		const text = "Total Net Profit: 10";
		const buffer = Buffer.concat([
			Buffer.from([0xff, 0xfe]),
			Buffer.from(text, "utf16le"),
		]);
		expect(decodeStrategyReport(buffer)).toContain("Total Net Profit");
	});
});

describe("tester config", () => {
	it("writes a complete [Tester] section", () => {
		const ini = buildStrategyTestConfig({
			expert: "Experts\\MyExpert.ex5",
			symbol: "EURUSD",
			period: "H1",
			fromDate: "2024.01.01",
			toDate: "2024.12.31",
			model: 1,
			deposit: 10_000,
			leverage: "1:100",
			optimization: 0,
			report: "MQL5\\Files\\dquant-tester\\report.htm",
		});
		expect(ini).toContain("[Tester]");
		expect(ini).toContain("Expert=Experts\\MyExpert.ex5");
		expect(ini).toContain("Symbol=EURUSD");
		expect(ini).toContain("ShutdownTerminal=1");
		expect(ini).toContain("Report=MQL5\\Files\\dquant-tester\\report.htm");
	});
});

describe("terminal discovery for the tester", () => {
	let root: string;

	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), "dquant-tester-"));
	});

	afterAll(async () => {
		await rm(root, { recursive: true, force: true });
	});

	it("infers the data folder from an MQL5 working directory", async () => {
		const data = join(root, "data-infer");
		const mql = join(data, "MQL5");
		await mkdir(mql, { recursive: true });
		expect(resolveTerminalDataDir(mql, {})).toBe(data);
		expect(resolveTerminalDataDir(data, {})).toBe(data);
	});

	it("honors DQUANT_TERMINAL_DATA_DIR", async () => {
		const data = join(root, "data-env");
		await mkdir(data, { recursive: true });
		expect(
			resolveTerminalDataDir(root, { DQUANT_TERMINAL_DATA_DIR: data }),
		).toBe(data);
	});

	it("uses a native terminal on Windows", async () => {
		const install = join(root, "mt5-native");
		await mkdir(install, { recursive: true });
		const terminal = join(install, "terminal64.exe");
		await writeFile(terminal, "");
		const result = discoverStrategyTerminal({
			cwd: root,
			homeDir: root,
			env: { DQUANT_TERMINAL_PATH: terminal },
			platform: "win32",
		});
		expect(result.installation?.runner).toBe("native");
		expect(result.installation?.terminalPath).toBe(terminal);
	});

	it("uses Wine on Linux with an explicit prefix", async () => {
		const install = join(
			root,
			"mt5-wine",
			"drive_c",
			"Program Files",
			"MetaTrader 5",
		);
		await mkdir(install, { recursive: true });
		const terminal = join(install, "terminal64.exe");
		await writeFile(terminal, "");
		const wine = join(root, "wine-bin");
		await writeFile(wine, "");
		const prefix = join(root, "mt5-wine");
		const result = discoverStrategyTerminal({
			cwd: root,
			homeDir: root,
			env: {
				DQUANT_TERMINAL_PATH: terminal,
				DQUANT_WINE_PREFIX: prefix,
				DQUANT_WINE_PATH: wine,
			},
			platform: "linux",
		});
		expect(result.installation?.runner).toBe("wine");
		expect(result.installation?.winePrefix).toBe(prefix);
		expect(result.installation?.wineBinary).toBe(wine);
	});
});

describe("strategy test validation", () => {
	it("fails fast when the symbol is missing", async () => {
		const directory = await mkdtemp(join(tmpdir(), "dquant-run-"));
		try {
			const expert = join(directory, "Expert.ex5");
			await writeFile(expert, "");
			const result = await runStrategyTest({
				expertPath: expert,
				cwd: directory,
				symbol: "",
				signal: abortSignal(),
			});
			expect(result.success).toBe(false);
			expect(result.failureCategory).toBe("invalid_argument");
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it("reports a missing expert instead of spawning anything", async () => {
		const directory = await mkdtemp(join(tmpdir(), "dquant-run-missing-"));
		try {
			const result = await runStrategyTest({
				expertPath: "Experts/Missing.ex5",
				cwd: directory,
				symbol: "EURUSD",
				signal: abortSignal(),
			});
			expect(result.success).toBe(false);
			expect(result.failureCategory).toBe("missing_path");
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it("requires the expert to live in the terminal's Experts folder", async () => {
		const directory = await mkdtemp(join(tmpdir(), "dquant-run-outside-"));
		try {
			const install = join(directory, "MetaTrader 5");
			await mkdir(join(install, "MQL5", "Experts"), { recursive: true });
			const terminal = join(install, "terminal64.exe");
			await writeFile(terminal, "");
			const expert = join(directory, "Loose.ex5");
			await writeFile(expert, "");
			const result = await runStrategyTest({
				expertPath: expert,
				cwd: join(install, "MQL5"),
				symbol: "EURUSD",
				signal: abortSignal(),
				platform: "win32",
				env: {
					DQUANT_TERMINAL_PATH: terminal,
					DQUANT_TERMINAL_DATA_DIR: install,
				},
			});
			expect(result.success).toBe(false);
			expect(result.failureCategory).toBe("invalid_argument");
			expect(result.message).toContain("Experts");
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});
