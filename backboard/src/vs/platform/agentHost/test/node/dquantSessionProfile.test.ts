/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';
import { DQUANT_LANGUAGE_CONFIG_KEY, DQUANT_METAEDITOR_CONFIG_KEY, DQUANT_PROJECT_NAME_CONFIG_KEY, DQUANT_TERMINAL_DATA_CONFIG_KEY, DQUANT_TERMINAL_INSTALL_CONFIG_KEY, DQUANT_TERMINAL_KIND_CONFIG_KEY, DQUANT_TERMINAL_NAME_CONFIG_KEY, DQUANT_TERMINAL_ROOT_CONFIG_KEY, DQUANT_WINE_PREFIX_CONFIG_KEY, parseDquantLanguage, readDquantTerminalProfile } from '../../common/dquant/dquantSessionMetadata.js';
import { resolveBackboardSessionConfig } from '../../node/cliTs/backboardRuntimeShared.js';
import { buildDquantAgentContext } from '../../node/dquant/dquantAgentContext.js';

suite('DQuant session profile', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('parses only mql4/mql5', () => {
		assert.strictEqual(parseDquantLanguage('mql4'), 'mql4');
		assert.strictEqual(parseDquantLanguage('mql5'), 'mql5');
		assert.strictEqual(parseDquantLanguage('rust'), undefined);
		assert.strictEqual(parseDquantLanguage(undefined), undefined);
	});

	test('resolveBackboardSessionConfig keeps dquant.* values', () => {
		const resolved = resolveBackboardSessionConfig({
			[DQUANT_LANGUAGE_CONFIG_KEY]: 'mql5',
			[DQUANT_PROJECT_NAME_CONFIG_KEY]: 'BTC Scalping EA',
			unknownKey: 'dropped',
		});

		assert.strictEqual(resolved.values[DQUANT_LANGUAGE_CONFIG_KEY], 'mql5');
		assert.strictEqual(resolved.values[DQUANT_PROJECT_NAME_CONFIG_KEY], 'BTC Scalping EA');
		assert.strictEqual(resolved.values['unknownKey'], undefined);
		// The profile must never become a composer picker.
		assert.strictEqual(resolved.schema.properties?.[DQUANT_LANGUAGE_CONFIG_KEY], undefined);
	});

	test('the language survives a restore round-trip', () => {
		const first = resolveBackboardSessionConfig({ [DQUANT_LANGUAGE_CONFIG_KEY]: 'mql4' });
		const restored = resolveBackboardSessionConfig(first.values);
		assert.strictEqual(restored.values[DQUANT_LANGUAGE_CONFIG_KEY], 'mql4');
	});

	test('legacy sessions (no language) get no agent guidance', () => {
		assert.strictEqual(buildDquantAgentContext(undefined), undefined);
		assert.strictEqual(buildDquantAgentContext({}), undefined);
		assert.strictEqual(buildDquantAgentContext({ [DQUANT_PROJECT_NAME_CONFIG_KEY]: 'Old project' }), undefined);
	});

	test('reads the terminal profile and keeps it across a restore round-trip', () => {
		const values = {
			[DQUANT_TERMINAL_NAME_CONFIG_KEY]: 'MetaTrader 5',
			[DQUANT_TERMINAL_KIND_CONFIG_KEY]: 'mql5',
			[DQUANT_TERMINAL_ROOT_CONFIG_KEY]: '/home/u/.wine/drive_c/Program Files/MetaTrader 5/MQL5',
			[DQUANT_TERMINAL_DATA_CONFIG_KEY]: '/home/u/.wine/drive_c/Program Files/MetaTrader 5',
			[DQUANT_TERMINAL_INSTALL_CONFIG_KEY]: '/home/u/.wine/drive_c/Program Files/MetaTrader 5',
			[DQUANT_METAEDITOR_CONFIG_KEY]: '/home/u/.wine/drive_c/Program Files/MetaTrader 5/MetaEditor64.exe',
			[DQUANT_WINE_PREFIX_CONFIG_KEY]: '/home/u/.wine',
		};
		const resolved = resolveBackboardSessionConfig(values);
		const profile = readDquantTerminalProfile(resolved.values);
		assert.strictEqual(profile?.name, 'MetaTrader 5');
		assert.strictEqual(profile?.kind, 'mql5');
		assert.strictEqual(profile?.root, values[DQUANT_TERMINAL_ROOT_CONFIG_KEY]);
		assert.strictEqual(profile?.winePrefix, '/home/u/.wine');
		assert.strictEqual(readDquantTerminalProfile({}), undefined);
		assert.strictEqual(readDquantTerminalProfile(undefined), undefined);
	});

	test('the agent context names the terminal and the tester tool', () => {
		const context = buildDquantAgentContext({
			[DQUANT_LANGUAGE_CONFIG_KEY]: 'mql5',
			[DQUANT_TERMINAL_NAME_CONFIG_KEY]: 'MetaTrader 5',
			[DQUANT_TERMINAL_ROOT_CONFIG_KEY]: '/home/u/.wine/drive_c/Program Files/MetaTrader 5/MQL5',
			[DQUANT_METAEDITOR_CONFIG_KEY]: '/home/u/.wine/drive_c/Program Files/MetaTrader 5/MetaEditor64.exe',
			[DQUANT_WINE_PREFIX_CONFIG_KEY]: '/home/u/.wine',
		});
		assert.ok(context);
		assert.ok(context.includes('MetaTrader terminal'));
		assert.ok(context.includes('MetaTrader 5'));
		assert.ok(context.includes('/home/u/.wine/drive_c/Program Files/MetaTrader 5/MQL5'));
		assert.ok(context.includes('test_mql_strategy'));
	});
});
