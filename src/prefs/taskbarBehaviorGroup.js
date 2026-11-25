// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {resolveTaskManagerAppId} from '../shared/systemApps.js';
import {AUTO_HIDE_SETTINGS} from '../shared/autoHideSettings.js';
import {TASKBAR_GEOMETRY_KEYS, taskbarGeometryEnabled} from '../shared/panelModeSettings.js';
import {
    addComboRow,
    createSwitchRow,
} from './preferencesWidgets.js';
import {addWindowDodgeGroup} from './windowDodgeGroup.js';
import {bindPanelLabels} from './panelLabels.js';
import {addCardGroup, addIcon} from './panelShapeRows.js';

export function addTaskbarBehaviorGroup({
    visibilityPage,
    behaviorPage,
    settings,
    connectSettings,
    isolateMonitorsSwitch,
    previewTheme,
}) {
    const panelAutoHideSwitch = createSwitchRow(settings, {
        key: 'panel-autohide-enabled',
        title: _('Auto-hide Taskbar'),
    });
    panelAutoHideSwitch.tooltip_text = _('Reveal the taskbar when the pointer reaches its screen edge');
    addWindowDodgeGroup(
        visibilityPage,
        settings,
        {
            enabledKey: 'panel-dodge-windows-enabled',
            modeKey: 'panel-dodge-windows-mode',
            pointerRevealKey: 'panel-dodge-pointer-reveal-enabled',
            autohideKey: 'panel-autohide-enabled',
            autoHideKeys: AUTO_HIDE_SETTINGS,
            positionKey: 'panel-position',
            autohideSwitch: panelAutoHideSwitch,
            visibilityTitle: [_('Taskbar Auto-hide and Window Dodge'), _('Panel Auto-hide and Window Dodge')],
            visibilityDescription: [_('Choose when the taskbar hides and how it is revealed'), _('Choose when the panel hides and how it is revealed')],
            dodgeSubtitle: [_('Hide the taskbar when a qualifying window overlaps it'), _('Hide the panel when a qualifying window overlaps it')],
            modeSubtitle: [_('Choose which windows make the taskbar hide'), _('Choose which windows make the panel hide')],
            pointerRevealSubtitle: [_('Let the pointer reveal the hidden taskbar at its screen edge'), _('Let the pointer reveal the hidden panel at its screen edge')],
            timingDescriptions: {
                reveal: [_('Choose how quickly the pointer brings the taskbar back'), _('Choose how quickly the pointer brings the panel back')],
                revealMode: [_('Choose when the taskbar appears at the screen edge'), _('Choose when the panel appears at the screen edge')],
                hide: [_('Choose how soon the taskbar hides again'), _('Choose how soon the panel hides again')],
                hideDelay: [_('How long the taskbar waits after the pointer leaves, in milliseconds'), _('How long the panel waits after the pointer leaves, in milliseconds')],
            },
            edgeReveal: {
                key: 'edge-reveal-enabled',
                title: [_('Limit Reveal to Taskbar Edge'), _('Limit Reveal to Panel Edge')],
                subtitle: [
                    _('Only reveal a dynamic or floating taskbar when the pointer reaches its edge'),
                    _('Only reveal a dynamic or floating panel when the pointer reaches its edge'),
                ],
                isAvailable: () => taskbarGeometryEnabled(settings),
                changedKeys: TASKBAR_GEOMETRY_KEYS,
            },
            dock: false,
            previewTheme,
            connectSettings,
        }
    );

    const menus = addCardGroup(behaviorPage, {title: _('Menus and Notifications')});
    const panelMenuClickOnlySwitch = createSwitchRow(settings, {
        key: 'panel-menu-click-only',
        title: _('Taskbar Menus Require Click'),
    });
    panelMenuClickOnlySwitch.tooltip_text = _('Switch between clock, system, and tray menus only when clicked');
    menus.add(addIcon(panelMenuClickOnlySwitch, 'open-menu-symbolic'));

    const notificationBannerSwitch = createSwitchRow(settings, {
        key: 'notification-banner-bottom-end',
        title: _('Taskbar-aligned Notification Banners'),
    });
    notificationBannerSwitch.tooltip_text = _('Follow the taskbar edge and the clock position');
    menus.add(addIcon(notificationBannerSwitch, 'preferences-system-notifications-symbolic'));

    const allTaskManagerApps = Gio.AppInfo.get_all();
    const taskManagerApps = allTaskManagerApps
        .filter(app => app.should_show() && app.get_id())
        .map(app => ({
            value: app.get_id(),
            label: app.get_display_name() ?? app.get_name() ?? app.get_id(),
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
    const configuredTaskManager = settings.get_string(
        'task-manager-app'
    );
    const availableTaskManagerIds = new Set(
        allTaskManagerApps
            .map(app => app.get_id())
            .filter(Boolean)
    );
    const effectiveTaskManager = resolveTaskManagerAppId(
        configuredTaskManager,
        availableTaskManagerIds
    );
    if (!taskManagerApps.some(app =>
        app.value === configuredTaskManager)) {
        taskManagerApps.unshift({
            value: configuredTaskManager,
            label: _('Automatic Fallback'),
        });
    }
    const taskManagerRow = addComboRow(
        menus,
        settings,
        {
            key: 'task-manager-app',
            title: _('Task Manager Application'),
            choices: taskManagerApps,
            initialValue: effectiveTaskManager ?? configuredTaskManager,
            configureDropDown: dropDown => {
                dropDown.expression = Gtk.PropertyExpression.new(
                    Gtk.StringObject.$gtype,
                    null,
                    'string'
                );
                dropDown.search_match_mode =
                    Gtk.StringFilterMatchMode.SUBSTRING;
                dropDown.enable_search = true;
            },
        },
        connectSettings
    );
    taskManagerRow.tooltip_text = _('Application opened from the taskbar context menu');
    addIcon(taskManagerRow, 'preferences-system-symbolic');

    const monitors = addCardGroup(behaviorPage, {title: _('Monitors')});
    const multiMonitorPanelsSwitch = createSwitchRow(settings, {
        key: 'multi-monitor-panels',
        title: _('Show Taskbar on All Monitors'),
    });
    multiMonitorPanelsSwitch.tooltip_text = _('Show Activities, applications, clock, and system menu on every monitor');
    monitors.add(addIcon(multiMonitorPanelsSwitch, 'video-joined-displays-symbolic'));
    bindPanelLabels(settings, connectSettings, [
        [panelAutoHideSwitch, 'title', [_('Auto-hide Taskbar'), _('Auto-hide Panel')]],
        [panelAutoHideSwitch, 'tooltip_text', [
            _('Reveal the taskbar when the pointer reaches its screen edge'),
            _('Reveal the panel when the pointer reaches its screen edge'),
        ]],
        [panelMenuClickOnlySwitch, 'title', [_('Taskbar Menus Require Click'), _('Panel Menus Require Click')]],
        [notificationBannerSwitch, 'title', [_('Taskbar-aligned Notification Banners'), _('Panel-aligned Notification Banners')]],
        [notificationBannerSwitch, 'tooltip_text', [
            _('Follow the taskbar edge and the clock position'),
            _('Follow the panel edge and the clock position'),
        ]],
        [taskManagerRow, 'tooltip_text', [
            _('Application opened from the taskbar context menu'),
            _('Application opened from the panel context menu'),
        ]],
        [multiMonitorPanelsSwitch, 'title', [_('Show Taskbar on All Monitors'), _('Show Panel on All Monitors')]],
    ]);
    const syncMonitorIsolationSensitivity = () => {
        isolateMonitorsSwitch.sensitive =
            settings.get_boolean('multi-monitor-panels');
    };
    connectSettings(
        settings,
        'changed::multi-monitor-panels',
        syncMonitorIsolationSensitivity
    );
    syncMonitorIsolationSensitivity();
}
