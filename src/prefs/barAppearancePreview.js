// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import Cairo from 'cairo';

import {BLACK, WHITE, parseColor, roundedRectangle, setColor} from './choiceCards.js';
import {dockPanelModeHeight, iconEdgeReserve, panelButtonHoverInset, taskbarPanelHeight} from '../shared/panelSizing.js';
import {DEFAULT_PANEL_BACKGROUND} from '../shared/styleUtils.js';
import {clockLayoutCandidates, gnomeClockText, windowsClockEnabled} from '../shared/panelModeSettings.js';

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

export function previewIconSize(settings, dock, thickness = previewBarThickness(settings, dock)) {
    return Math.min(settings.get_int('icon-size'), thickness - iconEdgeReserve(previewSizingSettings(settings, dock)));
}

export function previewStripCornerRadius(shape, dock, scale = 1) {
    if (shape.floating || shape.dynamic)
        return shape.cornerRadius * scale;
    return dock ? 14 : 8;
}

const LIGHT_BACKGROUND = DEFAULT_PANEL_BACKGROUND.light.map(channel => channel / 255);
const DARK_BACKGROUND = DEFAULT_PANEL_BACKGROUND.dark.map(channel => channel / 255);
const LIGHT_FOREGROUND = [0.12, 0.13, 0.16];
const CLOCK_KEYS = ['clock-format', 'clock-show-seconds', 'clock-show-weekday', 'clock-show-date', 'text-scaling-factor'];
const CLOCK_STYLE_KEYS = [
    'clock-style', 'default-panel-clock-style', 'clock-date-order',
    'panel-height', 'panel-height-follow-icon-size', 'icon-size',
];
const WINDOWS_CLOCK_FONTS = {stacked: [9.75, Pango.Weight.MEDIUM], single: [10.5, Pango.Weight.SEMIBOLD]};
const BASE_DPI = 96;

function clockCandidateFits(context, fontName, candidate, windows, vertical, available) {
    const font = Pango.FontDescription.from_string(fontName);
    font.set_weight(Pango.Weight.BOLD);
    if (windows) {
        const [size, weight] = WINDOWS_CLOCK_FONTS[candidate.stacked ? 'stacked' : 'single'];
        font.set_size(size * Pango.SCALE);
        font.set_weight(weight);
    }
    const layout = Pango.Layout.new(context);
    layout.set_font_description(font);
    const lines = candidate.parts
        ? [...candidate.parts.flatMap((part, index) => index === 0 ? [part] : ['‥', part]), ...candidate.meridiem ? [candidate.meridiem] : []]
        : candidate.lines;
    layout.set_markup(`<span font_features="tnum">${GLib.markup_escape_text(lines.join('\n'), -1)}</span>`, -1);
    const [width, height] = layout.get_pixel_size();
    return (vertical ? width : height) <= available;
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

export function usesLightAppearance(settings, prefix, interfaceSettings) {
    return settings.get_boolean(prefix + 'panel-theme-follow-system')
        ? interfaceSettings.get_string('color-scheme') === 'prefer-light'
        : settings.get_string(prefix + 'panel-theme') === 'light';
}

export function createBarPreviewTheme(settings, connectSettings, {dock, blurActive}) {
    const prefix = dock ? 'dock-' : '';
    const desktopSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const getBoolean = key => settings.get_boolean(prefix + key);
    const getString = key => settings.get_string(prefix + key);
    const redraws = [];
    let getItems = () => null;
    const refresh = () => {
        for (const redraw of redraws)
            redraw();
    };
    const isLight = () => usesLightAppearance(settings, prefix, desktopSettings);
    const foreground = () => isLight() ? LIGHT_FOREGROUND : WHITE;
    const paint = (cr, bar) => {
        const light = isLight();
        const blurred = blurActive();
        const custom = !blurred && getBoolean('custom-panel-color-enabled');
        const defaultColor = light ? LIGHT_BACKGROUND : DARK_BACKGROUND;
        const borderColor = light ? BLACK : WHITE;
        const [color] = custom ? parseColor(getString('custom-panel-color'), [defaultColor]) : [defaultColor];
        const [gradient] = custom && getBoolean('custom-panel-gradient-enabled')
            ? parseColor(getString('custom-panel-gradient-color'), [color]) : [null];
        const transparency = getBoolean('transparency-enabled') ? settings.get_int(prefix + 'transparency-level') : 0;
        const opacity = blurred ? 0.65 : 1 - transparency / 100;
        cr.save();
        roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, bar.radius);
        cr.clip();
        paintBackground(cr, bar, color, opacity, gradient, getString('custom-panel-gradient-direction') === 'horizontal');
        const borderKey = light ? 'panel-border-light-enabled' : 'panel-border-enabled';
        if (getBoolean(borderKey))
            paintBorder(cr, bar, borderColor);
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
    connectSettings(desktopSettings, 'changed::color-scheme', refresh);
    for (const key of CLOCK_KEYS)
        connectSettings(desktopSettings, 'changed::' + key, refresh);
    for (const key of CLOCK_STYLE_KEYS)
        connectSettings(settings, 'changed::' + key, refresh);
    const gtkSettings = Gtk.Settings.get_default();
    connectSettings(gtkSettings, 'notify::gtk-font-name', refresh);
    const text = () => {
        const now = GLib.DateTime.new_now_local();
        return {
            font: gtkSettings.gtk_font_name,
            clock: gnomeClockText(desktopSettings, now),
            clockLayout: vertical => {
                const windows = windowsClockEnabled(settings);
                if (!windows && !vertical)
                    return null;
                const candidates = clockLayoutCandidates(settings, desktopSettings, now, {windows, vertical});
                const context = PangoCairo.FontMap.get_default().create_context();
                PangoCairo.context_set_resolution(context, BASE_DPI * desktopSettings.get_double('text-scaling-factor'));
                const thickness = previewBarThickness(settings, dock);
                const available = thickness - 2 * panelButtonHoverInset(thickness);
                return candidates.find(candidate =>
                    clockCandidateFits(context, gtkSettings.gtk_font_name, candidate, windows, vertical, available)) ??
                    (vertical ? candidates.at(-1) : null);
            },
        };
    };
    const setItems = getter => {
        getItems = getter;
        refresh();
    };
    return {paint, isLight, foreground, text, refresh, items: () => getItems(), setItems, watch: redraw => redraws.push(redraw)};
}
