// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {createSwitchRow} from './preferencesWidgets.js';
import {
    addBordersGroup,
    addCustomColorRows,
    addThemeRows,
    addTransparencyRows,
} from './panelPreferenceRows.js';
import {
    MAX_PANEL_HEIGHT,
    MIN_PANEL_HEIGHT,
} from '../shared/panelSizing.js';
import {
    bindThicknessLowerBound,
    createPanelThicknessSizing,
} from './panelThicknessSizing.js';
import {
    setDockPosition,
    setPanelPosition,
} from '../shared/panelModeProfiles.js';
import {alternativePanelPosition} from '../shared/panelPositionUtils.js';
import {addSliderRow} from './sliderRow.js';
import {addBarLayoutRows, addBarPreview, addCardGroup, addIcon, addShapeSizeRows} from './panelShapeRows.js';

const DOCK_PANEL_HEIGHT_KEY = 'dock-panel-height';
const DOCK_PANEL_HEIGHT_FOLLOW_KEY = 'dock-panel-height-follow-icon-size';

function syncDockPlacementConflicts(settings, connectSettings, createSettings) {
    const syncPanelPositionConflict = () => {
        if (!settings.get_boolean('dock-mode'))
            return;

        const panelPosition = settings.get_string('panel-position');
        if (settings.get_string('dock-position') !== panelPosition)
            return;

        setDockPosition(
            settings,
            alternativePanelPosition(panelPosition)
        );
    };
    const syncDockPositionConflict = () => {
        if (!settings.get_boolean('dock-mode'))
            return;

        const dockPosition = settings.get_string('dock-position');
        if (settings.get_string('panel-position') !== dockPosition)
            return;

        const panelSettings = createSettings();
        panelSettings.delay();
        setPanelPosition(
            panelSettings,
            alternativePanelPosition(dockPosition)
        );
        panelSettings.apply();
    };
    syncPanelPositionConflict();
    connectSettings(settings, 'changed::panel-position', syncPanelPositionConflict);
    connectSettings(settings, 'changed::dock-mode', syncPanelPositionConflict);
    connectSettings(settings, 'changed::dock-position', syncDockPositionConflict);
}

export function addDockAppearanceGroup({
    sizePage,
    appearancePage,
    settings,
    connectSettings,
    createSettings,
    dockBlurAvailable,
    dockBlurActive,
    previewTheme,
}) {
    syncDockPlacementConflicts(settings, connectSettings, createSettings);
    const barLayout = addBarLayoutRows(sizePage, settings, connectSettings, {
        dock: true,
        previewTheme,
        setPosition: position => setDockPosition(settings, position),
    });

    const dockAvailable = () => settings.get_boolean('dock-mode') &&
        !settings.get_boolean('windows-xp-theme-enabled');

    const {
        followSwitch: dockPanelHeightFollowSwitch,
        followsIcons: dockPanelHeightFollowsIcons,
    } = createPanelThicknessSizing(settings, connectSettings, {
        heightKey: DOCK_PANEL_HEIGHT_KEY,
        followKey: DOCK_PANEL_HEIGHT_FOLLOW_KEY,
        followSubtitle: '',
        isActive: () => settings.get_boolean('dock-mode'),
    });
    const dockPanelHeightRow = addSliderRow(
        barLayout.size,
        settings,
        {
            key: DOCK_PANEL_HEIGHT_KEY,
            title: _('Dock Thickness'),
            subtitle: '',
            lower: MIN_PANEL_HEIGHT,
            upper: MAX_PANEL_HEIGHT,
        },
        connectSettings
    );
    bindThicknessLowerBound(settings, connectSettings, dockPanelHeightRow);
    addIcon(dockPanelHeightRow, 'object-flip-vertical-symbolic');
    barLayout.size.add(addIcon(dockPanelHeightFollowSwitch, 'zoom-fit-best-symbolic'));
    const maximizedGroup = addShapeSizeRows(sizePage, barLayout.size, settings, connectSettings, {dock: true});

    const dockBlurSubtitles = {
        panel: {
            blur: _('Apply Blur My Shell panel blur to the Dock'),
            blocked: _('Disable Blur My Shell panel blur to use this option'),
        },
        dock: {
            blur: _('Apply Blur My Shell dock blur to the Dock'),
            blocked: _('Disable Blur My Shell dock blur to use this option'),
        },
        none: {
            blur: _('This Blur My Shell version cannot blur the Dock'),
            blocked: '',
        },
    };
    const dockBlurMode = () => settings.get_string('blur-my-shell-dock-mode');
    addBarPreview(appearancePage, settings, connectSettings, {dock: true, previewTheme});
    const theme = addCardGroup(appearancePage, {title: _('Theme')});
    const colors = addCardGroup(appearancePage, {title: _('Color and Gradient')});

    const {followSwitch: followSystemThemeSwitch, themeRow: dockThemeRow} = addThemeRows(
        theme, settings, connectSettings, {
            keyPrefix: 'dock-',
            followTooltip: _('Match the active GNOME Shell theme'),
            themeTitle: _('Dock Theme'),
            onFollowChanged: () => {
                syncThemeControls();
                syncCustomColorControls();
            },
        });

    const transparencyCard = addCardGroup(appearancePage, {title: _('Transparency and Blur')});

    const dockPanelBlurSwitch = createSwitchRow(settings, {
        key: 'dock-panel-blur-enabled',
        title: _('Blur Dock with Blur My Shell'),
    });
    const transparency = addTransparencyRows(transparencyCard, settings, connectSettings, {
        keyPrefix: 'dock-',
        switchTooltip: _('Make the Dock background transparent'),
        optionsTitle: _('Dock Dynamic Transparency Options'),
        addAfterSwitch: () => transparencyCard.add(addIcon(dockPanelBlurSwitch, 'weather-fog-symbolic')),
        onChanged: () => syncTransparencyControls(),
    });

    const customColor = addCustomColorRows(colors, settings, connectSettings, {
        keyPrefix: 'dock-',
        switchTitle: _('Custom Dock Color'),
        colorTitle: _('Dock Color'),
        gradientTitle: _('Use Dock Gradient'),
        gradientTooltip: _('Blend the Dock color with a second color'),
        gradientColorTitle: _('Dock Gradient Color'),
        gradientDirectionTitle: _('Dock Gradient Direction'),
        textColorTitle: _('Dock Text Color'),
        textColorSubtitle: _('White text uses the dark Dock theme; black text uses the light Dock theme'),
        onChanged: () => {
            syncThemeControls();
            syncCustomColorControls();
        },
    });

    const bordersGroup = addBordersGroup(appearancePage, settings, connectSettings, {
        keyPrefix: 'dock-',
        tooltip: _('Display a thin border along the Dock’s workspace-facing edge'),
    });

    const syncThemeControls = () => {
        const available = dockAvailable();
        followSystemThemeSwitch.sensitive = available;
        dockThemeRow.sensitive = !followSystemThemeSwitch.active;
    };
    const syncTransparencyControls = () => {
        const blocked = dockBlurActive();
        const available = dockAvailable();
        const {blur: blurSubtitle, blocked: blockedText} = dockBlurSubtitles[dockBlurMode()];
        const blurAvailable = dockBlurAvailable();
        dockPanelBlurSwitch.sensitive = available && blurAvailable;
        dockPanelBlurSwitch.subtitle = blurAvailable ? '' : blurSubtitle;
        dockPanelBlurSwitch.tooltip_text = blurAvailable ? blurSubtitle : null;
        transparency.sync(available, blocked, blockedText);
    };
    const syncCustomColorControls = () => customColor.sync(
        dockAvailable(),
        dockBlurActive(),
        dockBlurSubtitles[dockBlurMode()].blocked
    );
    const groups = [...barLayout.groups, maximizedGroup, theme.group, colors.group, transparencyCard.group, bordersGroup];
    const syncAvailability = () => {
        const available = dockAvailable();
        for (const availableGroup of groups)
            availableGroup.sensitive = available;
        const fullWidthDock = settings.get_boolean('dock-panel-mode');
        dockPanelHeightFollowSwitch.visible = fullWidthDock;
        dockPanelHeightRow.visible = fullWidthDock;
        dockPanelHeightRow.sensitive = !dockPanelHeightFollowsIcons();
        syncThemeControls();
        syncTransparencyControls();
        syncCustomColorControls();
    };

    for (const key of [
        'dock-mode',
        'dock-panel-mode',
        DOCK_PANEL_HEIGHT_FOLLOW_KEY,
        'windows-xp-theme-enabled',
    ]) {
        connectSettings(settings, `changed::${key}`, syncAvailability);
    }
    connectSettings(
        settings,
        'changed::dock-panel-theme-follow-system',
        syncThemeControls
    );
    connectSettings(
        settings,
        'changed::dock-custom-panel-color-enabled',
        syncCustomColorControls
    );
    connectSettings(
        settings,
        'changed::dock-transparency-enabled',
        syncTransparencyControls
    );
    for (const key of ['dock-panel-blur-enabled', 'blur-my-shell-dock-mode']) {
        connectSettings(settings, `changed::${key}`, () => {
            syncTransparencyControls();
            syncCustomColorControls();
        });
    }
    syncAvailability();

    return {
        syncTransparency: syncTransparencyControls,
        syncCustomColor: syncCustomColorControls,
    };
}
