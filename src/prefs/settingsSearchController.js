// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

function* widgets(widget) {
    yield widget;
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling())
        yield* widgets(child);
}

function searchText(text) {
    return text.replace(/<[^>]*>/g, '').normalize('NFKD')
        .replace(/\p{M}/gu, '').toLocaleLowerCase();
}

export class SettingsSearchController {
    constructor(window) {
        this._window = window;
        this._pages = [];
        this._subpages = [];
        this._dialog = null;
        this._dialogClosedId = 0;
        this._pendingResult = null;
    }

    setPages(pages) {
        this._pages = pages;
    }

    addSubpage(subpage) {
        this._subpages.push(subpage);
    }

    createButton() {
        const button = new Gtk.Button({
            icon_name: 'system-search-symbolic',
            tooltip_text: _('Search Settings'),
        });
        button.connect('clicked', () => this.open());
        return button;
    }

    open() {
        if (this._dialog)
            return;

        const entries = this._buildIndex();
        const search = new Gtk.SearchEntry({
            placeholder_text: _('Search all settings'),
            hexpand: true,
        });
        const headerBar = new Adw.HeaderBar({title_widget: search});
        const results = new Gtk.ListBox({
            selection_mode: Gtk.SelectionMode.NONE,
            margin_top: 12,
            margin_bottom: 12,
            margin_start: 12,
            margin_end: 12,
            valign: Gtk.Align.START,
        });
        results.add_css_class('boxed-list');
        const status = new Adw.StatusPage({
            icon_name: 'system-search-symbolic',
            title: _('Search Settings'),
            description: _('Find settings on any page'),
        });
        const stack = new Gtk.Stack();
        stack.add_named(status, 'status');
        stack.add_named(new Gtk.ScrolledWindow({
            child: results,
            hscrollbar_policy: Gtk.PolicyType.NEVER,
            vexpand: true,
        }), 'results');
        const toolbarView = new Adw.ToolbarView({content: stack});
        toolbarView.add_top_bar(headerBar);
        this._dialog = new Adw.Dialog({
            title: _('Search Settings'),
            content_width: 600,
            content_height: 620,
            child: toolbarView,
        });
        this._dialogClosedId = this._dialog.connect('closed', () => {
            const selected = this._pendingResult;
            this._pendingResult = null;
            this._dialog.disconnect(this._dialogClosedId);
            this._dialog = null;
            this._dialogClosedId = 0;
            if (selected)
                this._activate(selected);
        });
        search.connect('search-changed', () => {
            while (results.get_first_child())
                results.remove(results.get_first_child());

            const terms = searchText(search.text).trim().split(/\s+/);
            if (!terms[0]) {
                status.title = _('Search Settings');
                status.description = _('Find settings on any page');
                stack.visible_child_name = 'status';
                return;
            }

            const matches = entries.filter(entry =>
                terms.every(term => entry.text.includes(term)))
                .sort((a, b) => Number(b.available) - Number(a.available));
            for (const entry of matches) {
                const path = entry.path.join(' › ');
                const result = new Adw.ActionRow({use_markup: false, activatable: true});
                result.title = entry.title;
                result.subtitle = entry.available ? path : `${path}\n${entry.reason}`;
                if (!entry.available)
                    result.add_css_class('dim-label');
                result.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
                result.connect('activated', () => {
                    this._pendingResult = entry;
                    this._dialog.close();
                });
                results.append(result);
            }
            if (matches.length) {
                stack.visible_child_name = 'results';
            } else {
                status.title = _('No Results Found');
                status.description = _('Try a different search');
                stack.visible_child_name = 'status';
            }
        });
        search.connect('stop-search', () => this._dialog.close());
        this._dialog.present(this._window);
        search.grab_focus();
    }

    _buildIndex() {
        const entries = [];
        for (const page of this._pages) {
            this._indexWidgets(page, {
                page,
                sidebarRow: null,
                available: true,
                path: [page.title],
                keywords: [],
                isIncluded: () => true,
                select: () => {},
            }, entries);
        }
        const layout = this._window._preferencesLayout;
        for (const {
            page,
            row,
            root = page,
            isIncluded = () => true,
            extraPath = () => [],
            keywords = [],
            select = () => {},
        } of this._subpages) {
            if (!isIncluded())
                continue;
            const subpageAvailable = layout.isRowAvailable(row);
            this._indexWidgets(root, {
                page: subpageAvailable ? page : null,
                sidebarRow: row,
                available: subpageAvailable,
                path: [...layout.pagePath(row), ...extraPath()],
                keywords,
                isIncluded,
                select,
            }, entries);
        }
        return entries;
    }

    _isAvailable(widget, root) {
        if (!widget.visible || !widget.is_sensitive())
            return false;

        if (widget instanceof Adw.ActionRow && widget.activatable_widget &&
            !widget.activatable_widget.is_sensitive())
            return false;

        for (let parent = widget.get_parent(); parent && parent !== root; parent = parent.get_parent()) {
            if ((parent instanceof Adw.PreferencesRow || parent instanceof Adw.PreferencesGroup) &&
                !parent.visible)
                return false;
            if (parent instanceof Adw.ExpanderRow && parent.show_enable_switch && !parent.enable_expansion)
                return false;
        }
        return true;
    }

    _indexWidgets(root, context, entries) {
        const seen = new Map();
        for (const widget of widgets(root)) {
            const title = widget instanceof Adw.PreferencesRow ? widget.title : widget._settingsSearchTitle;
            if (title) {
                const expander = widget.get_ancestor(Adw.ExpanderRow);
                if (expander && widget instanceof Adw.ActionRow && widget.title === expander.title)
                    continue;

                const path = [...context.path];
                const shown = this._isShown(widget, root);
                const available = context.available && shown && this._isAvailable(widget, root);
                for (let parent = widget.get_parent(); parent && parent !== root; parent = parent.get_parent()) {
                    if (parent instanceof Adw.PreferencesGroup ||
                        parent instanceof Adw.ExpanderRow) {
                        if (parent.title)
                            path.splice(context.path.length, 0, parent.title);
                    }
                }
                const subtitle = (widget instanceof Adw.ActionRow || widget instanceof Adw.ExpanderRow) &&
                    !widget._unavailableReason ? widget.subtitle : '';
                const labels = [...path, ...context.keywords, title, subtitle, widget.tooltip_text];
                for (const child of widgets(widget)) {
                    if (child instanceof Gtk.DropDown) {
                        const model = child.model;
                        for (let index = 0; index < model.get_n_items(); index++)
                            labels.push(model.get_string(index));
                    } else if (child instanceof Gtk.Button) {
                        labels.push(child.label ?? '', child.tooltip_text ?? '');
                    }
                }
                const text = searchText(labels.join(' '));
                const entry = {
                    ...context,
                    row: widget,
                    title,
                    focusRow: context.page
                        ? this._switchedOffExpander(widget) ?? widget
                        : null,
                    path,
                    text,
                    available,
                    reason: available ? '' : this._unavailableReason(widget, context, shown),
                };
                const index = seen.get(text);
                if (index === undefined) {
                    seen.set(text, entries.length);
                    entries.push(entry);
                } else if (available && !entries[index].available) {
                    entries[index] = entry;
                }
            }
        }
    }

    _isShown(widget, root) {
        for (let current = widget; current && current !== root; current = current.get_parent()) {
            if ((current instanceof Adw.PreferencesRow || current instanceof Adw.PreferencesGroup) &&
                !current.visible)
                return false;
        }
        return true;
    }

    _unavailableReason(widget, context, shown) {
        if (!context.available)
            return _('Not available in the current mode');
        for (let current = widget; current; current = current.get_parent()) {
            if (current._unavailableReason)
                return current._unavailableReason;
        }
        const expander = this._switchedOffExpander(widget);
        if (expander)
            return _('Turn on %s first').replace('%s', expander.title);
        return shown ? _('Turned off by another setting') : _('Hidden by another setting on this page');
    }

    _switchedOffExpander(widget) {
        let expander = null;
        for (let parent = widget.get_parent(); parent; parent = parent.get_parent()) {
            if (parent instanceof Adw.ExpanderRow && parent.show_enable_switch && !parent.enable_expansion)
                expander = parent;
        }
        return expander;
    }

    _activate(entry) {
        if (!entry.isIncluded())
            return;

        const layout = this._window._preferencesLayout;
        if (!entry.page) {
            layout.revealRow(entry.sidebarRow);
            return;
        }
        layout.showPage(entry.page);
        entry.select();
        if (!entry.available)
            layout.addToast(new Adw.Toast({title: entry.reason, timeout: 4}));
        if (!entry.focusRow)
            return;
        for (let parent = entry.focusRow.get_parent(); parent; parent = parent.get_parent()) {
            if (parent instanceof Adw.ExpanderRow && parent.enable_expansion)
                parent.expanded = true;
        }
        entry.focusRow.grab_focus();
    }

    destroy() {
        this._pendingResult = null;
        if (this._dialog) {
            this._dialog.disconnect(this._dialogClosedId);
            this._dialogClosedId = 0;
            this._dialog.force_close();
            this._dialog = null;
        }
        this._pages = null;
        this._subpages = null;
        this._window = null;
    }
}
