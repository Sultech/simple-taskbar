// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import GObject from 'gi://GObject';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {panelLabel} from './panelLabels.js';

import {
    createPreferencesDialogButton,
    PreferencesOptionsDialog,
    createSwitchRow,
} from './preferencesWidgets.js';

const PINNED_APPLICATION_BEHAVIOR_SETTINGS = [
    'super-number-keybindings-enabled',
    'hide-pinned-taskbar-apps',
    'hide-pinned-secondary-monitors',
    'use-pinned-apps-as-launchers',
    'keep-pinned-app-windows-together',
    'hide-unpinned-taskbar-apps',
];

export function createPinnedApplicationBehaviorOptionsButton(settings) {
    return createPreferencesDialogButton(
        settings,
        _('Pinned Application Behavior'),
        PinnedApplicationBehaviorOptionsDialog
    );
}

export const PinnedApplicationBehaviorOptionsDialog = GObject.registerClass(
class PinnedApplicationBehaviorOptionsDialog extends PreferencesOptionsDialog {
    constructor({settings, parent}) {
        super({
            settings,
            parent,
            title: _('Pinned Application Behavior'),
            width: 560,
            height: 580,
        });

        const {addGroup, connectSettings} = this._dialogContent;
        const applicationsGroup = addGroup({
            title: _('Pinned and Running Applications'),
            description: settings.get_boolean('dock-mode') ? _('Control which applications appear on the Dock') : panelLabel(settings, [
                _('Control which applications appear on the taskbar'),
                _('Control which applications appear on the panel'),
            ]),
        });

        const hidePinnedAppsSwitch = createSwitchRow(settings, {
            key: 'hide-pinned-taskbar-apps',
            title: _('Hide Pinned Applications'),
            subtitle: settings.get_boolean('dock-mode') ? _('Show pinned Dock applications only while they are running') : panelLabel(settings, [
                _('Show pinned taskbar applications only while they are running'),
                _('Show pinned panel applications only while they are running'),
            ]),
        });
        applicationsGroup.add(hidePinnedAppsSwitch);

        const hidePinnedSecondarySwitch = createSwitchRow(settings, {
            key: 'hide-pinned-secondary-monitors',
            title: _('Hide Pinned Applications on Secondary Monitors'),
            subtitle: _(
                'Show pinned applications only on the primary monitor'
            ),
        });
        applicationsGroup.add(hidePinnedSecondarySwitch);

        const hideUnpinnedAppsSwitch = createSwitchRow(settings, {
            key: 'hide-unpinned-taskbar-apps',
            title: _('Hide Unpinned Applications'),
            subtitle: _(
                'Show only pinned applications and their running windows'
            ),
        });
        applicationsGroup.add(hideUnpinnedAppsSwitch);

        const pinnedAppsAsLaunchersSwitch = createSwitchRow(settings, {
            key: 'use-pinned-apps-as-launchers',
            title: _('Use Pinned Apps as Application Launchers'),
            subtitle: _(
                'Keep pinned applications as launchers and show running applications separately'
            ),
        });
        applicationsGroup.add(pinnedAppsAsLaunchersSwitch);

        const keepPinnedWindowsTogetherSwitch = createSwitchRow(settings, {
            key: 'keep-pinned-app-windows-together',
            title: _('Keep Pinned Application Windows Together'),
            subtitle: _(
                'Show every window of a pinned application beside it instead of with the running applications, when Combine Application Windows is Only When Full or Never'
            ),
        });
        applicationsGroup.add(keepPinnedWindowsTogetherSwitch);
        applicationsGroup.add(createSwitchRow(settings, {
            key: 'super-number-keybindings-enabled',
            title: _('Super+Number Shortcuts'),
            subtitle: _('Open pinned applications with Super+1 through Super+9'),
        }));

        const syncApplicationBehaviorSensitivity = () => {
            const enabled = !settings.get_boolean('windows-xp-theme-enabled');
            pinnedAppsAsLaunchersSwitch.sensitive = enabled;
            hideUnpinnedAppsSwitch.sensitive = enabled;
            keepPinnedWindowsTogetherSwitch.sensitive = enabled &&
                !settings.get_boolean('use-pinned-apps-as-launchers') &&
                settings.get_string('combine-app-buttons-mode') !== 'always';
        };
        for (const key of [
            'windows-xp-theme-enabled',
            'use-pinned-apps-as-launchers',
            'combine-app-buttons-mode',
        ])
            connectSettings(settings, `changed::${key}`, syncApplicationBehaviorSensitivity);
        syncApplicationBehaviorSensitivity();
    }

    _resetKeys() {
        return PINNED_APPLICATION_BEHAVIOR_SETTINGS;
    }
}
);
