// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {COMMON_FOLDERS, commonFolderKey} from '../shared/commonFolders.js';
import {addLocationsPreview} from './locationsPreview.js';
import {addCardGroup, addIcon} from './panelShapeRows.js';
import {createSwitchRow} from './preferencesWidgets.js';

function commonFolderLabels() {
    return {
        home: [_('Home'), _('Add the Home folder')],
        desktop: [_('Desktop'), _('Add the Desktop folder')],
        documents: [_('Documents'), _('Add the Documents folder')],
        downloads: [_('Downloads'), _('Add the Downloads folder')],
        music: [_('Music'), _('Add the Music folder')],
        pictures: [_('Pictures'), _('Add the Pictures folder')],
        videos: [_('Videos'), _('Add the Videos folder')],
    };
}

export function commonFolderSwitchOptions(prefix) {
    const labels = commonFolderLabels();
    return COMMON_FOLDERS.map(folder => ({
        key: commonFolderKey(folder, prefix),
        title: labels[folder.id][0],
        subtitle: labels[folder.id][1],
    }));
}

function addLocationSwitch(card, settings, {key, title, tooltip, iconName}) {
    const row = createSwitchRow(settings, {key, title});
    row.tooltip_text = tooltip;
    card.add(addIcon(row, iconName));
    return row;
}

function addDriveOptionsGroup(page, settings) {
    const card = addCardGroup(page, {title: _('Drive and Volume Options')});
    card.group.tooltip_text = _('Choose which drives and network volumes appear');
    addLocationSwitch(card, settings, {
        key: 'locations-show-mounted-only',
        title: _('Only Show Mounted Drives'),
        tooltip: _('Hide drives that are connected but not mounted'),
        iconName: 'drive-removable-media-symbolic',
    });
    addLocationSwitch(card, settings, {
        key: 'locations-show-network',
        title: _('Include Network Volumes'),
        tooltip: _('Include network-mounted locations'),
        iconName: 'network-server-symbolic',
    });
    return card.group;
}

function createCommonFoldersRow(settings) {
    const row = new Adw.ExpanderRow({
        title: _('Common Folders'),
        tooltip_text: _('Choose which common folders appear'),
    });
    for (const {subtitle, ...option} of commonFolderSwitchOptions('locations')) {
        const folder = createSwitchRow(settings, option);
        folder.tooltip_text = subtitle;
        row.add_row(folder);
    }
    return addIcon(row, 'folder-open-symbolic');
}

function addScopeLocationsGroup(page, settings, {
    prefix,
    title,
    description,
    locationsTooltip,
    trashTooltip,
    mountsTooltip,
}) {
    const card = addCardGroup(page, {title});
    card.group.tooltip_text = description;
    const locationsRow = addLocationSwitch(card, settings, {
        key: `${prefix}-show-locations`,
        title: _('Show Locations'),
        tooltip: locationsTooltip,
        iconName: 'folder-symbolic',
    });
    const minimizedWindowsRow = addLocationSwitch(card, settings, {
        key: `${prefix}-show-minimized-windows`,
        title: _('Show Minimized Window Previews'),
        tooltip: _('Show clickable window thumbnails before folders, drives, and Trash'),
        iconName: 'window-minimize-symbolic',
    });
    const separatorRow = addLocationSwitch(card, settings, {
        key: 'show-location-separator',
        title: _('Show Location Separator'),
        tooltip: _('Show a line between applications and locations'),
        iconName: 'object-flip-horizontal-symbolic',
    });
    const trashRow = addLocationSwitch(card, settings, {
        key: `${prefix}-show-trash`,
        title: _('Show Trash'),
        tooltip: trashTooltip,
        iconName: 'user-trash-symbolic',
    });
    const mountsRow = addLocationSwitch(card, settings, {
        key: `${prefix}-show-mounts`,
        title: _('Show Drives and Volumes'),
        tooltip: mountsTooltip,
        iconName: 'drive-harddisk-symbolic',
    });
    const foldersRow = createCommonFoldersRow(settings);
    card.add(foldersRow);
    return {
        group: card.group,
        locationsRow,
        mountsRow,
        dependentRows: [minimizedWindowsRow, separatorRow, trashRow, mountsRow, foldersRow],
        driveOptionsGroup: addDriveOptionsGroup(page, settings),
    };
}

export function addLocationsGroup({
    page,
    dockPage,
    settings,
    connectSettings,
    previewThemes,
}) {
    const folderLabels = commonFolderLabels();
    addLocationsPreview(page, settings, connectSettings, {prefix: 'taskbar', previewTheme: previewThemes.panel, folderLabels});
    addLocationsPreview(dockPage, settings, connectSettings, {prefix: 'dock', previewTheme: previewThemes.dock, folderLabels});
    const taskbar = addScopeLocationsGroup(page, settings, {
        prefix: 'taskbar',
        title: _('Taskbar Locations'),
        description: _('Choose which folders, drives, and Trash appear with taskbar applications'),
        locationsTooltip: _('Display selected locations after taskbar applications'),
        trashTooltip: _('Add the Trash to the taskbar'),
        mountsTooltip: _('Add mounted or connected drives to the taskbar'),
    });
    const dock = addScopeLocationsGroup(dockPage, settings, {
        prefix: 'dock',
        title: _('Dock Locations'),
        description: _('Choose which folders, drives, and Trash appear with Dock applications'),
        locationsTooltip: _('Display selected locations after Dock applications'),
        trashTooltip: _('Add the Trash to the Dock'),
        mountsTooltip: _('Add mounted or connected drives to the Dock'),
    });

    const syncAvailability = () => {
        const xpEnabled = settings.get_boolean(
            'windows-xp-theme-enabled'
        );
        const defaultPanel = settings.get_boolean('default-gnome-panel');
        const dockMode = settings.get_boolean('dock-mode');
        if (xpEnabled && taskbar.locationsRow.active)
            taskbar.locationsRow.active = false;
        taskbar.group.sensitive = !defaultPanel && !dockMode && !xpEnabled;
        dock.group.sensitive = dockMode && !xpEnabled;
        const taskbarEnabled = taskbar.group.sensitive && taskbar.locationsRow.active;
        const dockEnabled = dock.group.sensitive && dock.locationsRow.active;
        for (const row of taskbar.dependentRows)
            row.sensitive = taskbarEnabled;
        for (const row of dock.dependentRows)
            row.sensitive = dockEnabled;
        const driveOptionsEnabled =
            (taskbarEnabled && taskbar.mountsRow.active) ||
            (dockEnabled && dock.mountsRow.active);
        taskbar.driveOptionsGroup.sensitive = driveOptionsEnabled;
        dock.driveOptionsGroup.sensitive = driveOptionsEnabled;
    };
    for (const row of [
        taskbar.locationsRow,
        taskbar.mountsRow,
        dock.locationsRow,
        dock.mountsRow,
    ]) {
        row.connect('notify::active', syncAvailability);
    }
    for (const key of [
        'default-gnome-panel',
        'dock-mode',
        'windows-xp-theme-enabled',
    ]) {
        connectSettings(settings, `changed::${key}`, syncAvailability);
    }
    syncAvailability();
}
