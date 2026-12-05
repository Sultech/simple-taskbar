// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {BAR_PREVIEW_BACKDROP} from './barAppearancePreview.js';
import {WHITE, fillRoundedRectangle, roundedRectangle, setColor} from './choiceCards.js';
import {EXTRA_APP_ICONS, PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon, snapToPixel} from './previewIcons.js';

export const PREVIEW_OVERLAY = [0.05, 0.05, 0.06];
export const PREVIEW_SELECTED = [0.21, 0.52, 0.89];
export const PREVIEW_WINDOW = [0.3, 0.3, 0.33];
export const PREVIEW_SEARCH_BAR = [0.24, 0.24, 0.26];

const SCREEN = [0.17, 0.16, 0.19];
const TOP_BAR = [0.08, 0.08, 0.09];
const DESKTOP_WINDOWS = [[0.08, 0.2, 0.5, 0.5], [0.4, 0.38, 0.5, 0.5]];
const SAMPLE_APPS = [
    PREVIEW_APP_ICONS.browser,
    PREVIEW_APP_ICONS.files,
    PREVIEW_APP_ICONS.editor,
    EXTRA_APP_ICONS.calendar,
    PREVIEW_APP_ICONS.mail,
    EXTRA_APP_ICONS.music,
    EXTRA_APP_ICONS.viewer,
    PREVIEW_APP_ICONS.settings,
    EXTRA_APP_ICONS.weather,
    EXTRA_APP_ICONS.console,
    PREVIEW_APP_ICONS.software,
    EXTRA_APP_ICONS.maps,
    EXTRA_APP_ICONS.papers,
    PREVIEW_APP_ICONS.calculator,
    EXTRA_APP_ICONS.clocks,
    EXTRA_APP_ICONS.videos,
    EXTRA_APP_ICONS.contacts,
    EXTRA_APP_ICONS.monitor,
    EXTRA_APP_ICONS.camera,
    EXTRA_APP_ICONS.characters,
    EXTRA_APP_ICONS.disks,
];

export function setPreviewLabel(area, label) {
    area.update_property([Gtk.AccessibleProperty.LABEL], [label]);
}

export function createPreviewArea(label, height = 0) {
    const area = new Gtk.DrawingArea({content_height: height, hexpand: true, accessible_role: Gtk.AccessibleRole.IMG});
    setPreviewLabel(area, label);
    return area;
}

export function createAppIconPainter(area, connectSettings) {
    let available = null;
    const lookup = createPreviewIconLookup(area, connectSettings, () => {
        available = null;
    });
    const theme = Gtk.IconTheme.get_for_display(area.get_display());
    const sampleApp = index => {
        available ??= SAMPLE_APPS.filter(([name, fallbacks]) => [name, ...fallbacks].some(icon => theme.has_icon(icon)));
        return available[index % available.length];
    };
    const paint = (cr, sample, x, y, size, alpha = 1) => {
        const app = Array.isArray(sample) ? sample : sampleApp(sample);
        const [deviceSize] = cr.userToDeviceDistance(size, 0);
        const image = lookup(app, Math.abs(deviceSize));
        if (alpha < 1)
            cr.pushGroup();
        paintPreviewIcon(cr, image, {x, y, size});
        if (alpha < 1) {
            cr.popGroupToSource();
            cr.paintWithAlpha(alpha);
        }
    };
    return {paint, lookup};
}

export function trackPreviewPointer(area) {
    let pointer = null;
    const motion = new Gtk.EventControllerMotion();
    motion.connect('motion', (_controller, x, y) => {
        pointer = {x, y};
        area.queue_draw();
    });
    motion.connect('leave', () => {
        pointer = null;
        area.queue_draw();
    });
    area.add_controller(motion);
    return () => pointer;
}

export function addFeaturePreview(page, settings, connectSettings, {
    label, keys, height = 200, bottomMargin = 16, setup = () => {}, draw, trackPointer = false,
}) {
    const group = page.addGroup({});
    const area = createPreviewArea(label, height);
    group.add(area);
    setup(area);
    const pointer = trackPointer ? trackPreviewPointer(area) : () => null;
    const {paint: icons, lookup} = createAppIconPainter(area, connectSettings);
    area.set_draw_func((_area, cr, areaWidth, areaHeight) => {
        fillRoundedRectangle(cr, 0, 0, areaWidth, areaHeight, 12, BAR_PREVIEW_BACKDROP);
        const screenHeight = areaHeight - 16 - bottomMargin;
        const screenWidth = Math.min(areaWidth - 32, screenHeight * 1.9);
        draw(cr, {x: (areaWidth - screenWidth) / 2, y: 16, width: screenWidth, height: screenHeight}, areaWidth, areaHeight, pointer(), icons, lookup);
        cr.$dispose();
    });
    for (const key of keys)
        connectSettings(settings, `changed::${key}`, () => area.queue_draw());
    group.redraw = () => area.queue_draw();
    return group;
}

export function drawPreviewScreen(cr, screen, {windows = true, dim = 0} = {}) {
    roundedRectangle(cr, screen.x, screen.y, screen.width, screen.height, 6);
    setColor(cr, SCREEN);
    cr.fillPreserve();
    setColor(cr, PREVIEW_WINDOW);
    cr.setLineWidth(1);
    cr.stroke();
    if (windows) {
        for (const [x, y, width, height] of DESKTOP_WINDOWS) {
            roundedRectangle(cr, screen.x + screen.width * x, screen.y + screen.height * y,
                screen.width * width, screen.height * height, 4);
            setColor(cr, PREVIEW_WINDOW, 0.5);
            cr.fill();
        }
    }
    cr.rectangle(screen.x + 1, screen.y + 1, screen.width - 2, 7);
    setColor(cr, TOP_BAR);
    cr.fill();
    if (dim) {
        fillRoundedRectangle(cr, screen.x, screen.y, screen.width, screen.height, 6, PREVIEW_OVERLAY, dim);
    }
}

export function drawPreviewFolder(cr, x, y, size, color, alpha = 1) {
    setColor(cr, color, alpha);
    roundedRectangle(cr, x, y, size * 0.45, size * 0.3, size * 0.08);
    cr.fill();
    roundedRectangle(cr, x, y + size * 0.15, size, size * 0.75, size * 0.12);
    cr.fill();
}

export function drawPreviewPointer(cr, x, y) {
    cr.moveTo(x, y);
    cr.lineTo(x, y + 14);
    cr.lineTo(x + 4, y + 10);
    cr.lineTo(x + 10, y + 10);
    cr.closePath();
    setColor(cr, WHITE);
    cr.fill();
}

function createTextLayout(cr, text, size, bold) {
    const layout = PangoCairo.create_layout(cr);
    layout.set_text(text, -1);
    layout.set_font_description(Pango.FontDescription.from_string(`Sans ${bold ? 'Bold ' : ''}${size}`));
    return layout;
}

export function drawPreviewText(cr, text, x, y, {size = 8, color = WHITE, alpha = 0.9, bold = false} = {}) {
    const layout = createTextLayout(cr, text, size, bold);
    const [, logical] = layout.get_pixel_extents();
    setColor(cr, color, alpha);
    cr.moveTo(...snapToPixel(cr, x, y - logical.height / 2));
    PangoCairo.show_layout(cr, layout);
}
