import GObject from 'gi://GObject';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

const SPenIndicator = GObject.registerClass(
class SPenIndicator extends PanelMenu.Button {
    _init() {
        super._init(0.0, 'S Pen Indicator');
        const box = new St.BoxLayout({ style_class: 'panel-status-menu-box' });
        this._icon = new St.Icon({
            icon_name: 'document-edit-symbolic',
            icon_size: 14,
            style_class: 'system-status-icon',
        });
        this._label = new St.Label({
            text: '—',
            y_align: Clutter.ActorAlign.CENTER,
            style: 'font-size: 9.5pt; margin-left: 2px;',
        });
        box.add_child(this._icon);
        box.add_child(this._label);
        this.add_child(box);

        this.menu.addAction('Переключить: Жесты / Указка / Трекпад', () => {
            GLib.spawn_command_line_async('/usr/local/sbin/gts7xl-spen-ctl toggle');
        });
        this.menu.addAction('Калибровка осей (→ и ↓)', () => {
            GLib.spawn_command_line_async('/usr/local/sbin/gts7xl-spen-ctl calibrate');
        });
        this.menu.addAction('Чувствительность +', () => {
            GLib.spawn_command_line_async('/usr/local/sbin/gts7xl-spen-ctl sens_up');
        });
        this.menu.addAction('Чувствительность −', () => {
            GLib.spawn_command_line_async('/usr/local/sbin/gts7xl-spen-ctl sens_down');
        });
        this.menu.addAction('⚡ Зарядить S Pen', () => {
            GLib.spawn_command_line_async('pkexec /usr/local/sbin/gts7xl-spen-ctl charge');
        });

        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 2, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
        this._lastPtr = '';
        this._ptrTimer = GLib.timeout_add(GLib.PRIORITY_LOW, 120, () => {
            try {
                const [px, py] = global.get_pointer();
                const mon = global.display.get_primary_monitor();
                const sc = global.display.get_monitor_scale(mon) || 1.0;
                const s = `${Math.round(px * sc)} ${Math.round(py * sc)}`;
                if (s !== this._lastPtr) {
                    this._lastPtr = s;
                    GLib.file_set_contents('/tmp/spen-pointer', s);
                }
            } catch (e) {}
            return GLib.SOURCE_CONTINUE;
        });
        this._refresh();
    }

    _refresh() {
        try {
            const [ok, bytes] = GLib.file_get_contents('/run/spen-status');
            if (ok) {
                const txt = new TextDecoder().decode(bytes).replace('🖊', '').trim();
                if (txt) this._label.set_text(txt);
            }
        } catch (e) {}
    }

    destroy() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = null;
        }
        if (this._ptrTimer) {
            GLib.source_remove(this._ptrTimer);
            this._ptrTimer = null;
        }
        super.destroy();
    }
});

export default class SPenExtension {
    enable() {
        this._indicator = new SPenIndicator();
        Main.panel.addToStatusArea('spen-indicator', this._indicator);
    }
    disable() {
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}
