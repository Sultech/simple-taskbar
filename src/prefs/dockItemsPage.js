// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    DEFAULT_DOCK_ITEM_ORDER,
    normalizeDockItemOrder,
    swapItemOrderNeighbour,
} from '../shared/panelItemOrder.js';
import {axisPanelPositions} from './panelPositionChoices.js';
import {addItemOrderGroups, connectItemMoveButtons, syncItemOrderRows} from './panelItemOrderRows.js';
import {positionIsVertical} from '../shared/panelPositionUtils.js';
import {START_BUTTON_LOCATION_KEY, startButtonInPanel} from '../shared/panelModeSettings.js';
import {panelApplicationsVisible} from '../shared/panelApplicationVisibility.js';
import {startButtonVisible} from '../shared/startButtonLocation.js';
import {previewSizingSettings} from './barAppearancePreview.js';
import {createPanelOrderRow} from './preferencesWidgets.js';
import {addStartButtonOptionRows} from './panelItemOptionRows.js';
import {setUnavailableReason} from './availabilityNotices.js';

export function addDockItemsPage({
    page,
    settings,
    connectSettings,
    panelPositions,
    previewTheme,
}) {
    const groups = addItemOrderGroups(page);

    const startButtonVisibility = {
        get: () => settings.get_boolean('windows-start-menu-enabled') ||
            settings.get_boolean('gnome-start-button-visible'),
        set: visible => settings.set_boolean(
            'gnome-start-button-visible',
            visible
        ),
        changedKeys: [
            'windows-start-menu-enabled',
            'gnome-start-button-visible',
        ],
    };
    const applicationsVisibility = {
        get: () => !(settings.get_boolean('hide-pinned-taskbar-apps') &&
            settings.get_boolean('hide-unpinned-taskbar-apps')),
        set: visible => {
            const hidden = !visible;
            settings.set_boolean('hide-pinned-taskbar-apps', hidden);
            settings.set_boolean('hide-unpinned-taskbar-apps', hidden);
        },
        changedKeys: [
            'hide-pinned-taskbar-apps',
            'hide-unpinned-taskbar-apps',
        ],
    };

    const definitions = new Map([
        ['start-button', {
            key: 'start-button-position',
            title: _('Start Menu'),
            tooltip: _('Opens the Start menu or the GNOME app grid'),
            visibleState: startButtonVisibility,
            addOptions: rows => addStartButtonOptionRows(rows, settings, connectSettings),
        }],
        ['applications', {
            key: 'app-alignment',
            title: _('Applications'),
            tooltip: _('Dock applications'),
            visibleState: applicationsVisibility,
        }],
    ]);
    const initialPositions = axisPanelPositions(
        settings.get_string('dock-position'),
        panelPositions
    );
    const rows = new Map();
    for (const id of DEFAULT_DOCK_ITEM_ORDER) {
        const definition = definitions.get(id);
        rows.set(id, createPanelOrderRow(
            settings,
            {
                ...definition,
                choices: id === 'applications'
                    ? initialPositions.slice(0, 2)
                    : initialPositions,
            },
            connectSettings
        ));
    }

    const itemPosition = id => {
        if ((id === 'applications' || id === 'start-button') &&
            !settings.get_boolean('dock-panel-mode')) {
            return 'center';
        }
        if (id === 'start-button' &&
            settings.get_boolean('start-button-follow-app-alignment')) {
            return settings.get_boolean('dock-panel-mode')
                ? settings.get_string('app-alignment')
                : 'center';
        }
        return settings.get_string(definitions.get(id).key);
    };

    const dockSettings = previewSizingSettings(settings, true);
    const itemShown = id => id === 'start-button'
        ? startButtonVisible(dockSettings)
        : panelApplicationsVisible(dockSettings, false);
    previewTheme.setItems(() => {
        const items = {left: [], center: [], right: []};
        for (const id of normalizeDockItemOrder(settings.get_strv('dock-item-order'))) {
            if (itemShown(id))
                items[itemPosition(id)].push(id);
        }
        return items;
    });

    const syncDockItemAxis = () => {
        const dockPosition = settings.get_string('dock-position');
        const positions = axisPanelPositions(dockPosition, panelPositions);
        const groupTitles = positionIsVertical(dockPosition)
            ? [_('Top Items'), _('Middle Items'), _('Bottom Items')]
            : [_('Left Items'), _('Center Items'), _('Right Items')];
        for (const [index, position] of [
            'left',
            'center',
            'right',
        ].entries())
            groups.get(position).group.title = groupTitles[index];
        rows.get('start-button').setChoices(positions);
        rows.get('applications').setChoices(positions.slice(0, 2));
        for (const [id, controls] of rows)
            controls.syncPosition(itemPosition(id));
    };

    const syncDockItemOrder = () => {
        const positionOrders = syncItemOrderRows(settings, {
            key: 'dock-item-order',
            normalizeOrder: normalizeDockItemOrder,
            rows,
            groups,
            getPosition: itemPosition,
        });
        if (!positionOrders)
            return;

        for (const positionOrder of positionOrders.values()) {
            for (const [index, id] of positionOrder.entries()) {
                const controls = rows.get(id);
                controls.upButton.sensitive = index > 0;
                controls.downButton.sensitive =
                    index < positionOrder.length - 1;
            }
        }
    };

    const syncDockItemSensitivity = () => {
        const enabled = settings.get_boolean('dock-mode') &&
            !settings.get_boolean('windows-xp-theme-enabled');
        for (const {group} of groups.values())
            group.sensitive = enabled;
        setUnavailableReason(rows.get('start-button').row, startButtonInPanel(settings) ? _('Needs Location set to Dock') : '');
        rows.get('start-button').setPositionLocked(!(enabled &&
            settings.get_boolean('dock-panel-mode') &&
            !settings.get_boolean('start-button-follow-app-alignment')));
        rows.get('applications').setPositionLocked(!(enabled && settings.get_boolean('dock-panel-mode')));
        rows.get('start-button').setHideable(enabled && !settings.get_boolean('windows-start-menu-enabled'));
        rows.get('applications').setHideable(enabled);
    };

    const moveDockItem = (id, offset) => {
        if (!settings.get_boolean('dock-mode') ||
            settings.get_boolean('windows-xp-theme-enabled')) {
            return;
        }

        const order = normalizeDockItemOrder(
            settings.get_strv('dock-item-order')
        );
        const position = itemPosition(id);
        const positionOrder = order.filter(
            candidate => itemPosition(candidate) === position
        );
        const swapped = swapItemOrderNeighbour(order, positionOrder, id, offset);
        if (swapped)
            settings.set_strv('dock-item-order', swapped);
    };
    connectItemMoveButtons(rows, moveDockItem);
    connectSettings(settings, 'changed::dock-item-order', () => {
        syncDockItemOrder();
        previewTheme.refresh();
    });
    for (const key of [
        'app-alignment',
        'dock-mode',
        'dock-panel-mode',
        'dock-position',
        'gnome-start-button-visible',
        'hide-pinned-taskbar-apps',
        'hide-unpinned-taskbar-apps',
        'panel-position',
        'start-button-follow-app-alignment',
        'start-button-position',
        'windows-start-menu-enabled',
        'windows-xp-theme-enabled',
        START_BUTTON_LOCATION_KEY,
    ]) {
        connectSettings(settings, `changed::${key}`, () => {
            syncDockItemAxis();
            syncDockItemOrder();
            syncDockItemSensitivity();
            previewTheme.refresh();
        });
    }
    syncDockItemAxis();
    syncDockItemOrder();
    syncDockItemSensitivity();
}
