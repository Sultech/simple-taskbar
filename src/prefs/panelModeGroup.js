// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    PANEL_AXIS_PROFILE_ENABLED_KEYS,
    PANEL_MODE_DEFAULT,
    PANEL_MODE_DOCK,
    PANEL_MODE_MACOS_DOCK,
    PANEL_MODE_TASKBAR,
    PANEL_MODE_WINDOWS_10,
    PANEL_MODE_WINDOWS_XP,
    activeDockMode,
    getRequestedPanelMode,
    initializeDockAxisProfiles,
    setPanelAxisProfilesEnabled,
    setPanelMode,
} from '../shared/panelModeProfiles.js';
import {DefaultPanelWindowSettings} from '../shared/defaultPanelWindowSettings.js';
import {panelIsVertical} from '../shared/panelPositionUtils.js';
import {createApplicationGroupingOptionsButton} from './applicationGroupingDialog.js';
import {bindPanelLabels} from './panelLabels.js';
import {addCardGroup, addCardSwitch, addIcon} from './panelShapeRows.js';
import {addSwitchRow} from './preferencesWidgets.js';
import {SettingsPage} from './settingsSubpage.js';
import {
    addChoiceCards,
    drawDefaultPanelMode,
    drawDockMode,
    drawMacosDockMode,
    drawTaskbarMode,
    drawWindows10Mode,
    drawWindowsXpMode,
} from './choiceCards.js';

const DOCK_MODES = [PANEL_MODE_DOCK, PANEL_MODE_MACOS_DOCK];
const DOCK_DEFAULT_ICON_SIZE = 48;
const DOCK_DEFAULT_ICON_SPACING = 6;
const DOCK_DEFAULT_START_BUTTON_PADDING = 2;

function activeMode(settings) {
    if (settings.get_boolean('dock-mode') || settings.get_boolean('macos-dock-theme-enabled'))
        return activeDockMode(settings);
    return getRequestedPanelMode(settings);
}

function enableDockMode(settings) {
    setPanelMode(settings, PANEL_MODE_DEFAULT);
    if (!settings.get_boolean('dock-mode-initialized')) {
        settings.set_int('icon-size', DOCK_DEFAULT_ICON_SIZE);
        settings.set_int('icon-spacing', DOCK_DEFAULT_ICON_SPACING);
        settings.set_int(
            'start-button-padding',
            DOCK_DEFAULT_START_BUTTON_PADDING
        );
        settings.set_string('dock-position', 'bottom');
        settings.set_boolean('windows-start-menu-enabled', false);
        settings.set_boolean('gnome-start-button-visible', true);
        settings.set_string('combine-app-buttons-mode', 'always');
        settings.set_boolean('use-pinned-apps-as-launchers', false);
        settings.set_boolean('show-pinned-app-separator', true);
        settings.set_boolean('dock-mode-initialized', true);
    }
    settings.set_boolean('dock-mode', true);
    initializeDockAxisProfiles(settings);
}

function applyMode(settings, mode) {
    if (mode === PANEL_MODE_DOCK) {
        enableDockMode(settings);
        return;
    }

    setPanelMode(settings, mode);
    if (mode !== PANEL_MODE_MACOS_DOCK)
        settings.set_boolean('dock-mode', false);
}

export function addModesPage({
    window,
    settings,
    createSettings,
    connectSettings,
}) {
    const modesPage = new SettingsPage(_('Modes'));
    const {page} = modesPage;
    window._preferencesLayout.addSection({
        title: page.title,
        iconName: 'preferences-system-symbolic',
        page,
    });

    const layouts = [
        {
            value: PANEL_MODE_TASKBAR,
            label: _('Taskbar'),
            draw: drawTaskbarMode,
            tooltip: _('Show applications in the taskbar'),
        },
        {
            value: PANEL_MODE_DOCK,
            label: _('Dock'),
            draw: drawDockMode,
            tooltip: _('Keep the GNOME panel and show applications in a separate Dock'),
        },
        {
            value: PANEL_MODE_DEFAULT,
            label: _('Default GNOME Panel'),
            draw: drawDefaultPanelMode,
            tooltip: _('Use the original GNOME panel with optional running window buttons'),
        },
    ];
    const styles = [
        {
            value: PANEL_MODE_WINDOWS_XP,
            label: _('Windows XP'),
            draw: drawWindowsXpMode,
            tooltip: _('Apply a Windows XP-inspired taskbar style'),
        },
        {
            value: PANEL_MODE_WINDOWS_10,
            label: _('Windows 10'),
            draw: drawWindows10Mode,
            tooltip: _('Apply a Windows 10-inspired taskbar style'),
        },
        {
            value: PANEL_MODE_MACOS_DOCK,
            label: _('macOS Dock'),
            draw: drawMacosDockMode,
            tooltip: _('Use a light Dock with magnification, Magic Lamp, and minimized window previews'),
        },
    ];
    const onSelected = mode => {
        if (activeMode(settings) === mode)
            return;

        const modeSettings = createSettings();
        modeSettings.delay();
        applyMode(modeSettings, mode);
        modeSettings.apply();
    };
    const layoutCards = addChoiceCards(modesPage.addGroup({title: _('Layouts')}), {
        choices: layouts,
        columns: 3,
        onSelected,
        connectSettings,
    });
    const styleCards = addChoiceCards(modesPage.addGroup({title: _('Styles')}), {
        choices: styles,
        columns: 3,
        onSelected,
        connectSettings,
        buttonGroup: layoutCards.firstButton,
    });

    const overviewCard = addCardGroup(modesPage, {title: _('Overview')});
    const overviewRows = [false, true].map(dock => {
        const prefix = dock ? 'dock-' : '';
        const hideDashRow = addCardSwitch(overviewCard, settings, {
            key: `${prefix}hide-dash-enabled`,
            title: _('Hide the Dash'),
            tooltip: '',
            iconName: 'view-conceal-symbolic',
        });
        bindPanelLabels(settings, connectSettings, [[hideDashRow, 'tooltip_text', [
            _('Hide the Overview Dash while applications are shown on the taskbar or Dock'),
            _('Hide the Overview Dash while applications are shown on the panel or Dock'),
        ]]]);
        const launchToDesktopRow = addCardSwitch(overviewCard, settings, {
            key: `${prefix}launch-to-desktop-enabled`,
            title: _('Launch to Desktop'),
            tooltip: _('Start the session on the desktop instead of the Overview; applies at the next login'),
            iconName: 'user-desktop-symbolic',
        });
        return {dock, rows: [hideDashRow, launchToDesktopRow]};
    });

    const windowsCard = addCardGroup(modesPage, {title: _('Running Windows')});
    const labelOptionsButton = createApplicationGroupingOptionsButton(new DefaultPanelWindowSettings(settings));
    const {row: windowsRow, toggle: windowsToggle} = addSwitchRow(windowsCard, settings, {
        key: 'default-panel-show-running-windows',
        title: _('Show Running Windows'),
        addSuffix: row => row.add_suffix(labelOptionsButton),
    });
    windowsRow.tooltip_text = _('Show running windows with labels on horizontal default panels');
    addIcon(windowsRow, 'focus-windows-symbolic');

    const profilesCard = addCardGroup(modesPage, {title: _('Orientation')});
    const profileRows = new Map();
    for (const mode of [PANEL_MODE_TASKBAR, PANEL_MODE_DOCK, PANEL_MODE_DEFAULT]) {
        const key = PANEL_AXIS_PROFILE_ENABLED_KEYS[mode];
        const row = new Adw.SwitchRow({
            title: _('Separate Settings When Vertical'),
            tooltip_text: _('Keep one set of settings for the top and bottom edges and another for the left and right edges'),
            active: settings.get_boolean(key),
        });
        profilesCard.add(addIcon(row, 'object-rotate-right-symbolic'));
        let syncingProfile = false;
        row.connect('notify::active', () => {
            if (!syncingProfile && row.active !== settings.get_boolean(key))
                setPanelAxisProfilesEnabled(settings, mode, row.active);
        });
        connectSettings(settings, `changed::${key}`, () => {
            syncingProfile = true;
            row.active = settings.get_boolean(key);
            syncingProfile = false;
        });
        profileRows.set(mode, row);
    }
    profileRows.get(PANEL_MODE_DOCK).title = _('Separate Dock Settings When Vertical');

    const syncModes = () => {
        const current = activeMode(settings);
        const dockMode = DOCK_MODES.includes(current);
        (layoutCards.has(current) ? layoutCards : styleCards).setActive(current);
        for (const {dock, rows} of overviewRows) {
            for (const row of rows)
                row.visible = dock === dockMode;
        }
        const panelWindows = current === PANEL_MODE_DEFAULT || dockMode;
        windowsCard.group.visible = panelWindows && settings.get_boolean('default-gnome-panel') && !panelIsVertical(settings);
        windowsCard.group.title = dockMode ? _('GNOME Panel') : _('Running Windows');
        labelOptionsButton.visible = windowsToggle.active;
        profileRows.get(PANEL_MODE_TASKBAR).visible = current === PANEL_MODE_TASKBAR;
        profileRows.get(PANEL_MODE_DOCK).visible = current === PANEL_MODE_DOCK;
        const defaultProfileRow = profileRows.get(PANEL_MODE_DEFAULT);
        defaultProfileRow.visible = panelWindows;
        defaultProfileRow.title = dockMode ? _('Separate Panel Settings When Vertical') : _('Separate Settings When Vertical');
        profilesCard.group.visible = [...profileRows.values()].some(row => row.visible);
    };
    for (const key of [
        'default-gnome-panel',
        'dock-mode',
        'macos-dock-theme-enabled',
        'windows-xp-theme-enabled',
        'windows-10-theme-enabled',
        'default-panel-show-running-windows',
        'panel-position',
    ])
        connectSettings(settings, `changed::${key}`, syncModes);
    syncModes();
    return page;
}
