// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import Cairo from 'cairo';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {iconDominantColor} from '../shared/iconColor.js';
import {bundledStartIconFile, startButtonGIcon} from '../shared/startIcons.js';

export const PREVIEW_APP_ICONS = {
    editor: ['org.gnome.TextEditor', ['accessories-text-editor']],
    files: ['org.gnome.Nautilus', ['system-file-manager', 'folder']],
    mail: ['org.gnome.Evolution', ['evolution', 'internet-mail', 'mail-unread']],
    settings: ['org.gnome.Settings', ['preferences-system']],
    calculator: ['org.gnome.Calculator', ['accessories-calculator']],
    browser: ['firefox', ['org.gnome.Epiphany', 'web-browser']],
    software: ['org.gnome.Software', ['software-center', 'system-software-install']],
};

export const EXTRA_APP_ICONS = {
    calendar: ['org.gnome.Calendar', ['x-office-calendar']],
    music: ['org.gnome.Music', ['multimedia-audio-player']],
    viewer: ['org.gnome.Loupe', ['image-viewer']],
    weather: ['org.gnome.Weather', []],
    console: ['org.gnome.Console', ['org.gnome.Terminal', 'utilities-terminal']],
    maps: ['org.gnome.Maps', []],
    papers: ['org.gnome.Papers', ['org.gnome.Evince']],
    clocks: ['org.gnome.clocks', []],
    videos: ['org.gnome.Showtime', ['org.gnome.Totem', 'multimedia-video-player']],
    contacts: ['org.gnome.Contacts', []],
    monitor: ['org.gnome.SystemMonitor', []],
    camera: ['org.gnome.Snapshot', []],
    characters: ['org.gnome.Characters', []],
    disks: ['org.gnome.baobab', []],
};

export function createPreviewIconLookup(area, connectSettings, onThemeChanged = () => {}) {
    const theme = Gtk.IconTheme.get_for_display(area.get_display());
    const images = new Map();
    let substitutes = null;
    connectSettings(theme, 'changed', () => {
        images.clear();
        substitutes = null;
        onThemeChanged();
        area.queue_draw();
    });

    const installed = ([name, fallbacks]) => [name, ...fallbacks].some(icon => theme.has_icon(icon));
    const resolve = app => {
        if (!substitutes) {
            const missing = Object.values(PREVIEW_APP_ICONS).filter(sample => !installed(sample));
            const available = Object.values(EXTRA_APP_ICONS).filter(installed);
            substitutes = new Map(missing.map((sample, index) => [sample, available[index] ?? sample]));
        }
        return substitutes.get(app) ?? app;
    };

    return (app, displayedSize) => {
        const size = Math.round(displayedSize);
        const scale = area.scale_factor;
        const direction = area.get_direction();
        const cached = images.get(app);
        if (cached && cached.size === size && cached.scale === scale && cached.direction === direction)
            return cached;

        const [name, fallbacks] = resolve(app);
        const icon = theme.lookup_icon(name, fallbacks, size, scale, direction, Gtk.IconLookupFlags.FORCE_REGULAR);
        const snapshot = new Gtk.Snapshot();
        icon.snapshot(snapshot, size, size);
        const image = {node: snapshot.to_node(), size, scale, direction};
        images.set(app, image);
        return image;
    };
}

function symbolicIconNode(theme, gicon, size, scale, direction, [red, green, blue]) {
    const icon = theme.lookup_by_gicon(gicon, size, scale, direction, 0);
    const snapshot = new Gtk.Snapshot();
    icon.snapshot_symbolic(snapshot, size, size, [new Gdk.RGBA({red, green, blue, alpha: 1})]);
    return snapshot.to_node();
}

export function createStartIconLookup(area, connectSettings, settings) {
    const theme = Gtk.IconTheme.get_for_display(area.get_display());
    const extensionDir = ExtensionPreferences.lookupByURL(import.meta.url).dir;
    let image = null;
    const reset = () => {
        image = null;
        area.queue_draw();
    };
    connectSettings(theme, 'changed', reset);
    for (const key of ['start-button-custom-icon', 'windows-start-menu-enabled'])
        connectSettings(settings, `changed::${key}`, reset);

    return (displayedSize, rgb) => {
        const size = Math.round(displayedSize);
        const scale = area.scale_factor;
        const color = rgb.join(',');
        if (image && image.size === size && image.scale === scale && image.color === color)
            return image;

        const node = symbolicIconNode(theme, startButtonGIcon(settings, extensionDir), size, scale, area.get_direction(), rgb);
        image = {node, size, scale, color};
        return image;
    };
}

export function createStartImagePainter(area) {
    const theme = Gtk.IconTheme.get_for_display(area.get_display());
    const extensionDir = ExtensionPreferences.lookupByURL(import.meta.url).dir;
    const symbolicImages = new Map();
    let xpButton = null;
    return {
        symbolic: (cr, location, {x, y, size}) => {
            const pixels = Math.round(Math.abs(cr.userToDeviceDistance(size, 0)[0]));
            let image = symbolicImages.get(location);
            if (image?.size !== pixels) {
                const gicon = new Gio.FileIcon({file: bundledStartIconFile(extensionDir, location)});
                image = {node: symbolicIconNode(theme, gicon, pixels, 1, area.get_direction(), [1, 1, 1]), size: pixels};
                symbolicImages.set(location, image);
            }
            paintPreviewIcon(cr, image, {x, y, size});
        },
        xpButton: (cr, {x, y, width, height}) => {
            xpButton ??= Cairo.ImageSurface.createFromPNG(
                extensionDir.get_child('icons').get_child('start').get_child('xp').get_child('start-button-normal.png').get_path());
            cr.save();
            cr.translate(x, y);
            cr.scale(width / xpButton.getWidth(), height / xpButton.getHeight());
            cr.setSourceSurface(xpButton, 0, 0);
            cr.paint();
            cr.restore();
        },
    };
}

export function snapToPixel(cr, x, y) {
    const [deviceX, deviceY] = cr.userToDevice(x, y);
    return cr.deviceToUser(Math.round(deviceX), Math.round(deviceY));
}

export function paintPreviewIcon(cr, image, {x, y, size}) {
    cr.save();
    if (Math.abs(size - image.size) <= 0.5) {
        const offset = (size - image.size) / 2;
        cr.translate(...snapToPixel(cr, x + offset, y + offset));
    } else {
        cr.translate(x, y);
        cr.scale(size / image.size, size / image.size);
    }
    image.node.draw(cr);
    cr.restore();
}

export function sampleIconColor({node, size}) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, size, size);
    const cr = new Cairo.Context(surface);
    node.draw(cr);
    cr.$dispose();
    return iconDominantColor(Gdk.pixbuf_get_from_surface(surface, 0, 0, size, size));
}
