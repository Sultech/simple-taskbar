// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {BAR_PREVIEW_BACKDROP} from './barAppearancePreview.js';
import {roundedRectangle, setColor} from './choiceCards.js';

export const PREVIEW_OVERLAY = [0.05, 0.05, 0.06];
export const PREVIEW_SELECTED = [0.21, 0.52, 0.89];
export const PREVIEW_WINDOW = [0.3, 0.3, 0.33];

const SCREEN = [0.17, 0.16, 0.19];
const TOP_BAR = [0.08, 0.08, 0.09];
const WHITE = [1, 1, 1];
const DESKTOP_WINDOWS = [[0.08, 0.2, 0.5, 0.5], [0.4, 0.38, 0.5, 0.5]];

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
    const area = new Gtk.DrawingArea({
        content_height: height,
        hexpand: true,
        accessible_role: Gtk.AccessibleRole.IMG,
    });
    area.update_property([Gtk.AccessibleProperty.LABEL], [label]);
    group.add(area);
    setup(area);
    let pointer = null;
    if (trackPointer) {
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
    }
    area.set_draw_func((_area, cr, width, height) => {
        roundedRectangle(cr, 0, 0, width, height, 12);
        setColor(cr, BAR_PREVIEW_BACKDROP);
        cr.fill();
        const screenHeight = height - 16 - bottomMargin;
        const screenWidth = Math.min(width - 32, screenHeight * 1.9);
        draw(cr, {x: (width - screenWidth) / 2, y: 16, width: screenWidth, height: screenHeight}, width, height, pointer);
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
        roundedRectangle(cr, screen.x, screen.y, screen.width, screen.height, 6);
        setColor(cr, PREVIEW_OVERLAY, dim);
        cr.fill();
    }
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
    cr.moveTo(x, y - logical.height / 2);
    PangoCairo.show_layout(cr, layout);
}
