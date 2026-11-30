// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 sultech

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

const CHILD_INDENT = 28;
const STYLESHEET = `
.simple-taskbar-thumbnail,
.simple-taskbar-thumbnail:checked,
.simple-taskbar-thumbnail:active {
    background: none;
    box-shadow: none;
    padding: 4px;
    border-radius: 14px;
}
.simple-taskbar-thumbnail:hover {
    background: alpha(currentColor, 0.05);
}
.simple-taskbar-feature-tile {
    padding: 12px;
}
.simple-taskbar-feature-tile label {
    font-weight: normal;
}
.simple-taskbar-feature-tile label.heading {
    font-weight: bold;
}
.simple-taskbar-thumbnail label {
    font-weight: normal;
}
.simple-taskbar-preview-light image,
.simple-taskbar-preview-light separator {
    color: #202124;
}
.simple-taskbar-preview-dark image,
.simple-taskbar-preview-dark separator {
    color: #ffffff;
}
.simple-taskbar-preview-light separator,
.simple-taskbar-preview-dark separator {
    background-color: alpha(currentColor, 0.45);
}
row.expander row.expander:not(:checked) image.expander-row-arrow {
    color: inherit;
    opacity: 0.65;
}
row.expander row.expander:not(:checked) image.expander-row-arrow:dir(ltr) {
    -gtk-icon-transform: rotate(0.5turn);
}
row.expander row.expander:not(:checked) image.expander-row-arrow:dir(rtl) {
    -gtk-icon-transform: rotate(-0.5turn);
}
`;

function createRowContent(title, iconName, {indent = 0, arrow = false} = {}) {
    const box = new Gtk.Box({
        spacing: 12,
        margin_start: indent,
    });
    if (iconName)
        box.append(new Gtk.Image({icon_name: iconName}));
    const label = new Gtk.Label({
        label: title,
        xalign: 0,
        hexpand: true,
        wrap: true,
        natural_wrap_mode: Gtk.NaturalWrapMode.WORD,
    });
    box.append(label);
    let arrowImage = null;
    if (arrow) {
        arrowImage = new Gtk.Image({icon_name: 'pan-end-symbolic', visible: false});
        box.append(arrowImage);
    }
    return {box, label, arrowImage};
}

export class PreferencesLayout {
    constructor(window) {
        this._window = window;
        this._sections = [];
        this._rows = new Map();
        this._expandedSection = null;
        this._visiblePage = null;
        this._handlers = [];
        this._styleProvider = new Gtk.CssProvider();
        this._styleProvider.load_from_string(STYLESHEET);
        Gtk.StyleContext.add_provider_for_display(window.get_display(),
            this._styleProvider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        this._list = new Gtk.ListBox({
            selection_mode: Gtk.SelectionMode.SINGLE,
            css_classes: ['navigation-sidebar'],
        });
        this._list.set_filter_func(row => this._isRowShown(row));
        this._connect(this._list, 'row-activated', (_list, row) => this._activateRow(row));

        this._sidebarHeader = new Adw.HeaderBar();
        const sidebarView = new Adw.ToolbarView({
            content: new Gtk.ScrolledWindow({
                child: this._list,
                hscrollbar_policy: Gtk.PolicyType.NEVER,
                vexpand: true,
            }),
        });
        sidebarView.add_top_bar(this._sidebarHeader);
        this._sidebarPage = new Adw.NavigationPage({
            title: window.title,
            child: sidebarView,
        });

        this._stack = new Gtk.Stack({
            transition_type: Gtk.StackTransitionType.CROSSFADE,
        });
        this._contentTitle = new Adw.WindowTitle();
        const contentView = new Adw.ToolbarView({content: this._stack});
        contentView.add_top_bar(new Adw.HeaderBar({title_widget: this._contentTitle}));
        this._contentPage = new Adw.NavigationPage({
            title: '',
            child: contentView,
        });

        this._splitView = new Adw.NavigationSplitView({
            sidebar: this._sidebarPage,
            content: this._contentPage,
            min_sidebar_width: 220,
            max_sidebar_width: 280,
        });
        this._toastOverlay = new Adw.ToastOverlay({child: this._splitView});

        const breakpoint = new Adw.Breakpoint({
            condition: Adw.BreakpointCondition.parse('max-width: 600sp'),
        });
        breakpoint.add_setter(this._splitView, 'collapsed', true);
        window.add_breakpoint(breakpoint);
    }

    _connect(object, signal, callback) {
        this._handlers.push([object, object.connect(signal, callback)]);
    }

    addHeaderButton(button) {
        this._sidebarHeader.pack_start(button);
    }

    addSection({title, iconName, page = null}) {
        const section = {title, iconName, page, children: [], header: null, label: null, arrow: null, hidden: false};
        const {box, label, arrowImage} = createRowContent(title, iconName, {arrow: true});
        section.label = label;
        section.header = new Gtk.ListBoxRow({child: box, selectable: Boolean(page)});
        section.arrow = arrowImage;
        this._rows.set(section.header, {section, page});
        this._list.append(section.header);
        this._connect(section.header, 'notify::visible', () => this._leaveHiddenPage());
        if (page)
            this._stack.add_child(page);
        this._sections.push(section);
        this._syncSectionHeader(section);
        return section;
    }

    addSubpage(section, {title, tooltip = '', iconName, page}) {
        const {box} = createRowContent(title, iconName, {indent: CHILD_INDENT});
        const row = new Gtk.ListBoxRow({child: box, tooltip_text: tooltip});
        this._rows.set(row, {section, page, title});
        const lastRow = section.children.at(-1) ?? section.header;
        this._list.insert(row, lastRow.get_index() + 1);
        section.children.push(row);
        this._connect(row, 'notify::visible', () => {
            this._syncSectionHeader(section);
            this._leaveHiddenPage();
        });
        this._syncSectionHeader(section);
        this._stack.add_child(page);
        return row;
    }

    setSectionTitle(section, title) {
        section.title = title;
        section.label.label = title;
        if (this._visiblePage === section.page) {
            this._contentTitle.title = title;
            this._contentPage.title = title;
        }
    }

    setSectionVisible(section, visible) {
        section.hidden = !visible;
        this._syncSectionHeader(section);
    }

    showPage(page) {
        for (const [row, entry] of this._rows) {
            if (entry.page !== page)
                continue;
            if (this.isRowAvailable(row)) {
                this._expand(entry.section);
                this._show(row, entry);
            } else {
                this._showNextAvailable(row);
            }
            return;
        }
    }

    _showNextAvailable(row) {
        const rows = [...this._rows.keys()];
        const next = rows.slice(rows.indexOf(row) + 1)
            .find(candidate => this._rows.get(candidate).page && this.isRowAvailable(candidate));
        if (!next) {
            this._showFirstPage();
            return;
        }
        const entry = this._rows.get(next);
        this._expand(entry.section);
        this._show(next, entry);
    }

    showSection(section) {
        if (!section.header.visible) {
            this._showFirstPage();
            return;
        }
        this._expand(section);
        const row = section.page
            ? section.header
            : section.children.find(child => this._isAvailable(child));
        if (row)
            this._show(row, this._rows.get(row));
    }

    revealRow(row) {
        const entry = this._rows.get(row);
        if (!entry.section.header.visible) {
            this._showFirstPage();
            return;
        }
        this._expand(entry.section);
        this._splitView.show_content = false;
    }

    isRowAvailable(row) {
        const entry = this._rows.get(row);
        return entry.section.header.visible && this._isAvailable(row);
    }

    pagePath(row) {
        const {section, title} = this._rows.get(row);
        return row === section.header ? [section.title] : [section.title, title];
    }

    addToast(toast) {
        this._toastOverlay.add_toast(toast);
    }

    attach() {
        this._window.add(new Adw.PreferencesPage());
        this._window.content = this._toastOverlay;
        if (!this._visiblePage)
            this._showFirstPage();
        this._splitView.show_content = false;
    }

    destroy() {
        for (const [object, id] of this._handlers)
            object.disconnect(id);
        this._handlers = null;
        Gtk.StyleContext.remove_provider_for_display(this._window.get_display(), this._styleProvider);
        this._styleProvider = null;
        this._list.set_filter_func(null);
        this._sections = null;
        this._rows = null;
        this._expandedSection = null;
        this._visiblePage = null;
        this._window = null;
    }

    _showFirstPage() {
        const first = this._sections.find(section => section.header.visible);
        if (first)
            this.showSection(first);
    }

    _isAvailable(row) {
        return row.visible && row.sensitive;
    }

    _isRowShown(row) {
        const entry = this._rows.get(row);
        if (row === entry.section.header)
            return true;
        return entry.section === this._expandedSection;
    }

    _syncSectionHeader(section) {
        const hasChildren = section.children.some(child => child.visible);
        section.header.visible = !section.hidden && (Boolean(section.page) || hasChildren);
        section.arrow.visible = hasChildren;
        this._syncExpandedState(section);
    }

    _syncExpandedState(section) {
        const expanded = section === this._expandedSection;
        section.arrow.icon_name = expanded ? 'pan-down-symbolic' : 'pan-end-symbolic';
        if (section.arrow.visible)
            section.header.update_state([Gtk.AccessibleState.EXPANDED], [expanded ? 1 : 0]);
        else
            section.header.reset_state(Gtk.AccessibleState.EXPANDED);
    }

    _leaveHiddenPage() {
        if (!this._visiblePage)
            return;
        for (const [row, entry] of this._rows) {
            if (entry.page === this._visiblePage &&
                (!row.visible || !entry.section.header.visible)) {
                this._showFirstPage();
                return;
            }
        }
    }

    _expand(section) {
        if (this._expandedSection === section)
            return;
        this._expandedSection = section;
        for (const other of this._sections)
            this._syncExpandedState(other);
        this._list.invalidate_filter();
    }

    _activateRow(row) {
        const entry = this._rows.get(row);
        const {section} = entry;
        if (row === section.header && this._expandedSection === section &&
            section.arrow.visible && (!section.page || this._visiblePage === section.page)) {
            this._expand(null);
            this._reselectVisible();
            return;
        }
        if (row === section.header && !section.page) {
            if (this._splitView.collapsed) {
                this._expand(section);
                this._reselectVisible();
            } else {
                this.showSection(section);
            }
            return;
        }
        this._expand(entry.section);
        this._show(row, entry);
    }

    _reselectVisible() {
        for (const [row, entry] of this._rows) {
            if (entry.page === this._visiblePage && this._isRowShown(row)) {
                this._list.select_row(row);
                return;
            }
        }
        this._list.unselect_all();
    }

    _show(row, entry) {
        this._visiblePage = entry.page;
        this._stack.visible_child = entry.page;
        const isHeader = row === entry.section.header;
        this._contentTitle.title = isHeader ? entry.section.title : entry.title;
        this._contentTitle.subtitle = isHeader ? '' : entry.section.title;
        this._contentPage.title = this._contentTitle.title;
        this._list.select_row(row);
        this._splitView.show_content = true;
    }
}
