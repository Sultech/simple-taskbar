// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import St from 'gi://St';

import {iconDominantColor} from '../shared/iconColor.js';

const ICON_SIZE = 48;

function iconPixbuf(app, iconTheme) {
    let gicon = app.icon;
    if (gicon instanceof Gio.EmblemedIcon)
        gicon = gicon.get_icon();

    if (gicon instanceof Gio.FileIcon) {
        return GdkPixbuf.Pixbuf.new_from_file_at_scale(
            gicon.get_file().get_path(),
            ICON_SIZE,
            ICON_SIZE,
            true
        );
    }

    if (gicon instanceof Gio.ThemedIcon) {
        const iconInfo = iconTheme.lookup_by_gicon(
            gicon,
            ICON_SIZE,
            St.IconLookupFlags.FORCE_SIZE
        );
        return iconInfo ? iconInfo.load_icon() : null;
    }

    if (gicon instanceof Gio.LoadableIcon) {
        const [stream] = gicon.load(ICON_SIZE, null);
        return GdkPixbuf.Pixbuf.new_from_stream(stream, null);
    }

    return null;
}

export class IconDominantColorCache {
    constructor() {
        this._colors = new Map();
        this._iconTheme = new St.IconTheme();
        St.TextureCache.get_default().connectObject(
            'icon-theme-changed', () => this._colors.clear(),
            this
        );
    }

    destroy() {
        St.TextureCache.get_default().disconnectObject(this);
        this._colors.clear();
        this._colors = null;
        this._iconTheme = null;
    }

    getColor(app) {
        const appId = app.get_id();
        if (this._colors.has(appId))
            return this._colors.get(appId);

        const color = this._extractColor(app);
        this._colors.set(appId, color);
        return color;
    }

    _extractColor(app) {
        // GdkPixbuf loaders and St.IconInfo.load_icon() report failure through
        // a GError, which GJS raises: a .desktop file naming an icon that is
        // not installed would otherwise abort the indicator sync.
        let pixbuf = null;
        try {
            pixbuf = iconPixbuf(app, this._iconTheme);
        } catch (error) {
            console.warn(
                `Simple Taskbar: no icon color for ${app.get_id()}: ` +
                `${error.message}`
            );
            return null;
        }
        if (!pixbuf)
            return null;

        return iconDominantColor(pixbuf);
    }
}
