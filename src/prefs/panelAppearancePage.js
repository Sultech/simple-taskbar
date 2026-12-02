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
    addBackgroundRows,
    addBordersGroup,
    addThemeCards,
    addTransparencyRows,
} from './panelPreferenceRows.js';
import {createPanelThicknessSizing} from './panelThicknessSizing.js';
import {addSliderRow} from './sliderRow.js';
import {bindPanelLabels} from './panelLabels.js';
import {addBarAxisIcon, addBarLayoutRows, addBarPreview, addCardGroup, addIcon, addShapeSizeRows} from './panelShapeRows.js';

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
            title: _('Thickness'),
            subtitle: '',
            lower: MIN_PANEL_HEIGHT,
            upper: MAX_PANEL_HEIGHT,
            curve: 2,
        },
        connectSettings
    );
    bindPanelLabels(settings, connectSettings, [
        [panelHeightRow, 'tooltip_text', [
            _('Oversized icons shrink automatically when the taskbar is reduced'),
            _('Oversized icons shrink automatically when the panel is reduced'),
        ]],
        [panelHeightFollowSwitch, 'tooltip_text', [
            _('Keep the taskbar only as thick as its icons need'),
            _('Keep the panel only as thick as its icons need'),
        ]],
    ]);
    addBarAxisIcon(panelHeightRow, settings, connectSettings, 'panel-position', ['object-flip-vertical-symbolic', 'object-flip-horizontal-symbolic']);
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
        appAlignmentRow.sensitive = !enabled;
        appAlignmentRow.visible = !dynamicTaskbarEnabled(settings) &&
            (!settings.get_boolean('dock-mode') ||
                settings.get_boolean('dock-panel-mode'));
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
    ])
        connectSettings(settings, `changed::${key}`, syncWindowsXpTheme);
    syncWindowsXpTheme();

    addBarPreview(appearancePage, settings, connectSettings, {dock: false, previewTheme});
    const blockedText = _('Disable Blur My Shell panel blur to use this option');
    const windowsXpEnabled = () => settings.get_boolean('windows-xp-theme-enabled');
    const themeGroup = addThemeCards(appearancePage, settings, connectSettings, {
        keyPrefix: '',
        tooltip: _('System matches the active GNOME Shell theme, independently of application colours'),
    });
    const colors = addCardGroup(appearancePage, {title: _('Background')});
    const customColor = addBackgroundRows(colors, settings, connectSettings, {
        keyPrefix: '',
        textColorTooltip: [
            _('White text uses the dark taskbar theme; black text uses the light taskbar theme'),
            _('White text uses the dark panel theme; black text uses the light panel theme'),
        ],
    });
    const updateCustomPanelColorControls = () =>
        customColor.sync(!windowsXpEnabled(), blurMyShellPanelBlurEnabled(), blockedText);

    const transparencyCard = addCardGroup(appearancePage, {title: _('Transparency')});
    const transparency = addTransparencyRows(transparencyCard, settings, connectSettings, {
        keyPrefix: '',
        switchTooltip: [_('Make the taskbar background transparent'), _('Make the panel background transparent')],
    });
    const updatePanelTransparencyControls = () => {
        transparencyCard.group.sensitive = !windowsXpEnabled();
        transparency.sync(!windowsXpEnabled(), blurMyShellPanelBlurEnabled(), blockedText);
    };

    const syncPanelThemeControls = () => {
        themeGroup.sensitive = !windowsXpEnabled();
        colors.group.sensitive = !windowsXpEnabled();
    };
    connectSettings(settings, 'changed::windows-xp-theme-enabled', () => {
        syncPanelThemeControls();
        updateCustomPanelColorControls();
        updatePanelTransparencyControls();
    });
    syncPanelThemeControls();
    updateCustomPanelColorControls();
    updatePanelTransparencyControls();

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
