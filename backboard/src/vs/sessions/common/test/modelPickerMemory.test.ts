/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { LAST_USED_MODEL_STORAGE_KEY, pickRememberedModel } from '../modelPickerMemory.js';

const first = { identifier: 'backboard/first' };
const second = { identifier: 'backboard/second' };

suite('pickRememberedModel', () => {

	test('prefers the per-provider memory over the last used model', () => {
		assert.strictEqual(
			pickRememberedModel([first, second], ['backboard/second', 'backboard/first']),
			second,
		);
	});

	test('falls back to the last used model when the provider key has no value', () => {
		assert.strictEqual(
			pickRememberedModel([first, second], [undefined, 'backboard/first']),
			first,
		);
	});

	test('falls back to the last used model after a restart-like empty provider key', () => {
		// Simulates the new-draft path: the per-provider/per-session-type key was
		// never written for this key, but the user picked a model before.
		assert.strictEqual(pickRememberedModel([first, second], [undefined, 'backboard/second']), second);
	});

	test('ignores remembered ids the provider no longer offers', () => {
		assert.strictEqual(pickRememberedModel([first], ['removed/model', 'another/removed']), undefined);
	});

	test('returns undefined when nothing was remembered', () => {
		assert.strictEqual(pickRememberedModel([first], [undefined, undefined]), undefined);
		assert.strictEqual(pickRememberedModel([], ['backboard/first']), undefined);
	});

	test('the remembered-model key is stable', () => {
		// Changing this value would orphan the stored choice of every user.
		assert.strictEqual(LAST_USED_MODEL_STORAGE_KEY, 'sessions.modelPicker.lastUsedModelId');
	});
});
