// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {isDefaultPanelWithoutDock} from '../shared/panelModeProfiles.js';
import {fillRoundedRectangle, setColor} from './choiceCards.js';
import {
    PREVIEW_SELECTED,
    PREVIEW_WINDOW,
    addFeaturePreview,
    drawPreviewFolder,
    drawPreviewPointer,
    drawPreviewScreen,
    drawPreviewText,
} from './featurePreview.js';
import {bindPanelLabels} from './panelLabels.js';
import {addCardGroup, addCardSwitch} from './panelShapeRows.js';
import {PREVIEW_APP_ICONS} from './previewIcons.js';

const BAR = [0.1, 0.1, 0.11];
const MENU = [0.2, 0.2, 0.22];
const FOLDER = [0.36, 0.6, 0.92];

function drawFilesMenu(cr, screen, iconX, barTop, folders) {
    const rowHeight = 14;
    const width = 112;
    const rows = folders ? 2 + folders.length : 2;
    const height = rows * rowHeight + (folders ? 6 : 0) + 10;
    const left = Math.max(screen.x + 6, iconX - width / 2);
    const top = barTop - height - 6;
    fillRoundedRectangle(cr, left, top, width, height, 6, MENU);
    let y = top + 5 + rowHeight / 2;
    for (const length of [0.55, 0.4]) {
        fillRoundedRectangle(cr, left + 10, y - 2.5, (width - 20) * length, 5, 2.5, PREVIEW_WINDOW);
        y += rowHeight;
    }
    if (!folders)
        return;
    cr.rectangle(left + 6, y - rowHeight / 2 + 2, width - 12, 1);
    setColor(cr, PREVIEW_WINDOW);
    cr.fill();
    y += 6;
    for (const name of folders) {
        drawPreviewFolder(cr, left + 10, y - 4, 9, FOLDER);
        drawPreviewText(cr, name, left + 25, y);
        y += rowHeight;
    }
}

function addFileManagerPreview(page, settings, connectSettings) {
    const folders = [_('Home'), _('Documents'), _('Downloads'), _('Pictures')];
    return addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the file manager shortcuts'),
        keys: ['nautilus-places-enabled', 'default-gnome-panel', 'dock-mode'],
        draw: (cr, screen, _width, _height, _pointer, icons) => {
            drawPreviewScreen(cr, screen, {windows: false});
            const barHeight = 18;
            const barTop = screen.y + screen.height - barHeight;
            cr.rectangle(screen.x + 1, barTop, screen.width - 2, barHeight - 1);
            setColor(cr, BAR);
            cr.fill();
            const icon = 12;
            const iconsLeft = screen.x + 12;
            for (let index = 0; index < 4; index++) {
                const x = iconsLeft + index * (icon + 8);
                if (index === 1) {
                    fillRoundedRectangle(cr, x - 3, barTop + 1, icon + 6, barHeight - 2, 4, PREVIEW_SELECTED, 0.35);
                }
                icons(cr, index === 1 ? PREVIEW_APP_ICONS.files : index, x, barTop + 3, icon);
            }
            const filesX = iconsLeft + icon + 8 + icon / 2;
            const places = settings.get_boolean('nautilus-places-enabled') && !isDefaultPanelWithoutDock(settings);
            drawFilesMenu(cr, screen, filesX, barTop, places ? folders : null);
            drawPreviewPointer(cr, filesX + 2, barTop + 6);
        },
    });
}

export function addFileManagerGroup(page, settings, connectSettings) {
    addFileManagerPreview(page, settings, connectSettings);
    const card = addCardGroup(page, {title: _('Files')});
    const placesRow = addCardSwitch(card, settings, {
        key: 'nautilus-places-enabled',
        title: _('Folder Shortcuts in Files'),
        tooltip: '',
        iconName: 'folder-symbolic',
    });
    bindPanelLabels(settings, connectSettings, [[placesRow, 'tooltip_text', [
        _('Show common folders in the menu of the Files icon on the taskbar or Dock'),
        _('Show common folders in the menu of the Files icon on the panel or Dock'),
    ]]]);
    addCardSwitch(card, settings, {
        key: 'super-e-file-manager-enabled',
        title: _('Super+E Opens File Manager'),
        tooltip: _('Open your home folder with the system’s default file manager'),
        iconName: 'input-keyboard-symbolic',
    });

    const syncPlacesRow = () => {
        placesRow.visible = !isDefaultPanelWithoutDock(settings);
    };
    for (const key of ['default-gnome-panel', 'dock-mode'])
        connectSettings(settings, `changed::${key}`, syncPlacesRow);
    syncPlacesRow();
}
