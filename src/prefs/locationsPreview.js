// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {COMMON_FOLDERS, commonFolderKey} from '../shared/commonFolders.js';
import {BAR_PREVIEW_BACKDROP, previewStripCornerRadius} from './barAppearancePreview.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {barPreviewShape} from './panelShapeRows.js';
import {PREVIEW_APP_ICONS} from './previewIcons.js';

const PREVIEW_PADDING = 10;
const PREVIEW_THICKNESS = 84;
const ICON_SIZE = 30;
const MARKER_SIZE = 14;

function createMinimizedWindowPreview(icon) {
    const marker = new Gtk.DrawingArea({
        content_width: MARKER_SIZE,
        content_height: MARKER_SIZE,
        halign: Gtk.Align.END,
        valign: Gtk.Align.END,
        can_target: false,
    });
    marker.set_draw_func((_area, cr, width, height) => {
        roundedRectangle(cr, 0, 0, width, height, 4);
        setColor(cr, [0.15, 0.16, 0.19]);
        cr.fill();
        roundedRectangle(cr, 3.5, 3.5, width - 7, height - 7, 1);
        cr.moveTo(3.5, 5.5);
        cr.lineTo(width - 3.5, 5.5);
        setColor(cr, [1, 1, 1]);
        cr.setLineWidth(1);
        cr.stroke();
        cr.$dispose();
    });
    const preview = new Gtk.Overlay({
        child: icon,
        tooltip_text: _('Example minimized window'),
    });
    preview.add_overlay(marker);
    return preview;
}

export function addLocationsPreview(page, settings, connectSettings, {prefix, previewTheme, folderLabels}) {
    const dock = prefix === 'dock';
    const group = page.addGroup({});
    const strip = new Gtk.Box({
        spacing: 5,
        halign: Gtk.Align.CENTER,
        valign: Gtk.Align.CENTER,
        margin_top: PREVIEW_PADDING,
        margin_bottom: PREVIEW_PADDING,
        margin_start: PREVIEW_PADDING,
        margin_end: PREVIEW_PADDING,
    });
    const images = [];
    const createPreviewImage = (icon, tooltip = null) => {
        const image = new Gtk.Image({pixel_size: ICON_SIZE, tooltip_text: tooltip});
        images.push({image, icon});
        return image;
    };
    for (const app of [PREVIEW_APP_ICONS.browser, PREVIEW_APP_ICONS.editor, PREVIEW_APP_ICONS.files])
        strip.append(createPreviewImage(app));

    const separator = new Gtk.Separator();
    strip.append(separator);
    const items = [];
    const addItem = (widget, key, filter = () => true) => {
        strip.append(widget);
        items.push({widget, key, filter});
    };
    addItem(createMinimizedWindowPreview(createPreviewImage(PREVIEW_APP_ICONS.calculator)), `${prefix}-show-minimized-windows`);
    for (const folder of COMMON_FOLDERS) {
        const image = createPreviewImage([folder.iconName, ['folder']], folderLabels[folder.id][0]);
        addItem(image, commonFolderKey(folder, 'locations'));
    }
    const mountsKey = `${prefix}-show-mounts`;
    addItem(createPreviewImage(['drive-harddisk', ['drive-removable-media']], _('Example mounted drive')), mountsKey);
    addItem(createPreviewImage(['drive-removable-media', ['drive-harddisk']], _('Example unmounted drive')), mountsKey,
        () => !settings.get_boolean('locations-show-mounted-only'));
    addItem(createPreviewImage(['network-server', ['network-workgroup']], _('Example network volume')), mountsKey,
        () => settings.get_boolean('locations-show-network'));
    addItem(createPreviewImage(['user-trash', ['user-trash-full']], _('Trash')), `${prefix}-show-trash`);

    const background = new Gtk.DrawingArea();
    background.set_draw_func((_area, cr, width, height) => {
        const shape = barPreviewShape(settings, dock);
        const radius = Math.min(previewStripCornerRadius(shape, dock), width / 2, height / 2);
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

    const iconTheme = Gtk.IconTheme.get_for_display(strip.get_display());
    const syncIcons = () => {
        for (const {image, icon: [name, fallbacks]} of images) {
            const paintable = iconTheme.lookup_icon(name, fallbacks, ICON_SIZE, strip.scale_factor,
                strip.get_direction(), Gtk.IconLookupFlags.FORCE_REGULAR);
            image.icon_name = paintable.get_icon_name();
        }
    };
    connectSettings(iconTheme, 'changed', syncIcons);
    syncIcons();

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
        for (const {widget, key, filter} of items)
            widget.visible = enabled && settings.get_boolean(key) && filter();
        separator.visible = settings.get_boolean('show-location-separator') && items.some(({widget}) => widget.visible);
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
