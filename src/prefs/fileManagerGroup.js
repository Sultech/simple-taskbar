// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {isDefaultPanelWithoutDock} from '../shared/panelModeProfiles.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {
    PREVIEW_SELECTED,
    PREVIEW_WINDOW,
    addFeaturePreview,
    drawPreviewPointer,
    drawPreviewScreen,
    drawPreviewText,
} from './featurePreview.js';
import {bindPanelLabels} from './panelLabels.js';
import {PREVIEW_ICON_COLORS, addCardGroup, addCardSwitch} from './panelShapeRows.js';

const BAR = [0.1, 0.1, 0.11];
const MENU = [0.2, 0.2, 0.22];
const FOLDER = [0.36, 0.6, 0.92];

function drawFolderIcon(cr, x, y, size) {
    setColor(cr, FOLDER);
    roundedRectangle(cr, x, y, size * 0.45, size * 0.3, size * 0.08);
    cr.fill();
    roundedRectangle(cr, x, y + size * 0.15, size, size * 0.75, size * 0.12);
    cr.fill();
}

function drawFilesMenu(cr, screen, iconX, barTop, folders) {
    const rowHeight = 14;
    const width = 112;
    const rows = folders ? 2 + folders.length : 2;
    const height = rows * rowHeight + (folders ? 6 : 0) + 10;
    const left = Math.max(screen.x + 6, iconX - width / 2);
    const top = barTop - height - 6;
    roundedRectangle(cr, left, top, width, height, 6);
    setColor(cr, MENU);
    cr.fill();
    let y = top + 5 + rowHeight / 2;
    for (const length of [0.55, 0.4]) {
        roundedRectangle(cr, left + 10, y - 2.5, (width - 20) * length, 5, 2.5);
        setColor(cr, PREVIEW_WINDOW);
        cr.fill();
        y += rowHeight;
    }
    if (!folders)
        return;
    cr.rectangle(left + 6, y - rowHeight / 2 + 2, width - 12, 1);
    setColor(cr, PREVIEW_WINDOW);
    cr.fill();
    y += 6;
    for (const name of folders) {
        drawFolderIcon(cr, left + 10, y - 4, 9);
        drawPreviewText(cr, name, left + 25, y);
        y += rowHeight;
    }
}

function addFileManagerPreview(page, settings, connectSettings) {
    const folders = [_('Home'), _('Documents'), _('Downloads'), _('Pictures')];
    return addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the file manager shortcuts'),
        keys: ['nautilus-places-enabled', 'default-gnome-panel', 'dock-mode'],
        draw: (cr, screen) => {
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
                    drawFolderIcon(cr, x, barTop + 3, icon);
                    roundedRectangle(cr, x - 3, barTop + 1, icon + 6, barHeight - 2, 4);
                    setColor(cr, PREVIEW_SELECTED, 0.35);
                    cr.fill();
                } else {
                    roundedRectangle(cr, x, barTop + 3, icon, icon, 3);
                    setColor(cr, PREVIEW_ICON_COLORS[index % PREVIEW_ICON_COLORS.length]);
                    cr.fill();
                }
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
