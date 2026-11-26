/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Session-local metadata used by DQuant Lab (MQL4/MQL5).
 *
 * The values live in the agent host's per-session configuration bag
 * (`SessionState.config.values`), which is persisted with the session and
 * restored with it. They are deliberately *not* global settings: every session
 * carries its own language profile and one session's choice never affects
 * another session.
 *
 * Keys are namespaced with {@link DQUANT_CONFIG_PREFIX} so they survive the
 * DQuant Lab runtime's config normalization (see
 * `resolveBackboardSessionConfig` in `cliTs/backboardRuntimeShared.ts`).
 */

/** Programming language a DQuant session is bound to. */
export type DquantLanguage = 'mql4' | 'mql5';

/** All languages a session can be bound to. */
export const DQUANT_LANGUAGES: readonly DquantLanguage[] = ['mql4', 'mql5'];

/** Prefix reserved for DQuant session metadata keys. */
export const DQUANT_CONFIG_PREFIX = 'dquant.';

/** Session config key holding the session's programming language. */
export const DQUANT_LANGUAGE_CONFIG_KEY = 'dquant.language';

/** Session config key holding the project name the user typed on the welcome screen. */
export const DQUANT_PROJECT_NAME_CONFIG_KEY = 'dquant.projectName';

/**
 * Session config key marking that the project name was already applied as the
 * session title. Prevents re-renaming a session the user renamed afterwards.
 */
export const DQUANT_PROJECT_TITLE_APPLIED_CONFIG_KEY = 'dquant.projectTitleApplied';

/**
 * MetaTrader terminal the session is bound to.
 *
 * A DQuant session is created from a detected terminal card, so every path the
 * agent needs (the MQL folder it edits, the compiler, the terminal and tester
 * binaries plus the Wine prefix used to run them) is stored on the session
 * itself. The agent runtime reads these keys to configure `compile_mql5` and
 * `test_mql_strategy` for the exact terminal the user picked, instead of
 * guessing a compiler somewhere else on the machine.
 */
export const DQUANT_TERMINAL_NAME_CONFIG_KEY = 'dquant.terminalName';
export const DQUANT_TERMINAL_KIND_CONFIG_KEY = 'dquant.terminalKind';
/** Folder the session works in (`.../MQL5` or `.../MQL4`). */
export const DQUANT_TERMINAL_ROOT_CONFIG_KEY = 'dquant.terminalRoot';
/** MetaTrader data folder (`.../AppData/Roaming/MetaQuotes/Terminal/<id>`). */
export const DQUANT_TERMINAL_DATA_CONFIG_KEY = 'dquant.terminalDataDir';
/** Install folder that contains `terminal64.exe` / `metaeditor64.exe`. */
export const DQUANT_TERMINAL_INSTALL_CONFIG_KEY = 'dquant.terminalInstallDir';
export const DQUANT_METAEDITOR_CONFIG_KEY = 'dquant.metaeditorPath';
export const DQUANT_TERMINAL_BINARY_CONFIG_KEY = 'dquant.terminalBinary';
export const DQUANT_TESTER_BINARY_CONFIG_KEY = 'dquant.testerBinary';
/** Wine prefix used on Linux and macOS (empty on Windows). */
export const DQUANT_WINE_PREFIX_CONFIG_KEY = 'dquant.winePrefix';
/** Optional Wine launcher override; auto-detected when absent. */
export const DQUANT_WINE_PATH_CONFIG_KEY = 'dquant.winePath';

/** Paths of the MetaTrader terminal a session is bound to. */
export interface IDquantTerminalProfile {
	readonly name?: string;
	readonly kind?: DquantLanguage;
	readonly root?: string;
	readonly dataDir?: string;
	readonly installDir?: string;
	readonly metaeditorPath?: string;
	readonly terminalPath?: string;
	readonly testerPath?: string;
	readonly winePrefix?: string;
	readonly winePath?: string;
}

function nonEmptyString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/**
 * Reads the terminal profile from a session config bag. Returns `undefined`
 * when the session never picked a terminal (legacy sessions, or sessions
 * created from the language picker without a detected installation).
 */
export function readDquantTerminalProfile(values: Record<string, unknown> | undefined): IDquantTerminalProfile | undefined {
	if (!values) {
		return undefined;
	}
	const profile: IDquantTerminalProfile = {
		name: nonEmptyString(values[DQUANT_TERMINAL_NAME_CONFIG_KEY]),
		kind: parseDquantLanguage(values[DQUANT_TERMINAL_KIND_CONFIG_KEY]),
		root: nonEmptyString(values[DQUANT_TERMINAL_ROOT_CONFIG_KEY]),
		dataDir: nonEmptyString(values[DQUANT_TERMINAL_DATA_CONFIG_KEY]),
		installDir: nonEmptyString(values[DQUANT_TERMINAL_INSTALL_CONFIG_KEY]),
		metaeditorPath: nonEmptyString(values[DQUANT_METAEDITOR_CONFIG_KEY]),
		terminalPath: nonEmptyString(values[DQUANT_TERMINAL_BINARY_CONFIG_KEY]),
		testerPath: nonEmptyString(values[DQUANT_TESTER_BINARY_CONFIG_KEY]),
		winePrefix: nonEmptyString(values[DQUANT_WINE_PREFIX_CONFIG_KEY]),
		winePath: nonEmptyString(values[DQUANT_WINE_PATH_CONFIG_KEY]),
	};
	return Object.values(profile).some(value => value !== undefined) ? profile : undefined;
}

/**
 * Parses a raw session config value into a {@link DquantLanguage}. Returns
 * `undefined` for legacy sessions (created before the language picker existed)
 * and for any malformed value, so those sessions keep working unchanged.
 */
export function parseDquantLanguage(value: unknown): DquantLanguage | undefined {
	return value === 'mql4' || value === 'mql5' ? value : undefined;
}

/** True when `key` belongs to the DQuant session metadata namespace. */
export function isDquantSessionConfigKey(key: string): boolean {
	return key.startsWith(DQUANT_CONFIG_PREFIX);
}

/** Human-readable label for a language (`MQL4` / `MQL5`). */
export function dquantLanguageLabel(language: DquantLanguage): string {
	return language === 'mql4' ? 'MQL4' : 'MQL5';
}
