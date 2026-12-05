// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {dynamicTaskbarEnabled} from '../shared/panelModeSettings.js';
import {panelIsVertical} from '../shared/panelPositionUtils.js';
import {drawBarItems, fitBarToItems} from './barItems.js';
import {addFeaturePreview} from './featurePreview.js';
import {createStartIconLookup} from './previewIcons.js';

const BAR_THICKNESS = 40;
const ICON_RATIO = 0.55;
const ICON_SPACING_RATIO = 0.2;
const PREVIEW_HEIGHT = 80;
const VERTICAL_PREVIEW_HEIGHT = 460;
const PREVIEW_MARGIN = 16;

export function addPanelItemsPreview(page, settings, connectSettings, {previewTheme, getItems}) {
    let startLookup;
    const preview = addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the item layout'),
        height: PREVIEW_HEIGHT,
        keys: ['panel-position', 'taskbar-dynamic'],
        setup: area => {
            startLookup = createStartIconLookup(area, connectSettings, settings);
            const syncHeight = () => {
                area.content_height = panelIsVertical(settings) ? VERTICAL_PREVIEW_HEIGHT : PREVIEW_HEIGHT;
            };
            connectSettings(settings, 'changed::panel-position', syncHeight);
            syncHeight();
        },
        draw: (cr, _screen, width, height, _pointer, _icons, lookup) => {
            const vertical = panelIsVertical(settings);
            const position = settings.get_string('panel-position');
            const dynamic = dynamicTaskbarEnabled(settings);
            const items = getItems();
            const text = previewTheme.text();
            const span = vertical ? height : width;
            const length = span - 2 * PREVIEW_MARGIN;
            const placement = vertical
                ? {
                    x: position === 'left' ? PREVIEW_MARGIN : width - PREVIEW_MARGIN - BAR_THICKNESS, y: PREVIEW_MARGIN,
                    width: BAR_THICKNESS, height: length, horizontal: false, position,
                }
                : {
                    x: PREVIEW_MARGIN, y: (height - BAR_THICKNESS) / 2,
                    width: length, height: BAR_THICKNESS, horizontal: true, position: 'top',
                };
            let bar = {
                ...placement, radius: 8, floating: true, dynamic,
                iconRatio: ICON_RATIO, iconSpacing: ICON_SPACING_RATIO, itemScale: 1,
            };
            if (dynamic)
                bar = fitBarToItems(cr, bar, items, width, height, length / span, text);
            previewTheme.paint(cr, bar);
            drawBarItems(cr, bar, items, dynamic, {color: previewTheme.foreground(), lookupIcons: {app: lookup, start: startLookup}, text});
        },
    });
    previewTheme.watch(preview.redraw);
    return preview;
}
