// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

export const WHITE = [1, 1, 1];
export const BLACK = [0, 0, 0];

const CARD_MIN_WIDTH = 100;
const CARD_HEIGHT = 104;
const SCREEN_INSET = 5;
const SCREEN_RADIUS = 8;
const RING_WIDTH = 3;
const BAR_THICKNESS = 10;
const START_BAR_THICKNESS = 15;
const START_BAR_ICON_SIZE = 8;
const START_BAR_ICON_LIFT = 1;
const WINDOWS_XP_BAR_THICKNESS = 12;
const TOP_PANEL_THICKNESS = 9;
const DOCK_GAP = 4;
const DOCK_ICON_COUNT = 5;
const ICON_GAP = 0.45;
const BAR_EDGE_PADDING = 6;
const CARD_SPACING = 12;
const SCENE_WINDOW = [0.97, 0.97, 0.98];
const SCENE_TEXT = [0.78, 0.79, 0.82];
const DARK_BAR = [0.12, 0.12, 0.14];
const LIGHT_BAR = [0.96, 0.96, 0.97];
const WINDOWS_XP_BLUE = [[0.2, 0.45, 0.92], [0.1, 0.3, 0.78]];
const WINDOWS_XP_START_RATIO = 100 / 32;
const WINDOWS_XP_TRAY_RATIO = 0.78;
const WINDOWS_XP_QUICK_LAUNCH_SIZE = 6;
const WINDOWS_XP_BUTTON_WIDTH = 30;
const WINDOWS_XP_BUTTON = [0.24, 0.52, 0.96];
const WINDOWS_XP_TRAY = [0.1, 0.55, 0.92];
const MODE_WALLPAPERS = {
    taskbar: [[0.16, 0.42, 0.78], [0.1, 0.62, 0.7]],
    dock: [[0.42, 0.22, 0.55], [0.9, 0.45, 0.3]],
    default: [[0.24, 0.34, 0.55], [0.4, 0.56, 0.84]],
    windowsXp: [[0.35, 0.62, 0.95], [0.38, 0.68, 0.3]],
    windows10: [[0.12, 0.32, 0.68], [0.26, 0.6, 0.92]],
    macos: [[0.55, 0.3, 0.7], [0.95, 0.55, 0.45]],
};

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

export function parseColor(value, fallback = [BLACK, 0]) {
    const color = new Gdk.RGBA();
    return color.parse(value) ? [[color.red, color.green, color.blue], color.alpha] : fallback;
}

export function fillRoundedRectangle(cr, x, y, width, height, radius, color, alpha = 1) {
    roundedRectangle(cr, x, y, width, height, radius);
    setColor(cr, color, alpha);
    cr.fill();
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

function edgeRectangle(screen, edge, thickness) {
    const y = edge === 'top' ? screen.y : screen.y + screen.height - thickness;
    return {x: screen.x, y, width: screen.width, height: thickness};
}

function fillRectangle(cr, {x, y, width, height}, color, alpha = 1, radius = 0) {
    setColor(cr, color, alpha);
    if (radius > 0)
        roundedRectangle(cr, x, y, width, height, radius);
    else
        cr.rectangle(x, y, width, height);
    cr.fill();
}

function strokeScreen(cr, screen, palette) {
    if (palette.selected) {
        const offset = RING_WIDTH / 2 - 1;
        roundedRectangle(cr, screen.x - offset, screen.y - offset, screen.width + offset * 2, screen.height + offset * 2,
            SCREEN_RADIUS + offset);
        setColor(cr, rgb(palette.accent));
        cr.setLineWidth(RING_WIDTH);
    } else {
        roundedRectangle(cr, screen.x + 0.5, screen.y + 0.5, screen.width - 1, screen.height - 1, SCREEN_RADIUS);
        setColor(cr, rgb(palette.foreground), 0.3);
        cr.setLineWidth(1);
    }
    cr.stroke();
}

function drawScreen(cr, width, height, palette, drawContent) {
    const screen = screenBounds(width, height);
    const foreground = rgb(palette.foreground);
    roundedRectangle(cr, screen.x, screen.y, screen.width, screen.height, SCREEN_RADIUS);
    setColor(cr, foreground, 0.08);
    cr.fillPreserve();
    cr.save();
    cr.clip();
    drawContent(screen);
    cr.restore();
    strokeScreen(cr, screen, palette);
}

function fillGradient(cr, {x, y, width, height}, [top, bottom]) {
    const gradient = new Cairo.LinearGradient(x, y, x + width * 0.3, y + height);
    gradient.addColorStopRGB(0, ...top);
    gradient.addColorStopRGB(1, ...bottom);
    cr.rectangle(x, y, width, height);
    cr.setSource(gradient);
    cr.fill();
}

function drawSceneWindow(cr, screen, topInset, bottomInset) {
    const space = screen.height - topInset - bottomInset;
    const width = screen.width * 0.5;
    const height = space * 0.62;
    const x = screen.x + (screen.width - width) / 2;
    const y = screen.y + topInset + (space - height) / 2;
    fillRectangle(cr, {x: x + 1, y: y + 2, width, height}, BLACK, 0.18, 4);
    fillRectangle(cr, {x, y, width, height}, SCENE_WINDOW, 1, 4);
    for (let index = 0; index < 3; index++)
        fillRectangle(cr, {x: x + width - 6 - index * 5, y: y + 3, width: 3, height: 3}, SCENE_TEXT, 1, 1.5);
    for (const [row, length] of [[0.32, 0.6], [0.48, 0.75], [0.64, 0.45]])
        fillRectangle(cr, {x: x + 6, y: y + height * row, width: (width - 12) * length, height: 2}, SCENE_TEXT, 1, 1);
}

function drawTray(cr, bar, color) {
    const y = bar.y + bar.height / 2;
    let x = bar.x + bar.width - BAR_EDGE_PADDING;
    fillRectangle(cr, {x: x - 9, y: y - 1, width: 9, height: 2}, color, 0.85, 1);
    x -= 15;
    for (let index = 0; index < 3; index++, x -= 5)
        fillRectangle(cr, {x, y: y - 1.5, width: 3, height: 3}, color, 0.85, 1.5);
}

function iconsWidth(size, count) {
    return count * size + (count - 1) * size * ICON_GAP;
}

function drawIcons(cr, palette, x, centerY, size, count) {
    for (let index = 0; index < count; index++)
        palette.icons(cr, index, x + index * size * (1 + ICON_GAP), Math.round(centerY - size / 2), size);
    return iconsWidth(size, count);
}

function drawGnomePanel(cr, screen, color, alpha, ink) {
    const panel = edgeRectangle(screen, 'top', TOP_PANEL_THICKNESS);
    fillRectangle(cr, panel, color, alpha);
    const y = panel.y + panel.height / 2;
    fillRectangle(cr, {x: panel.x + BAR_EDGE_PADDING, y: y - 1.5, width: 10, height: 3}, ink, 0.85, 1.5);
    fillRectangle(cr, {x: panel.x + panel.width / 2 - 7, y: y - 1, width: 14, height: 2}, ink, 0.85, 1);
    drawTray(cr, panel, ink);
}

function drawModeScene(cr, width, height, palette, wallpaper, {top = false, bottom = 0}, drawBars) {
    const screen = screenBounds(width, height);
    cr.save();
    roundedRectangle(cr, screen.x, screen.y, screen.width, screen.height, SCREEN_RADIUS);
    cr.clip();
    fillGradient(cr, screen, wallpaper);
    drawSceneWindow(cr, screen, top ? TOP_PANEL_THICKNESS : 0, bottom);
    drawBars(screen);
    cr.restore();
    strokeScreen(cr, screen, palette);
}

function drawStartBar(cr, screen, palette, {colors, start, thickness = START_BAR_THICKNESS, iconSize = START_BAR_ICON_SIZE,
    iconLift = START_BAR_ICON_LIFT, iconCount = 5, trayBackground = null, centered = false}) {
    const bar = edgeRectangle(screen, 'bottom', thickness);
    if (Array.isArray(colors[0]))
        fillGradient(cr, bar, colors);
    else
        fillRectangle(cr, bar, colors, 0.92);
    fillRectangle(cr, {x: bar.x, y: bar.y, width: bar.width, height: 1}, WHITE, 0.15);
    let trayX = bar.x + bar.width;
    if (trayBackground) {
        trayX = bar.x + bar.width * WINDOWS_XP_TRAY_RATIO;
        fillRectangle(cr, {x: trayX, y: bar.y, width: bar.x + bar.width - trayX, height: bar.height}, trayBackground);
    }
    const lifted = {...bar, y: bar.y - iconLift};
    const groupWidth = START_BAR_ICON_SIZE * (1 + ICON_GAP) + iconsWidth(iconSize, iconCount);
    const startX = centered ? Math.round(bar.x + (bar.width - groupWidth) / 2) - BAR_EDGE_PADDING : bar.x;
    const iconsX = startX + start({...lifted, x: startX}) + iconSize * ICON_GAP;
    const iconsEnd = iconsX + drawIcons(cr, palette, iconsX, lifted.y + bar.height / 2, iconSize, iconCount);
    drawTray(cr, lifted, WHITE);
    return {bar, iconsEnd, trayX};
}

function drawFloatingDock(cr, screen, palette, color, alpha, light) {
    const size = BAR_THICKNESS;
    const height = size + 6;
    const width = iconsWidth(size, DOCK_ICON_COUNT) + size * (1 + ICON_GAP) + 12;
    const bar = {x: screen.x + (screen.width - width) / 2, y: screen.y + screen.height - height - DOCK_GAP, width, height};
    fillRectangle(cr, bar, color, alpha, height / 3);
    if (light) {
        roundedRectangle(cr, bar.x + 0.5, bar.y + 0.5, bar.width - 1, bar.height - 1, height / 3);
        setColor(cr, WHITE, 0.6);
        cr.setLineWidth(1);
        cr.stroke();
    }
    for (let row = 0; row < 3; row++) {
        for (let column = 0; column < 3; column++) {
            fillRectangle(cr, {x: bar.x + 7.5 + column * 3, y: bar.y + 4.5 + row * 3, width: 1.6, height: 1.6},
                light ? DARK_BAR : WHITE, 0.8);
        }
    }
    drawIcons(cr, palette, bar.x + 6 + size * (1 + ICON_GAP), bar.y + height / 2, size, DOCK_ICON_COUNT);
}

function symbolicStart(cr, palette, location) {
    return bar => {
        const size = START_BAR_ICON_SIZE;
        palette.images.symbolic(cr, location, {x: bar.x + BAR_EDGE_PADDING, y: Math.round(bar.y + (bar.height - size) / 2), size});
        return size + BAR_EDGE_PADDING;
    };
}

export function drawTaskbarMode(cr, width, height, palette) {
    drawModeScene(cr, width, height, palette, MODE_WALLPAPERS.taskbar, {bottom: START_BAR_THICKNESS}, screen => {
        drawStartBar(cr, screen, palette, {
            colors: DARK_BAR,
            start: symbolicStart(cr, palette, 'builtin:gnome'),
            centered: true,
        });
    });
}

export function drawDockMode(cr, width, height, palette) {
    drawModeScene(cr, width, height, palette, MODE_WALLPAPERS.dock, {top: true, bottom: BAR_THICKNESS + 6 + DOCK_GAP}, screen => {
        drawGnomePanel(cr, screen, BLACK, 0.9, WHITE);
        drawFloatingDock(cr, screen, palette, DARK_BAR, 0.75, false);
    });
}

export function drawDefaultPanelMode(cr, width, height, palette) {
    drawModeScene(cr, width, height, palette, MODE_WALLPAPERS.default, {top: true}, screen => {
        drawGnomePanel(cr, screen, BLACK, 0.9, WHITE);
    });
}

export function drawWindowsXpMode(cr, width, height, palette) {
    drawModeScene(cr, width, height, palette, MODE_WALLPAPERS.windowsXp, {bottom: WINDOWS_XP_BAR_THICKNESS}, screen => {
        const {bar, iconsEnd, trayX} = drawStartBar(cr, screen, palette, {
            colors: WINDOWS_XP_BLUE,
            thickness: WINDOWS_XP_BAR_THICKNESS,
            iconLift: 0,
            trayBackground: WINDOWS_XP_TRAY,
            iconSize: WINDOWS_XP_QUICK_LAUNCH_SIZE,
            iconCount: 3,
            start: startBar => {
                const startWidth = startBar.height * WINDOWS_XP_START_RATIO;
                palette.images.xpButton(cr, {x: startBar.x, y: startBar.y, width: startWidth, height: startBar.height});
                return startWidth;
            },
        });
        const buttonX = iconsEnd + 4;
        const buttonWidth = Math.min(WINDOWS_XP_BUTTON_WIDTH, (trayX - buttonX - 6) / 2);
        for (let index = 0; index < 2; index++) {
            const x = buttonX + index * (buttonWidth + 2);
            fillRectangle(cr, {x, y: bar.y + 1.5, width: buttonWidth, height: bar.height - 3}, WINDOWS_XP_BUTTON, 1, 2);
            palette.icons(cr, index, x + 2, bar.y + (bar.height - WINDOWS_XP_QUICK_LAUNCH_SIZE) / 2, WINDOWS_XP_QUICK_LAUNCH_SIZE);
            fillRectangle(cr, {x: x + 10, y: bar.y + bar.height / 2 - 0.75, width: buttonWidth - 14, height: 1.5}, WHITE, 0.85, 0.75);
        }
    });
}

export function drawWindows10Mode(cr, width, height, palette) {
    drawModeScene(cr, width, height, palette, MODE_WALLPAPERS.windows10, {bottom: START_BAR_THICKNESS}, screen => {
        drawStartBar(cr, screen, palette, {
            colors: DARK_BAR,
            start: symbolicStart(cr, palette, 'builtin:ten'),
        });
    });
}

export function drawMacosDockMode(cr, width, height, palette) {
    drawModeScene(cr, width, height, palette, MODE_WALLPAPERS.macos, {top: true, bottom: BAR_THICKNESS + 6 + DOCK_GAP}, screen => {
        drawGnomePanel(cr, screen, WHITE, 0.55, DARK_BAR);
        drawFloatingDock(cr, screen, palette, LIGHT_BAR, 0.6, true);
    });
}

export function addChoiceCards(group, {choices, columns, onSelected, connectSettings, buttonGroup = null, createPainters = null}) {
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
        const painters = createPainters?.(area);
        area.set_draw_func((widget, cr, width, height) => {
            draw(cr, width, height, {
                foreground: widget.get_color(),
                accent: styleManager.get_accent_color_rgba(),
                selected: button.active,
                ...painters,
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
