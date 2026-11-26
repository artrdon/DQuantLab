/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IDquantTerminalProfile, DquantLanguage, dquantLanguageLabel } from '../../../platform/agentHost/common/dquant/dquantSessionMetadata.js';

/**
 * A MetaTrader terminal found on this machine.
 *
 * `root` is the folder the session works in — the `MQL5` (or `MQL4`) folder
 * that holds `Experts`, `Indicators`, `Scripts`, `Include`. Creating the
 * session with this folder as its workspace means the agent writes the source
 * files straight into the terminal, so nothing has to be copied afterwards.
 */
export interface IDquantTerminal {
	/** Stable identity of the terminal (its MQL root path). */
	readonly id: string;
	readonly name: string;
	/** MetaTrader generation: `mql5` for MT5, `mql4` for MT4. */
	readonly kind: DquantLanguage;
	/** `.../MQL5` or `.../MQL4` folder. */
	readonly root: string;
	/** MetaTrader data folder the MQL folder belongs to. */
	readonly dataDir: string;
	readonly installDir?: string;
	readonly metaeditorPath?: string;
	readonly terminalPath?: string;
	readonly testerPath?: string;
	/** Wine prefix on Linux/macOS; absent on Windows. */
	readonly winePrefix?: string;
	readonly winePath?: string;
	/** Number of files in the terminal's Experts/Indicators/Scripts folders. */
	readonly counts: IDquantTerminalCounts;
}

export interface IDquantTerminalCounts {
	readonly experts: number;
	readonly indicators: number;
	readonly scripts: number;
}

/** Short badge text (`MT5`, `MT4`). */
export function dquantTerminalGeneration(terminal: IDquantTerminal): string {
	return terminal.kind === 'mql4' ? 'MT4' : 'MT5';
}

/**
 * One-line description of a terminal: `MT5 · 12 советников · 4 индикатора`.
 * Kept in the shared layer so the welcome card and any other surface describe
 * the same terminal identically.
 */
export function dquantTerminalSummary(terminal: IDquantTerminal): string {
	const parts = [dquantLanguageLabel(terminal.kind).replace('MQL', 'MT')];
	if (terminal.counts.experts > 0) {
		parts.push(`${terminal.counts.experts} ${plural(terminal.counts.experts, 'советник', 'советника', 'советников')}`);
	}
	if (terminal.counts.indicators > 0) {
		parts.push(`${terminal.counts.indicators} ${plural(terminal.counts.indicators, 'индикатор', 'индикатора', 'индикаторов')}`);
	}
	if (terminal.counts.scripts > 0) {
		parts.push(`${terminal.counts.scripts} ${plural(terminal.counts.scripts, 'скрипт', 'скрипта', 'скриптов')}`);
	}
	return parts.join(' · ');
}

function plural(value: number, one: string, few: string, many: string): string {
	const mod10 = value % 10;
	const mod100 = value % 100;
	if (mod10 === 1 && mod100 !== 11) {
		return one;
	}
	if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
		return few;
	}
	return many;
}

/** Session metadata representing this terminal. */
export function toDquantTerminalProfile(terminal: IDquantTerminal): Required<Pick<IDquantTerminalProfile, 'name' | 'kind' | 'root' | 'dataDir'>> & IDquantTerminalProfile {
	return {
		name: terminal.name,
		kind: terminal.kind,
		root: terminal.root,
		dataDir: terminal.dataDir,
		installDir: terminal.installDir,
		metaeditorPath: terminal.metaeditorPath,
		terminalPath: terminal.terminalPath,
		testerPath: terminal.testerPath,
		winePrefix: terminal.winePrefix,
		winePath: terminal.winePath,
	};
}
