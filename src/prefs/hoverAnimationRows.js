// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {APP_ICON_HOVER_ANIMATION, APP_ICON_HOVER_ANIMATION_SETTINGS} from '../shared/applicationAnimations.js';
import {addFeaturePreview, drawPreviewPointer} from './featurePreview.js';
import {bindPanelLabels} from './panelLabels.js';
import {addIcon} from './panelShapeRows.js';
import {PREVIEW_APP_ICONS, createPreviewIconLookup, paintPreviewIcon} from './previewIcons.js';
import {createSliderRow} from './sliderRow.js';

const TYPE_KEY = 'animate-appicon-hover-animation-type';
const PREVIEW_APPS = Object.values(PREVIEW_APP_ICONS);
const PREVIEW_ICON = 36;
const PREVIEW_GAP = 10;
const PREVIEW_BAR = 56;
const DEMO_ICON = 2;
const PREVIEW_BOTTOM_MARGIN = 14;
const PREVIEW_EDGE = 6;
const NEUTRAL_PROFILE = {duration: 0, rotation: 0, travel: 0, zoom: 1, convexity: 1, extent: 1};

function animationProfile(settings, type) {
    const profile = {...NEUTRAL_PROFILE};
    for (const [name, key] of Object.entries(APP_ICON_HOVER_ANIMATION_SETTINGS)) {
        const values = settings.get_value(key).deepUnpack();
        const defaults = settings.get_default_value(key).deepUnpack();
        if (type in values)
            profile[name] = values[type];
        else if (type in defaults)
            profile[name] = defaults[type];
    }
    return profile;
}

function hoverLevels(type, profile, centers, cursor) {
    const cell = PREVIEW_ICON + PREVIEW_GAP;
    return centers.map(center => {
        const distance = Math.abs(cursor - center);
        if (type === APP_ICON_HOVER_ANIMATION.SIMPLE)
            return distance <= cell / 2 ? 1 : 0;
        if (type === APP_ICON_HOVER_ANIMATION.RIPPLE) {
            const reach = profile.extent / 2 * cell;
            return distance <= reach ? Math.pow((reach - distance) / reach, profile.convexity) : 0;
        }
        if (type === APP_ICON_HOVER_ANIMATION.MAGNIFY) {
            const radius = PREVIEW_ICON * profile.extent / 2;
            return distance < radius ? Math.pow((Math.cos(distance * Math.PI / radius) + 1) / 2, profile.convexity) : 0;
        }
        return 0;
    });
}

function animationFootprint(type, profile, centers) {
    const magnify = type === APP_ICON_HOVER_ANIMATION.MAGNIFY;
    const growth = magnify
        ? Math.max(...centers.map(cursor => hoverLevels(type, profile, centers, cursor)
            .reduce((total, level) => total + PREVIEW_ICON * (profile.zoom - 1) * level, 0)))
        : 0;
    const restBottom = (PREVIEW_BAR + PREVIEW_ICON) / 2;
    const top = restBottom - PREVIEW_ICON * Math.max(0, profile.travel) - PREVIEW_ICON * Math.max(1, profile.zoom);
    const bottom = restBottom - PREVIEW_ICON * Math.min(0, profile.travel);
    return {growth, above: Math.max(0, -top), below: Math.max(0, bottom - PREVIEW_BAR)};
}

export function addHoverAnimationPreview(page, settings, connectSettings, previewTheme) {
    let lookupIcon;
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the application icon hover animation'),
        height: 150,
        keys: [TYPE_KEY, ...Object.values(APP_ICON_HOVER_ANIMATION_SETTINGS)],
        trackPointer: true,
        setup: area => {
            lookupIcon = createPreviewIconLookup(area, connectSettings);
        },
        draw: (cr, _screen, areaWidth, areaHeight, areaPointer) => {
            const type = settings.get_string(TYPE_KEY);
            const profile = animationProfile(settings, type);
            const barLength = PREVIEW_APPS.length * (PREVIEW_ICON + PREVIEW_GAP) + PREVIEW_GAP;
            const restCenters = PREVIEW_APPS.map((_app, index) =>
                PREVIEW_GAP + index * (PREVIEW_ICON + PREVIEW_GAP) + PREVIEW_ICON / 2);
            const footprint = animationFootprint(type, profile, restCenters);
            const bottomMargin = Math.max(PREVIEW_BOTTOM_MARGIN, footprint.below + PREVIEW_EDGE);
            const fit = Math.min(1,
                areaWidth / (barLength + footprint.growth + 2 * PREVIEW_EDGE),
                areaHeight / (footprint.above + PREVIEW_EDGE + PREVIEW_BAR + bottomMargin));
            const width = areaWidth / fit;
            const height = areaHeight / fit;
            const pointer = areaPointer ? {x: areaPointer.x / fit, y: areaPointer.y / fit} : null;
            cr.scale(fit, fit);
            const restX = (width - barLength) / 2;
            const centers = restCenters.map(center => restX + center);
            const cursor = pointer ? pointer.x : centers[DEMO_ICON];
            const levels = hoverLevels(type, profile, centers, cursor);
            const magnify = type === APP_ICON_HOVER_ANIMATION.MAGNIFY;
            const growth = levels.map(level => magnify ? PREVIEW_ICON * (profile.zoom - 1) * level : 0);
            const totalGrowth = growth.reduce((total, value) => total + value, 0);
            const bar = {
                x: restX - totalGrowth / 2, y: height - PREVIEW_BAR - bottomMargin, width: barLength + totalGrowth, height: PREVIEW_BAR,
                radius: 12, horizontal: true, position: 'bottom', floating: true, dynamic: false,
            };
            previewTheme.paint(cr, bar);
            let shift = -totalGrowth / 2;
            const middle = (PREVIEW_APPS.length - 1) / 2;
            const imageSize = Math.ceil(PREVIEW_ICON * Math.max(1, profile.zoom));
            PREVIEW_APPS.forEach((app, index) => {
                const level = levels[index];
                shift += growth[index] / 2;
                const size = PREVIEW_ICON * (1 + (profile.zoom - 1) * level);
                const centerX = centers[index] + shift;
                const bottom = bar.y + (PREVIEW_BAR + PREVIEW_ICON) / 2 - PREVIEW_ICON * profile.travel * level;
                shift += growth[index] / 2;
                cr.save();
                cr.translate(centerX, bottom - size / 2);
                cr.rotate((index - middle) / middle * profile.rotation * level * Math.PI / 180);
                paintPreviewIcon(cr, lookupIcon(app, imageSize), {x: -size / 2, y: -size / 2, size});
                cr.restore();
            });
            if (!pointer && type !== APP_ICON_HOVER_ANIMATION.NONE)
                drawPreviewPointer(cr, cursor, bar.y + PREVIEW_BAR - 18);
        },
    });
    previewTheme.watch(preview.redraw);
    return preview;
}

function controlDefinitions() {
    return [
        {
            key: APP_ICON_HOVER_ANIMATION_SETTINGS.duration,
            unit: 'ms', factor: 1, lower: 0, upper: 300, step: 1, digits: 0, integer: true, format: null,
            title: _('Animation Duration'),
            tooltip: _('How quickly icons grow and shrink when the pointer moves over them'),
            iconName: 'preferences-system-time-symbolic',
        },
        {
            key: APP_ICON_HOVER_ANIMATION_SETTINGS.zoom,
            unit: '%', factor: 100, lower: 10, upper: 250, step: 1, digits: 0, integer: false, format: null,
            title: _('Zoom'),
            tooltip: _('Maximum icon scale as a percentage'),
            iconName: 'zoom-in-symbolic',
        },
        {
            key: APP_ICON_HOVER_ANIMATION_SETTINGS.rotation,
            unit: '°', factor: 1, lower: -30, upper: 30, step: 1, digits: 0, integer: true, format: null,
            title: _('Rotation'),
            advanced: true,
            tooltip: _('Rotation angle in degrees'),
            iconName: 'object-rotate-right-symbolic',
        },
        {
            key: APP_ICON_HOVER_ANIMATION_SETTINGS.travel,
            unit: '%', factor: 100, lower: -100, upper: 100, step: 1, digits: 0, integer: false, format: null,
            title: _('Travel'),
            tooltip: [
                _('Movement beyond the taskbar or Dock edge as a percentage of icon size'),
                _('Movement beyond the panel or Dock edge as a percentage of icon size'),
            ],
            iconName: 'go-up-symbolic',
        },
        {
            key: APP_ICON_HOVER_ANIMATION_SETTINGS.convexity,
            unit: '', factor: 1, lower: 0, upper: 3, step: 0.1, digits: 1, integer: false, format: null,
            title: _('Convexity'),
            advanced: true,
            tooltip: _('Shape of the hover curve'),
            iconName: 'simple-taskbar-curve-symbolic',
        },
        {
            key: APP_ICON_HOVER_ANIMATION_SETTINGS.extent,
            unit: '', factor: 1, lower: 1, upper: 10, step: 1, digits: 0, integer: true, format: null,
            title: _('Extent'),
            advanced: true,
            tooltip: _('Number of icons affected by the pointer'),
            iconName: 'view-more-horizontal-symbolic',
        },
    ];
}

export function addHoverAnimationRows(card, settings, connectSettings) {
    const controls = [];
    let syncing = false;
    const animationType = () => settings.get_string(TYPE_KEY);
    const advanced = new Adw.ExpanderRow({
        title: _('Advanced Options'),
        tooltip_text: _('Rotation, curve shape and how many neighboring icons react'),
    });
    for (const definition of controlDefinitions()) {
        const row = createSliderRow({
            title: definition.title,
            lower: definition.lower,
            upper: definition.upper,
            step: definition.step,
            digits: definition.digits,
            unit: definition.unit,
            format: definition.format,
        }, connectSettings);
        bindPanelLabels(settings, connectSettings, [[row, 'tooltip_text', definition.tooltip]]);
        addIcon(row, definition.iconName);
        if (definition.advanced)
            advanced.add_row(row);
        else
            card.add(row);
        connectSettings(row.get_adjustment(), 'value-changed', () => {
            if (syncing)
                return;
            const variant = settings.get_value(definition.key);
            const values = variant.deepUnpack();
            const rawValue = row.get_value() / definition.factor;
            const value = definition.integer ? Math.round(rawValue) : rawValue;
            if (values[animationType()] === value)
                return;
            values[animationType()] = value;
            settings.set_value(definition.key, new GLib.Variant(variant.get_type_string(), values));
        });
        controls.push({definition, row});
    }
    card.add(addIcon(advanced, 'view-more-symbolic'));
    let shown = false;
    const sync = () => {
        const type = animationType();
        syncing = true;
        for (const {definition, row} of controls) {
            const values = settings.get_value(definition.key).deepUnpack();
            const defaults = settings.get_default_value(definition.key).deepUnpack();
            const supported = type in defaults;
            row.visible = shown && supported;
            if (!supported)
                continue;
            const value = type in values ? values[type] : defaults[type];
            const toSlider = raw => raw * definition.factor;
            row.set_value(toSlider(value));
            row.set_mark(toSlider(defaults[type]));
        }
        syncing = false;
        advanced.visible = controls.some(({definition, row}) => definition.advanced && row.visible);
    };
    for (const key of [TYPE_KEY, ...Object.values(APP_ICON_HOVER_ANIMATION_SETTINGS)])
        connectSettings(settings, `changed::${key}`, sync);
    return visible => {
        shown = visible;
        sync();
    };
}
