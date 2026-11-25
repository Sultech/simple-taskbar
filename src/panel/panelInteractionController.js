// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';
import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {panelIsVertical} from '../shared/panelPositionUtils.js';
import {usesPanelName} from '../shared/panelModeSettings.js';
import {panelArrowSide, syncMenuArrowSide} from './panelMenuPositioner.js';
import {getScrollDelta, PanelScrollDirection} from '../inputUtils.js';
import {
    SCROLL_ACTION,
    PANEL_SCROLL_ACTION,
} from '../shared/interactionActions.js';

import {openPopupMenu} from '../popupMenuUtils.js';
import {findInstalledApp, taskManagerCandidates} from '../shared/systemApps.js';
import {panelApplicationsEnabled} from '../shared/panelApplicationVisibility.js';

const SHELL_VERSION = parseInt(Config.PACKAGE_VERSION);
const SLIDER_SCROLL_STEP = 0.02;

export class PanelInteractionController {
    constructor({
        settings,
        taskbarController,
        taskbarBin,
        taskbarContainer,
        previewController,
        openPreferences,
        onAppScrolled,
        onPanelScrolled,
        getQuickSettings,
        panelActor = Main.panel,
        panelBoxes = [
            Main.panel._leftBox,
            Main.panel._centerBox,
            Main.panel._rightBox,
        ],
        allowTaskbarLock = true,
    }) {
        this._settings = settings;
        this._scrollDirection = new PanelScrollDirection(settings);
        this._taskbarController = taskbarController;
        this._taskbarBin = taskbarBin;
        this._taskbarContainer = taskbarContainer;
        this._previews = previewController;
        this._openPreferences = openPreferences;
        this._onAppScrolled = onAppScrolled;
        this._onPanelScrolled = onPanelScrolled;
        this._getQuickSettings = getQuickSettings;
        this._quickSettingsMenu = null;
        this._panelActor = panelActor;
        this._panelBoxes = panelBoxes;
        this._allowTaskbarLock = allowTaskbarLock;
        this._capturedEventId = 0;
        this._workspaceScrollTimeoutId = 0;
        this._appScrollTimeoutId = 0;
        this._contextMenu = null;
        this._contextMenuManager = null;
        this._lockChangedId = 0;
    }

    enable() {
        this._createContextMenu();
        this._capturedEventId = this._panelActor.connect(
            'captured-event',
            (_actor, event) => this._onCapturedEvent(event)
        );
        this._quickSettingsMenu = this._getQuickSettings().menu;
        this._quickSettingsMenu.actor.connectObject(
            'captured-event', (_actor, event) => this._onQuickSettingsMenuEvent(event),
            this
        );
    }

    get menuIsOpen() {
        return this._contextMenu.isOpen;
    }

    destroy() {
        if (this._workspaceScrollTimeoutId)
            GLib.Source.remove(this._workspaceScrollTimeoutId);
        this._workspaceScrollTimeoutId = 0;
        if (this._appScrollTimeoutId)
            GLib.Source.remove(this._appScrollTimeoutId);
        this._appScrollTimeoutId = 0;

        if (this._capturedEventId)
            this._panelActor.disconnect(this._capturedEventId);
        this._capturedEventId = 0;
        this._quickSettingsMenu.actor.disconnectObject(this);
        this._quickSettingsMenu = null;

        if (this._lockChangedId)
            this._settings.disconnect(this._lockChangedId);
        this._lockChangedId = 0;

        this._contextMenu.disconnectObject(this);
        this._contextMenu.destroy();
        this._contextMenu = null;
        this._contextMenuManager = null;
        this._previews = null;
        this._taskbarController = null;
        this._taskbarBin = null;
        this._taskbarContainer = null;
        this._panelBoxes = null;
        this._panelActor = null;
        this._allowTaskbarLock = false;
        this._scrollDirection.destroy();
        this._scrollDirection = null;
        this._settings = null;
        this._openPreferences = null;
        this._onAppScrolled = null;
        this._onPanelScrolled = null;
        this._getQuickSettings = null;
    }

    _createContextMenu() {
        const isDock = this._settings.isDock;
        const menu = new PopupMenu.PopupMenu(
            Main.layoutManager.dummyCursor,
            0.5,
            panelArrowSide(this._settings)
        );
        const menuManager = new PopupMenu.PopupMenuManager(this._panelActor);
        menu.addAction(_('Task Manager'), () => this._openTaskManager());
        if (this._allowTaskbarLock) {
            const lockSeparator = new PopupMenu.PopupSeparatorMenuItem();
            menu.addMenuItem(lockSeparator);
            const lockLabel = () => usesPanelName(this._settings) ? _('Lock the Panel') : _('Lock the Taskbar');
            const lockItem = menu.addAction(lockLabel(), () => {
                this._settings.set_boolean(
                    'taskbar-locked',
                    !this._settings.get_boolean('taskbar-locked')
                );
            });
            const ornamentIcon = lockItem._ornamentIcon;
            ornamentIcon.get_parent().remove_child(ornamentIcon);
            const rightOrnament = new St.Bin({
                x_expand: true,
                x_align: Clutter.ActorAlign.END,
                y_align: Clutter.ActorAlign.CENTER,
                child: ornamentIcon,
            });
            lockItem.add_child(rightOrnament);
            const syncLockItem = () => {
                const visible = panelApplicationsEnabled(this._settings);
                lockItem.label.text = lockLabel();
                lockSeparator.visible = visible;
                lockItem.visible = visible;
                lockItem.setOrnament(
                    this._settings.get_boolean('taskbar-locked')
                        ? PopupMenu.Ornament.CHECK
                        : PopupMenu.Ornament.NONE
                );
                lockItem.remove_style_class_name(
                    'popup-ornamented-menu-item'
                );
            };
            this._lockChangedId = this._settings.connect(
                'changed::taskbar-locked',
                syncLockItem
            );
            menu.connectObject('open-state-changed', syncLockItem, this);
            syncLockItem();
        }
        const settingsLabel = () => isDock ? _('Dock Settings')
            : usesPanelName(this._settings) ? _('Panel Settings') : _('Taskbar Settings');
        const settingsItem = menu.addAction(
            settingsLabel(),
            () => {
                this._settings.set_string(
                    'target-prefs-page',
                    isDock ? 'dock' : 'taskbar'
                );
                this._openPreferences();
            }
        );
        menu.connectObject('open-state-changed', (_menu, open) => {
            if (open)
                settingsItem.label.text = settingsLabel();
        }, this);
        menu.actor.hide();
        Main.uiGroup.add_child(menu.actor);
        menuManager.addMenu(menu);

        this._contextMenu = menu;
        this._contextMenuManager = menuManager;
    }

    _openTaskManager() {
        const appSystem = Shell.AppSystem.get_default();
        const app = findInstalledApp(
            taskManagerCandidates(this._settings.get_string('task-manager-app')),
            appId => appSystem.lookup_app(appId)
        );
        if (app) {
            app.activate();
            return;
        }

        Main.notifyError(
            _('Unable to open Task Manager'),
            _('Install a task manager such as Resources, or choose one in the Simple Taskbar settings')
        );
    }

    handleTargetedEvent(target, event) {
        return this._onCapturedEvent(event, target);
    }

    _onCapturedEvent(event, targetOverride = null) {
        const eventType = event.type();
        const target = targetOverride ?? global.stage.get_event_actor(event);

        if (eventType === Clutter.EventType.BUTTON_PRESS &&
            event.get_button() === Clutter.BUTTON_SECONDARY &&
            this._isFreePanelTarget(target)) {
            this._openContextMenu(event);
            return Clutter.EVENT_STOP;
        }

        let item = null;
        if (eventType === Clutter.EventType.SCROLL) {
            const volumeIndicator = this._scrollDirection.ignoresNaturalScroll && target
                ? this._getQuickSettings()._volumeOutput
                : null;
            if (volumeIndicator && volumeIndicator.contains(target)) {
                return this._changeVolume(event)
                    ? Clutter.EVENT_STOP
                    : Clutter.EVENT_PROPAGATE;
            }

            if (target && this._taskbarBin.contains(target) &&
                this._scrollTaskbar(event)) {
                return Clutter.EVENT_STOP;
            }

            item = target &&
                this._taskbarController.getItemAtTarget(target);
            const action = this._settings.get_string('scroll-icon-action');
            if (item && action !== SCROLL_ACTION.SWITCH_WORKSPACE) {
                if (action === SCROLL_ACTION.CYCLE_WINDOWS) {
                    this._previews.hideTooltip(false);
                    this._previews.hide();
                    const [previousDirection, nextDirection] =
                        this._getWorkspaceScrollDirections();
                    const direction = this._getDiscreteScrollDirection(
                        event,
                        previousDirection,
                        nextDirection
                    );
                    if (direction && !this._appScrollTimeoutId) {
                        this._appScrollTimeoutId = GLib.timeout_add(
                            GLib.PRIORITY_DEFAULT,
                            this._getScrollDelay(true),
                            () => {
                                this._appScrollTimeoutId = 0;
                                return GLib.SOURCE_REMOVE;
                            }
                        );
                        this._onAppScrolled(item, direction);
                    }
                }
                return Clutter.EVENT_STOP;
            }
        }

        if (eventType !== Clutter.EventType.SCROLL)
            return Clutter.EVENT_PROPAGATE;

        const configuredPanelAction =
            this._settings.get_string('workspace-scroll-action');

        const scrollOverApp = target &&
            this._taskbarController.hasTarget(target) &&
            (this._settings.get_boolean('application-overflow-enabled') ||
                !this._taskbarHasOverflow());
        if (!this._isFreePanelTarget(target) && !scrollOverApp)
            return Clutter.EVENT_PROPAGATE;
        if (scrollOverApp) {
            this._previews.hideTooltip(false);
            this._previews.hide();
        }

        const panelAction = item
            ? PANEL_SCROLL_ACTION.SWITCH_WORKSPACE
            : configuredPanelAction;
        if (panelAction === PANEL_SCROLL_ACTION.DO_NOTHING)
            return Clutter.EVENT_STOP;
        if (this._workspaceScrollTimeoutId)
            return Clutter.EVENT_STOP;

        if (panelAction === PANEL_SCROLL_ACTION.CHANGE_VOLUME) {
            if (!this._changeVolume(event))
                return Clutter.EVENT_PROPAGATE;
            this._startWorkspaceScrollTimeout();
            return Clutter.EVENT_STOP;
        }

        const [previousDirection, nextDirection] =
            this._getWorkspaceScrollDirections();
        const direction = this._getScrollDirection(
            event,
            previousDirection,
            nextDirection
        );

        if (!direction)
            return Clutter.EVENT_PROPAGATE;

        if (panelAction === PANEL_SCROLL_ACTION.CYCLE_WINDOWS) {
            if (this._onPanelScrolled(direction))
                this._startWorkspaceScrollTimeout(Boolean(item));
            return Clutter.EVENT_STOP;
        }

        const activeWorkspace = global.workspace_manager.get_active_workspace();
        const targetWorkspace = activeWorkspace.get_neighbor(direction);
        if (!targetWorkspace || targetWorkspace === activeWorkspace)
            return Clutter.EVENT_STOP;

        this._startWorkspaceScrollTimeout(Boolean(item));
        Main.wm.actionMoveWorkspace(targetWorkspace);
        return Clutter.EVENT_STOP;
    }

    _getScrollDelay(forApp = false) {
        if (forApp &&
            !this._settings.get_boolean('scroll-icon-follow-panel-delay'))
            return this._settings.get_int('scroll-icon-delay');

        return this._settings.get_int('workspace-scroll-delay');
    }

    _startWorkspaceScrollTimeout(forApp = false) {
        if (this._workspaceScrollTimeoutId) {
            GLib.Source.remove(this._workspaceScrollTimeoutId);
            this._workspaceScrollTimeoutId = 0;
        }
        const scrollDelay = this._getScrollDelay(forApp);
        if (scrollDelay > 0) {
            this._workspaceScrollTimeoutId = GLib.timeout_add(
                GLib.PRIORITY_DEFAULT,
                scrollDelay,
                () => {
                    this._workspaceScrollTimeoutId = 0;
                    return GLib.SOURCE_REMOVE;
                }
            );
        }
    }

    _changeVolume(event) {
        if (event.get_flags() & Clutter.EventFlags.FLAG_POINTER_EMULATED)
            return false;

        const volumeIndicator = this._getQuickSettings()._volumeOutput;
        if (!volumeIndicator)
            return false;

        if (this._scrollDirection.ignoresNaturalScroll) {
            this._stepVolume(volumeIndicator._output, event);
            return true;
        }

        if (SHELL_VERSION >= 51) {
            const direction = event.get_scroll_direction();
            let delta = 0;
            if (direction === Clutter.ScrollDirection.UP)
                delta = -1;
            else if (direction === Clutter.ScrollDirection.DOWN)
                delta = 1;
            else if (direction === Clutter.ScrollDirection.SMOOTH) {
                [, delta] = event.get_scroll_delta();
                if (event.get_scroll_flags() & Clutter.ScrollFlags.INVERTED)
                    delta *= -1;
            }
            volumeIndicator._handleScroll(
                volumeIndicator._output,
                delta
            );
        } else {
            volumeIndicator._handleScrollEvent(
                volumeIndicator._output,
                event
            );
        }

        return true;
    }

    _onQuickSettingsMenuEvent(event) {
        if (event.type() !== Clutter.EventType.SCROLL ||
            !this._scrollDirection.ignoresNaturalScroll ||
            event.get_flags() & Clutter.EventFlags.FLAG_POINTER_EMULATED)
            return Clutter.EVENT_PROPAGATE;

        let slider = null;
        for (let actor = global.stage.get_event_actor(event); actor && !slider; actor = actor.get_parent()) {
            if (actor instanceof Slider.Slider)
                slider = actor;
            else if (SHELL_VERSION < 51 && actor instanceof St.Bin && actor.child instanceof Slider.Slider)
                slider = actor.child;
        }
        if (!slider || !slider.reactive)
            return Clutter.EVENT_PROPAGATE;

        this._stepSlider(slider, event);
        return Clutter.EVENT_STOP;
    }

    _stepVolume(output, event) {
        const changed = this._stepSlider(output.slider, event);
        if (output.mapped || changed)
            output.showOSD();
    }

    _stepSlider(slider, event) {
        const direction = event.get_scroll_direction();
        let nSteps = 0;
        if (direction === Clutter.ScrollDirection.UP) {
            nSteps = 1;
        } else if (direction === Clutter.ScrollDirection.DOWN) {
            nSteps = -1;
        } else if (direction === Clutter.ScrollDirection.SMOOTH) {
            const [, dy] = event.get_scroll_delta();
            nSteps = -dy;
        }
        nSteps *= this._scrollDirection.sign(event);

        if (SHELL_VERSION >= 49)
            return slider.step(nSteps);

        const value = slider.value;
        slider.value = Math.min(Math.max(0, value + nSteps * SLIDER_SCROLL_STEP), slider.maximumValue);
        return slider.value !== value;
    }

    _scrollTaskbar(event) {
        if (this._settings.get_boolean('application-overflow-enabled'))
            return false;

        const adjustment = this._getTaskbarAdjustment();
        const [value, , upper, stepIncrement, , pageSize] =
            adjustment.get_values();
        if (upper <= pageSize + 1)
            return false;

        const increment = Math.max(stepIncrement, 48);
        const delta = getScrollDelta(event, increment) * this._scrollDirection.sign(event);

        if (delta === 0)
            return false;

        adjustment.set_value(value + delta);
        return true;
    }

    _taskbarHasOverflow() {
        const adjustment = this._getTaskbarAdjustment();
        const [, , upper, , , pageSize] = adjustment.get_values();
        return upper > pageSize + 1;
    }

    _getTaskbarAdjustment() {
        return panelIsVertical(this._settings)
            ? this._taskbarBin.vadjustment
            : this._taskbarBin.hadjustment;
    }

    _getWorkspaceScrollDirections() {
        return global.workspace_manager.layout_columns >
            global.workspace_manager.layout_rows
            ? [Meta.MotionDirection.UP, Meta.MotionDirection.DOWN]
            : [Meta.MotionDirection.LEFT, Meta.MotionDirection.RIGHT];
    }

    _getScrollDirection(event, previousDirection, nextDirection) {
        if (event.get_scroll_direction() !== Clutter.ScrollDirection.SMOOTH)
            return this._getDiscreteScrollDirection(event, previousDirection, nextDirection);

        const [dx, dy] = event.get_scroll_delta();
        const delta = (Math.abs(dy) >= Math.abs(dx) ? dy : dx) * this._scrollDirection.sign(event);
        if (delta < -0.1)
            return previousDirection;
        if (delta > 0.1)
            return nextDirection;
        return null;
    }

    _getDiscreteScrollDirection(event, previousDirection, nextDirection) {
        if (this._scrollDirection.sign(event) < 0)
            [previousDirection, nextDirection] = [nextDirection, previousDirection];

        switch (event.get_scroll_direction()) {
        case Clutter.ScrollDirection.UP:
        case Clutter.ScrollDirection.LEFT:
            return previousDirection;
        case Clutter.ScrollDirection.DOWN:
        case Clutter.ScrollDirection.RIGHT:
            return nextDirection;
        }

        return null;
    }

    _openContextMenu(event) {
        const [stageX, stageY] = event.get_coords();
        Main.layoutManager.setDummyCursorGeometry(stageX, stageY, 0, 0);
        this._taskbarController.dropHoverAnimations();
        this._previews.hideTooltip(false);
        this._previews.hide();
        syncMenuArrowSide(this._contextMenu, this._settings);
        openPopupMenu(this._contextMenu);
    }

    _isFreePanelTarget(target) {
        if (!target || (target !== this._panelActor &&
            !this._panelActor.contains(target)))
            return false;

        if (this._taskbarController.hasTarget(target))
            return false;

        for (const box of this._panelBoxes) {
            for (const child of box.get_children()) {
                if (child === this._taskbarContainer)
                    continue;
                if (child === target || child.contains(target))
                    return false;
            }
        }

        return true;
    }
}
