// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import Cairo from 'cairo';

const CARD_MIN_WIDTH = 100;
const CARD_HEIGHT = 104;
const SCREEN_INSET = 5;
const SCREEN_RADIUS = 8;
const RING_WIDTH = 3;
const BAR_THICKNESS = 10;
const PANEL_THICKNESS = 6;
const SHORT_BAR_LENGTH_RATIO = 0.5;
const FLOATING_GAP = 5;
const CARD_SPACING = 12;
const WINDOWS_XP_BLUE = [0.14, 0.37, 0.86];
const WINDOWS_XP_GREEN = [0.24, 0.6, 0.24];
const WINDOWS_10_BAR = [0.05, 0.05, 0.06];
const WINDOWS_10_START = [1, 1, 1];

export function roundedSegment(cr, x, y, width, height, startRadius, endRadius) {
    const start = Math.min(startRadius, width / 2, height / 2);
    const end = Math.min(endRadius, width / 2, height / 2);
    cr.newSubPath();
    cr.arc(x + width - end, y + end, end, -Math.PI / 2, 0);
    cr.arc(x + width - end, y + height - end, end, 0, Math.PI / 2);
    cr.arc(x + start, y + height - start, start, Math.PI / 2, Math.PI);
    cr.arc(x + start, y + start, start, Math.PI, 1.5 * Math.PI);
    cr.closePath();
}

export function roundedRectangle(cr, x, y, width, height, radius) {
    roundedSegment(cr, x, y, width, height, radius, radius);
}

export function setColor(cr, [red, green, blue], alpha = 1) {
    cr.setSourceRGBA(red, green, blue, alpha);
}

export function rgb(color) {
    return [color.red, color.green, color.blue];
}

function screenBounds(width, height) {
    return {
        x: SCREEN_INSET,
        y: SCREEN_INSET,
        width: width - SCREEN_INSET * 2,
        height: height - SCREEN_INSET * 2,
    };
}

function edgeRectangle(screen, edge, thickness, lengthRatio = 1, gap = 0) {
    const horizontal = edge === 'top' || edge === 'bottom';
    const length = (horizontal ? screen.width : screen.height) * lengthRatio;
    const offset = ((horizontal ? screen.width : screen.height) - length) / 2;
    if (edge === 'top')
        return {x: screen.x + offset, y: screen.y + gap, width: length, height: thickness};
    if (edge === 'bottom')
        return {x: screen.x + offset, y: screen.y + screen.height - thickness - gap, width: length, height: thickness};
    if (edge === 'left')
        return {x: screen.x + gap, y: screen.y + offset, width: thickness, height: length};
    return {x: screen.x + screen.width - thickness - gap, y: screen.y + offset, width: thickness, height: length};
}

function barRectangle(screen, edge, {short, floating}) {
    const gap = floating ? FLOATING_GAP : 0;
    const bar = edgeRectangle(screen, edge, BAR_THICKNESS, short ? SHORT_BAR_LENGTH_RATIO : 1, gap);
    if (short || !floating)
        return bar;

    if (edge === 'top' || edge === 'bottom')
        return {...bar, x: bar.x + gap, width: bar.width - gap * 2};
    return {...bar, y: bar.y + gap, height: bar.height - gap * 2};
}

function fillRectangle(cr, {x, y, width, height}, color, alpha = 1, radius = 0) {
    setColor(cr, color, alpha);
    if (radius > 0)
        roundedRectangle(cr, x, y, width, height, radius);
    else
        cr.rectangle(x, y, width, height);
    cr.fill();
}

function drawScreen(cr, width, height, palette, drawContent) {
    const screen = screenBounds(width, height);
    const foreground = rgb(palette.foreground);
    roundedRectangle(cr, screen.x, screen.y, screen.width, screen.height, SCREEN_RADIUS);
    setColor(cr, foreground, 0.08);
    cr.fillPreserve();
    cr.save();
    cr.clip();
    roundedRectangle(cr, screen.x + screen.width * 0.28, screen.y + screen.height * 0.3,
        screen.width * 0.44, screen.height * 0.4, 3);
    setColor(cr, foreground, 0.12);
    cr.fill();
    const highlight = palette.selected
        ? rgb(palette.accent)
        : foreground.map(channel => 0.5 + (channel - 0.5) * 0.25);
    drawContent(screen, foreground, highlight);
    cr.restore();
    if (palette.selected) {
        const inset = RING_WIDTH / 2;
        roundedRectangle(cr, inset, inset, width - RING_WIDTH, height - RING_WIDTH,
            SCREEN_RADIUS + SCREEN_INSET - inset);
        setColor(cr, rgb(palette.accent));
        cr.setLineWidth(RING_WIDTH);
        cr.stroke();
    } else {
        roundedRectangle(cr, screen.x + 0.5, screen.y + 0.5, screen.width - 1, screen.height - 1, SCREEN_RADIUS);
        setColor(cr, foreground, 0.15);
        cr.setLineWidth(1);
        cr.stroke();
    }
}

function drawBar(cr, screen, edge, color, shape) {
    const rounded = shape.short || shape.floating;
    fillRectangle(cr, barRectangle(screen, edge, shape), color, 1, rounded ? BAR_THICKNESS / 2 : 0);
}

function drawTaskbarEdge(edge, getShape = () => ({short: false, floating: false})) {
    return (cr, width, height, palette) => drawScreen(cr, width, height, palette, (screen, _foreground, accent) => {
        drawBar(cr, screen, edge, accent, getShape());
    });
}

function drawDockEdge(edge, panelEdge, getShape) {
    return (cr, width, height, palette) => drawScreen(cr, width, height, palette, (screen, foreground, accent) => {
        const panel = panelEdge();
        if (panel !== edge)
            fillRectangle(cr, edgeRectangle(screen, panel, PANEL_THICKNESS), foreground, 0.3);
        drawBar(cr, screen, edge, accent, getShape());
    });
}

export function drawTaskbarMode(cr, width, height, palette) {
    drawTaskbarEdge('bottom')(cr, width, height, palette);
}

export function drawDockMode(cr, width, height, palette) {
    drawDockEdge('bottom', () => 'top', () => ({short: true, floating: true}))(cr, width, height, palette);
}

const MACOS_ICON_COLORS = [[0.21, 0.52, 0.89], [0.9, 0.38, 0], [0.2, 0.82, 0.48], [0.94, 0.3, 0.4]];

export function drawMacosDockMode(cr, width, height, palette) {
    drawScreen(cr, width, height, palette, (screen, foreground) => {
        fillRectangle(cr, edgeRectangle(screen, 'top', PANEL_THICKNESS), foreground, 0.3);
        const bar = barRectangle(screen, 'bottom', {short: true, floating: true});
        fillRectangle(cr, bar, [1, 1, 1], 1, BAR_THICKNESS / 2);
        roundedRectangle(cr, bar.x, bar.y, bar.width, bar.height, BAR_THICKNESS / 2);
        setColor(cr, foreground, 0.3);
        cr.setLineWidth(0.8);
        cr.stroke();
        const icon = bar.height * 0.6;
        const gap = (bar.width - MACOS_ICON_COLORS.length * icon) / (MACOS_ICON_COLORS.length + 1);
        MACOS_ICON_COLORS.forEach((color, index) => {
            roundedRectangle(cr, bar.x + gap + index * (icon + gap), bar.y + (bar.height - icon) / 2, icon, icon, icon * 0.3);
            setColor(cr, color);
            cr.fill();
        });
    });
}

export function drawDefaultPanelMode(cr, width, height, palette) {
    drawScreen(cr, width, height, palette, (screen, _foreground, accent) => {
        fillRectangle(cr, edgeRectangle(screen, 'top', PANEL_THICKNESS + 1), accent);
    });
}

export function drawWindowsXpMode(cr, width, height, palette) {
    drawScreen(cr, width, height, palette, screen => {
        const bar = edgeRectangle(screen, 'bottom', BAR_THICKNESS + 1);
        fillRectangle(cr, bar, WINDOWS_XP_BLUE);
        const startRadius = bar.height / 2;
        fillRectangle(
            cr,
            {...bar, x: bar.x - startRadius, width: bar.height * 2.4 + startRadius},
            WINDOWS_XP_GREEN,
            1,
            startRadius
        );
    });
}

export function drawWindows10Mode(cr, width, height, palette) {
    drawScreen(cr, width, height, palette, screen => {
        const bar = edgeRectangle(screen, 'bottom', BAR_THICKNESS + 1);
        fillRectangle(cr, bar, WINDOWS_10_BAR);
        fillRectangle(cr, {...bar, width: bar.height * 1.4}, WINDOWS_10_START);
    });
}

export function addChoiceCards(group, {choices, columns, onSelected, connectSettings, buttonGroup = null}) {
    const styleManager = Adw.StyleManager.get_default();
    const container = new Gtk.Grid({
        column_spacing: CARD_SPACING,
        row_spacing: CARD_SPACING,
        column_homogeneous: true,
    });
    const cards = new Map();
    let firstButton = buttonGroup;
    let syncing = false;
    const syncSelection = () => {
        for (const {button, area, label} of cards.values()) {
            if (button.active)
                label.add_css_class('accent');
            else
                label.remove_css_class('accent');
            area.queue_draw();
        }
    };
    for (const [index, {value, label, draw, tooltip = null}] of choices.entries()) {
        const area = new Gtk.DrawingArea({
            content_width: CARD_MIN_WIDTH,
            content_height: CARD_HEIGHT,
            hexpand: true,
        });

        const content = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 8,
            margin_top: 4,
            margin_bottom: 4,
        });
        content.append(area);
        const labelWidget = new Gtk.Label({
            label,
            justify: Gtk.Justification.CENTER,
            wrap: true,
        });
        content.append(labelWidget);

        const button = new Gtk.ToggleButton({
            child: content,
            group: firstButton,
            hexpand: true,
            tooltip_text: tooltip,
            css_classes: ['simple-taskbar-thumbnail'],
        });
        firstButton ??= button;
        area.set_draw_func((widget, cr, width, height) => {
            draw(cr, width, height, {
                foreground: widget.get_color(),
                accent: styleManager.get_accent_color_rgba(),
                selected: button.active,
            });
            cr.$dispose();
        });
        button.connect('toggled', () => {
            syncSelection();
            if (!syncing && button.active)
                onSelected(value);
        });
        cards.set(value, {button, area, label: labelWidget});
        container.attach(button, index % columns, Math.floor(index / columns), 1, 1);
    }
    group.add(container);
    syncSelection();

    const redraw = () => {
        for (const {area} of cards.values())
            area.queue_draw();
    };
    connectSettings(styleManager, 'notify::accent-color', redraw);
    connectSettings(styleManager, 'notify::dark', redraw);

    return {
        firstButton,
        has: value => cards.has(value),
        setActive: value => {
            syncing = true;
            cards.get(value).button.active = true;
            syncing = false;
        },
    };
}

const THEME_COLORS = {
    light: {screen: [0.9, 0.9, 0.92], window: [1, 1, 1], bar: [0.97, 0.97, 0.98]},
    dark: {screen: [0.2, 0.2, 0.22], window: [0.3, 0.3, 0.33], bar: [0.1, 0.1, 0.11]},
};

function paintTheme(cr, screen, colors) {
    fillRectangle(cr, screen, colors.screen);
    fillRectangle(cr, {
        x: screen.x + screen.width * 0.28,
        y: screen.y + screen.height * 0.25,
        width: screen.width * 0.44,
        height: screen.height * 0.4,
    }, colors.window, 1, 3);
    fillRectangle(cr, edgeRectangle(screen, 'bottom', BAR_THICKNESS), colors.bar);
}

export function drawThemeChoice(theme) {
    return (cr, width, height, palette) => drawScreen(cr, width, height, palette, screen => {
        if (theme !== 'system') {
            paintTheme(cr, screen, THEME_COLORS[theme]);
            return;
        }
        paintTheme(cr, screen, THEME_COLORS.light);
        cr.moveTo(screen.x + screen.width, screen.y);
        cr.lineTo(screen.x + screen.width, screen.y + screen.height);
        cr.lineTo(screen.x, screen.y + screen.height);
        cr.closePath();
        cr.clip();
        paintTheme(cr, screen, THEME_COLORS.dark);
    });
}

export function paintHighlightTexture(cr, {x, y, width, height}, {glass, color, radius, horizontal = false}) {
    roundedRectangle(cr, x, y, width, height, radius);
    if (glass) {
        const gradient = horizontal
            ? new Cairo.LinearGradient(x, 0, x + width, 0)
            : new Cairo.LinearGradient(0, y, 0, y + height);
        gradient.addColorStopRGBA(0, ...color, 0.36);
        gradient.addColorStopRGBA(1, ...color, 0.06);
        cr.setSource(gradient);
        cr.fillPreserve();
        setColor(cr, color, 0.34);
        cr.setLineWidth(1);
        cr.stroke();
    } else {
        setColor(cr, color, 0.26);
        cr.fill();
    }
}
