// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';

import Cairo from 'cairo';

import {roundedRectangle, setColor} from './choiceCards.js';
import {dockPanelModeHeight, iconEdgeReserve, taskbarPanelHeight} from '../shared/panelSizing.js';

export const BAR_PREVIEW_BACKDROP = [0.12, 0.1, 0.14];

export function previewBarThickness(settings, dock, iconSize = settings.get_int('icon-size')) {
    if (!dock)
        return taskbarPanelHeight(settings, iconSize);
    if (settings.get_boolean('dock-panel-mode'))
        return dockPanelModeHeight(settings, iconSize);
    const reserve = iconEdgeReserve(settings);
    return iconSize + reserve + reserve % 2 + settings.get_int('dock-highlight-edge-gap') * 2;
}

export function previewSizingSettings(settings, dock) {
    return {
        isDock: dock,
        isDefaultPanelWindows: settings.isDefaultPanelWindows,
        get_boolean: key => key === 'default-gnome-panel' && dock ? false : settings.get_boolean(key),
        get_string: key => settings.get_string(key === 'panel-position' && dock ? 'dock-position' : key),
        get_int: key => settings.get_int(key === 'taskbar-highlight-edge-gap' && dock ? 'dock-highlight-edge-gap' : key),
    };
}

export function previewStripCornerRadius(shape, dock, scale = 1) {
    if (shape.floating || shape.dynamic)
        return shape.cornerRadius * scale;
    return dock ? 14 : 8;
}

const LIGHT_BACKGROUND = [224 / 255, 229 / 255, 238 / 255];
const DARK_BACKGROUND = [24 / 255, 24 / 255, 27 / 255];
const WHITE = [1, 1, 1];
const BLACK = [0, 0, 0];

function readColor(settings, key, fallback) {
    const color = new Gdk.RGBA();
    if (!color.parse(settings.get_string(key)))
        return fallback;
    return [color.red, color.green, color.blue];
}

function paintBackground(cr, bar, color, opacity, gradientColor, horizontal) {
    if (gradientColor) {
        const gradient = new Cairo.LinearGradient(
            bar.x, bar.y, bar.x + (horizontal ? bar.width : 0), bar.y + (horizontal ? 0 : bar.height)
        );
        gradient.addColorStopRGBA(0, ...color, opacity);
        gradient.addColorStopRGBA(1, ...gradientColor, opacity);
        cr.setSource(gradient);
    } else {
        setColor(cr, color, opacity);
    }

    roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
    cr.fill();
}

function paintBorder(cr, bar, foreground) {
    setColor(cr, foreground, 0.2);
    cr.setLineWidth(2);
    if (bar.floating || bar.dynamic) {
        roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
    } else if (bar.horizontal) {
        const y = bar.position === 'top' ? bar.y + bar.height : bar.y;
        cr.moveTo(bar.x, y);
        cr.lineTo(bar.x + bar.width, y);
    } else {
        const x = bar.position === 'left' ? bar.x + bar.width : bar.x;
        cr.moveTo(x, bar.y);
        cr.lineTo(x, bar.y + bar.height);
    }
    cr.stroke();
}

export function usesLightAppearance(settings, prefix, systemDark) {
    return settings.get_boolean(prefix + 'panel-theme-follow-system')
        ? !systemDark
        : settings.get_string(prefix + 'panel-theme') === 'light';
}

export function createBarPreviewTheme(settings, connectSettings, {dock, blurActive}) {
    const prefix = dock ? 'dock-' : '';
    const style = Adw.StyleManager.get_default();
    const getBoolean = key => settings.get_boolean(prefix + key);
    const getString = key => settings.get_string(prefix + key);
    const redraws = [];
    let getItems = () => null;
    const refresh = () => {
        for (const redraw of redraws)
            redraw();
    };
    const isLight = () => usesLightAppearance(settings, prefix, style.dark);
    const paint = (cr, bar) => {
        const light = isLight();
        const blurred = blurActive();
        const custom = !blurred && getBoolean('custom-panel-color-enabled');
        const defaultColor = light ? LIGHT_BACKGROUND : DARK_BACKGROUND;
        const foreground = light ? BLACK : WHITE;
        const color = custom ? readColor(settings, prefix + 'custom-panel-color', defaultColor) : defaultColor;
        const gradient = custom && getBoolean('custom-panel-gradient-enabled')
            ? readColor(settings, prefix + 'custom-panel-gradient-color', color) : null;
        const transparency = getBoolean('transparency-enabled') ? settings.get_int(prefix + 'transparency-level') : 0;
        const opacity = blurred ? 0.65 : 1 - transparency / 100;
        cr.save();
        roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
        cr.clip();
        paintBackground(cr, bar, color, opacity, gradient, getString('custom-panel-gradient-direction') === 'horizontal');
        const borderKey = light ? 'panel-border-light-enabled' : 'panel-border-enabled';
        if (getBoolean(borderKey))
            paintBorder(cr, bar, foreground);
        cr.restore();
    };
    for (const key of [
        'panel-theme-follow-system', 'panel-theme',
        'custom-panel-color-enabled', 'custom-panel-color',
        'custom-panel-gradient-enabled', 'custom-panel-gradient-color', 'custom-panel-gradient-direction',
        'transparency-enabled', 'transparency-level', 'panel-border-enabled', 'panel-border-light-enabled',
    ])
        connectSettings(settings, 'changed::' + prefix + key, refresh);
    if (dock) {
        for (const key of ['dock-panel-blur-enabled', 'blur-my-shell-dock-mode'])
            connectSettings(settings, 'changed::' + key, refresh);
    }
    connectSettings(style, 'notify::dark', refresh);
    const setItems = getter => {
        getItems = getter;
        refresh();
    };
    return {paint, isLight, refresh, items: () => getItems(), setItems, watch: redraw => redraws.push(redraw)};
}
