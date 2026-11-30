// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {COMMON_FOLDERS, commonFolderKey} from '../shared/commonFolders.js';
import {startButtonPlaced} from '../shared/startButtonLocation.js';
import {BAR_PREVIEW_BACKDROP, usesLightAppearance} from './barAppearancePreview.js';
import {roundedRectangle, setColor} from './choiceCards.js';
import {PREVIEW_SELECTED, addFeaturePreview, drawPreviewText} from './featurePreview.js';
import {PREVIEW_ICON_COLORS} from './panelShapeRows.js';

const DARK = {menu: [0.16, 0.16, 0.18], surface: [0.24, 0.24, 0.27], line: [0.36, 0.36, 0.39], text: [1, 1, 1]};
const LIGHT = {menu: [0.95, 0.95, 0.97], surface: [0.86, 0.86, 0.89], line: [0.7, 0.7, 0.73], text: [0, 0, 0]};
const PINNED_COLUMNS = 6;
const PINNED_ROWS = 3;
const FOOTER_HEIGHT = 28;

function iconColor(index) {
    return PREVIEW_ICON_COLORS[index % PREVIEW_ICON_COLORS.length];
}

function drawIcon(cr, x, y, size, index) {
    roundedRectangle(cr, x, y, size, size, size * 0.24);
    setColor(cr, iconColor(index));
    cr.fill();
}

function drawLine(cr, x, y, width, colors, height = 4) {
    roundedRectangle(cr, x, y - height / 2, width, height, height / 2);
    setColor(cr, colors.line);
    cr.fill();
}

function drawSearch(cr, x, y, width, height, colors) {
    roundedRectangle(cr, x, y, width, height, height / 2);
    setColor(cr, colors.surface);
    cr.fill();
    cr.setLineWidth(1.5);
    cr.arc(x + height / 2 + 1, y + height / 2 - 1, height * 0.2, 0, 2 * Math.PI);
    setColor(cr, colors.text, 0.6);
    cr.stroke();
}

function drawPinned(cr, area, colors, settings) {
    const showTitles = !settings.get_boolean('start-menu-hide-pinned-app-titles');
    const indicators = settings.get_boolean('start-menu-running-indicators');
    const recommended = settings.get_boolean('start-menu-recommended-apps');
    drawPreviewText(cr, _('Pinned'), area.x, area.y + 6, {color: colors.text, bold: true, size: 7});
    roundedRectangle(cr, area.x + area.width - 42, area.y, 42, 12, 6);
    setColor(cr, colors.surface);
    cr.fill();
    drawPreviewText(cr, _('All apps'), area.x + area.width - 38, area.y + 6, {color: colors.text, size: 6});
    const cell = area.width / PINNED_COLUMNS;
    const rowHeight = showTitles ? 30 : 24;
    const icon = 13;
    const top = area.y + 18;
    for (let row = 0; row < PINNED_ROWS; row++) {
        for (let column = 0; column < PINNED_COLUMNS; column++) {
            const index = row * PINNED_COLUMNS + column;
            const x = area.x + column * cell + (cell - icon) / 2;
            const y = top + row * rowHeight;
            drawIcon(cr, x, y, icon, index + row);
            if (showTitles)
                drawLine(cr, x - 2, y + icon + 7, icon + 4, colors, 3);
            if (indicators && (index === 0 || index === 3 || index === 7)) {
                roundedRectangle(cr, x + icon / 2 - 3, y + icon + 2, 6, 2, 1);
                setColor(cr, colors.text, 0.8);
                cr.fill();
            }
        }
    }
    if (!recommended)
        return;
    const sectionTop = top + PINNED_ROWS * rowHeight + 4;
    drawPreviewText(cr, _('Recommended'), area.x, sectionTop + 6, {color: colors.text, bold: true, size: 7});
    for (let index = 0; index < 4; index++) {
        const x = area.x + (index % 2) * area.width / 2;
        const y = sectionTop + 16 + Math.floor(index / 2) * 18;
        drawIcon(cr, x, y, 12, index + 2);
        drawLine(cr, x + 17, y + 4, area.width * 0.24, colors);
        drawLine(cr, x + 17, y + 10, area.width * 0.14, colors, 3);
    }
}

function drawAllApps(cr, area, colors, settings) {
    drawPreviewText(cr, _('All apps'), area.x, area.y + 6, {color: colors.text, bold: true, size: 7});
    const top = area.y + 20;
    let listX = area.x;
    if (settings.get_boolean('start-menu-app-categories')) {
        const sidebarWidth = area.width * 0.3;
        for (let index = 0; index < 6; index++) {
            const y = top + index * 18;
            if (index === 0) {
                roundedRectangle(cr, area.x, y, sidebarWidth - 6, 14, 4);
                setColor(cr, PREVIEW_SELECTED, 0.35);
                cr.fill();
            }
            drawLine(cr, area.x + 6, y + 7, (sidebarWidth - 18) * (index % 2 ? 0.6 : 0.85), colors);
        }
        listX += sidebarWidth;
    }
    const indicators = settings.get_boolean('start-menu-running-indicators');
    let y = top;
    for (const [letter, count] of [['A', 2], ['B', 3], ['C', 2]]) {
        drawPreviewText(cr, letter, listX, y + 6, {color: colors.text, bold: true, size: 6});
        y += 14;
        for (let index = 0; index < count; index++) {
            drawIcon(cr, listX, y, 12, index + letter.charCodeAt(0));
            drawLine(cr, listX + 18, y + 6, (area.x + area.width - listX) * (index % 2 ? 0.35 : 0.5), colors);
            if (indicators && index === 0) {
                roundedRectangle(cr, listX - 4, y + 3, 2, 6, 1);
                setColor(cr, colors.text, 0.8);
                cr.fill();
            }
            y += 17;
        }
    }
}

function drawFolderIcon(cr, x, y, colors) {
    setColor(cr, colors.text, 0.7);
    roundedRectangle(cr, x, y, 5, 3, 1);
    cr.fill();
    roundedRectangle(cr, x, y + 2, 11, 8, 1.5);
    cr.fill();
}

function drawPowerIcon(cr, x, y, colors) {
    cr.setLineWidth(1.5);
    setColor(cr, colors.text, 0.7);
    cr.arc(x, y, 5, -Math.PI / 2 + 0.6, 3 * Math.PI / 2 - 0.6);
    cr.stroke();
    cr.moveTo(x, y - 6);
    cr.lineTo(x, y);
    cr.stroke();
}

function drawFooter(cr, menu, colors, settings) {
    const height = FOOTER_HEIGHT;
    const top = menu.y + menu.height - height;
    cr.save();
    roundedRectangle(cr, menu.x, menu.y, menu.width, menu.height, 10);
    cr.clip();
    cr.rectangle(menu.x, top, menu.width, height);
    setColor(cr, colors.surface, 0.6);
    cr.fill();
    cr.restore();
    const centerY = top + height / 2;
    cr.arc(menu.x + 20, centerY, 7, 0, 2 * Math.PI);
    if (settings.get_boolean('start-menu-show-profile-picture'))
        setColor(cr, [0.85, 0.55, 0.25]);
    else
        setColor(cr, colors.line);
    cr.fill();
    drawLine(cr, menu.x + 32, centerY, 40, colors);
    let x = menu.x + menu.width - 14;
    if (settings.get_boolean('start-menu-power-options-enabled')) {
        drawPowerIcon(cr, x - 5, centerY + 1, colors);
        x -= 20;
    }
    cr.setLineWidth(1.5);
    setColor(cr, colors.text, 0.7);
    cr.arc(x - 5, centerY, 4.5, 0, 2 * Math.PI);
    cr.stroke();
    x -= 20;
    if (!settings.get_boolean('start-menu-show-locations'))
        return;
    const folders = COMMON_FOLDERS.filter(folder => settings.get_boolean(commonFolderKey(folder, 'start-menu')));
    for (let index = 0; index < folders.length; index++) {
        drawFolderIcon(cr, x - 11, centerY - 5, colors);
        x -= 18;
    }
}

function drawStartMenu(cr, menu, colors, settings) {
    roundedRectangle(cr, menu.x, menu.y, menu.width, menu.height, 10);
    setColor(cr, colors.menu);
    cr.fill();
    const padding = 14;
    drawSearch(cr, menu.x + padding, menu.y + 12, menu.width - padding * 2, 16, colors);
    const area = {x: menu.x + padding + 4, y: menu.y + 38, width: menu.width - padding * 2 - 8};
    cr.save();
    cr.rectangle(menu.x, area.y - 4, menu.width, menu.y + menu.height - FOOTER_HEIGHT - 6 - (area.y - 4));
    cr.clip();
    if (settings.get_boolean('start-menu-open-all-apps'))
        drawAllApps(cr, area, colors, settings);
    else
        drawPinned(cr, area, colors, settings);
    cr.restore();
    drawFooter(cr, menu, colors, settings);
}

function drawSpotlight(cr, box, colors, settings) {
    roundedRectangle(cr, box.x, box.y, box.width, box.height, 10);
    setColor(cr, colors.menu);
    cr.fill();
    drawSearch(cr, box.x + 10, box.y + 10, box.width - 20, 20, colors);
    cr.rectangle(box.x + 32, box.y + 15, 1.5, 10);
    setColor(cr, colors.text, 0.8);
    cr.fill();
    const indicators = settings.get_boolean('start-menu-running-indicators');
    for (let index = 0; index < 4; index++) {
        const y = box.y + 40 + index * 22;
        if (index === 0) {
            roundedRectangle(cr, box.x + 8, y - 3, box.width - 16, 20, 5);
            setColor(cr, PREVIEW_SELECTED, 0.35);
            cr.fill();
        }
        drawIcon(cr, box.x + 14, y, 14, index);
        drawLine(cr, box.x + 36, y + 5, box.width * (index % 2 ? 0.3 : 0.45), colors);
        drawLine(cr, box.x + 36, y + 11, box.width * 0.22, colors, 3);
        if (indicators && index === 0) {
            roundedRectangle(cr, box.x + 10, y + 4, 2, 6, 1);
            setColor(cr, colors.text, 0.8);
            cr.fill();
        }
    }
}

const PREVIEW_KEYS = [
    'windows-start-menu-enabled',
    'spotlight-enabled',
    'start-menu-open-all-apps',
    'start-menu-app-categories',
    'start-menu-recommended-apps',
    'start-menu-hide-pinned-app-titles',
    'start-menu-running-indicators',
    'start-menu-show-profile-picture',
    'start-menu-show-locations',
    'start-menu-power-options-enabled',
    'start-menu-follow-panel-theme',
    'start-menu-theme',
    'panel-theme-follow-system',
    'panel-theme',
    'dock-panel-theme-follow-system',
    'dock-panel-theme',
    'dock-mode',
    'dock-panel-mode',
    'default-gnome-panel',
    ...COMMON_FOLDERS.map(folder => commonFolderKey(folder, 'start-menu')),
];

function previewColors(settings) {
    let light;
    if (settings.get_boolean('start-menu-follow-panel-theme')) {
        const dock = settings.get_boolean('dock-mode') && !settings.get_boolean('dock-panel-mode');
        light = usesLightAppearance(settings, dock ? 'dock-' : '', Adw.StyleManager.get_default().dark);
    } else {
        light = settings.get_string('start-menu-theme') === 'light';
    }
    return light ? LIGHT : DARK;
}

export function addStartMenuPreview(page, settings, connectSettings) {
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the Start Menu'),
        height: 260,
        keys: PREVIEW_KEYS,
        draw: (cr, _screen, width, height) => {
            const colors = previewColors(settings);
            const eleven = settings.get_boolean('windows-start-menu-enabled') && startButtonPlaced(settings);
            const spotlight = settings.get_boolean('spotlight-enabled');
            const menuWidth = Math.min(280, width * (spotlight ? 0.52 : 0.7));
            const spotlightWidth = Math.min(240, width * (eleven ? 0.36 : 0.6));
            const gap = eleven && spotlight ? 16 : 0;
            let x = (width - (eleven ? menuWidth : 0) - (spotlight ? spotlightWidth : 0) - gap) / 2;
            if (eleven) {
                drawStartMenu(cr, {x, y: 14, width: menuWidth, height: height - 28}, colors, settings);
                x += menuWidth + gap;
            }
            if (spotlight)
                drawSpotlight(cr, {x, y: 14, width: spotlightWidth, height: 132}, colors, settings);
        },
    });
    connectSettings(Adw.StyleManager.get_default(), 'notify::dark', () => preview.redraw());
    return preview;
}

const TILE_HEIGHT = 168;
const MENU_SIZE = {width: 280, height: 260};
const SPOTLIGHT_SIZE = {width: 240, height: 132};

function drawTilePicture(cr, width, height, size, enabled, paint) {
    roundedRectangle(cr, 0, 0, width, height, 10);
    setColor(cr, BAR_PREVIEW_BACKDROP);
    cr.fill();
    const scale = Math.min((width - 24) / size.width, (height - 20) / size.height);
    cr.pushGroup();
    cr.translate((width - size.width * scale) / 2, (height - size.height * scale) / 2);
    cr.scale(scale, scale);
    paint({x: 0, y: 0, ...size});
    cr.popGroupToSource();
    cr.paintWithAlpha(enabled ? 1 : 0.35);
}

function createFeatureTile(settings, connectSettings, {key, title, caption, label, size, paint}) {
    const featureSwitch = new Gtk.Switch({valign: Gtk.Align.CENTER, can_target: false, can_focus: false});
    settings.bind(key, featureSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
    const area = new Gtk.DrawingArea({content_height: TILE_HEIGHT, hexpand: true, accessible_role: Gtk.AccessibleRole.IMG});
    area.update_property([Gtk.AccessibleProperty.LABEL], [label]);
    area.set_draw_func((_area, cr, width, height) => {
        drawTilePicture(cr, width, height, size, featureSwitch.active, box => paint(cr, box));
        cr.$dispose();
    });
    const text = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, hexpand: true, valign: Gtk.Align.CENTER});
    text.append(new Gtk.Label({label: title, xalign: 0, wrap: true, css_classes: ['heading']}));
    text.append(new Gtk.Label({label: caption, xalign: 0, wrap: true, css_classes: ['caption', 'dim-label']}));
    const footer = new Gtk.Box({spacing: 12});
    footer.append(text);
    footer.append(featureSwitch);
    const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12});
    content.append(area);
    content.append(footer);
    const tile = new Gtk.Button({child: content, hexpand: true, css_classes: ['card', 'simple-taskbar-feature-tile']});
    tile._settingsSearchTitle = title;
    tile.connect('clicked', () => {
        featureSwitch.active = !featureSwitch.active;
    });
    featureSwitch.connect('notify::active', () => area.queue_draw());
    for (const changedKey of PREVIEW_KEYS)
        connectSettings(settings, `changed::${changedKey}`, () => area.queue_draw());
    connectSettings(Adw.StyleManager.get_default(), 'notify::dark', () => area.queue_draw());
    return {tile, featureSwitch};
}

export function addStartMenuFeatureTiles(page, settings, connectSettings) {
    const eleven = createFeatureTile(settings, connectSettings, {
        key: 'windows-start-menu-enabled',
        title: _('Eleven Start Menu'),
        caption: _('Replaces the app grid on the Start button'),
        label: _('Picture of the Eleven Start Menu'),
        size: MENU_SIZE,
        paint: (cr, box) => drawStartMenu(cr, box, previewColors(settings), settings),
    });
    const spotlight = createFeatureTile(settings, connectSettings, {
        key: 'spotlight-enabled',
        title: _('Spotlight Search'),
        caption: _('Search from anywhere with a shortcut'),
        label: _('Picture of Spotlight Search'),
        size: SPOTLIGHT_SIZE,
        paint: (cr, box) => drawSpotlight(cr, box, previewColors(settings), settings),
    });
    const row = new Gtk.Box({spacing: 12, homogeneous: true});
    row.append(eleven.tile);
    row.append(spotlight.tile);
    page.addGroup({}).add(row);
    return {
        elevenTile: eleven.tile,
        elevenSwitch: eleven.featureSwitch,
        spotlightSwitch: spotlight.featureSwitch,
    };
}
