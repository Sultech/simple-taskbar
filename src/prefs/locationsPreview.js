// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {COMMON_FOLDERS, commonFolderKey} from '../shared/commonFolders.js';
import {BAR_PREVIEW_BACKDROP} from './barAppearancePreview.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {barPreviewShape} from './panelShapeRows.js';

const PREVIEW_PADDING = 10;
const PREVIEW_THICKNESS = 84;
const ICON_SIZE = 30;

export function addLocationsPreview(page, settings, connectSettings, {prefix, previewTheme, folderLabels}) {
    const dock = prefix === 'dock';
    const group = page.addGroup({title: _('Preview')});
    const strip = new Gtk.Box({
        spacing: 5,
        halign: Gtk.Align.CENTER,
        valign: Gtk.Align.CENTER,
        margin_top: PREVIEW_PADDING,
        margin_bottom: PREVIEW_PADDING,
        margin_start: PREVIEW_PADDING,
        margin_end: PREVIEW_PADDING,
    });
    for (const iconName of ['web-browser-symbolic', 'text-editor-symbolic', 'utilities-terminal-symbolic'])
        strip.append(new Gtk.Image({icon_name: iconName, pixel_size: ICON_SIZE}));

    const separator = new Gtk.Separator();
    strip.append(separator);
    const items = [];
    const addItem = (iconName, label, key, filter = () => true) => {
        const icon = new Gtk.Image({icon_name: iconName, pixel_size: ICON_SIZE, tooltip_text: label});
        strip.append(icon);
        items.push({icon, key, filter});
    };
    addItem('window-restore-symbolic', _('Example minimized window'), `${prefix}-show-minimized-windows`);
    for (const folder of COMMON_FOLDERS)
        addItem(`${folder.iconName}-symbolic`, folderLabels[folder.id][0], commonFolderKey(folder, 'locations'));
    const mountsKey = `${prefix}-show-mounts`;
    addItem('drive-harddisk-symbolic', _('Example mounted drive'), mountsKey);
    addItem('drive-removable-media-symbolic', _('Example unmounted drive'), mountsKey,
        () => !settings.get_boolean('locations-show-mounted-only'));
    addItem('network-server-symbolic', _('Example network volume'), mountsKey,
        () => settings.get_boolean('locations-show-network'));
    addItem('user-trash-symbolic', _('Trash'), `${prefix}-show-trash`);

    const background = new Gtk.DrawingArea();
    background.set_draw_func((_area, cr, width, height) => {
        const shape = barPreviewShape(settings, dock);
        const cornerRadius = shape.floating || shape.dynamic ? shape.cornerRadius : (dock ? 14 : 8);
        const radius = Math.min(cornerRadius, width / 2, height / 2);
        roundedRectangle(cr, 0, 0, width, height, radius);
        setColor(cr, BAR_PREVIEW_BACKDROP);
        cr.fill();
        previewTheme.paint(cr, {...shape, x: 0, y: 0, width, height, radius});
        cr.$dispose();
    });
    const overlay = new Gtk.Overlay({
        child: background,
        valign: Gtk.Align.CENTER,
    });
    overlay.add_overlay(strip);
    overlay.set_measure_overlay(strip, true);
    const preview = new Gtk.ScrolledWindow({
        child: overlay,
        hscrollbar_policy: Gtk.PolicyType.AUTOMATIC,
        vscrollbar_policy: Gtk.PolicyType.NEVER,
        propagate_natural_height: true,
        tooltip_text: _('Shows example applications, minimized windows, and drives'),
    });
    group.add(preview);

    const refreshTheme = () => {
        const light = previewTheme.isLight();
        strip.set_css_classes([light ? 'simple-taskbar-preview-light' : 'simple-taskbar-preview-dark']);
        background.queue_draw();
    };
    const locationsKey = `${prefix}-show-locations`;
    const syncPreview = () => {
        const {horizontal} = barPreviewShape(settings, dock);
        overlay.halign = horizontal ? Gtk.Align.FILL : Gtk.Align.CENTER;
        background.content_width = horizontal ? 0 : PREVIEW_THICKNESS;
        background.content_height = horizontal ? PREVIEW_THICKNESS : 0;
        strip.orientation = horizontal ? Gtk.Orientation.HORIZONTAL : Gtk.Orientation.VERTICAL;
        separator.orientation = horizontal ? Gtk.Orientation.VERTICAL : Gtk.Orientation.HORIZONTAL;
        const enabled = settings.get_boolean(locationsKey);
        for (const {icon, key, filter} of items)
            icon.visible = enabled && settings.get_boolean(key) && filter();
        separator.visible = settings.get_boolean('show-location-separator') && items.some(({icon}) => icon.visible);
        background.queue_draw();
    };
    for (const key of new Set([
        locationsKey, ...items.map(item => item.key),
        'show-location-separator', 'locations-show-mounted-only', 'locations-show-network',
        ...(dock
            ? ['dock-position', 'dock-panel-mode', 'dock-floating', 'dock-panel-mode-floating', 'dock-corner-radius']
            : ['panel-position', 'taskbar-dynamic', 'taskbar-floating', 'taskbar-dynamic-floating', 'taskbar-corner-radius']),
    ]))
        connectSettings(settings, `changed::${key}`, syncPreview);
    previewTheme.watch(refreshTheme);
    refreshTheme();
    syncPreview();
}
