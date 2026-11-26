/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Emitter, Event } from '../../../../base/common/event.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { isLinux, isMacintosh, isWeb, isWindows } from '../../../../base/common/platform.js';
import { basename, joinPath } from '../../../../base/common/resources.js';
import { URI } from '../../../../base/common/uri.js';
import { IFileService } from '../../../../platform/files/common/files.js';
import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { createDecorator } from '../../../../platform/instantiation/common/instantiation.js';
import { ILogService } from '../../../../platform/log/common/log.js';
import { IPathService } from '../../../../workbench/services/path/common/pathService.js';
import { IDquantTerminal } from '../../../common/dquant/dquantTerminals.js';

export const IDquantTerminalDiscoveryService = createDecorator<IDquantTerminalDiscoveryService>('dquantTerminalDiscoveryService');

/**
 * Finds the MetaTrader 4/5 terminals installed for the current user and
 * resolves, for each of them, the folder a DQuant session should work in
 * (`.../MQL5` or `.../MQL4`) plus the compiler, terminal and strategy-tester
 * binaries that belong to it.
 *
 * The scan is a few directory listings — it never spawns a process and never
 * reads terminal data files — and its result is cached, so opening the welcome
 * screen repeatedly does not re-walk the disk.
 */
export interface IDquantTerminalDiscoveryService {
	readonly _serviceBrand: undefined;

	/** Fires after a successful scan produced a different terminal list. */
	readonly onDidChange: Event<readonly IDquantTerminal[]>;

	/** Terminals on this machine. `force` bypasses the cache. */
	discover(force?: boolean): Promise<readonly IDquantTerminal[]>;
}

const CACHE_TTL_MS = 60_000;
const MAX_DIRECTORIES = 400;
const TERMINAL_EXECUTABLES = ['terminal64.exe', 'terminal.exe'];
const METAEDITOR_EXECUTABLES = ['metaeditor64.exe', 'metaeditor.exe'];
const TESTER_EXECUTABLES = ['metatester64.exe', 'metatester.exe'];

interface ITerminalCandidate {
	readonly resource: URI;
	/** Wine prefix the directory lives in (Linux/macOS only). */
	readonly prefix?: URI;
}


export class DquantTerminalDiscoveryService extends Disposable implements IDquantTerminalDiscoveryService {

	declare readonly _serviceBrand: undefined;

	/**
	 * Host platform. A getter so tests can drive the Windows/macOS branches on
	 * any machine without spawning anything.
	 */
	protected get platform(): NodeJS.Platform {
		return isWindows ? 'win32' : isMacintosh ? 'darwin' : 'linux';
	}

	private readonly _onDidChange = this._register(new Emitter<readonly IDquantTerminal[]>());
	readonly onDidChange: Event<readonly IDquantTerminal[]> = this._onDidChange.event;

	private _cache: { readonly at: number; readonly terminals: readonly IDquantTerminal[] } | undefined;
	private _inflight: Promise<readonly IDquantTerminal[]> | undefined;
	private _lastSignature: string | undefined;

	constructor(
		@IFileService private readonly _fileService: IFileService,
		@IPathService private readonly _pathService: IPathService,
		@ILogService private readonly _logService: ILogService,
	) {
		super();
	}

	discover(force = false): Promise<readonly IDquantTerminal[]> {
		if (isWeb) {
			// A browser cannot see the user's Wine prefixes or AppData, so there
			// is nothing to discover. The welcome screen falls back to the
			// language picker.
			return Promise.resolve([]);
		}
		if (!force && this._cache && Date.now() - this._cache.at < CACHE_TTL_MS) {
			return Promise.resolve(this._cache.terminals);
		}
		if (this._inflight) {
			return this._inflight;
		}
		this._inflight = this._scan().then(terminals => {
			this._cache = { at: Date.now(), terminals };
			const signature = terminals.map(terminal => terminal.id).join('\n');
			if (signature !== this._lastSignature) {
				this._lastSignature = signature;
				this._onDidChange.fire(terminals);
			}
			return terminals;
		}).catch(error => {
			this._logService.warn('[DQuant] Terminal discovery failed', error);
			return this._cache?.terminals ?? [];
		}).finally(() => {
			this._inflight = undefined;
		});
		return this._inflight;
	}

	// -- Scan ----------------------------------------------------------------

	private async _scan(): Promise<readonly IDquantTerminal[]> {
		const home = this._pathService.userHome({ preferLocal: true });
		const installs: ITerminalCandidate[] = [];
		const dataDirs: ITerminalCandidate[] = [];
		let visited = 0;
		const budget = () => ++visited <= MAX_DIRECTORIES;

		if (this.platform === 'win32') {
			for (const root of this._windowsProgramRoots(home)) {
				await this._collectInstalls(root, undefined, installs, budget);
			}
			await this._collectMetaQuotesData(joinPath(home, 'AppData', 'Roaming', 'MetaQuotes', 'Terminal'), undefined, dataDirs, budget);
		} else {
			for (const prefix of await this._winePrefixes(home)) {
				for (const rootName of ['Program Files', 'Program Files (x86)']) {
					await this._collectInstalls(joinPath(prefix, 'drive_c', rootName), prefix, installs, budget);
				}
				await this._collectWineUserData(prefix, dataDirs, budget);
			}
		}

		const terminals = new Map<string, IDquantTerminal>();
		for (const data of dataDirs) {
			const origin = await this._readOrigin(data.resource);
			const install = this._matchInstall(origin, installs, data.prefix);
			const terminal = await this._describe(data.resource, install ?? data.resource, data.prefix, origin);
			if (terminal) {
				terminals.set(terminal.id.toLowerCase(), terminal);
			}
		}
		// Portable installs keep MQL4/MQL5 inside the install folder and may not
		// have an AppData entry at all.
		for (const install of installs) {
			const terminal = await this._describe(install.resource, install.resource, install.prefix, undefined);
			if (terminal && !terminals.has(terminal.id.toLowerCase())) {
				terminals.set(terminal.id.toLowerCase(), terminal);
			}
		}

		return disambiguateNames([...terminals.values()]).sort((a, b) => a.name.localeCompare(b.name));
	}

	private _windowsProgramRoots(home: URI): URI[] {
		const roots: URI[] = [];
		const add = (root: URI): void => {
			if (!roots.some(existing => existing.toString().toLowerCase() === root.toString().toLowerCase())) {
				roots.push(root);
			}
		};
		// The user profile lives on the system drive; MetaTrader is usually
		// installed there, but a second drive is common enough to include.
		const driveMatch = /^\/([a-zA-Z]):/.exec(home.path);
		const drive = driveMatch?.[1]?.toUpperCase() ?? 'C';
		for (const letter of new Set([drive, 'C'])) {
			add(URI.file(`${letter}:\\Program Files`));
			add(URI.file(`${letter}:\\Program Files (x86)`));
		}
		add(joinPath(home, 'AppData', 'Local', 'Programs'));
		return roots;
	}

	private async _winePrefixes(home: URI): Promise<URI[]> {
		const prefixes = new Set<string>();
		const add = (uri: URI): void => { prefixes.add(uri.toString()); };

		for (const child of await this._directories(home)) {
			const name = basename(child).toLowerCase();
			if (name === '.wine' || name.startsWith('.wine-') || name.startsWith('.mt4') || name.startsWith('.mt5') || name === '.wine_mt5') {
				add(child);
			}
		}
		for (const child of await this._directories(joinPath(home, '.local', 'share', 'wineprefixes'))) {
			add(child);
		}
		for (const child of await this._directories(joinPath(home, 'Games'))) {
			add(child);
		}
		if (this.platform === 'darwin') {
			// MetaTrader for macOS keeps its Wine prefix under Application Support.
			for (const name of ['net.metaquotes.wine.metatrader5', 'net.metaquotes.wine.metatrader4']) {
				add(joinPath(home, 'Library', 'Application Support', name));
			}
			for (const base of [
				joinPath(home, 'Library', 'Application Support', 'CrossOver', 'Bottles'),
				joinPath(home, '.cxoffice'),
			]) {
				for (const child of await this._directories(base)) {
					add(child);
				}
			}
			// MetaTrader for macOS ships its own Wine prefix inside the app bundle.
			for (const applications of [URI.file('/Applications'), joinPath(home, 'Applications')]) {
				for (const app of await this._directories(applications)) {
					const name = basename(app).toLowerCase();
					if (!name.endsWith('.app') || (!name.includes('metatrader') && !name.includes('mt4') && !name.includes('mt5'))) {
						continue;
					}
					const prefix = joinPath(app, 'Contents', 'SharedSupport', 'prefix');
					if (await this._isDirectory(joinPath(prefix, 'drive_c'))) {
						add(prefix);
					}
				}
			}
		}

		const result: URI[] = [];
		for (const value of prefixes) {
			const uri = URI.parse(value);
			if (await this._isDirectory(joinPath(uri, 'drive_c'))) {
				result.push(uri);
			}
		}
		return result;
	}

	/** Install folders under a Program Files root (and one level below it). */
	private async _collectInstalls(root: URI, prefix: URI | undefined, into: ITerminalCandidate[], budget: () => boolean): Promise<void> {
		for (const directory of await this._directories(root)) {
			if (!budget()) {
				return;
			}
			if (await this._hasExecutable(directory, TERMINAL_EXECUTABLES) || await this._hasExecutable(directory, METAEDITOR_EXECUTABLES)) {
				into.push({ resource: directory, prefix });
				continue;
			}
			// Some brokers nest the terminal one level deeper.
			for (const nested of await this._directories(directory)) {
				if (!budget()) {
					return;
				}
				if (await this._hasExecutable(nested, TERMINAL_EXECUTABLES) || await this._hasExecutable(nested, METAEDITOR_EXECUTABLES)) {
					into.push({ resource: nested, prefix });
				}
			}
		}
	}

	/** `<prefix>/drive_c/users/<user>/AppData/Roaming/MetaQuotes/Terminal/<id>`. */
	private async _collectWineUserData(prefix: URI, into: ITerminalCandidate[], budget: () => boolean): Promise<void> {
		for (const user of await this._directories(joinPath(prefix, 'drive_c', 'users'))) {
			if (!budget()) {
				return;
			}
			await this._collectMetaQuotesData(joinPath(user, 'AppData', 'Roaming', 'MetaQuotes', 'Terminal'), prefix, into, budget);
		}
	}

	private async _collectMetaQuotesData(root: URI, prefix: URI | undefined, into: ITerminalCandidate[], budget: () => boolean): Promise<void> {
		for (const directory of await this._directories(root)) {
			if (!budget()) {
				return;
			}
			// `Common` and `Community` are not terminal instances.
			const name = basename(directory).toLowerCase();
			if (name === 'common' || name === 'community') {
				continue;
			}
			into.push({ resource: directory, prefix });
		}
	}


	// -- Describe ------------------------------------------------------------

	private async _describe(dataDir: URI, installDir: URI, prefix: URI | undefined, origin: string | undefined): Promise<IDquantTerminal | undefined> {
		let root = joinPath(dataDir, 'MQL5');
		let kind: 'mql4' | 'mql5' = 'mql5';
		if (!await this._isDirectory(root)) {
			root = joinPath(dataDir, 'MQL4');
			kind = 'mql4';
			if (!await this._isDirectory(root)) {
				if (!installDir || installDir.toString() === dataDir.toString()) {
					return undefined;
				}
				// Portable mode: MQL5/MQL4 live next to terminal64.exe.
				root = joinPath(installDir, 'MQL5');
				kind = 'mql5';
				if (!await this._isDirectory(root)) {
					root = joinPath(installDir, 'MQL4');
					kind = 'mql4';
					if (!await this._isDirectory(root)) {
						return undefined;
					}
				}
			}
		}

		const metaeditorPath = await this._findFile(installDir, METAEDITOR_EXECUTABLES);
		const terminalPath = await this._findFile(installDir, TERMINAL_EXECUTABLES);
		const testerPath = await this._findFile(installDir, TESTER_EXECUTABLES);
		const originName = origin ? originBasename(origin) : undefined;
		const usableOriginName = originName && !['mql4', 'mql5'].includes(originName.toLowerCase()) ? originName : undefined;
		const name = usableOriginName ?? basename(installDir);
		const counts = {
			experts: await this._countFiles(joinPath(root, 'Experts')),
			indicators: await this._countFiles(joinPath(root, 'Indicators')),
			scripts: await this._countFiles(joinPath(root, 'Scripts')),
		};

		return {
			id: root.toString(),
			name,
			kind,
			root: root.fsPath,
			dataDir: dataDir.fsPath,
			installDir: installDir.fsPath,
			metaeditorPath: metaeditorPath?.fsPath,
			terminalPath: terminalPath?.fsPath,
			testerPath: testerPath?.fsPath,
			winePrefix: prefix?.fsPath,
			counts,
		};
	}

	private async _readOrigin(dataDir: URI): Promise<string | undefined> {
		try {
			const content = await this._fileService.readFile(joinPath(dataDir, 'origin.txt'));
			return content.value.toString().replace(/^\uFEFF/, '').trim();
		} catch {
			return undefined;
		}
	}

	/**
	 * Maps an `origin.txt` Windows path to one of the detected install folders.
	 * A Wine prefix whose `Z:` drive points at the host filesystem uses the
	 * absolute POSIX path; otherwise the drive-relative suffix is compared with
	 * the folder the install sits in inside `drive_c`.
	 */
	private _matchInstall(origin: string | undefined, installs: readonly ITerminalCandidate[], dataPrefix: URI | undefined): URI | undefined {
		if (!origin) {
			return undefined;
		}
		const normalizedOrigin = origin.replace(/\//g, '\\').replace(/\\+$/, '');
		const originName = originBasename(normalizedOrigin).toLowerCase();
		const zDrive = /^z:\\(.*)$/i.exec(normalizedOrigin);
		const zPath = zDrive ? `/${zDrive[1].replace(/\\/g, '/')}` : undefined;

		for (const install of installs) {
			const installPath = install.resource.fsPath;
			if (zPath && normalizePath(installPath) === normalizePath(zPath)) {
				return install.resource;
			}
			if (install.prefix && dataPrefix && install.prefix.toString() === dataPrefix.toString()) {
				const driveC = normalizePath(install.prefix.fsPath);
				const installRelative = normalizePath(installPath).slice(driveC.length).replace(/^\/+/, '');
				const originRelative = normalizedOrigin.replace(/^[a-z]:\\/i, '').replace(/\\/g, '/').toLowerCase();
				if (originRelative && installRelative.endsWith(originRelative)) {
					return install.resource;
				}
			}
		}
		// Last resort: same folder name (e.g. `MetaTrader 5`), which is how most
		// brokers name the install regardless of the Wine prefix's drives.
		return installs.find(install => basename(install.resource).toLowerCase() === originName)?.resource;
	}


	// -- Filesystem helpers --------------------------------------------------

	private async _resolve(resource: URI) {
		try {
			return await this._fileService.resolve(resource, { resolveMetadata: false });
		} catch {
			return undefined;
		}
	}

	private async _isDirectory(resource: URI): Promise<boolean> {
		return (await this._resolve(resource))?.isDirectory === true;
	}

	private async _directories(resource: URI): Promise<URI[]> {
		const stat = await this._resolve(resource);
		if (!stat?.isDirectory || !stat.children) {
			return [];
		}
		return stat.children.filter(child => child.isDirectory).map(child => child.resource);
	}

	private async _hasExecutable(directory: URI, names: readonly string[]): Promise<boolean> {
		return !!(await this._findFile(directory, names));
	}

	private async _findFile(directory: URI, names: readonly string[]): Promise<URI | undefined> {
		const stat = await this._resolve(directory);
		if (!stat?.isDirectory || !stat.children) {
			return undefined;
		}
		const wanted = new Set(names.map(name => name.toLowerCase()));
		return stat.children.find(child => !child.isDirectory && wanted.has(basename(child.resource).toLowerCase()))?.resource;
	}

	private async _countFiles(directory: URI): Promise<number> {
		const stat = await this._resolve(directory);
		return stat?.children?.filter(child => !child.isDirectory).length ?? 0;
	}
}

function normalizePath(value: string): string {
	return value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

/**
 * Last segment of an `origin.txt` path. Normalizing separators matters on
 * Linux/macOS, where `URI.file('C:\\Program Files\\MetaTrader 5')` would
 * otherwise treat the whole string as one name.
 */
function originBasename(origin: string): string {
	const parts = origin.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
	return parts[parts.length - 1] ?? '';
}

/**
 * Two broker terminals can share the display name (`MetaTrader 5`). Append the
 * Wine prefix and, if that is still ambiguous, the data-folder id so every card
 * and every session title is distinguishable.
 */
function disambiguateNames(terminals: readonly IDquantTerminal[]): IDquantTerminal[] {
	const byName = new Map<string, number>();
	for (const terminal of terminals) {
		byName.set(terminal.name.toLowerCase(), (byName.get(terminal.name.toLowerCase()) ?? 0) + 1);
	}
	if ([...byName.values()].every(count => count === 1)) {
		return [...terminals];
	}

	const result: IDquantTerminal[] = [];
	const seen = new Map<string, number>();
	for (const terminal of terminals) {
		const hint = terminal.winePrefix ? basename(URI.file(terminal.winePrefix)) : basename(URI.file(terminal.dataDir));
		let name = `${terminal.name} (${hint || terminal.kind})`;
		const key = name.toLowerCase();
		const duplicate = seen.get(key) ?? 0;
		seen.set(key, duplicate + 1);
		if (duplicate > 0) {
			const suffix = basename(URI.file(terminal.dataDir)).slice(0, 8) || String(duplicate + 1);
			name = `${name} (${suffix})`;
		}
		result.push({ ...terminal, name });
	}
	return result;
}

/** True on platforms where terminals are discovered (desktop only). */
export const DQUANT_TERMINAL_DISCOVERY_AVAILABLE = isWindows || isLinux || isMacintosh;

registerSingleton(IDquantTerminalDiscoveryService, DquantTerminalDiscoveryService, InstantiationType.Delayed);

