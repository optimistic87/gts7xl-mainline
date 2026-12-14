import GObject from 'gi://GObject';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

const SPenIndicator = GObject.registerClass(
class SPenIndicator extends PanelMenu.Button {
    _init() {
        super._init(0.0, 'S Pen Indicator');
        this._label = new St.Label({
            text: '🖊 —',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._label);

        this.menu.addAction('Переключить: Жесты / Указка / Трекпад', () => {
            GLib.spawn_command_line_async('sudo /usr/local/sbin/gts7xl-spen-ctl toggle');
        });
        this.menu.addAction('Калибровка трекпада (вправо ~10 см)', () => {
            GLib.spawn_command_line_async('sudo /usr/local/sbin/gts7xl-spen-ctl calibrate');
        });
        this.menu.addAction('Чувствительность +', () => {
            GLib.spawn_command_line_async('sudo /usr/local/sbin/gts7xl-spen-ctl sens_up');
        });
        this.menu.addAction('Чувствительность −', () => {
            GLib.spawn_command_line_async('sudo /usr/local/sbin/gts7xl-spen-ctl sens_down');
        });
        this.menu.addAction('⚡ Зарядить S Pen', () => {
            GLib.spawn_command_line_async('sudo /usr/local/sbin/gts7xl-spen-ctl charge');
        });

        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 2, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
        this._refresh();
    }

    _refresh() {
        try {
            const [ok, bytes] = GLib.file_get_contents('/run/spen-status');
            if (ok) {
                const txt = new TextDecoder().decode(bytes).trim();
                if (txt) this._label.set_text(txt);
            }
        } catch (e) {}
    }

    destroy() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = null;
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
