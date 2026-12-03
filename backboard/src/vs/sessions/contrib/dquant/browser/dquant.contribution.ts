/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import './media/dquant.css';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { localize } from '../../../../nls.js';
import { ConfigurationScope, Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../workbench/common/contributions.js';
import { isAgentHostProviderId } from '../../../common/agentHostSessionsProvider.js';
import { DQUANT_START_ON_WELCOME_SETTING } from '../../../common/welcome.js';
import { ISession, SessionStatus } from '../../../services/sessions/common/session.js';
import { ISessionsManagementService } from '../../../services/sessions/common/sessionsManagement.js';
import { ISessionsProvidersService } from '../../../services/sessions/browser/sessionsProvidersService.js';
import { IDquantSessionLanguageService } from '../../../services/dquant/browser/dquantSessionLanguageService.js';

const configurationRegistry = Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration);
configurationRegistry.registerConfiguration({
	id: 'dquant',
	order: 21,
	title: localize('dquant.configuration.title', "DQuant Lab"),
	type: 'object',
	properties: {
		[DQUANT_START_ON_WELCOME_SETTING]: {
			type: 'boolean',
			default: true,
			description: localize('dquant.startup.showWelcome.description', "Открывать приветственный экран выбора MQL4/MQL5 при запуске приложения вместо восстановления последней сессии."),
			scope: ConfigurationScope.APPLICATION,
		},
	},
});

/**
 * Re-applies the project name the user typed on the welcome screen as the
 * session title once the session graduates into a running chat. Done once per
 * session: the flag is stored next to the name in the session's config bag, so
 * a later manual rename is never overwritten.
 */
class DquantProjectTitleContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dquantProjectTitle';

	constructor(
		@ISessionsManagementService private readonly _sessionsManagementService: ISessionsManagementService,
		@ISessionsProvidersService private readonly _sessionsProvidersService: ISessionsProvidersService,
		@IDquantSessionLanguageService private readonly _dquantLanguageService: IDquantSessionLanguageService,
	) {
		super();

		this._register(this._sessionsProvidersService.onDidChangeProviders(() => this._apply(this._sessionsManagementService.getSessions())));
		this._register(this._sessionsManagementService.onDidChangeSessions(event => this._apply([...event.added, ...event.changed])));
		this._apply(this._sessionsManagementService.getSessions());
	}

	private _apply(sessions: readonly ISession[]): void {
		for (const session of sessions) {
			if (!isAgentHostProviderId(session.providerId)) {
				continue;
			}
			if (session.status.get() === SessionStatus.Untitled) {
				continue; // the name is applied when the first message commits the session
			}
			const name = this._dquantLanguageService.getProjectName(session.sessionId);
			if (!name || this._dquantLanguageService.isProjectTitleApplied(session.sessionId) || session.title.get() === name) {
				continue;
			}
			void this._sessionsManagementService.renameChat(session, session.mainChat.get().resource, name).then(() => {
				// Only remember the rename when it actually landed; an uncached
				// session no-ops, and the next session change retries.
				if (session.title.get() === name) {
					this._dquantLanguageService.markProjectTitleApplied(session.sessionId);
				}
			});
		}
	}
}

registerWorkbenchContribution2(DquantProjectTitleContribution.ID, DquantProjectTitleContribution, WorkbenchPhase.AfterRestored);
