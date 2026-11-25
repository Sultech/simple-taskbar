// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    MAX_PANEL_HEIGHT,
    MIN_PANEL_HEIGHT,
    standardMinimumPanelHeight,
} from '../shared/panelSizing.js';
import {
    applyWindowsXpThemeSettings,
    WINDOWS_XP_ICON_SPACING,
} from '../shared/windowsXpTheme.js';
import {setPanelPosition} from '../shared/panelModeProfiles.js';
import {dynamicTaskbarEnabled} from '../shared/panelModeSettings.js';
import {
    addBordersGroup,
    addCustomColorRows,
    addThemeRows,
    addTransparencyRows,
} from './panelPreferenceRows.js';
import {createPanelThicknessSizing} from './panelThicknessSizing.js';
import {addSliderRow} from './sliderRow.js';
import {bindPanelLabels} from './panelLabels.js';
import {addBarLayoutRows, addBarPreview, addCardGroup, addIcon, addShapeSizeRows} from './panelShapeRows.js';

const PANEL_HEIGHT_FOLLOW_KEY = 'panel-height-follow-icon-size';

export function addPanelAppearancePage({
    sizePage,
    appearancePage,
    settings,
    connectSettings,
    createSettings,
    blurMyShellPanelBlurEnabled,
    previewTheme,
    iconSizeRow,
    iconSpacingRow,
    iconEdgePaddingRow,
    appAlignmentRow,
    combineAppButtonsRow,
    syncLabelSensitivity,
}) {
    const barLayout = addBarLayoutRows(sizePage, settings, connectSettings, {
        dock: false,
        previewTheme,
        setPosition: position => {
            const positionSettings = createSettings();
            positionSettings.delay();
            setPanelPosition(positionSettings, position);
            positionSettings.apply();
        },
    });

    const {
        followSwitch: panelHeightFollowSwitch,
        followsIcons: panelHeightFollowsIcons,
    } = createPanelThicknessSizing(settings, connectSettings, {
        heightKey: 'panel-height',
        followKey: PANEL_HEIGHT_FOLLOW_KEY,
        followSubtitle: '',
        isActive: () => !settings.get_boolean('default-gnome-panel') &&
            !settings.get_boolean('windows-xp-theme-enabled') &&
            !dynamicTaskbarEnabled(settings),
    });

    const panelHeightRow = addSliderRow(
        barLayout.size,
        settings,
        {
            key: 'panel-height',
            title: _('Taskbar Thickness'),
            subtitle: '',
            lower: MIN_PANEL_HEIGHT,
            upper: MAX_PANEL_HEIGHT,
        },
        connectSettings
    );
    bindPanelLabels(settings, connectSettings, [[panelHeightRow, 'title', [_('Taskbar Thickness'), _('Panel Thickness')]]]);
    addIcon(panelHeightRow, 'object-flip-vertical-symbolic');
    barLayout.size.add(addIcon(panelHeightFollowSwitch, 'zoom-fit-best-symbolic'));
    const maximizedGroup = addShapeSizeRows(sizePage, barLayout.size, settings, connectSettings, {
        dock: false,
        highlightAvailable: () => !settings.get_boolean('default-gnome-panel'),
    });
    const syncWindowsXpTheme = () => {
        const enabled = settings.get_boolean(
            'windows-xp-theme-enabled'
        );
        if (enabled) {
            if (settings.get_boolean('default-gnome-panel')) {
                settings.set_boolean(
                    'default-gnome-panel',
                    false
                );
            }
            applyWindowsXpThemeSettings(settings);
        }
        panelHeightRow.get_adjustment().set_lower(
            enabled || settings.get_boolean('default-gnome-panel')
                ? MIN_PANEL_HEIGHT
                : standardMinimumPanelHeight(settings)
        );
        iconSpacingRow.get_adjustment().set_lower(
            enabled ? WINDOWS_XP_ICON_SPACING : 0
        );
        const iconSpacing = settings.get_int('icon-spacing');
        if (iconSpacingRow.get_value() !== iconSpacing)
            iconSpacingRow.set_value(iconSpacing);
        iconSizeRow.sensitive = !enabled;
        iconSpacingRow.sensitive = !enabled;
        iconEdgePaddingRow.sensitive = !enabled;
        const defaultPanel = settings.get_boolean('default-gnome-panel');
        const dynamic = dynamicTaskbarEnabled(settings);
        panelHeightFollowSwitch.visible = !defaultPanel && !dynamic;
        panelHeightRow.visible = !dynamic;
        panelHeightRow.sensitive = !enabled && !panelHeightFollowsIcons();
        for (const group of [...barLayout.groups, maximizedGroup])
            group.sensitive = !enabled;
        appAlignmentRow.sensitive = !enabled && !dynamicTaskbarEnabled(settings) &&
            (!settings.get_boolean('dock-mode') ||
                settings.get_boolean('dock-panel-mode'));
        combineAppButtonsRow.sensitive = true;
        syncLabelSensitivity();
    };
    for (const key of [
        'windows-xp-theme-enabled',
        'taskbar-dynamic',
        'dock-mode',
        'default-gnome-panel',
        'dock-panel-mode',
        'icon-size',
        'icon-spacing',
        'icon-edge-padding',
        'panel-height',
        PANEL_HEIGHT_FOLLOW_KEY,
        'panel-position',
        'panel-button-padding',
        'custom-indicator-colors-enabled',
        'custom-panel-color-enabled',
        'activities-button-position',
        'app-alignment',
        'start-button-position',
        'use-pinned-apps-as-launchers',
        'combine-app-buttons-mode',
        'hide-app-labels',
    ])
        connectSettings(settings, `changed::${key}`, syncWindowsXpTheme);
    syncWindowsXpTheme();

    addBarPreview(appearancePage, settings, connectSettings, {dock: false, previewTheme});
    const theme = addCardGroup(appearancePage, {title: _('Theme')});
    const colors = addCardGroup(appearancePage, {title: _('Color and Gradient')});

    const blockedText = _('Disable Blur My Shell panel blur to use this option');
    const windowsXpEnabled = () => settings.get_boolean('windows-xp-theme-enabled');
    const {followSwitch: followSystemThemeSwitch, themeRow: panelThemeRow} = addThemeRows(
        theme, settings, connectSettings, {
            keyPrefix: '',
            followTooltip: _('Match the active GNOME Shell theme, independently of application colours'),
            themeTitle: [_('Taskbar Theme'), _('Panel Theme')],
            onFollowChanged: () => syncPanelThemeControls(),
        });

    const transparencyCard = addCardGroup(appearancePage, {title: _('Transparency')});
    const transparency = addTransparencyRows(transparencyCard, settings, connectSettings, {
        keyPrefix: '',
        switchTooltip: [_('Make the taskbar background transparent'), _('Make the panel background transparent')],
        optionsTitle: _('Dynamic Transparency Options'),
        onChanged: () => updatePanelTransparencyControls(),
    });
    const updatePanelTransparencyControls = () => {
        transparencyCard.group.sensitive = !windowsXpEnabled();
        transparency.sync(!windowsXpEnabled(), blurMyShellPanelBlurEnabled(), blockedText);
    };
    connectSettings(settings, 'changed::windows-xp-theme-enabled', updatePanelTransparencyControls);
    updatePanelTransparencyControls();

    const customColor = addCustomColorRows(colors, settings, connectSettings, {
        keyPrefix: '',
        switchTitle: [_('Custom Taskbar Color'), _('Custom Panel Color')],
        colorTitle: [_('Taskbar Color'), _('Panel Color')],
        gradientTitle: [_('Use Taskbar Gradient'), _('Use Panel Gradient')],
        gradientTooltip: [_('Blend the taskbar color with a second color'), _('Blend the panel color with a second color')],
        gradientColorTitle: [_('Taskbar Gradient Color'), _('Panel Gradient Color')],
        gradientDirectionTitle: [_('Taskbar Gradient Direction'), _('Panel Gradient Direction')],
        textColorTitle: [_('Taskbar Text Color'), _('Panel Text Color')],
        textColorSubtitle: [
            _('White text uses the dark taskbar theme; black text uses the light taskbar theme'),
            _('White text uses the dark panel theme; black text uses the light panel theme'),
        ],
        onChanged: () => updateCustomPanelColorControls(),
    });
    const updateCustomPanelColorControls = () =>
        customColor.sync(!windowsXpEnabled(), blurMyShellPanelBlurEnabled(), blockedText);
    const syncPanelThemeControls = () => {
        theme.group.sensitive = !windowsXpEnabled();
        colors.group.sensitive = !windowsXpEnabled();
        followSystemThemeSwitch.sensitive = !windowsXpEnabled();
        panelThemeRow.sensitive = !followSystemThemeSwitch.active;
    };
    connectSettings(settings, 'changed::windows-xp-theme-enabled', () => {
        syncPanelThemeControls();
        updateCustomPanelColorControls();
    });
    connectSettings(settings, 'changed::panel-theme-follow-system', syncPanelThemeControls);
    syncPanelThemeControls();
    updateCustomPanelColorControls();

    const bordersGroup = addBordersGroup(appearancePage, settings, connectSettings, {
        keyPrefix: '',
        tooltip: [_('Display a thin border along the taskbar’s workspace-facing edge'), _('Display a thin border along the panel’s workspace-facing edge')],
    });
    const syncPanelBorderControls = () => {
        bordersGroup.sensitive = !windowsXpEnabled();
    };
    connectSettings(settings, 'changed::windows-xp-theme-enabled', syncPanelBorderControls);
    syncPanelBorderControls();

    return {
        syncCustomColor: updateCustomPanelColorControls,
        syncTransparency: updatePanelTransparencyControls,
    };
}
