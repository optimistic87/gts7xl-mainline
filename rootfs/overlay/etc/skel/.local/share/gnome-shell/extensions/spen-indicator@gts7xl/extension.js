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

        // Пункт 1: Включение катушки зарядки на магните
        const chargeItem = new PopupMenu.PopupMenuItem('⚡ Зарядить S Pen (на магните)');
        chargeItem.connect('activate', () => {
            GLib.spawn_command_line_async('sudo /usr/local/sbin/gts7xl-spen-charge');
            GLib.spawn_command_line_async('notify-send -t 2500 -i battery-good-charging "S Pen" "Беспроводная зарядка запущена (~1 мин)"');
        });
        this._indicator.menu.addMenuItem(chargeItem);

        // Пункт 2: Переключение режима Указка / Жесты
        const modeItem = new PopupMenu.PopupMenuItem('🎯 Переключить режим (Указка / Жесты)');
        modeItem.connect('activate', () => {
            GLib.spawn_command_line_async(
                'bash -c \'M=$(cat /var/lib/gts7xl-spen/mode 2>/dev/null); [ "$M" = "pointer" ] && N="gestures" || N="pointer"; echo "$N" | sudo tee /var/lib/gts7xl-spen/mode >/dev/null; notify-send -t 1500 -i input-tablet "S Pen" "Режим: $N"\''
            );
        });
        this._indicator.menu.addMenuItem(modeItem);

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
