// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {bindBarLabels, bindPanelLabels, panelLabel, watchPanelLabels} from './panelLabels.js';
import {addCardSwitch, addIcon} from './panelShapeRows.js';
import {addToggleChoiceRow} from './preferencesWidgets.js';

export function addStartMenuAppearanceRows({settings, connectSettings, card,
    blurMyShellPanelBlurEnabled, blurMyShellPopupBlurEnabled}) {
    const followPanelThemeSwitch = addCardSwitch(card, settings, {
        key: 'start-menu-follow-panel-theme',
        title: _('Match Taskbar Theme'),
        tooltip: '',
        iconName: 'preferences-color-symbolic',
    });
    bindBarLabels(settings, connectSettings, [
        [followPanelThemeSwitch, 'title', [_('Match Taskbar Theme'), _('Match Panel Theme'), _('Match Dock Theme')]],
    ]);
    bindPanelLabels(settings, connectSettings, [
        [followPanelThemeSwitch, 'tooltip_text', [
            _('Use the taskbar or Dock’s effective light or dark appearance'),
            _('Use the panel or Dock’s effective light or dark appearance'),
        ]],
    ]);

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

    const followPanelTransparencyTooltip = [
        _('Use the taskbar’s configured transparency level'),
        _('Use the panel’s configured transparency level'),
    ];
    const followPanelTransparencySwitch = addCardSwitch(card, settings, {
        key: 'start-menu-follow-panel-transparency',
        title: _('Match Taskbar Transparency'),
        tooltip: panelLabel(settings, followPanelTransparencyTooltip),
        iconName: 'simple-taskbar-transparency-symbolic',
    });
    bindPanelLabels(settings, connectSettings, [
        [followPanelTransparencySwitch, 'title', [_('Match Taskbar Transparency'), _('Match Panel Transparency')]],
    ]);
    const updateStartMenuTransparencyRow = () => {
        const panelBlur = blurMyShellPanelBlurEnabled();
        const popupBlur = blurMyShellPopupBlurEnabled();
        followPanelTransparencySwitch.sensitive = !panelBlur && !popupBlur &&
            !settings.get_boolean('windows-xp-theme-enabled');
        followPanelTransparencySwitch.tooltip_text = panelLabel(settings, followPanelTransparencyTooltip);
        if (panelBlur && popupBlur)
            followPanelTransparencySwitch.subtitle = _('Disable Blur My Shell panel and popup blur to use this option');
        else if (panelBlur)
            followPanelTransparencySwitch.subtitle = _('Disable Blur My Shell panel blur to use this option');
        else if (popupBlur)
            followPanelTransparencySwitch.subtitle = _('Disable Blur My Shell popup blur to use this option');
        else
            followPanelTransparencySwitch.subtitle = '';
    };
    watchPanelLabels(settings, connectSettings, updateStartMenuTransparencyRow);

    return updateStartMenuTransparencyRow;
}
