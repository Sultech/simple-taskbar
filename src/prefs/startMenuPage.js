// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {panelApplicationSettings} from '../shared/defaultPanelWindowSettings.js';
import {
    START_BUTTON_LOCATION_KEY,
    dynamicTaskbarEnabled,
    panelStartButtonPosition,
    startButtonAlignmentKey,
    startButtonInPanel,
} from '../shared/panelModeSettings.js';
import {
    getStartIconDisplayName,
    StartIconChooserDialog,
} from './startIconChooser.js';
import {bindPanelLabels} from './panelLabels.js';
import {axisPanelPositions} from './panelPositionChoices.js';
import {activePanelPosition} from '../shared/panelPositionUtils.js';
import {SettingsSubpage} from './settingsSubpage.js';
import {startButtonPlaced} from '../shared/startButtonLocation.js';
import {
    addComboRow,
    createBooleanChoiceRow,
    createCheckRow,
    setButtonIcon,
} from './preferencesWidgets.js';
import {addCardGroup, addCardSwitch, addIcon, createCardSwitchExpander} from './panelShapeRows.js';
import {
    DISKS_APP_ID,
    LOGS_APP_ID,
    SETTINGS_APP_ID,
    TERMINAL_APP_IDS,
    findInstalledApp,
    taskManagerCandidates,
} from '../shared/systemApps.js';
import {addSliderRow} from './sliderRow.js';
import {addStartMenuKeybindingRows} from './startMenuKeybindingsGroup.js';
import {addStartMenuAppearanceRows} from './startMenuAppearanceGroup.js';
import {createStartButtonAlignmentRow, startButtonFollowReason, startButtonPositionReason} from './panelItemOptionRows.js';
import {addPageBanner, setUnavailableReason} from './availabilityNotices.js';
import {createStartMenuFolderRows} from './startMenuFoldersGroup.js';
import {addStartMenuFeatureTiles, addStartMenuPreview} from './startMenuPreview.js';

const START_BUTTON_POSITION_KEYS = [
    'taskbar-dynamic',
    'app-alignment',
    'start-button-position',
    'default-panel-start-button-position',
    'default-panel-window-app-alignment',
    'default-panel-show-running-windows',
    'panel-position',
    'dock-mode',
    'dock-panel-mode',
    'default-gnome-panel',
    START_BUTTON_LOCATION_KEY,
];

function effectiveStartButtonPosition(settings) {
    return panelStartButtonPosition(startButtonInPanel(settings) ? panelApplicationSettings(settings) : settings);
}

function addStartButtonRows({window, settings, connectSettings, page, topCard, extensionPath, panelPositions, windowsStartMenuSwitch}) {
    const alignmentCard = addCardGroup(page, {title: _('Start Button Alignment')});
    const appearanceCard = addCardGroup(page, {title: _('Start Button Appearance')});

    const gnomeStartButtonVisibleSwitch = addCardSwitch(topCard, settings, {
        key: 'gnome-start-button-visible',
        title: _('Show App Grid Button'),
        tooltip: _('Show a Start button that opens the GNOME app grid when the Eleven Start Menu is off'),
        iconName: 'view-app-grid-symbolic',
    });
    const startLocationRow = addComboRow(topCard, settings, {
        key: START_BUTTON_LOCATION_KEY,
        title: _('Location'),
        choices: [],
        choicesProvider: () => [
            {value: 'dock', label: settings.get_boolean('dock-mode') ? _('Dock') : _('Hidden')},
            {value: 'panel', label: _('Panel')},
        ],
        choicesChangedKeys: ['dock-mode'],
    }, connectSettings);
    addIcon(startLocationRow, 'mark-location-symbolic');

    const startPositionKey = () => startButtonAlignmentKey(settings, 'start-button-position');
    const followAppAlignmentSwitch = createStartButtonAlignmentRow(settings, connectSettings, {
        title: _('Follow Application Alignment'),
        tooltip_text: _('Move the Start button with the application icons'),
    });
    alignmentCard.add(addIcon(followAppAlignmentSwitch, 'simple-taskbar-icon-alignment-symbolic'));

    const startPositionRow = addComboRow(alignmentCard, settings, {
        key: 'start-button-position',
        getValue: () => dynamicTaskbarEnabled(settings) ? 'center' : settings.get_string(startPositionKey()),
        setValue: value => settings.set_string(startPositionKey(), value),
        title: _('Position'),
        choices: panelPositions,
        choicesProvider: () => axisPanelPositions(
            startButtonInPanel(settings) ? settings.get_string('panel-position') : activePanelPosition(settings),
            panelPositions
        ),
        choicesChangedKeys: [
            'panel-position',
            'dock-position',
            'dock-mode',
            'taskbar-dynamic',
            'default-gnome-panel',
            START_BUTTON_LOCATION_KEY,
            'default-panel-start-button-position',
        ],
    }, connectSettings);
    addIcon(startPositionRow, 'simple-taskbar-position-symbolic');

    const startButtonPaddingRow = addSliderRow(alignmentCard, settings, {
        key: 'start-button-padding',
        title: _('Edge Padding'),
        lower: 0,
        upper: 20,
    }, connectSettings);
    startButtonPaddingRow.tooltip_text = _('Space between the Start button and the panel edge when it sits at either end');
    addIcon(startButtonPaddingRow, 'simple-taskbar-side-padding-symbolic');

    const customIconRow = new Adw.ActionRow({title: _('Icon')});
    const clearCustomIconButton = new Gtk.Button({
        tooltip_text: _('Use the built-in icon'),
        valign: Gtk.Align.CENTER,
    });
    setButtonIcon(clearCustomIconButton, 'edit-clear-symbolic');
    const chooseCustomIconButton = new Gtk.Button({
        label: _('Choose…'),
        valign: Gtk.Align.CENTER,
    });
    customIconRow.add_suffix(clearCustomIconButton);
    customIconRow.add_suffix(chooseCustomIconButton);
    customIconRow.activatable_widget = chooseCustomIconButton;
    appearanceCard.add(addIcon(customIconRow, 'image-x-generic-symbolic'));
    const updateCustomIconRow = () => {
        const location = settings.get_string('start-button-custom-icon');
        customIconRow.subtitle = location ? getStartIconDisplayName(location) : _('Built-in icon');
        clearCustomIconButton.visible = Boolean(location);
    };
    chooseCustomIconButton.connect('clicked', () => {
        new StartIconChooserDialog({extensionPath, settings, parent: window}).present();
    });
    clearCustomIconButton.connect('clicked', () => settings.set_string('start-button-custom-icon', ''));
    connectSettings(settings, 'changed::start-button-custom-icon', updateCustomIconRow);
    updateCustomIconRow();

    addCardSwitch(appearanceCard, settings, {
        key: 'show-start-button-separator',
        title: _('Show Separator'),
        tooltip: _('Show a line between the Start button and applications'),
        iconName: 'simple-taskbar-separator-symbolic',
    });

    const banner = addPageBanner(page.page);
    const syncStartButtonRows = () => {
        const windowsXpTheme = settings.get_boolean('windows-xp-theme-enabled');
        const dockMode = settings.get_boolean('dock-mode');
        const position = effectiveStartButtonPosition(settings);
        const enabled = windowsStartMenuSwitch.active || gnomeStartButtonVisibleSwitch.active;
        const shown = enabled && startButtonPlaced(settings);

        gnomeStartButtonVisibleSwitch.visible = !windowsXpTheme;
        setUnavailableReason(gnomeStartButtonVisibleSwitch,
            windowsStartMenuSwitch.active ? _('Not used while the Eleven Start Menu is on') : '');
        startLocationRow.visible = settings.get_boolean('default-gnome-panel');
        topCard.group.visible = gnomeStartButtonVisibleSwitch.visible || startLocationRow.visible;
        startLocationRow.tooltip_text = dockMode
            ? _('Place the Start button in the Dock or in the panel')
            : _('The Dock is off, so the Start button is hidden unless it is in the panel');

        const positionReason = shown ? startButtonPositionReason(settings) : '';
        const followReason = shown ? startButtonFollowReason(settings) : '';
        setUnavailableReason(followAppAlignmentSwitch, followReason);
        startPositionRow.visible = !followAppAlignmentSwitch.active || Boolean(followReason && !positionReason);
        setUnavailableReason(startPositionRow, positionReason);
        startButtonPaddingRow.visible = position === 'left' || position === 'right';
        setUnavailableReason(startButtonPaddingRow, positionReason);
        for (const card of [alignmentCard, appearanceCard]) {
            card.group.visible = !windowsXpTheme;
            card.group.sensitive = shown;
        }

        if (windowsXpTheme)
            banner.showStyle(false);
        else if (shown)
            banner.show();
        else if (!startButtonPlaced(settings))
            banner.show(_('The Start button is hidden. Set Location to Panel to show it.'));
        else
            banner.show(_('The Start button is hidden. Turn on the Eleven Start Menu or the App Grid Button to show it.'));
    };
    for (const key of [
        ...START_BUTTON_POSITION_KEYS,
        'windows-xp-theme-enabled',
        'gnome-start-button-visible',
        'windows-start-menu-enabled',
        'start-button-follow-app-alignment',
        'default-panel-start-button-follow-app-alignment',
    ])
        connectSettings(settings, `changed::${key}`, syncStartButtonRows);
    followAppAlignmentSwitch.connect('notify::active', syncStartButtonRows);
    windowsStartMenuSwitch.connect('notify::active', syncStartButtonRows);
    syncStartButtonRows();

    return followAppAlignmentSwitch;
}


function addStartMenuOptionRows({settings, connectSettings, card, followAppAlignmentSwitch, needsElevenReason, anyMenuEnabled, onMenuChanged}) {
    const openToRow = createBooleanChoiceRow(settings, {
        key: 'start-menu-open-all-apps',
        title: _('Opens To'),
        tooltip: _('Choose what the Start Menu shows when it opens'),
        labels: [_('Pinned'), _('All Apps')],
    });
    card.add(addIcon(openToRow, 'view-app-grid-symbolic'));
    const allAppsViewRow = createBooleanChoiceRow(settings, {
        key: 'start-menu-app-categories',
        title: _('All Apps View'),
        tooltip: _('List all applications alphabetically or browse them by category'),
        labels: [_('A–Z'), _('Categories')],
    });
    card.add(addIcon(allAppsViewRow, 'view-list-symbolic'));

    const pinnedRow = new Adw.ExpanderRow({
        title: _('Pinned Apps'),
        tooltip_text: _('Choose what appears on the Pinned page'),
    });
    pinnedRow.add_row(createCheckRow(settings, {
        key: 'start-menu-recommended-apps',
        title: _('Recommended Apps'),
        tooltip: _('Display frequently used applications below pinned apps'),
        iconName: 'starred-symbolic',
    }));
    pinnedRow.add_row(createCheckRow(settings, {
        key: 'start-menu-hide-pinned-app-titles',
        title: _('App Names'),
        tooltip: _('Show names below pinned icons; when off, names appear in a tooltip'),
        iconName: 'font-x-generic-symbolic',
        inverted: true,
    }));
    card.add(addIcon(pinnedRow, 'view-pin-symbolic'));

    const bottomBarRow = new Adw.ExpanderRow({
        title: _('Menu Footer'),
        tooltip_text: _('Choose what appears in the strip along the bottom of the Start Menu'),
    });
    bottomBarRow.add_row(createCheckRow(settings, {
        key: 'start-menu-show-profile-picture',
        title: _('Profile Picture'),
        tooltip: _('Use your account picture in the Start Menu'),
        iconName: 'avatar-default-symbolic',
    }));
    bottomBarRow.add_row(createCheckRow(settings, {
        key: 'start-menu-power-options-enabled',
        title: _('Power Options'),
        tooltip: _('Show power actions here instead of in Quick Settings'),
        iconName: 'system-shutdown-symbolic',
    }));
    bottomBarRow.add_row(createCheckRow(settings, {
        key: 'start-menu-show-locations',
        title: _('Folder Shortcuts'),
        tooltip: _('Show selected folders beside the Settings icon'),
        iconName: 'folder-symbolic',
    }));
    const folderRows = createStartMenuFolderRows(settings);
    for (const row of folderRows)
        bottomBarRow.add_row(row);
    card.add(addIcon(bottomBarRow, 'view-more-horizontal-symbolic'));
    const contextMenuRow = createContextMenuRow(settings, connectSettings);
    card.add(contextMenuRow);

    const runningIndicatorsSwitch = addCardSwitch(card, settings, {
        key: 'start-menu-running-indicators',
        title: _('Show Running App Indicators'),
        tooltip: '',
        iconName: 'media-record-symbolic',
    });
    bindPanelLabels(settings, connectSettings, [[runningIndicatorsSwitch, 'tooltip_text', [
        _('Show taskbar-style indicators below running application icons'),
        _('Show panel-style indicators below running application icons'),
    ]]]);
    const centerStartMenuRow = addCardSwitch(card, settings, {
        key: 'start-menu-monitor-centered',
        title: _('Center Start Menu on Monitor'),
        tooltip: _('Place the menu at the true horizontal center instead of over the Start button'),
        iconName: 'simple-taskbar-center-on-screen-symbolic',
    });

    const syncOptionRows = () => {
        const anyMenu = anyMenuEnabled();
        const needsEleven = needsElevenReason();
        const windowsXp = settings.get_boolean('windows-xp-theme-enabled');
        for (const row of [openToRow, allAppsViewRow, bottomBarRow, contextMenuRow])
            setUnavailableReason(row, needsEleven);
        setUnavailableReason(pinnedRow, needsEleven ||
            (settings.get_boolean('start-menu-open-all-apps') ? _('Not used while Opens To is set to All Apps') : ''));
        for (const row of folderRows)
            row.visible = settings.get_boolean('start-menu-show-locations');
        runningIndicatorsSwitch.visible = !windowsXp;
        const centered = effectiveStartButtonPosition(settings) === 'center' ||
            (settings.get_boolean('dock-mode') && !settings.get_boolean('dock-panel-mode') && !startButtonInPanel(settings));
        centerStartMenuRow.visible = !windowsXp;
        setUnavailableReason(centerStartMenuRow, needsEleven ||
            (centered || !anyMenu ? '' : _('Needs the Start button in the center')));
        card.group.sensitive = anyMenu;
    };
    onMenuChanged(syncOptionRows);
    followAppAlignmentSwitch.connect('notify::active', syncOptionRows);
    for (const key of [...START_BUTTON_POSITION_KEYS, 'windows-xp-theme-enabled', 'start-menu-open-all-apps', 'start-menu-show-locations'])
        connectSettings(settings, `changed::${key}`, syncOptionRows);
    syncOptionRows();
}

function contextMenuOptions(settings) {
    const hasInstalledApp = appIds => Boolean(findInstalledApp(appIds, appId => GioUnix.DesktopAppInfo.new(appId)));
    const hasSettingsApp = hasInstalledApp([SETTINGS_APP_ID]);
    return [
        {
            key: 'start-menu-context-installed-apps',
            title: _('Installed Apps'),
            tooltip: _('Open installed applications in Settings'),
            iconName: 'system-software-install-symbolic',
            available: hasSettingsApp,
        },
        {
            key: 'start-menu-context-event-viewer',
            title: _('Event Viewer'),
            tooltip: _('Open system logs'),
            iconName: 'dialog-information-symbolic',
            available: hasInstalledApp([LOGS_APP_ID]),
        },
        {
            key: 'start-menu-context-system',
            title: _('System'),
            tooltip: _('Open system information in Settings'),
            iconName: 'computer-symbolic',
            available: hasSettingsApp,
        },
        {
            key: 'start-menu-context-network',
            title: _('Network Connections'),
            tooltip: _('Open network settings'),
            iconName: 'network-wired-symbolic',
            available: hasSettingsApp,
        },
        {
            key: 'start-menu-context-disk-management',
            title: _('Disk Management'),
            tooltip: _('Open GNOME Disks'),
            iconName: 'drive-harddisk-symbolic',
            available: hasInstalledApp([DISKS_APP_ID]),
        },
        {
            key: 'start-menu-context-terminal',
            title: _('Terminal'),
            tooltip: _('Open the available terminal application'),
            iconName: 'utilities-terminal-symbolic',
            available: hasInstalledApp(TERMINAL_APP_IDS),
        },
        {
            key: 'start-menu-context-task-manager',
            title: _('Task Manager'),
            tooltip: _('Open the configured task manager'),
            iconName: 'power-profile-performance-symbolic',
            available: hasInstalledApp(taskManagerCandidates(settings.get_string('task-manager-app'))),
        },
        {
            key: 'start-menu-context-file-manager',
            title: _('File Explorer'),
            tooltip: _('Open the default file manager'),
            iconName: 'system-file-manager-symbolic',
            available: Boolean(Gio.app_info_get_default_for_type('inode/directory', false)),
        },
        {
            key: 'start-menu-context-run',
            title: _('Run'),
            tooltip: _('Open the Run Command dialog'),
            iconName: 'system-run-symbolic',
            available: true,
        },
        {
            key: 'start-menu-context-show-desktop',
            title: _('Desktop'),
            tooltip: _('Show the desktop'),
            iconName: 'user-desktop-symbolic',
            available: true,
        },
    ];
}

function createContextMenuRow(settings, connectSettings) {
    const row = createCardSwitchExpander(settings, {
        key: 'start-menu-context-menu-enabled',
        title: _('Context Menu Shortcuts'),
        tooltip: _('Add system shortcuts to the menu shown when you right-click the Start button'),
        iconName: 'open-menu-symbolic',
    }, connectSettings);
    for (const {available, ...option} of contextMenuOptions(settings)) {
        if (available)
            row.add_row(createCheckRow(settings, option));
    }
    return row;
}

export function addStartMenuPage({
    window,
    page: startMenuPage,
    section,
    settings,
    connectSettings,
    extensionPath,
    panelPositions,
    blurMyShellPanelBlurEnabled,
    blurMyShellPopupBlurEnabled,
}) {
    const mainPage = {
        page: startMenuPage,
        addGroup: params => {
            const group = new Adw.PreferencesGroup(params);
            startMenuPage.add(group);
            return group;
        },
    };
    const tiles = addStartMenuFeatureTiles(mainPage, settings, connectSettings);
    const windowsStartMenuSwitch = tiles.elevenSwitch;
    const spotlightSwitch = tiles.spotlightSwitch;
    const topCard = addCardGroup(mainPage, {title: _('Start Button')});
    const followAppAlignmentSwitch = addStartButtonRows({
        window,
        settings,
        connectSettings,
        page: mainPage,
        topCard,
        extensionPath,
        panelPositions,
        windowsStartMenuSwitch,
    });
    const elevenEnabled = () => windowsStartMenuSwitch.active && startButtonPlaced(settings);
    const onElevenChanged = callback => {
        windowsStartMenuSwitch.connect('notify::active', callback);
        for (const key of ['default-gnome-panel', 'dock-mode', START_BUTTON_LOCATION_KEY])
            connectSettings(settings, `changed::${key}`, callback);
    };
    const anyMenuEnabled = () => elevenEnabled() || spotlightSwitch.active;
    const needsElevenReason = () => elevenEnabled() || !anyMenuEnabled() ? '' : _('Needs the Eleven Start Menu');
    const onMenuChanged = callback => {
        onElevenChanged(callback);
        spotlightSwitch.connect('notify::active', callback);
    };

    const menuOptionsSubpage = new SettingsSubpage(window, section, {
        title: _('Start Menu Options'),
        subtitle: _('Eleven Start Menu content, context menu, and appearance'),
        iconName: 'view-grid-symbolic',
    });
    const keyboardSubpage = new SettingsSubpage(window, section, {
        title: _('Keyboard Shortcuts'),
        subtitle: _('Start Menu and Spotlight shortcuts'),
        iconName: 'preferences-desktop-keyboard-shortcuts-symbolic',
    });

    const preview = addStartMenuPreview(menuOptionsSubpage, settings, connectSettings);
    const optionsCard = addCardGroup(menuOptionsSubpage, {title: _('Menu Content')});
    addStartMenuOptionRows({
        settings,
        connectSettings,
        card: optionsCard,
        followAppAlignmentSwitch,
        needsElevenReason,
        anyMenuEnabled,
        onMenuChanged,
    });
    const appearanceCard = addCardGroup(menuOptionsSubpage, {title: _('Appearance')});
    const syncStartMenuTransparency = addStartMenuAppearanceRows({
        settings,
        connectSettings,
        card: appearanceCard,
        blurMyShellPanelBlurEnabled,
        blurMyShellPopupBlurEnabled,
    });

    const keyboardCard = addCardGroup(keyboardSubpage, {title: _('Shortcuts')});
    addStartMenuKeybindingRows({
        window,
        settings,
        connectSettings,
        card: keyboardCard,
        anyMenuEnabled,
        needsElevenReason,
        onElevenChanged,
        spotlightSwitch,
    });

    const optionsBanner = addPageBanner(menuOptionsSubpage.page);
    const keyboardBanner = addPageBanner(keyboardSubpage.page);
    const showGeneral = () => window._preferencesLayout.showPage(startMenuPage);
    const syncStartMenuAvailability = () => {
        const available = startButtonPlaced(settings);
        const xpTheme = settings.get_boolean('windows-xp-theme-enabled');
        tiles.elevenTile.sensitive = available && !xpTheme;
        if (xpTheme)
            tiles.elevenTile.tooltip_text = _('Not available with the Windows XP theme');
        else if (!available)
            tiles.elevenTile.tooltip_text = _('Set the Start button Location to Panel to use the Eleven Start Menu');
        else
            tiles.elevenTile.tooltip_text = '';
        preview.visible = anyMenuEnabled();
        appearanceCard.group.sensitive = anyMenuEnabled();
        keyboardCard.group.sensitive = anyMenuEnabled();
        for (const banner of [optionsBanner, keyboardBanner]) {
            if (!anyMenuEnabled())
                banner.show(_('No Start menu is available'), {buttonLabel: _('Open General'), onActivate: showGeneral});
            else if (xpTheme)
                banner.showStyle(false);
            else
                banner.show();
        }
    };
    onMenuChanged(syncStartMenuAvailability);
    connectSettings(settings, 'changed::windows-xp-theme-enabled', syncStartMenuAvailability);
    syncStartMenuAvailability();

    return {
        followAppAlignmentSwitch,
        syncTransparency: syncStartMenuTransparency,
    };
}
