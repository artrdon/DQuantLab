/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Profile-scoped storage key holding the model the user picked last, regardless
 * of provider or session type.
 *
 * The model picker also keeps a precise per-provider/per-session-type key, but
 * that key silently misses when any part of it changes (a new profile, a remote
 * host, a renamed session type). This single key is what makes a fresh draft —
 * after a restart, a new window or a new session — start on the model the user
 * worked with last. It is never cleared on its own: a stale value is ignored
 * because only ids that the provider still offers are used.
 */
export const LAST_USED_MODEL_STORAGE_KEY = 'sessions.modelPicker.lastUsedModelId';

/** Anything the picker can offer; only the identifier is needed to match. */
export interface IRememberedModel {
	readonly identifier: string;
}

/**
 * First model from `rememberedIds` that is still offered, or `undefined`.
 *
 * Precedence is the caller's order: the per-provider memory first, then the
 * last used model. Pure and free of UI imports so the fallback logic can be
 * unit-tested in a plain Node test.
 */
export function pickRememberedModel<T extends IRememberedModel>(
	models: readonly T[],
	rememberedIds: readonly (string | undefined)[],
): T | undefined {
	for (const id of rememberedIds) {
		if (!id) {
			continue;
		}
		const remembered = models.find(model => model.identifier === id);
		if (remembered) {
			return remembered;
		}
	}
	return undefined;
}
