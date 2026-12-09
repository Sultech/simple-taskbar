// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {DOCK_AUTO_HIDE_SETTINGS} from '../shared/autoHideSettings.js';
import {createSwitchRow} from './preferencesWidgets.js';
import {addCardGroup, addIcon} from './panelShapeRows.js';
import {addWindowDodgeGroup} from './windowDodgeGroup.js';
import {DOCK_FLOATING_KEYS, dockFloatingEnabled} from '../shared/panelModeSettings.js';

export function addDockBehaviorGroup({visibilityPage, behaviorPage, settings, connectSettings, previewTheme}) {
    const dockAvailable = () => settings.get_boolean('dock-mode') &&
        !settings.get_boolean('windows-xp-theme-enabled');
    addWindowDodgeGroup(
        visibilityPage,
        settings,
        {
            enabledKey: 'dock-dodge-windows-enabled',
            modeKey: 'dock-dodge-windows-mode',
            pointerRevealKey: 'dock-dodge-pointer-reveal-enabled',
            autohideKey: 'dock-autohide-enabled',
            stopWindowsKey: 'dock-stop-windows-enabled',
            stopWindowsTitle: _('Stop Windows at Dock'),
            stopWindowsTooltip: _('Dragged windows stop at the Dock’s edge instead of sliding behind it'),
            autoHideKeys: DOCK_AUTO_HIDE_SETTINGS,
            positionKey: 'dock-position',
            visibilityDescription: _(
                'Choose when the Dock hides and how it is revealed'
            ),
            visibilityTooltip: _(
                'Keep the Dock visible, hide it until the pointer reaches its edge, or hide it while a window overlaps it'
            ),
            modeSubtitle: _('Choose which windows make the Dock hide'),
            pointerRevealSubtitle: _(
                'Let the pointer reveal the hidden Dock at its screen edge'
            ),
            timingDescriptions: {
                reveal: _(
                    'Choose how quickly the pointer brings the Dock back'
                ),
                revealMode: _(
                    'Choose when the Dock appears at the screen edge'
                ),
                hide: _('Choose how soon the Dock hides again'),
                hideDelay: _(
                    'How long the Dock waits after the pointer leaves, in milliseconds'
                ),
            },
            edgeReveal: {
                key: 'dock-edge-reveal-enabled',
                title: _('Limit Reveal to Dock Edge'),
                subtitle: _('Only reveal a floating Dock when the pointer reaches its edge'),
                isAvailable: () => !settings.get_boolean('dock-panel-mode') || dockFloatingEnabled(settings),
                changedKeys: DOCK_FLOATING_KEYS,
            },
            dock: true,
            previewTheme,
            isAvailable: dockAvailable,
            availabilityKeys: ['dock-mode', 'windows-xp-theme-enabled'],
            connectSettings,
        }
    );

    const monitors = addCardGroup(behaviorPage, {title: _('Monitors')});
    const multiMonitorSwitch = createSwitchRow(settings, {
        key: 'dock-multi-monitor-panels',
        title: _('Show Dock on All Monitors'),
    });
    multiMonitorSwitch.tooltip_text = _('Show the Dock on every connected monitor');
    monitors.add(addIcon(multiMonitorSwitch, 'video-joined-displays-symbolic'));

    const syncAvailability = () => {
        monitors.group.sensitive = dockAvailable();
    };
    for (const key of [
        'dock-mode',
        'windows-xp-theme-enabled',
    ]) {
        connectSettings(settings, `changed::${key}`, syncAvailability);
    }
    syncAvailability();
}
