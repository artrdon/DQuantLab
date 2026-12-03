/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { BrowserWindow, View, WebContentsView, WebPreferences } from 'electron';
import { Emitter, Event } from '../../../base/common/event.js';
import { Disposable } from '../../../base/common/lifecycle.js';
import { WindowModeController, WorkbenchMode } from './windowModeController.js';
import { ICodeWindow } from '../../window/electron-main/window.js';

/** Owns the retained workbench renderers displayed in one native window. */
export class WorkbenchWindowGroup extends Disposable {
	private readonly views = new Map<ICodeWindow, { container: View; workbench: WebContentsView }>();
	private active: ICodeWindow | undefined;
	private layoutFollowUp: ReturnType<typeof setTimeout> | undefined;
	private readonly _onDidActivateMode = this._register(new Emitter<{ window: ICodeWindow; previous?: ICodeWindow }>());
	readonly onDidActivateMode = this._onDidActivateMode.event;
	readonly modeController: WindowModeController;

	constructor(readonly host: BrowserWindow, modeOf: (window: ICodeWindow) => WorkbenchMode) {
		super();
		this.modeController = this._register(new WindowModeController({
			find: mode => this.windows.find(window => modeOf(window) === mode),
			isClosed: () => host.isDestroyed(),
			suspend: window => this.suspend(window),
			activate: window => window.focus(),
		}));
		// Any transition that changes the host's content size must reach the
		// active view. Without this a view created before the window was
		// maximized or put into fullscreen keeps its old bounds until another
		// mode is activated, which leaves the workbench short of the edges.
		for (const eventName of ['resize', 'show', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) {
			this._register(Event.fromNodeEventEmitter(host, eventName)(() => this.layoutActiveView()));
		}
		this._register(Event.fromNodeEventEmitter(host, 'closed')(() => this.dispose()));
	}

	get windows(): readonly ICodeWindow[] { return [...this.views.keys()]; }
	get activeWindow(): ICodeWindow | undefined { return this.active; }

	add(window: ICodeWindow, webPreferences: WebPreferences): { container: View; workbench: WebContentsView } {
		if (this.views.size >= 3) {
			throw new Error('A native window can retain at most three workbench modes');
		}
		const container = new View();
		const workbench = new WebContentsView({ webPreferences });
		workbench.setBackgroundColor('#00000000');
		container.addChildView(workbench);
		// Initialize at full size underneath the current mode. Chromium gives a
		// never-shown view a zero-sized viewport, which breaks workbench startup.
		this.host.contentView.addChildView(container, 0);
		const view = { container, workbench };
		this.views.set(window, view);
		const [width, height] = this.host.getContentSize();
		container.setBounds({ x: 0, y: 0, width, height });
		workbench.setBounds({ x: 0, y: 0, width, height });
		return view;
	}

	activate(window: ICodeWindow): void {
		const next = this.views.get(window);
		if (!next || this.host.isDestroyed()) {
			return;
		}
		const previousWindow = this.active;
		const previous = this.active && this.views.get(this.active);
		this.active = window;
		// Reattach a retained mode, or raise it above modes still warming up.
		if (!this.host.contentView.children.includes(next.container)
			|| [...this.views.values()].some(view => view !== next && view !== previous && view.container.getVisible())) {
			this.host.contentView.addChildView(next.container);
		}
		this.layoutActiveView();
		next.container.setVisible(true);
		if (previousWindow && previousWindow !== window) {
			this.suspend(previousWindow);
		}
		next.workbench.webContents.focus();
		if (previousWindow !== window) { this._onDidActivateMode.fire({ window, previous: previousWindow }); }
	}

	suspend(window: ICodeWindow): void {
		if (window !== this.active && !this.host.isDestroyed()) {
			const view = this.views.get(window);
			if (view) {
				view.container.setVisible(false);
				// Hiding a parent View alone can leave a retained WebContentsView's
				// native draggable regions registered on macOS. Detach the entire
				// mode, including its child browser views, without closing it.
				this.host.contentView.removeChildView(view.container);
			}
		}
	}

	/**
	 * Applies the host's current content size to the active view, now and once
	 * more shortly after. Linux reports the final fullscreen size after the
	 * transition has started, so a synchronous layout alone can still measure
	 * the pre-fullscreen size.
	 */
	layoutActiveView(): void {
		this.layout();
		if (this.layoutFollowUp !== undefined) {
			clearTimeout(this.layoutFollowUp);
		}
		this.layoutFollowUp = setTimeout(() => {
			this.layoutFollowUp = undefined;
			this.layout();
		}, 100);
	}

	private layout(): void {
		const view = this.active && this.views.get(this.active);
		if (!view || this.host.isDestroyed()) {
			return;
		}
		const [width, height] = this.host.getContentSize();
		if (width <= 0 || height <= 0) {
			return;
		}
		const containerBounds = view.container.getBounds();
		const workbenchBounds = view.workbench.getBounds();
		// A View and its child WebContentsView can fall out of sync: the
		// container may already follow the host while the renderer keeps its
		// old viewport. Check both before deciding there is nothing to do.
		if (containerBounds.width !== width || containerBounds.height !== height
			|| workbenchBounds.width !== width || workbenchBounds.height !== height) {
			view.container.setBounds({ x: 0, y: 0, width, height });
			view.workbench.setBounds({ x: 0, y: 0, width, height });
		}
	}

	override dispose(): void {
		if (this.layoutFollowUp !== undefined) {
			clearTimeout(this.layoutFollowUp);
			this.layoutFollowUp = undefined;
		}
		super.dispose();
		for (const { workbench } of this.views.values()) {
			if (!workbench.webContents.isDestroyed()) {
				workbench.webContents.close({ waitForBeforeUnload: false });
			}
		}
		this.views.clear();
		this.active = undefined;
	}
}
