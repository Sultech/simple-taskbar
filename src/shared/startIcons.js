// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gio from 'gi://Gio';

const BUILTIN_START_ICONS = new Map([
    ['builtin:gnome', 'gnome-start-symbolic.svg'],
    ['builtin:eleven', 'eleven-start-symbolic.svg'],
    ['builtin:ten', 'ten-start-symbolic.svg'],
]);

const APP_GRID_ICON_NAME = 'view-app-grid-symbolic';
const DISTRO_LOCATION_PREFIX = 'distro:';
const DISTRO_ICON_FILENAME = /^distro-[a-z0-9-]+\.(?:png|svg)$/;

export function isDistroIconFilename(filename) {
    return DISTRO_ICON_FILENAME.test(filename);
}

export function isBundledStartIcon(location) {
    return BUILTIN_START_ICONS.has(location) ||
        location.startsWith(DISTRO_LOCATION_PREFIX);
}

export function bundledStartIconFile(extensionDir, location) {
    const iconsDir = extensionDir.get_child('icons');
    const builtinFilename = BUILTIN_START_ICONS.get(location);
    if (builtinFilename)
        return iconsDir.get_child('start').get_child(builtinFilename);

    const distroFilename = location.slice(DISTRO_LOCATION_PREFIX.length);
    return isDistroIconFilename(distroFilename)
        ? iconsDir.get_child('distros').get_child(distroFilename)
        : null;
}

function customStartButtonGIcon(settings, extensionDir) {
    const location = settings.get_string('start-button-custom-icon');
    if (!location)
        return null;

    if (location === 'theme:app-grid')
        return new Gio.ThemedIcon({name: APP_GRID_ICON_NAME});
    if (isBundledStartIcon(location)) {
        const file = bundledStartIconFile(extensionDir, location);
        return file ? new Gio.FileIcon({file}) : null;
    }

    const file = location.includes('://')
        ? Gio.File.new_for_uri(location)
        : Gio.File.new_for_path(location);
    return file.query_exists(null) ? new Gio.FileIcon({file}) : null;
}

export function startButtonGIcon(settings, extensionDir) {
    const customIcon = customStartButtonGIcon(settings, extensionDir);
    if (customIcon)
        return customIcon;

    return settings.get_boolean('windows-start-menu-enabled')
        ? new Gio.FileIcon({file: bundledStartIconFile(extensionDir, 'builtin:gnome')})
        : new Gio.ThemedIcon({name: APP_GRID_ICON_NAME});
}
