/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { joinPath } from '../../../../../base/common/resources.js';
import { URI } from '../../../../../base/common/uri.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IPathService } from '../../../../../workbench/services/path/common/pathService.js';
import { DquantTerminalDiscoveryService } from '../../browser/dquantTerminalDiscoveryService.js';

interface FakeEntry {
	readonly name: string;
	readonly isDirectory: boolean;
	readonly content?: string;
	readonly children?: readonly FakeEntry[];
}

function directory(name: string, children: readonly FakeEntry[] = []): FakeEntry {
	return { name, isDirectory: true, children };
}

function file(name: string, content = ''): FakeEntry {
	return { name, isDirectory: false, content };
}

interface IFakeFileSystem {
	readonly resolve: IFileService['resolve'];
	readonly readFile: IFileService['readFile'];
}

function createFileSystem(root: URI, entries: readonly FakeEntry[]): IFakeFileSystem {
	const directories = new Map<string, URI[]>();
	const files = new Map<string, string>();

	const walk = (parent: URI, items: readonly FakeEntry[]): void => {
		const children: URI[] = [];
		for (const item of items) {
			const uri = joinPath(parent, item.name);
			children.push(uri);
			if (item.isDirectory) {
				walk(uri, item.children ?? []);
			} else {
				files.set(uri.toString(), item.content ?? '');
			}
		}
		directories.set(parent.toString(), children);
	};
	walk(root, entries);

	return {
		resolve: (async (resource: URI) => {
			const children = directories.get(resource.toString());
			if (children) {
				return {
					resource,
					name: resource.path.split('/').pop() ?? '',
					isDirectory: true,
					isFile: false,
					children: children.map(child => ({
						resource: child,
						name: child.path.split('/').pop() ?? '',
						isDirectory: directories.has(child.toString()),
						isFile: files.has(child.toString()),
					})),
				};
			}
			if (files.has(resource.toString())) {
				return {
					resource,
					name: resource.path.split('/').pop() ?? '',
					isDirectory: false,
					isFile: true,
				};
			}
			throw new Error(`missing ${resource.toString()}`);
		}) as IFileService['resolve'],
		readFile: (async (resource: URI) => {
			const content = files.get(resource.toString());
			if (content === undefined) {
				throw new Error(`missing ${resource.toString()}`);
			}
			return { value: { toString: () => content } };
		}) as unknown as IFileService['readFile'],
	};
}

class LinuxDiscoveryService extends DquantTerminalDiscoveryService {
	protected override get platform(): NodeJS.Platform {
		return 'linux';
	}
}

class WindowsDiscoveryService extends DquantTerminalDiscoveryService {
	protected override get platform(): NodeJS.Platform {
		return 'win32';
	}
}

function createService(
	Service: typeof DquantTerminalDiscoveryService,
	root: URI,
	entries: readonly FakeEntry[],
): DquantTerminalDiscoveryService {
	const fileSystem = createFileSystem(root, entries);
	const pathService = { userHome: () => root } as unknown as IPathService;
	const logService = { warn: () => { } } as unknown as ILogService;
	return new Service(fileSystem as unknown as IFileService, pathService, logService);
}

const MQL_FOLDERS = [
	directory('Experts', [file('First.mq5'), file('Second.mq5')]),
	directory('Indicators', [file('Trend.mq5')]),
	directory('Scripts'),
	directory('Include'),
	directory('Files'),
];

suite('DQuant terminal discovery', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	const install = [
		file('terminal64.exe'),
		file('metaeditor64.exe'),
		file('metatester64.exe'),
		directory('MQL5', MQL_FOLDERS),
	];

	function winePrefix(origin: string): FakeEntry {
		return directory('drive_c', [
			directory('Program Files', [directory('MetaTrader 5', install)]),
			directory('Program Files (x86)'),
			directory('users', [
				directory('u', [
					directory('AppData', [
						directory('Roaming', [
							directory('MetaQuotes', [
								directory('Terminal', [
									directory('HASH', [file('origin.txt', origin), file('portable.txt')]),
									directory('Common'),
									directory('Community'),
								]),
							]),
						]),
					]),
				]),
			]),
		]);
	}

	test('finds both Wine terminals and pairs them with their install folder', async () => {
		const home = URI.file('/home/u');
		const service = createService(LinuxDiscoveryService, home, [
			directory('.wine', [winePrefix('C:\\Program Files\\MetaTrader 5')]),
			directory('.mt5', [winePrefix('Z:\\home\\u\\.mt5\\drive_c\\Program Files\\MetaTrader 5')]),
		]);

		try {
			const terminals = await service.discover();
			assert.strictEqual(terminals.length, 2);

			const wine = terminals.find(terminal => terminal.name.includes('.wine'));
			assert.ok(wine, 'the ~/.wine terminal is missing');
			assert.strictEqual(wine.kind, 'mql5');
			assert.ok(wine.root.endsWith('.wine/drive_c/Program Files/MetaTrader 5/MQL5'));
			assert.ok(wine.metaeditorPath?.endsWith('metaeditor64.exe'));
			assert.ok(wine.terminalPath?.endsWith('terminal64.exe'));
			assert.ok(wine.testerPath?.endsWith('metatester64.exe'));
			assert.ok(wine.winePrefix?.endsWith('.wine'));
			assert.deepStrictEqual(wine.counts, { experts: 2, indicators: 1, scripts: 0 });

			const mt5 = terminals.find(terminal => terminal.name.includes('.mt5'));
			assert.ok(mt5, 'the ~/.mt5 terminal is missing');
			assert.ok(mt5.root.endsWith('.mt5/drive_c/Program Files/MetaTrader 5/MQL5'));

			// The non-terminal MetaQuotes folders must not produce cards.
			assert.ok(terminals.every(terminal => !terminal.name.toLowerCase().includes('common')));
		} finally {
			service.dispose();
		}
	});

	test('finds a Windows install and its AppData MQL folder', async () => {
		const home = URI.file('C:\\Users\\denis');
		const service = createService(WindowsDiscoveryService, home, [
			directory('AppData', [
				directory('Local', [directory('Programs')]),
				directory('Roaming', [
					directory('MetaQuotes', [
						directory('Terminal', [
							directory('HASH', [
								file('origin.txt', 'C:\\Program Files\\MetaTrader 5'),
								directory('MQL5', MQL_FOLDERS),
							]),
						]),
					]),
				]),
			]),
		]);

		try {
			const terminals = await service.discover();
			assert.strictEqual(terminals.length, 1);
			const [terminal] = terminals;
			assert.strictEqual(terminal.kind, 'mql5');
			assert.ok(terminal.root.endsWith('HASH\\MQL5') || terminal.root.endsWith('HASH/MQL5'));
			assert.strictEqual(terminal.winePrefix, undefined);
			assert.deepStrictEqual(terminal.counts, { experts: 2, indicators: 1, scripts: 0 });
		} finally {
			service.dispose();
		}
	});

	test('returns an empty list when no terminal exists', async () => {
		const home = URI.file('/home/empty');
		const service = createService(LinuxDiscoveryService, home, [
			directory('.wine', [directory('drive_c', [directory('Program Files'), directory('users')])]),
		]);
		try {
			assert.deepStrictEqual(await service.discover(), []);
		} finally {
			service.dispose();
		}
	});
});

