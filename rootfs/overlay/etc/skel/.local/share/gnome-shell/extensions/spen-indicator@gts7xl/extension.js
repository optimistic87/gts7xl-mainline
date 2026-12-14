import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class SPenIndicatorExtension extends Extension {
    enable() {
        this._indicator = new PanelMenu.Button(0.0, this.metadata.name, false);
        this._label = new St.Label({
            text: '🖊 —',
            y_align: Clutter.ActorAlign.CENTER,
            style: 'padding: 0 6px; font-weight: 500;'
        });
        this._indicator.add_child(this._label);

        const toggleItem = new PopupMenu.PopupMenuItem('Переключить: Жесты / Указка / Трекпад');
        toggleItem.connect('activate', () => {
            GLib.spawn_command_line_async('sudo -n /usr/local/sbin/gts7xl-spen-ctl toggle');
        });
        this._indicator.menu.addMenuItem(toggleItem);

        const chargeItem = new PopupMenu.PopupMenuItem('⚡ Зарядить S Pen');
        chargeItem.connect('activate', () => {
            GLib.spawn_command_line_async('sudo -n /usr/local/sbin/gts7xl-spen-ctl charge');
        });
        this._indicator.menu.addMenuItem(chargeItem);

        Main.panel.addToStatusArea(this.uuid, this._indicator, 1, 'right');

        this._update();
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 3, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _update() {
        try {
            const [ok, bytes] = GLib.file_get_contents('/run/spen-status');
            if (ok) {
                const txt = new TextDecoder().decode(bytes).trim();
                if (txt) this._label.set_text(txt);
            }
        } catch (e) {
            this._label.set_text('🖊 —');
        }
    }

    disable() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = null;
        }
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}
