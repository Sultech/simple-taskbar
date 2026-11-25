// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {DODGE_WINDOW_MODE} from '../shared/autoHideSettings.js';
import {
    addComboRow,
    createSwitchRow,
} from './preferencesWidgets.js';
import {createIntellihideOptionsButton} from './intellihideDialog.js';
import {bindPanelLabels, panelLabel} from './panelLabels.js';
import {addBarPreview, addCardGroup, addIcon} from './panelShapeRows.js';

export function windowDodgeModeChoices() {
    return [
        {
            value: DODGE_WINDOW_MODE.ALL_WINDOWS,
            label: _('All windows'),
        },
        {
            value: DODGE_WINDOW_MODE.FOCUSED_APPLICATION,
            label: _('Only focused application’s windows'),
        },
        {
            value: DODGE_WINDOW_MODE.FOCUSED_WINDOW,
            label: _('Only focused window'),
        },
        {
            value: DODGE_WINDOW_MODE.MAXIMIZED_WINDOWS,
            label: _('Only maximized windows'),
        },
    ];
}

export function addWindowDodgeGroup(
    page,
    settings,
    {
        enabledKey,
        modeKey,
        pointerRevealKey,
        autohideKey,
        autoHideKeys,
        positionKey,
        autohideSwitch,
        visibilityTitle,
        visibilityDescription,
        dodgeSubtitle,
        modeSubtitle,
        pointerRevealSubtitle,
        timingDescriptions,
        edgeReveal,
        dock,
        previewTheme,
        isAvailable = () => true,
        availabilityKeys = [],
        connectSettings,
    }
) {
    addBarPreview(page, settings, connectSettings, {
        dock,
        previewTheme,
        visibility: {autoHideKey: autohideKey, dodgeKey: enabledKey, pointerRevealKey},
    });
    const dodgeGroup = addCardGroup(page, {title: panelLabel(settings, visibilityTitle)});
    dodgeGroup.add(addIcon(autohideSwitch, 'view-reveal-symbolic'));
    const dodgeSwitch = createSwitchRow(settings, {
        key: enabledKey,
        title: _('Enable Dodge Windows'),
    });
    dodgeGroup.add(addIcon(dodgeSwitch, 'view-restore-symbolic'));

    const modeRow = addComboRow(
        dodgeGroup,
        settings,
        {
            key: modeKey,
            title: _('Dodge Windows Mode'),
            choices: windowDodgeModeChoices(),
        },
        connectSettings
    );
    bindPanelLabels(settings, connectSettings, [
        [dodgeGroup.group, 'title', visibilityTitle],
        [dodgeGroup.group, 'tooltip_text', visibilityDescription],
        [dodgeSwitch, 'tooltip_text', dodgeSubtitle],
        [modeRow, 'tooltip_text', modeSubtitle],
    ]);
    addIcon(modeRow, 'focus-windows-symbolic');

    const intellihideOptionsButton = createIntellihideOptionsButton(
        settings,
        pointerRevealKey,
        autohideKey,
        autoHideKeys,
        positionKey,
        edgeReveal,
        {...timingDescriptions, pointerReveal: pointerRevealSubtitle}
    );
    const intellihideOptionsRow = new Adw.ActionRow({
        title: _('Intellihide Options'),
        tooltip_text: _('Pointer reveal, timing and Overview behaviour for auto-hide and dodge windows'),
        activatable_widget: intellihideOptionsButton,
    });
    intellihideOptionsRow.add_suffix(intellihideOptionsButton);
    dodgeGroup.add(addIcon(intellihideOptionsRow, 'preferences-system-time-symbolic'));

    const disableAutoHideWhenDodgeEnabled = () => {
        if (settings.get_boolean(enabledKey) &&
            settings.get_boolean(autohideKey)) {
            settings.set_boolean(autohideKey, false);
        }
    };
    const disableDodgeWhenAutoHideEnabled = () => {
        if (settings.get_boolean(autohideKey) &&
            settings.get_boolean(enabledKey)) {
            settings.set_boolean(enabledKey, false);
        }
    };
    connectSettings(
        settings,
        `changed::${enabledKey}`,
        disableAutoHideWhenDodgeEnabled
    );
    connectSettings(
        settings,
        `changed::${autohideKey}`,
        disableDodgeWhenAutoHideEnabled
    );
    disableAutoHideWhenDodgeEnabled();

    const syncAvailability = () => {
        const available = isAvailable();
        dodgeGroup.group.sensitive = available;
        modeRow.sensitive = available && dodgeSwitch.active;
        intellihideOptionsRow.sensitive = available &&
            (dodgeSwitch.active || settings.get_boolean(autohideKey));
    };
    dodgeSwitch.connect('notify::active', syncAvailability);
    for (const key of [autohideKey, ...availabilityKeys])
        connectSettings(settings, `changed::${key}`, syncAvailability);
    syncAvailability();
}
