// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Meta from 'gi://Meta';

const MOVE_OPS = [Meta.GrabOp.MOVING, Meta.GrabOp.KEYBOARD_MOVING];
const CLAMPED_TYPES = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG];

function edgeIsOuter(monitor, direction) {
    return global.display.get_monitor_neighbor_index(monitor, direction) < 0;
}

export class WindowEdgeController {
    constructor(settings) {
        this._settings = settings;
        this._window = null;
        this._edges = null;
    }

    enable() {
        global.display.connectObject(
            'grab-op-begin', (_display, window, op) => this._begin(window, op),
            'grab-op-end', () => this._end(),
            this
        );
    }

    destroy() {
        this._end();
        global.display.disconnectObject(this);
        this._settings = null;
    }

    _stoppedEdges() {
        const edges = new Set();
        if (this._settings.get_boolean('panel-stop-windows-enabled'))
            edges.add(this._settings.get_string('panel-position'));
        if (this._settings.get_boolean('dock-mode') && this._settings.get_boolean('dock-stop-windows-enabled'))
            edges.add(this._settings.get_string('dock-position'));
        edges.delete('top');
        return edges;
    }

    _begin(window, op) {
        if (!MOVE_OPS.includes(op) || !CLAMPED_TYPES.includes(window.get_window_type()))
            return;
        const edges = this._stoppedEdges();
        if (edges.size === 0)
            return;
        this._edges = edges;
        this._window = window;
        window.connectObject('position-changed', () => this._clamp(), this);
    }

    _end() {
        if (!this._window)
            return;
        this._window.disconnectObject(this);
        this._window = null;
        this._edges = null;
    }

    _clamp() {
        const window = this._window;
        const monitor = window.get_monitor();
        const area = window.get_work_area_for_monitor(monitor);
        const bounds = global.display.get_monitor_geometry(monitor);
        const frame = window.get_frame_rect();
        let {x, y} = frame;
        const areaRight = area.x + area.width;
        const areaBottom = area.y + area.height;
        if (this._edges.has('right') && areaRight < bounds.x + bounds.width && edgeIsOuter(monitor, Meta.DisplayDirection.RIGHT))
            x = Math.min(x, areaRight - frame.width);
        if (this._edges.has('left') && area.x > bounds.x && edgeIsOuter(monitor, Meta.DisplayDirection.LEFT))
            x = Math.max(x, area.x);
        if (this._edges.has('bottom') && areaBottom < bounds.y + bounds.height && edgeIsOuter(monitor, Meta.DisplayDirection.DOWN))
            y = Math.max(area.y, Math.min(y, areaBottom - frame.height));
        if (x !== frame.x || y !== frame.y)
            window.move_frame(true, x, y);
    }
}
