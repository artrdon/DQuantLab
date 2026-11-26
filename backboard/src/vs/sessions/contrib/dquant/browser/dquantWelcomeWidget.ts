/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import './media/dquant.css';
import { $, addDisposableListener, EventType, clearNode } from '../../../../base/browser/dom.js';
import { renderIcon } from '../../../../base/browser/ui/iconLabel/iconLabels.js';
import { Codicon } from '../../../../base/common/codicons.js';
import { Disposable, DisposableStore } from '../../../../base/common/lifecycle.js';
import { localize } from '../../../../nls.js';
import { DquantLanguage } from '../../../../platform/agentHost/common/dquant/dquantSessionMetadata.js';
import { DQUANT_LANGUAGE_PRESENTATION, suggestDquantProjectName } from '../../../common/dquant/dquantPresentation.js';
import { IDquantTerminal, dquantTerminalGeneration, dquantTerminalSummary } from '../../../common/dquant/dquantTerminals.js';

const LANGUAGE_ORDER: readonly DquantLanguage[] = ['mql4', 'mql5'];

export interface IDquantWelcomeResult {
	readonly language: DquantLanguage;
	readonly name: string;
	/** The terminal the session works in; absent for the language-only fallback. */
	readonly terminal?: IDquantTerminal;
}

/**
 * Everything the welcome widget needs from its host. The widget is pure UI: it
 * never scans the disk, never creates sessions and never touches session
 * config. The composer owns the services and hands results back through these
 * callbacks.
 */
export interface IDquantWelcomeHost {
	/** Creates the session for the chosen terminal. Resolves `false` on failure. */
	create(result: IDquantWelcomeResult): Promise<boolean>;
	/** Lists the MetaTrader terminals found on this machine. */
	listTerminals(force: boolean): Promise<readonly IDquantTerminal[]>;
	/** Manual fallback: lets the user point at an MQL4/MQL5 folder detection missed. */
	pickFolder(): Promise<IDquantTerminal | undefined>;
}

/**
 * Welcome flow shown in the new-session composer:
 *
 * 1. every detected MetaTrader terminal is one card — the session works in that
 *    terminal's MQL folder, so experts/indicators/scripts are created directly
 *    where the terminal reads them,
 * 2. project name + "Создать сессию".
 *
 * When no terminal is detected the widget offers the manual folder picker and
 * falls back to the old language-only flow so the app stays usable.
 */
export class DquantWelcomeWidget extends Disposable {

	readonly element: HTMLElement;

	private readonly _terminalStep: HTMLElement;
	private _languageStep!: HTMLElement;
	private _nameStep!: HTMLElement;
	private readonly _terminalGrid: HTMLElement;
	/** Listeners on the currently rendered terminal cards, replaced on every refresh. */
	private readonly _terminalCardListeners = this._register(new DisposableStore());
	private readonly _terminalHint: HTMLElement;
	private readonly _terminalStatus: HTMLElement;
	private readonly _refreshButton: HTMLButtonElement;
	private readonly _browseButton: HTMLButtonElement;
	private readonly _skipButton: HTMLButtonElement;
	private readonly _languageCards = new Map<DquantLanguage, HTMLButtonElement>();
	private _summaryLabel!: HTMLElement;
	private _summaryTerminal!: HTMLElement;
	private _nameInput!: HTMLInputElement;
	private _createButton!: HTMLButtonElement;
	private _status!: HTMLElement;

	private _language: DquantLanguage | undefined;
	private _terminal: IDquantTerminal | undefined;
	private _busy = false;
	private _loadingTerminals = false;
	private _disposed = false;

	constructor(private readonly _host: IDquantWelcomeHost) {
		super();

		this.element = $('.dquant-welcome');
		this.element.setAttribute('role', 'region');
		this.element.setAttribute('aria-label', localize('dquant.welcome.aria', "DQuant Lab: создание проекта"));

		const inner = $('.dquant-welcome-inner');
		this.element.appendChild(inner);

		// -- Step 1: terminal selection ---------------------------------------
		this._terminalStep = $('.dquant-welcome-step.dquant-welcome-step-terminal');
		inner.appendChild(this._terminalStep);

		const brand = $('.dquant-welcome-brand');
		brand.textContent = localize('dquant.welcome.brand', "DQuant Lab");
		this._terminalStep.appendChild(brand);

		const title = $('h1.dquant-welcome-title');
		title.textContent = localize('dquant.welcome.terminalTitle', "С каким терминалом будем работать?");
		this._terminalStep.appendChild(title);

		const subtitle = $('p.dquant-welcome-subtitle');
		subtitle.textContent = localize('dquant.welcome.terminalSubtitle', "DQuant Lab нашёл установленные MetaTrader-терминалы. Агент будет создавать советники, индикаторы и скрипты прямо в выбранной папке.");
		this._terminalStep.appendChild(subtitle);

		this._terminalHint = $('p.dquant-welcome-hint');
		this._terminalHint.textContent = localize('dquant.welcome.searching', "Ищем терминалы MetaTrader…");
		this._terminalStep.appendChild(this._terminalHint);

		this._terminalGrid = $('.dquant-terminal-grid');
		this._terminalGrid.setAttribute('role', 'list');
		this._terminalStep.appendChild(this._terminalGrid);

		const terminalActions = $('.dquant-welcome-terminal-actions');
		this._refreshButton = $('button.dquant-welcome-link') as HTMLButtonElement;
		this._refreshButton.type = 'button';
		this._refreshButton.appendChild(renderIcon(Codicon.refresh));
		const refreshLabel = $('span');
		refreshLabel.textContent = localize('dquant.welcome.refresh', "Обновить");
		this._refreshButton.appendChild(refreshLabel);
		this._register(addDisposableListener(this._refreshButton, EventType.CLICK, () => void this.refreshTerminals(true)));
		terminalActions.appendChild(this._refreshButton);

		this._browseButton = $('button.dquant-welcome-link') as HTMLButtonElement;
		this._browseButton.type = 'button';
		this._browseButton.appendChild(renderIcon(Codicon.folderOpened));
		const browseLabel = $('span');
		browseLabel.textContent = localize('dquant.welcome.browse', "Указать папку MQL вручную…");
		this._browseButton.appendChild(browseLabel);
		this._register(addDisposableListener(this._browseButton, EventType.CLICK, () => void this._browseFolder()));
		terminalActions.appendChild(this._browseButton);
		this._terminalStep.appendChild(terminalActions);

		this._terminalStatus = $('.dquant-welcome-status');
		this._terminalStatus.setAttribute('role', 'status');
		this._terminalStep.appendChild(this._terminalStatus);

		this._skipButton = $('button.dquant-welcome-link.dquant-welcome-skip') as HTMLButtonElement;
		this._skipButton.type = 'button';
		this._skipButton.textContent = localize('dquant.welcome.skipTerminal', "Продолжить без терминала (выбрать MQL4/MQL5)");
		this._register(addDisposableListener(this._skipButton, EventType.CLICK, () => this._showLanguageStep(true)));
		this._terminalStep.appendChild(this._skipButton);

		this._renderLanguageStep(inner);
		this._renderNameStep(inner);

		void this.refreshTerminals(false);
	}


	private _renderLanguageStep(inner: HTMLElement): void {
		this._languageStep = $('.dquant-welcome-step.dquant-welcome-step-language');
		this._languageStep.style.display = 'none';
		inner.appendChild(this._languageStep);

		const title = $('h1.dquant-welcome-title');
		title.textContent = localize('dquant.welcome.title', "Привет, с чего начнём сегодня?");
		this._languageStep.appendChild(title);

		const hint = $('p.dquant-welcome-hint');
		hint.textContent = localize('dquant.welcome.hint', "Выберите язык — DQuant Lab настроит агента и официальную документацию под него.");
		this._languageStep.appendChild(hint);

		const grid = $('.dquant-language-grid');
		grid.setAttribute('role', 'radiogroup');
		grid.setAttribute('aria-label', localize('dquant.welcome.languageGroup', "Язык программирования"));
		this._languageStep.appendChild(grid);

		for (const language of LANGUAGE_ORDER) {
			const presentation = DQUANT_LANGUAGE_PRESENTATION[language];
			const card = $('button.dquant-language-card') as HTMLButtonElement;
			card.type = 'button';
			card.setAttribute('role', 'radio');
			card.setAttribute('aria-checked', 'false');
			card.dataset['language'] = language;
			card.title = presentation.description;

			const icon = $('.dquant-language-card-icon');
			icon.appendChild(renderIcon(presentation.icon));
			card.appendChild(icon);

			const body = $('.dquant-language-card-body');
			const label = $('span.dquant-language-card-title');
			label.textContent = presentation.label;
			body.appendChild(label);
			const description = $('span.dquant-language-card-description');
			description.textContent = presentation.description;
			body.appendChild(description);
			card.appendChild(body);

			const check = $('.dquant-language-card-check');
			check.appendChild(renderIcon(Codicon.check));
			card.appendChild(check);

			this._register(addDisposableListener(card, EventType.CLICK, () => this._selectLanguage(language)));
			grid.appendChild(card);
			this._languageCards.set(language, card);
		}

		const back = $('button.dquant-welcome-back') as HTMLButtonElement;
		back.type = 'button';
		back.appendChild(renderIcon(Codicon.arrowLeft));
		const backLabel = $('span');
		backLabel.textContent = localize('dquant.welcome.backToTerminals', "К терминалам");
		back.appendChild(backLabel);
		this._register(addDisposableListener(back, EventType.CLICK, () => this._showTerminalStep(true)));
		this._languageStep.appendChild(back);
	}


	private _renderNameStep(inner: HTMLElement): void {
		this._nameStep = $('.dquant-welcome-step.dquant-welcome-step-name');
		this._nameStep.style.display = 'none';
		inner.appendChild(this._nameStep);

		const title = $('h1.dquant-welcome-title');
		title.textContent = localize('dquant.welcome.nameTitle', "Как назовём проект?");
		this._nameStep.appendChild(title);

		const summary = $('.dquant-welcome-summary');
		this._summaryTerminal = $('span.dquant-welcome-summary-terminal');
		this._summaryTerminal.style.display = 'none';
		summary.appendChild(this._summaryTerminal);
		this._summaryLabel = $('span.dquant-welcome-summary-language');
		summary.appendChild(this._summaryLabel);
		const change = $('button.dquant-welcome-summary-change') as HTMLButtonElement;
		change.type = 'button';
		change.textContent = localize('dquant.welcome.changeTerminal', "Изменить");
		this._register(addDisposableListener(change, EventType.CLICK, () => this._terminal ? this._showTerminalStep(true) : this._showLanguageStep(true)));
		summary.appendChild(change);
		this._nameStep.appendChild(summary);

		const field = $('.dquant-welcome-field');
		this._nameInput = $('input.dquant-session-name') as HTMLInputElement;
		this._nameInput.type = 'text';
		this._nameInput.spellcheck = false;
		this._nameInput.placeholder = localize('dquant.welcome.namePlaceholder', "Например, BTC Scalping EA");
		this._nameInput.setAttribute('aria-label', localize('dquant.welcome.nameAria', "Название проекта"));
		this._register(addDisposableListener(this._nameInput, EventType.INPUT, () => this._updateCreateEnabled()));
		this._register(addDisposableListener(this._nameInput, EventType.KEY_DOWN, (event: KeyboardEvent) => {
			if (event.key === 'Enter') {
				event.preventDefault();
			} else if (event.key === 'Escape') {
				event.preventDefault();
				if (this._terminal) {
					this._showTerminalStep(true);
				} else {
					this._showLanguageStep(true);
				}
			}
		}));
		field.appendChild(this._nameInput);

		const regenerate = $('button.dquant-session-name-regenerate') as HTMLButtonElement;
		regenerate.type = 'button';
		regenerate.title = localize('dquant.welcome.regenerate', "Предложить другое название");
		regenerate.setAttribute('aria-label', regenerate.title);
		regenerate.appendChild(renderIcon(Codicon.refresh));
		this._register(addDisposableListener(regenerate, EventType.CLICK, () => {
			if (this._language) {
				this._nameInput.value = suggestDquantProjectName(this._language);
				this._updateCreateEnabled();
				this._nameInput.focus();
				this._nameInput.select();
			}
		}));
		field.appendChild(regenerate);
		this._nameStep.appendChild(field);

		const actions = $('.dquant-welcome-actions');
		const back = $('button.dquant-welcome-back') as HTMLButtonElement;
		back.type = 'button';
		back.appendChild(renderIcon(Codicon.arrowLeft));
		const backLabel = $('span');
		backLabel.textContent = localize('dquant.welcome.back', "Назад");
		back.appendChild(backLabel);
		this._register(addDisposableListener(back, EventType.CLICK, () => this._terminal ? this._showTerminalStep(true) : this._showLanguageStep(true)));
		actions.appendChild(back);

		this._createButton = $('button.dquant-welcome-create') as HTMLButtonElement;
		this._createButton.type = 'button';
		this._createButton.textContent = localize('dquant.welcome.create', "Создать сессию");
		this._createButton.disabled = true;
		this._register(addDisposableListener(this._createButton, EventType.CLICK, () => void this._create()));
		actions.appendChild(this._createButton);
		this._nameStep.appendChild(actions);

		this._status = $('.dquant-welcome-status');
		this._status.setAttribute('role', 'status');
		this._nameStep.appendChild(this._status);
	}


	// -- Terminal list -------------------------------------------------------

	/** Re-scans the machine and re-renders the cards. */
	async refreshTerminals(force: boolean): Promise<void> {
		if (this._loadingTerminals || this._disposed) {
			return;
		}
		this._loadingTerminals = true;
		this._refreshButton.disabled = true;
		this._browseButton.disabled = true;
		this._terminalHint.textContent = localize('dquant.welcome.searching', "Ищем терминалы MetaTrader…");
		this._terminalStatus.textContent = '';
		clearNode(this._terminalGrid);
		try {
			const terminals = await this._host.listTerminals(force);
			if (this._disposed) {
				return;
			}
			this._renderTerminals(terminals);
		} finally {
			this._loadingTerminals = false;
			this._refreshButton.disabled = false;
			this._browseButton.disabled = false;
		}
	}

	private _renderTerminals(terminals: readonly IDquantTerminal[]): void {
		clearNode(this._terminalGrid);
		this._terminalCardListeners.clear();
		const found = terminals.length;
		this._terminalHint.textContent = found === 0
			? localize('dquant.welcome.noTerminals', "MetaTrader не найден. Укажите папку MQL вручную или установите терминал и нажмите «Обновить».")
			: found === 1
				? localize('dquant.welcome.oneTerminal', "Найден 1 терминал. Нажмите на карточку, чтобы работать в его папке MQL.")
				: localize('dquant.welcome.manyTerminals', "Найдено терминалов: {0}. Нажмите на карточку, чтобы работать в папке MQL выбранного терминала.", found);

		for (const terminal of terminals) {
			const card = $('button.dquant-terminal-card') as HTMLButtonElement;
			card.type = 'button';
			card.setAttribute('role', 'listitem');
			card.title = terminal.root;

			const header = $('.dquant-terminal-card-header');
			const badge = $('span.dquant-terminal-card-badge');
			badge.textContent = dquantTerminalGeneration(terminal);
			header.appendChild(badge);
			const name = $('span.dquant-terminal-card-title');
			name.textContent = terminal.name;
			header.appendChild(name);
			card.appendChild(header);

			const path = $('span.dquant-terminal-card-path');
			path.textContent = terminal.root;
			card.appendChild(path);

			const summary = $('span.dquant-terminal-card-summary');
			summary.textContent = dquantTerminalSummary(terminal);
			card.appendChild(summary);

			this._terminalCardListeners.add(addDisposableListener(card, EventType.CLICK, () => this._selectTerminal(terminal)));
			this._terminalGrid.appendChild(card);
		}

		this._skipButton.style.display = found === 0 ? '' : 'none';
	}

	private async _browseFolder(): Promise<void> {
		this._browseButton.disabled = true;
		this._terminalStatus.textContent = '';
		try {
			const terminal = await this._host.pickFolder();
			if (this._disposed || !terminal) {
				return;
			}
			this._selectTerminal(terminal);
		} finally {
			this._browseButton.disabled = false;
		}
	}


	// -- Public surface ------------------------------------------------------

	focus(): void {
		if (this._language && this._nameStep.style.display !== 'none') {
			this._nameInput.focus();
			this._nameInput.select();
			return;
		}
		if (this._languageStep.style.display !== 'none') {
			this._languageCards.get(this._language ?? 'mql5')?.focus();
			return;
		}
		(this._terminalGrid.querySelector('button.dquant-terminal-card') as HTMLButtonElement | null)?.focus();
	}

	/** Shows a neutral status line (e.g. \"готовим рабочую папку\"). */
	setStatus(message: string | undefined, kind: 'info' | 'error' = 'info'): void {
		this._status.textContent = message ?? '';
		this._status.classList.toggle('error', kind === 'error' && !!message);
	}

	/** Reports a discovery problem next to the terminal cards. */
	setTerminalStatus(message: string | undefined, kind: 'info' | 'error' = 'info'): void {
		this._terminalStatus.textContent = message ?? '';
		this._terminalStatus.classList.toggle('error', kind === 'error' && !!message);
	}

	setBusy(busy: boolean): void {
		this._busy = busy;
		this._createButton.disabled = busy || !this._currentName();
		for (const card of this._languageCards.values()) {
			card.disabled = busy;
		}
		for (const card of this._terminalGrid.querySelectorAll<HTMLButtonElement>('button.dquant-terminal-card')) {
			card.disabled = busy;
		}
		this._refreshButton.disabled = busy || this._loadingTerminals;
		this._browseButton.disabled = busy || this._loadingTerminals;
	}

	override dispose(): void {
		this._disposed = true;
		super.dispose();
	}

	// -- Steps ---------------------------------------------------------------

	private _currentName(): string {
		return this._nameInput.value.trim();
	}

	private _selectTerminal(terminal: IDquantTerminal): void {
		this._terminal = terminal;
		this._language = terminal.kind;
		for (const [candidate, card] of this._languageCards) {
			const selected = candidate === this._language;
			card.classList.toggle('selected', selected);
			card.setAttribute('aria-checked', String(selected));
		}
		this._showNameStep();
	}

	private _selectLanguage(language: DquantLanguage): void {
		this._terminal = undefined;
		this._language = language;
		for (const [candidate, card] of this._languageCards) {
			const selected = candidate === language;
			card.classList.toggle('selected', selected);
			card.setAttribute('aria-checked', String(selected));
		}
		this._showNameStep();
	}

	private _showNameStep(): void {
		const language = this._language;
		if (!language) {
			return;
		}
		this._terminalStep.style.display = 'none';
		this._languageStep.style.display = 'none';
		this._nameStep.style.display = '';
		this._summaryLabel.textContent = DQUANT_LANGUAGE_PRESENTATION[language].label;
		if (this._terminal) {
			this._summaryTerminal.style.display = '';
			this._summaryTerminal.textContent = this._terminal.name;
			this._summaryTerminal.title = this._terminal.root;
			if (!this._currentName()) {
				this._nameInput.value = this._terminal.name;
			}
		} else {
			this._summaryTerminal.style.display = 'none';
			this._summaryTerminal.textContent = '';
			if (!this._currentName()) {
				this._nameInput.value = suggestDquantProjectName(language);
			}
		}
		this._updateCreateEnabled();
		this.setStatus(undefined);
		this._nameInput.focus();
		this._nameInput.select();
	}

	private _showTerminalStep(clearStatus: boolean): void {
		this._nameStep.style.display = 'none';
		this._languageStep.style.display = 'none';
		this._terminalStep.style.display = '';
		if (clearStatus) {
			this.setStatus(undefined);
		}
		this._terminalGrid.querySelector<HTMLButtonElement>('button.dquant-terminal-card')?.focus();
	}

	private _showLanguageStep(clearStatus: boolean): void {
		this._terminal = undefined;
		this._nameStep.style.display = 'none';
		this._terminalStep.style.display = 'none';
		this._languageStep.style.display = '';
		if (clearStatus) {
			this.setStatus(undefined);
		}
		this._languageCards.get(this._language ?? 'mql5')?.focus();
	}

	private _updateCreateEnabled(): void {
		this._createButton.disabled = this._busy || !this._currentName();
	}

	private async _create(): Promise<void> {
		const language = this._language;
		const name = this._currentName();
		if (!language || !name || this._busy) {
			this._updateCreateEnabled();
			return;
		}

		this.setBusy(true);
		this.setStatus(localize('dquant.welcome.creating', "Создаём сессию…"));
		try {
			const created = await this._host.create({ language, name, terminal: this._terminal });
			if (!created) {
				this.setStatus(localize('dquant.welcome.createFailed', "Не удалось создать сессию. Проверьте, что выбранная рабочая папка доступна, и попробуйте ещё раз."), 'error');
			}
		} finally {
			this.setBusy(false);
		}
	}
}

