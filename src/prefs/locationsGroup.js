// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {COMMON_FOLDERS, commonFolderKey} from '../shared/commonFolders.js';
import {addLocationsPreview} from './locationsPreview.js';
import {addCardGroup, addCardSwitch} from './panelShapeRows.js';
import {createCheckRow} from './preferencesWidgets.js';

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

function addLocationItems(card, settings, {prefix, trashTooltip, mountsTooltip}) {
    const labels = commonFolderLabels();
    for (const folder of COMMON_FOLDERS) {
        card.add(createCheckRow(settings, {
            key: commonFolderKey(folder, 'locations'),
            title: labels[folder.id][0],
            tooltip: labels[folder.id][1],
            iconName: `${folder.iconName}-symbolic`,
        }));
    }
    card.add(createCheckRow(settings, {
        key: `${prefix}-show-trash`,
        title: _('Trash'),
        tooltip: trashTooltip,
        iconName: 'user-trash-symbolic',
    }));
    card.add(createCheckRow(settings, {
        key: `${prefix}-show-mounts`,
        title: _('Drives and Volumes'),
        tooltip: mountsTooltip,
        iconName: 'drive-harddisk-symbolic',
    }));
    const driveRows = [
        createCheckRow(settings, {
            key: 'locations-show-mounted-only',
            title: _('Only Mounted Drives'),
            tooltip: _('Hide drives that are connected but not mounted'),
            iconName: 'drive-removable-media-symbolic',
            indented: true,
        }),
        createCheckRow(settings, {
            key: 'locations-show-network',
            title: _('Include Network Volumes'),
            tooltip: _('Include network-mounted locations'),
            iconName: 'network-server-symbolic',
            indented: true,
        }),
    ];
    for (const row of driveRows)
        card.add(row);
    return driveRows;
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
    const locationsRow = addCardSwitch(card, settings, {
        key: `${prefix}-show-locations`,
        title: _('Show Locations'),
        tooltip: locationsTooltip,
        iconName: 'folder-symbolic',
    });
    const optionRows = [
        addCardSwitch(card, settings, {
            key: 'show-location-separator',
            title: _('Show Location Separator'),
            tooltip: _('Show a line between applications and locations'),
            iconName: 'simple-taskbar-separator-symbolic',
        }),
        addCardSwitch(card, settings, {
            key: `${prefix}-show-minimized-windows`,
            title: _('Show Minimized Window Previews'),
            tooltip: _('Show clickable window thumbnails before folders, drives, and Trash'),
            iconName: 'focus-windows-symbolic',
        }),
    ];
    const items = page.addGroup({title: _('Items')});
    const driveRows = addLocationItems(items, settings, {prefix, trashTooltip, mountsTooltip});
    return {
        groups: [card.group, items],
        dependentGroups: [items],
        optionRows,
        locationsRow,
        driveRows,
        mountsKey: `${prefix}-show-mounts`,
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
        const sensitivity = [[taskbar, !defaultPanel && !dockMode && !xpEnabled], [dock, dockMode && !xpEnabled]];
        for (const [scope, sensitive] of sensitivity) {
            for (const group of scope.groups)
                group.sensitive = sensitive;
            for (const widget of [...scope.dependentGroups, ...scope.optionRows])
                widget.visible = scope.locationsRow.active;
            for (const row of scope.driveRows)
                row.visible = settings.get_boolean(scope.mountsKey);
        }
    };
    for (const row of [taskbar.locationsRow, dock.locationsRow])
        row.connect('notify::active', syncAvailability);
    for (const key of [
        'default-gnome-panel',
        'dock-mode',
        'windows-xp-theme-enabled',
        'taskbar-show-mounts',
        'dock-show-mounts',
    ]) {
        connectSettings(settings, `changed::${key}`, syncAvailability);
    }
    syncAvailability();
}
