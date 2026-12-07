// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {START_BUTTON_LOCATION_KEY, usesPanelName} from '../shared/panelModeSettings.js';
import {startButtonInDock} from '../shared/startButtonLocation.js';
import {watchPanelLabels} from './panelLabels.js';
import {addCardSwitch, addIcon} from './panelShapeRows.js';
import {addToggleChoiceRow} from './preferencesWidgets.js';
import {setUnavailableReason} from './availabilityNotices.js';

export function addStartMenuAppearanceRows({settings, connectSettings, card,
    blurMyShellPanelBlurEnabled, blurMyShellPopupBlurEnabled}) {
    const followPanelThemeSwitch = addCardSwitch(card, settings, {
        key: 'start-menu-follow-panel-theme',
        title: _('Match Taskbar Theme'),
        tooltip: '',
        iconName: 'preferences-color-symbolic',
    });

    const startMenuThemeRow = addToggleChoiceRow(card, settings, {
        key: 'start-menu-theme',
        title: _('Start Menu Theme'),
        choices: [
            {value: 'dark', label: _('Dark')},
            {value: 'light', label: _('Light')},
            {value: 'shell', label: _('GNOME Shell')},
        ],
    }, connectSettings);
    startMenuThemeRow.tooltip_text = _('Use a custom appearance or follow the GNOME Shell theme');
    addIcon(startMenuThemeRow, 'weather-clear-night-symbolic');
    const updateStartMenuThemeRow = () => {
        startMenuThemeRow.visible = !followPanelThemeSwitch.active;
    };
    followPanelThemeSwitch.connect('notify::active', updateStartMenuThemeRow);
    updateStartMenuThemeRow();

    const followPanelTransparencySwitch = addCardSwitch(card, settings, {
        key: 'start-menu-follow-panel-transparency',
        title: _('Match Taskbar Transparency'),
        tooltip: '',
        iconName: 'simple-taskbar-transparency-symbolic',
    });
    const barLabels = [
        [followPanelThemeSwitch, 'title',
            [_('Match Taskbar Theme'), _('Match Panel Theme'), _('Match Dock Theme')]],
        [followPanelThemeSwitch, 'tooltip_text', [
            _('Use the taskbar’s effective light or dark appearance'),
            _('Use the panel’s effective light or dark appearance'),
            _('Use the Dock’s effective light or dark appearance'),
        ]],
        [followPanelTransparencySwitch, 'title',
            [_('Match Taskbar Transparency'), _('Match Panel Transparency'), _('Match Dock Transparency')]],
        [followPanelTransparencySwitch, 'tooltip_text', [
            _('Use the taskbar’s configured transparency level'),
            _('Use the panel’s configured transparency level'),
            _('Use the Dock’s configured transparency level'),
        ]],
    ];
    const updateStartMenuTransparencyRow = () => {
        const panelBlur = blurMyShellPanelBlurEnabled();
        const popupBlur = blurMyShellPopupBlurEnabled();
        followPanelTransparencySwitch.visible = !settings.get_boolean('windows-xp-theme-enabled');
        const bar = startButtonInDock(settings) ? 2 : Number(usesPanelName(settings));
        for (const [widget, property, labels] of barLabels)
            widget[property] = labels[bar];
        let reason = '';
        if (panelBlur && popupBlur)
            reason = _('Disable Blur My Shell panel and popup blur to use this option');
        else if (panelBlur)
            reason = _('Disable Blur My Shell panel blur to use this option');
        else if (popupBlur)
            reason = _('Disable Blur My Shell popup blur to use this option');
        setUnavailableReason(followPanelTransparencySwitch, reason);
    };
    connectSettings(settings, `changed::${START_BUTTON_LOCATION_KEY}`, updateStartMenuTransparencyRow);
    watchPanelLabels(settings, connectSettings, updateStartMenuTransparencyRow);

    return updateStartMenuTransparencyRow;
}
