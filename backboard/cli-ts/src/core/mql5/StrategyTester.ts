import { spawn } from "node:child_process";
import {
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
	sep,
} from "node:path";
import { errorMessage } from "../../utils/errors.ts";
import { killProcessTree } from "../../utils/processTree.ts";
import { AbortError } from "../tools/ToolAbort.ts";
import type { ToolFailureCategory } from "../tools/ToolFailure.ts";
import { discoverMetaEditor } from "./MetaEditorDiscovery.ts";
import {
	isWineArgumentSafe,
	removeTemporaryDriveMapping,
	resolveWindowsDirectoryPath,
	wineEnvironment,
} from "./WinePaths.ts";

/** How the terminal binary is launched on this machine. */
export interface MqlTerminalInstallation {
	/** Native path to `terminal64.exe` / `terminal.exe`. */
	terminalPath: string;
	/** Native path to `metatester64.exe` / `metatester.exe`, when present. */
	testerPath?: string;
	runner: "native" | "wine";
	wineBinary?: string;
	winePrefix?: string;
}

export interface DiscoverTerminalOptions {
	cwd: string;
	homeDir?: string;
	env?: NodeJS.ProcessEnv;
	platform?: NodeJS.Platform;
}

export interface DiscoverTerminalResult {
	installation?: MqlTerminalInstallation;
	problem?: string;
}

const TERMINAL_EXECUTABLES = ["terminal64.exe", "terminal.exe"];
const TESTER_EXECUTABLES = ["metatester64.exe", "metatester.exe"];
const DEFAULT_TIMEOUT_MS = 10 * 60_000;
const REPORT_POLL_MS = 500;
const MAX_CAPTURED_OUTPUT = 16_000;

function isFile(path: string): boolean {
	try {
		return statSync(path).isFile();
	} catch {
		return false;
	}
}

function isDirectory(path: string): boolean {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}

function childFile(
	directory: string,
	names: readonly string[],
): string | undefined {
	try {
		const wanted = new Set(names.map((name) => name.toLowerCase()));
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			if (entry.isFile() && wanted.has(entry.name.toLowerCase())) {
				return join(directory, entry.name);
			}
		}
	} catch {
		// Missing or unreadable directory: no executable.
	}
	return undefined;
}

/**
 * Resolves the terminal that belongs to this session.
 *
 * Precedence: the paths the IDE put in the environment for the selected
 * terminal, then the directory of the configured MetaEditor, then automatic
 * MetaEditor discovery. The function never launches anything.
 */
export function discoverStrategyTerminal(
	options: DiscoverTerminalOptions,
): DiscoverTerminalResult {
	const platform = options.platform ?? process.platform;
	const env = options.env ?? process.env;
	const homeDir = options.homeDir ?? homedir();
	const configuredTerminal = env.DQUANT_TERMINAL_PATH?.trim();
	const configuredTester = env.DQUANT_TESTER_PATH?.trim();
	const configuredPrefix = env.DQUANT_WINE_PREFIX?.trim();
	const configuredWine = env.DQUANT_WINE_PATH?.trim();

	let terminalPath =
		configuredTerminal && isFile(configuredTerminal)
			? configuredTerminal
			: undefined;
	let testerPath =
		configuredTester && isFile(configuredTester) ? configuredTester : undefined;

	if (!terminalPath) {
		const metaeditor = discoverMetaEditor({
			cwd: options.cwd,
			homeDir,
			env,
			platform,
		});
		if (metaeditor.installation) {
			const directory = dirname(metaeditor.installation.metaEditorPath);
			terminalPath = childFile(directory, TERMINAL_EXECUTABLES);
			testerPath ??= childFile(directory, TESTER_EXECUTABLES);
			if (terminalPath && platform !== "win32") {
				return {
					installation: {
						terminalPath,
						...(testerPath ? { testerPath } : {}),
						runner: "wine",
						wineBinary: metaeditor.installation.wineBinary,
						winePrefix: configuredPrefix ?? metaeditor.installation.winePrefix,
					},
				};
			}
			if (terminalPath) {
				return {
					installation: {
						terminalPath,
						...(testerPath ? { testerPath } : {}),
						runner: "native",
					},
				};
			}
		}
		if (!terminalPath) {
			return {
				problem:
					'MetaTrader terminal was not found. Open a session from a detected terminal card, or set "mql5": { "metaeditorPath": "...", "winePath": "..." } in .backboard/settings.json.',
			};
		}
	}

	if (platform === "win32") {
		return {
			installation: {
				terminalPath,
				...(testerPath ? { testerPath } : {}),
				runner: "native",
			},
		};
	}

	const metaeditor = discoverMetaEditor({
		cwd: options.cwd,
		homeDir,
		env,
		platform,
	});
	const wineBinary = configuredWine ?? metaeditor.installation?.wineBinary;
	if (!wineBinary) {
		return {
			problem: `Found ${terminalPath}, but no Wine launcher was found. Install Wine or set "mql5": { "winePath": "/path/to/wine" } in .backboard/settings.json.`,
		};
	}
	const winePrefix =
		configuredPrefix ??
		metaeditor.installation?.winePrefix ??
		join(homeDir, ".wine");
	return {
		installation: {
			terminalPath,
			...(testerPath ? { testerPath } : {}),
			runner: "wine",
			wineBinary,
			winePrefix,
		},
	};
}

/**
 * Infers the MetaTrader data folder from the session working directory. A
 * session started from a terminal card works inside `<data>/MQL5`, which is the
 * usual case; the environment variable covers manually picked folders.
 */
export function resolveTerminalDataDir(
	cwd: string,
	env: NodeJS.ProcessEnv,
): string | undefined {
	const configured = env.DQUANT_TERMINAL_DATA_DIR?.trim();
	if (configured && isDirectory(configured)) {
		return configured;
	}
	const resolved = resolve(cwd);
	if (/^(mql4|mql5)$/i.test(basename(resolved))) {
		return dirname(resolved);
	}
	for (const name of ["MQL5", "MQL4"]) {
		if (isDirectory(join(resolved, name))) {
			return resolved;
		}
	}
	return undefined;
}

/** Inputs collected from the tool call. */
export interface RunStrategyTestOptions {
	/** Compiled expert relative to the session cwd (`.ex5` or `.ex4`). */
	expertPath: string;
	cwd: string;
	symbol: string;
	period?: string;
	fromDate?: string;
	toDate?: string;
	/** MetaTrader tester model: 0 every tick, 1 1-minute OHLC, 2 open prices, 4 math. */
	model?: number;
	deposit?: number;
	leverage?: string;
	/** `0` starts a plain test; 1/2 run an optimization. */
	optimization?: number;
	timeoutMs?: number;
	signal: AbortSignal;
	env?: NodeJS.ProcessEnv;
	platform?: NodeJS.Platform;
	homeDir?: string;
}

export interface MqlStrategyTestResult {
	success: boolean;
	/** Display path of the tested expert (relative to cwd when possible). */
	expert: string;
	absoluteExpert: string;
	symbol: string;
	period: string;
	fromDate: string;
	toDate: string;
	reportPath?: string;
	testerLogPath?: string;
	/** Metrics read from the report, best effort (labels as in the report). */
	metrics: Record<string, string>;
	message: string;
	durationMs: number;
	exitCode?: number;
	timedOut?: boolean;
	failureCategory?: ToolFailureCategory;
	retryable?: boolean;
}

/**
 * Metric labels as MetaTrader prints them. MT5 localizes the report, so both
 * the English and the Russian wording of the same row are listed; the parser
 * matches the row label and takes the value cell next to it.
 */
const REPORT_LABELS: Record<string, readonly string[]> = {
	"Total Net Profit": [
		"Total Net Profit",
		"Чистая прибыль",
		"Общая чистая прибыль",
	],
	"Gross Profit": ["Gross Profit", "Общая прибыль"],
	"Gross Loss": ["Gross Loss", "Общий убыток"],
	"Profit Factor": ["Profit Factor", "Прибыльность", "Фактор прибыли"],
	"Expected Payoff": [
		"Expected Payoff",
		"Матожидание выигрыша",
		"Ожидаемая прибыль",
	],
	"Recovery Factor": ["Recovery Factor", "Фактор восстановления"],
	"Sharpe Ratio": ["Sharpe Ratio", "Коэффициент Шарпа"],
	"Total Trades": ["Total Trades", "Всего трейдов"],
	"Short Trades": ["Short Trades", "Короткие трейды"],
	"Long Trades": ["Long Trades", "Длинные трейды"],
	"Profit Trades": ["Profit Trades", "Прибыльные трейды"],
	"Loss Trades": ["Loss Trades", "Убыточные трейды"],
	"Maximal Drawdown": ["Maximal Drawdown", "Максимальная просадка"],
	"Balance Drawdown Maximal": [
		"Balance Drawdown Maximal",
		"Максимальная просадка по балансу",
	],
	"Equity Drawdown Maximal": [
		"Equity Drawdown Maximal",
		"Максимальная просадка по средствам",
	],
	"Relative Drawdown": [
		"Relative Drawdown",
		"Относительная просадка по балансу",
	],
	Bars: ["Bars", "Бары"],
	Ticks: ["Ticks", "Тики"],
	"Initial Deposit": ["Initial Deposit", "Начальный депозит"],
	Leverage: ["Leverage", "Плечо"],
};

/** MT5 writes UTF-16LE reports; older builds and XML exports use UTF-8. */
export function decodeStrategyReport(buffer: Buffer): string {
	if (buffer.length > 1 && buffer[0] === 0xff && buffer[1] === 0xfe) {
		return buffer.subarray(2).toString("utf16le");
	}
	return buffer.toString("utf8").replace(/^\uFEFF/, "");
}

function stripHtml(value: string): string {
	return value
		.replace(/<[^>]*>/g, " ")
		.replace(/&nbsp;/gi, " ")
		.replace(/&amp;/gi, "&")
		.replace(/&lt;/gi, "<")
		.replace(/&gt;/gi, ">")
		.replace(/&quot;/gi, '"')
		.replace(/\s+/g, " ")
		.trim();
}

/** `Прибыльные трейды (% от всех):` -> `прибыльные трейды`. */
function normalizeLabel(value: string): string {
	return value
		.replace(/:\s*$/, "")
		.replace(/\s*\([^)]*\)\s*$/, "")
		.trim()
		.toLowerCase();
}

function metricKeyFor(label: string): string | undefined {
	const normalized = normalizeLabel(label);
	if (!normalized) {
		return undefined;
	}
	for (const [key, labels] of Object.entries(REPORT_LABELS)) {
		if (labels.some((candidate) => normalizeLabel(candidate) === normalized)) {
			return key;
		}
	}
	return undefined;
}

/**
 * Pulls the summary metrics out of a MetaTrader report.
 *
 * The report is a localized HTML table where each row holds several
 * label/value pairs (`<td>Чистая прибыль:</td><td>0.00</td>`), so the parser
 * walks the rows and pairs every recognized label with the cell that follows
 * it. A flattened-text fallback keeps XML/plain exports usable, and anything
 * the parser cannot recognize stays in the report file for the agent to read.
 */
export function parseStrategyReport(text: string): Record<string, string> {
	const metrics: Record<string, string> = {};

	const rows = text.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? [];
	for (const row of rows) {
		const cells = [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(
			(match) => stripHtml(match[1] ?? ""),
		);
		for (let index = 0; index < cells.length - 1; index++) {
			const label = cells[index];
			if (!label) {
				continue;
			}
			const key = metricKeyFor(label);
			if (!key || metrics[key] !== undefined) {
				continue;
			}
			const value = cells[index + 1]?.trim();
			if (value) {
				metrics[key] = value;
			}
		}
	}

	if (Object.keys(metrics).length === 0) {
		// No table markup (XML export, plain text): match `Label: value` pairs.
		const flat = stripHtml(text);
		for (const [key, labels] of Object.entries(REPORT_LABELS)) {
			for (const label of labels) {
				const pattern = new RegExp(
					`${escapeRegExp(label)}\\s*:\\s*([^:]{1,48}?)(?=\\s{2,}|$)`,
					"i",
				);
				const match = pattern.exec(flat);
				if (match?.[1]?.trim()) {
					metrics[key] = match[1].trim();
					break;
				}
			}
		}
	}
	return metrics;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface StrategyTestConfigInput {
	/** `Experts\Name.ex5`, relative to the MQL folder. */
	expert: string;
	symbol: string;
	period: string;
	fromDate: string;
	toDate: string;
	model: number;
	deposit: number;
	leverage: string;
	optimization: number;
	/** Report path relative to the MetaTrader data folder. */
	report: string;
}

/**
 * Builds the `[Tester]` section MetaTrader reads from `/config:`. Trailing
 * `ShutdownTerminal=1` makes the terminal close itself after the test, so the
 * tool can wait for the report instead of leaving a GUI window behind.
 */
export function buildStrategyTestConfig(
	input: StrategyTestConfigInput,
): string {
	return [
		"[Tester]",
		`Expert=${input.expert}`,
		`Symbol=${input.symbol}`,
		`Period=${input.period}`,
		`Model=${input.model}`,
		`Optimization=${input.optimization}`,
		`FromDate=${input.fromDate}`,
		`ToDate=${input.toDate}`,
		"ForwardMode=0",
		`Deposit=${input.deposit}`,
		"Currency=USD",
		`Leverage=${input.leverage}`,
		"ExecutionMode=0",
		"Visual=0",
		`Report=${input.report}`,
		"ReplaceReport=1",
		"ShutdownTerminal=1",
		"UseLocal=1",
		"UseRemote=0",
		"UseCloud=0",
		"",
	].join("\r\n");
}

function formatDate(date: Date): string {
	const month = `${date.getMonth() + 1}`.padStart(2, "0");
	const day = `${date.getDate()}`.padStart(2, "0");
	return `${date.getFullYear()}.${month}.${day}`;
}

/** Default window: the last 12 months, which every broker usually has history for. */
function defaultRange(): { fromDate: string; toDate: string } {
	const to = new Date();
	const from = new Date(to);
	from.setFullYear(from.getFullYear() - 1);
	return { fromDate: formatDate(from), toDate: formatDate(to) };
}

function normalizeDate(value: string | undefined, fallback: string): string {
	if (!value) {
		return fallback;
	}
	const match = /^(\d{4})[-.](\d{1,2})[-.](\d{1,2})$/.exec(value.trim());
	if (!match) {
		return fallback;
	}
	const [, year, month, day] = match;
	if (!year || !month || !day) {
		return fallback;
	}
	return `${year}.${month.padStart(2, "0")}.${day.padStart(2, "0")}`;
}

/**
 * Last meaningful lines of the tester log. MetaTrader explains why a test did
 * not start there (missing expert, no history, bad config), so a failure the
 * agent can act on beats a bare exit code.
 */
function testerLogHint(logPath: string | undefined): string | undefined {
	if (!logPath) {
		return undefined;
	}
	try {
		const buffer = readFileSync(logPath);
		const text =
			buffer.length > 1 && buffer[0] === 0xff && buffer[1] === 0xfe
				? buffer.subarray(2).toString("utf16le")
				: buffer.toString("utf8");
		const lines = text
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean)
			.slice(-4)
			// Drop the `XX 12 18:57:38.345` prefix MetaTrader puts in front.
			.map((line) =>
				line.replace(/^\S+\s+\d+\s+\d{1,2}:\d{2}:\d{2}\.\d+\s+/, ""),
			);
		const hint = lines.join(" | ").slice(0, 500);
		return hint || undefined;
	} catch {
		return undefined;
	}
}

/** Newest tester log written by this run, used for diagnostics. */
function newestTesterLog(directories: readonly string[]): string | undefined {
	let newest: { path: string; mtimeMs: number } | undefined;
	for (const directory of directories) {
		try {
			for (const entry of readdirSync(directory, { withFileTypes: true })) {
				if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".log")) {
					continue;
				}
				const path = join(directory, entry.name);
				const mtimeMs = statSync(path).mtimeMs;
				if (!newest || mtimeMs > newest.mtimeMs) {
					newest = { path, mtimeMs };
				}
			}
		} catch {
			// No tester logs in this location.
		}
	}
	return newest?.path;
}

/** Tries a few standard report locations if MetaTrader wrote it elsewhere. */
function findReport(
	dataDir: string,
	reportName: string,
	extraRoots: readonly string[] = [],
): string | undefined {
	// `Report=...` is a Windows path in the config; normalize it so the same
	// lookup works on Linux and macOS.
	const normalized = reportName.replace(/\\/g, "/");
	const base = normalized.split("/").pop() ?? normalized;
	const candidates = [
		join(dataDir, ...normalized.split("/")),
		join(dataDir, "MQL5", "Files", "dquant-tester", base),
		join(dataDir, "MQL4", "Files", "dquant-tester", base),
		join(dataDir, base),
	];
	// Non-portable terminals may resolve `Report` against the install folder
	// instead of the data folder.
	for (const root of extraRoots) {
		candidates.push(
			join(root, ...normalized.split("/")),
			join(root, "MQL5", "Files", "dquant-tester", base),
			join(root, "MQL4", "Files", "dquant-tester", base),
			join(root, base),
		);
	}
	for (const candidate of candidates) {
		if (isFile(candidate)) {
			return candidate;
		}
	}
	return undefined;
}

/**
 * Runs one backtest with the MetaTrader strategy tester.
 *
 * It writes a temporary `[Tester]` config, launches the terminal headless with
 * `/config:<file>`, waits for the report the terminal writes and returns the
 * metrics it could read. Nothing is installed or downloaded: the tool uses the
 * terminal the user already has. On Linux and macOS the launch goes through
 * Wine, exactly like `compile_mql5`.
 */
export async function runStrategyTest(
	options: RunStrategyTestOptions,
): Promise<MqlStrategyTestResult> {
	const startedAt = Date.now();
	const platform = options.platform ?? process.platform;
	const env = options.env ?? process.env;
	const homeDir = options.homeDir ?? homedir();
	const cwd = resolve(options.cwd);
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	const range = defaultRange();
	const period = (options.period ?? "H1").trim().toUpperCase();
	const fromDate = normalizeDate(options.fromDate, range.fromDate);
	const toDate = normalizeDate(options.toDate, range.toDate);
	const symbol = options.symbol.trim();
	const model = options.model ?? 1;
	const deposit = options.deposit ?? 10_000;
	const leverage = options.leverage ?? "1:100";
	const optimization = options.optimization ?? 0;
	const absoluteExpert = resolve(cwd, options.expertPath);
	const expertDisplay = displayPath(absoluteExpert, cwd);

	const base = {
		success: false,
		expert: expertDisplay,
		absoluteExpert,
		symbol,
		period,
		fromDate,
		toDate,
		metrics: {} as Record<string, string>,
		durationMs: 0,
	};
	const fail = (
		message: string,
		extra: Partial<MqlStrategyTestResult> = {},
	): MqlStrategyTestResult => ({
		...base,
		message,
		durationMs: Date.now() - startedAt,
		...extra,
	});

	if (options.signal.aborted) {
		throw new AbortError();
	}
	if (!options.expertPath.trim()) {
		return fail("expert_path is required.", {
			failureCategory: "invalid_argument",
		});
	}
	if (!symbol) {
		return fail("symbol is required (e.g. EURUSD).", {
			failureCategory: "invalid_argument",
		});
	}

	// Accept the compiled artifact; a source path is resolved to its sibling.
	let expertAbs = absoluteExpert;
	if (!isFile(expertAbs) && /\.(mq4|mq5)$/i.test(expertAbs)) {
		const compiled = expertAbs.replace(/\.(mq4|mq5)$/i, (match) =>
			match.toLowerCase() === ".mq4" ? ".ex4" : ".ex5",
		);
		if (isFile(compiled)) {
			expertAbs = compiled;
		}
	}
	if (!isFile(expertAbs)) {
		return fail(
			`Expert not found: ${expertDisplay}. Compile the Expert Advisor first.`,
			{ failureCategory: "missing_path" },
		);
	}
	if (!/\.(ex4|ex5)$/i.test(expertAbs)) {
		return fail(
			`Expected a compiled .ex4/.ex5 expert, received ${basename(expertAbs)}.`,
			{ failureCategory: "invalid_argument" },
		);
	}

	const terminal = discoverStrategyTerminal({ cwd, homeDir, env, platform });
	if (!terminal.installation) {
		return fail(terminal.problem ?? "MetaTrader terminal was not found.", {
			failureCategory: "unavailable",
		});
	}
	const installation = terminal.installation;

	const dataDir = resolveTerminalDataDir(cwd, env);
	if (!dataDir) {
		return fail(
			"Could not locate the MetaTrader data folder for this session. Start the session from a terminal card or set DQUANT_TERMINAL_DATA_DIR.",
			{ failureCategory: "missing_path" },
		);
	}
	const mqlRoot = isDirectory(join(dataDir, "MQL5"))
		? join(dataDir, "MQL5")
		: isDirectory(join(dataDir, "MQL4"))
			? join(dataDir, "MQL4")
			: undefined;
	if (!mqlRoot) {
		return fail(`No MQL4/MQL5 folder inside ${dataDir}.`, {
			failureCategory: "missing_path",
		});
	}

	// MetaTrader resolves `Expert=` relative to `<MQL folder>\Experts`, so the
	// tester can only load experts from that folder (or its subfolders).
	const expertsRoot = join(mqlRoot, "Experts");
	const relativeExpert = relative(expertsRoot, expertAbs);
	let expertSpec: string;
	if (
		relativeExpert &&
		!relativeExpert.startsWith("..") &&
		!isAbsolute(relativeExpert)
	) {
		expertSpec = relativeExpert.split(sep).join("\\");
	} else {
		return fail(
			`${basename(expertAbs)} is outside the terminal's Experts folder. The strategy tester only loads experts from ${expertsRoot}.`,
			{ failureCategory: "invalid_argument" },
		);
	}

	return runWithConfig({
		startedAt,
		base,
		installation,
		dataDir,
		mqlRoot,
		expertSpec,
		expertAbs,
		symbol,
		period,
		fromDate,
		toDate,
		model,
		deposit,
		leverage,
		optimization,
		timeoutMs,
		cwd,
		env,
		homeDir,
		platform,
		signal: options.signal,
	});
}

interface RunWithConfigContext {
	startedAt: number;
	base: Pick<
		MqlStrategyTestResult,
		| "success"
		| "expert"
		| "absoluteExpert"
		| "symbol"
		| "period"
		| "fromDate"
		| "toDate"
		| "metrics"
		| "durationMs"
	>;
	installation: MqlTerminalInstallation;
	dataDir: string;
	mqlRoot: string;
	expertSpec: string;
	expertAbs: string;
	symbol: string;
	period: string;
	fromDate: string;
	toDate: string;
	model: number;
	deposit: number;
	leverage: string;
	optimization: number;
	timeoutMs: number;
	cwd: string;
	env: NodeJS.ProcessEnv;
	homeDir: string;
	platform: NodeJS.Platform;
	signal: AbortSignal;
}

async function runWithConfig(
	context: RunWithConfigContext,
): Promise<MqlStrategyTestResult> {
	const { installation, dataDir, mqlRoot, platform, signal, env, homeDir } =
		context;
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	const testerDir = join(mqlRoot, "Files", "dquant-tester");
	try {
		mkdirSync(testerDir, { recursive: true });
	} catch (error) {
		return failed(
			context,
			`Could not create ${testerDir}: ${errorMessage(error)}`,
			{ failureCategory: "execution" },
		);
	}

	const reportName = `dquant-${stamp}.htm`;
	const iniPath = join(testerDir, `dquant-${stamp}.ini`);
	const reportSpec = `${basename(mqlRoot)}\\Files\\dquant-tester\\${reportName}`;

	let configWindowsPath: string;
	let temporaryDriveLink: string | undefined;
	if (platform === "win32") {
		configWindowsPath = iniPath;
	} else {
		const prefix = installation.winePrefix;
		const wineBinary = installation.wineBinary;
		if (!prefix || !wineBinary) {
			return failed(context, "Wine prefix is unavailable for this terminal.", {
				failureCategory: "unavailable",
			});
		}
		// The tester folder contains spaces in a normal Windows install
		// (`...\Program Files\...`), which Wine's ANSI command line cannot carry.
		// A temporary drive letter makes it `X:\...`.
		const resolved = await resolveWindowsDirectoryPath({
			directory: testerDir,
			prefix,
			wineBinary,
			env,
			signal,
		});
		if (signal.aborted) {
			removeTemporaryDriveMapping(resolved?.temporaryDrive?.linkPath);
			throw new AbortError();
		}
		if (!resolved) {
			return failed(
				context,
				`The tester config path ${iniPath} cannot be passed to MetaTrader through Wine.`,
				{ failureCategory: "invalid_argument" },
			);
		}
		temporaryDriveLink = resolved.temporaryDrive?.linkPath;
		configWindowsPath = `${resolved.windowsPath}\\${basename(iniPath)}`;
		if (!isWineArgumentSafe(configWindowsPath)) {
			removeTemporaryDriveMapping(temporaryDriveLink);
			return failed(
				context,
				`The tester config path ${configWindowsPath} cannot be passed to MetaTrader through Wine.`,
				{ failureCategory: "invalid_argument" },
			);
		}
	}

	try {
		const ini = buildStrategyTestConfig({
			expert: context.expertSpec,
			symbol: context.symbol,
			period: context.period,
			fromDate: context.fromDate,
			toDate: context.toDate,
			model: context.model,
			deposit: context.deposit,
			leverage: context.leverage,
			optimization: context.optimization,
			report: reportSpec,
		});
		// MetaTrader reads the config as an ANSI file: a non-Latin-1 path would
		// silently corrupt the expert or report path.
		if (/[\u0100-\uFFFF]/.test(ini)) {
			return failed(
				context,
				"The tester config contains characters outside Latin-1 (for example a Cyrillic folder name). Move the terminal to an ASCII path to run backtests.",
				{ failureCategory: "invalid_argument" },
			);
		}
		writeFileSync(iniPath, ini, "latin1");
	} catch (error) {
		removeTemporaryDriveMapping(temporaryDriveLink);
		return failed(
			context,
			`Could not write the tester config: ${errorMessage(error)}`,
			{ failureCategory: "execution" },
		);
	}

	const command =
		installation.runner === "wine"
			? (installation.wineBinary as string)
			: installation.terminalPath;
	const args =
		installation.runner === "wine"
			? [installation.terminalPath, `/config:${configWindowsPath}`]
			: [`/config:${configWindowsPath}`];
	const childEnv =
		installation.runner === "wine"
			? wineEnvironment(env, installation.winePrefix ?? join(homeDir, ".wine"))
			: env;

	let output: TerminalRun;
	try {
		output = await runTerminal({
			command,
			args,
			cwd: dataDir,
			env: childEnv,
			detached: platform !== "win32",
			reportName,
			dataDir,
			extraRoots: [dirname(installation.terminalPath)],
			timeoutMs: context.timeoutMs,
			signal,
		});
	} finally {
		// The terminal read the config at startup; the drive mapping is no
		// longer needed whether the run succeeded, failed or was aborted.
		removeTemporaryDriveMapping(temporaryDriveLink);
	}

	// The config is only needed while the terminal starts.
	rmSync(iniPath, { force: true });

	const logPath = newestTesterLog([
		join(dataDir, "Tester", "logs"),
		join(dirname(installation.terminalPath), "Tester", "logs"),
	]);
	const shared = {
		...(logPath ? { testerLogPath: logPath } : {}),
		...(output.exitCode !== null ? { exitCode: output.exitCode } : {}),
		...(output.timedOut ? { timedOut: true } : {}),
	};

	const reportPath =
		output.reportFound ??
		findReport(dataDir, reportSpec, [dirname(installation.terminalPath)]);
	if (!reportPath) {
		const excerpt = output.stderr.trim() || output.stdout.trim();
		const hint = testerLogHint(logPath);
		return failed(
			context,
			`MetaTrader finished (exit code ${output.exitCode ?? "null"}) without writing a test report. ` +
				(hint ? `The tester log says: ${hint}. ` : "") +
				"MetaTrader may already be running with this data folder, or the tester rejected the config. Close the terminal and retry." +
				(excerpt ? ` Output: ${excerpt.slice(-800)}` : ""),
			{
				...shared,
				failureCategory: output.timedOut ? "timeout" : "execution",
				retryable: output.timedOut,
			},
		);
	}

	let metrics: Record<string, string> = {};
	try {
		metrics = parseStrategyReport(
			decodeStrategyReport(readFileSync(reportPath)),
		);
	} catch (error) {
		return failed(
			context,
			`The report ${reportPath} could not be read: ${errorMessage(error)}`,
			{
				...shared,
				reportPath,
				failureCategory: "protocol",
			},
		);
	}

	return {
		success: true,
		expert: context.base.expert,
		absoluteExpert: context.expertAbs,
		symbol: context.symbol,
		period: context.period,
		fromDate: context.fromDate,
		toDate: context.toDate,
		reportPath,
		metrics,
		message:
			Object.keys(metrics).length > 0
				? "Strategy test finished; metrics were read from the report."
				: "Strategy test finished and the report was written, but its metrics could not be recognized. Read the report file.",
		...shared,
		durationMs: Date.now() - context.startedAt,
	};
}

function failed(
	context: RunWithConfigContext,
	message: string,
	extra: Partial<MqlStrategyTestResult> = {},
): MqlStrategyTestResult {
	return {
		...context.base,
		message,
		durationMs: Date.now() - context.startedAt,
		...extra,
	};
}

interface TerminalRun {
	exitCode: number | null;
	timedOut: boolean;
	stdout: string;
	stderr: string;
	reportFound?: string;
}

/** Launches the terminal and waits for the report file or the process exit. */
function runTerminal(options: {
	command: string;
	args: string[];
	cwd: string;
	env: NodeJS.ProcessEnv;
	detached: boolean;
	reportName: string;
	dataDir: string;
	extraRoots: readonly string[];
	timeoutMs: number;
	signal: AbortSignal;
}): Promise<TerminalRun> {
	return new Promise<TerminalRun>((resolvePromise, reject) => {
		if (options.signal.aborted) {
			reject(new AbortError());
			return;
		}

		let stdout = "";
		let stderr = "";
		let exitCode: number | null = null;
		let exited = false;
		let timedOut = false;
		let settled = false;
		let child: ReturnType<typeof spawn> | undefined;
		let pollTimer: NodeJS.Timeout | undefined;
		let lateTimer: NodeJS.Timeout | undefined;

		const killChild = (): void => {
			if (child && !exited) {
				try {
					killProcessTree(child, "SIGTERM");
				} catch {
					// Already gone.
				}
			}
		};

		const finish = (reportFound: string | undefined): void => {
			if (settled) {
				return;
			}
			settled = true;
			if (pollTimer) {
				clearTimeout(pollTimer);
			}
			if (lateTimer) {
				clearTimeout(lateTimer);
			}
			options.signal.removeEventListener("abort", onAbort);
			killChild();
			resolvePromise({ exitCode, timedOut, stdout, stderr, reportFound });
		};

		const deadline = Date.now() + options.timeoutMs;
		const poll = (): void => {
			if (settled) {
				return;
			}
			if (Date.now() >= deadline) {
				timedOut = true;
				finish(undefined);
				return;
			}
			const report = findReport(
				options.dataDir,
				options.reportName,
				options.extraRoots,
			);
			if (report && statSafeSize(report) > 0) {
				finish(report);
				return;
			}
			if (exited) {
				// Give the terminal a moment to flush a report written right
				// before it exited, then report the failure.
				lateTimer = setTimeout(() => {
					const late = findReport(
						options.dataDir,
						options.reportName,
						options.extraRoots,
					);
					finish(late && statSafeSize(late) > 0 ? late : undefined);
				}, 1_500);
				return;
			}
			pollTimer = setTimeout(poll, REPORT_POLL_MS);
		};

		const onAbort = (): void => {
			settled = true;
			if (pollTimer) {
				clearTimeout(pollTimer);
			}
			if (lateTimer) {
				clearTimeout(lateTimer);
			}
			killChild();
			reject(new AbortError());
		};
		options.signal.addEventListener("abort", onAbort, { once: true });

		try {
			child = spawn(options.command, options.args, {
				cwd: options.cwd,
				env: options.env,
				stdio: ["ignore", "pipe", "pipe"],
				detached: options.detached,
				windowsHide: true,
			});
		} catch (error) {
			settled = true;
			options.signal.removeEventListener("abort", onAbort);
			resolvePromise({
				exitCode: null,
				timedOut: false,
				stdout: "",
				stderr: errorMessage(error),
			});
			return;
		}

		child.stdout?.on("data", (chunk: Buffer) => {
			if (stdout.length < MAX_CAPTURED_OUTPUT) {
				stdout += chunk.toString("utf8");
			}
		});
		child.stderr?.on("data", (chunk: Buffer) => {
			if (stderr.length < MAX_CAPTURED_OUTPUT) {
				stderr += chunk.toString("utf8");
			}
		});
		child.on("error", (error) => {
			if (stderr.length < MAX_CAPTURED_OUTPUT) {
				stderr += errorMessage(error);
			}
			exited = true;
		});
		child.on("exit", (code) => {
			exitCode = code;
			exited = true;
		});

		// The report only appears after the tester ran, so poll instead of
		// trusting the exit code.
		pollTimer = setTimeout(poll, 2_500);
	});
}

function displayPath(path: string, cwd: string): string {
	const relativePath = relative(cwd, path);
	return relativePath && !relativePath.startsWith("..") ? relativePath : path;
}

function statSafeSize(path: string): number {
	try {
		return statSync(path).size;
	} catch {
		return 0;
	}
}
