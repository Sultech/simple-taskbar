// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {disablePressureRevealForHotEdge} from '../shared/autoHideSettings.js';
import {appGridSize, drawAppGrid} from './appGridGroup.js';
import {fillRoundedRectangle, roundedRectangle, setColor} from './choiceCards.js';
import {
    PREVIEW_SEARCH_BAR,
    PREVIEW_SELECTED,
    PREVIEW_WINDOW,
    addFeaturePreview,
    drawPreviewPointer,
    drawPreviewScreen,
} from './featurePreview.js';
import {addCardGroup, addCardSwitch, addIcon} from './panelShapeRows.js';
import {addSliderRow} from './sliderRow.js';

const ARROW_SPACE = 40;

function drawOverview(cr, screen) {
    const searchWidth = screen.width * 0.3;
    fillRoundedRectangle(cr, screen.x + (screen.width - searchWidth) / 2, screen.y + 16, searchWidth, 10, 5, PREVIEW_SEARCH_BAR);
    const windowWidth = screen.width * 0.3;
    const windowHeight = screen.height * 0.36;
    const gap = screen.width * 0.05;
    const top = screen.y + (screen.height - windowHeight) / 2 + 4;
    for (const index of [0, 1]) {
        roundedRectangle(cr, screen.x + screen.width / 2 - windowWidth - gap / 2 + index * (windowWidth + gap), top,
            windowWidth, windowHeight, 4);
        setColor(cr, PREVIEW_WINDOW);
        cr.fill();
    }
}

function drawRipple(cr, x, y) {
    cr.setLineWidth(2);
    for (const [radius, alpha] of [[8, 0.9], [15, 0.55], [22, 0.25]]) {
        cr.arc(x, y, radius, Math.PI, 2 * Math.PI);
        setColor(cr, PREVIEW_SELECTED, alpha);
        cr.stroke();
    }
}

function drawPressureArrow(cr, x, top, length) {
    cr.setLineWidth(2);
    cr.moveTo(x, top);
    cr.lineTo(x, top + length);
    setColor(cr, PREVIEW_SELECTED);
    cr.stroke();
    cr.moveTo(x - 5, top + length - 5);
    cr.lineTo(x, top + length + 1);
    cr.lineTo(x + 5, top + length - 5);
    cr.stroke();
}

function addBottomHotEdgePreview(page, settings, connectSettings) {
    addFeaturePreview(page, settings, connectSettings, {
        label: _('Preview of the bottom hot edge'),
        keys: [
            'hot-edge-overview-enabled',
            'hot-edge-pressure-threshold',
            'hot-edge-animation-enabled',
            'hot-edge-open-app-grid',
            'app-grid-layout',
            'app-grid-columns',
            'app-grid-rows',
        ],
        bottomMargin: ARROW_SPACE,
        draw: (cr, screen, _width, _height, _pointer, icons) => {
            const edgeX = screen.x + screen.width / 2;
            const edgeY = screen.y + screen.height;
            if (!settings.get_boolean('hot-edge-overview-enabled')) {
                drawPreviewScreen(cr, screen);
                drawPreviewPointer(cr, edgeX, edgeY - 14);
                return;
            }
            drawPreviewScreen(cr, screen, {windows: false, dim: 0.55});
            if (settings.get_boolean('hot-edge-open-app-grid'))
                drawAppGrid(cr, screen, appGridSize(settings), icons);
            else
                drawOverview(cr, screen);
            if (settings.get_boolean('hot-edge-animation-enabled'))
                drawRipple(cr, edgeX, edgeY);
            drawPreviewPointer(cr, edgeX, edgeY - 14);
            const pressure = settings.get_int('hot-edge-pressure-threshold') / 500;
            drawPressureArrow(cr, edgeX + 22, edgeY + 4, 4 + pressure * (ARROW_SPACE - 14));
        },
    });
}

export function addBottomHotEdgeGroup(page, settings, connectSettings) {
    addBottomHotEdgePreview(page, settings, connectSettings);
    const card = addCardGroup(page, {title: _('Hot Edge')});
    card.group.tooltip_text = _('These options apply to the mode that is currently active');
    const enabledSwitch = addCardSwitch(card, settings, {
        key: 'hot-edge-overview-enabled',
        title: _('Push Bottom Edge for Overview'),
        tooltip: _('Push the pointer against the bottom screen edge to toggle the Overview. Turns off pressure reveal.'),
        iconName: 'go-bottom-symbolic',
    });
    const pressureRow = addSliderRow(card, settings, {
        key: 'hot-edge-pressure-threshold',
        unit: 'px',
        title: _('Activation Pressure'),
        lower: 0,
        upper: 500,
        step: 25,
    }, connectSettings);
    pressureRow.tooltip_text = _('Pixels the pointer must travel past the bottom edge before the Overview opens');
    addIcon(pressureRow, 'go-down-symbolic');
    const dependentRows = [
        pressureRow,
        addCardSwitch(card, settings, {
            key: 'hot-edge-animation-enabled',
            title: _('Ripple Animation'),
            tooltip: _('Show a ripple when the bottom hot edge activates'),
            iconName: 'media-playback-start-symbolic',
        }),
        addCardSwitch(card, settings, {
            key: 'hot-edge-open-app-grid',
            title: _('Open App Grid'),
            tooltip: _('Open the app grid instead of the window overview'),
            iconName: 'view-app-grid-symbolic',
        }),
    ];
    const syncRows = () => {
        for (const row of dependentRows)
            row.visible = enabledSwitch.active;
    };
    enabledSwitch.connect('notify::active', syncRows);
    syncRows();

    const disablePressureWithHotEdge = () => disablePressureRevealForHotEdge(settings);
    for (const key of ['hot-edge-overview-enabled', 'panel-position', 'dock-position'])
        connectSettings(settings, `changed::${key}`, disablePressureWithHotEdge);
    disablePressureWithHotEdge();
}
