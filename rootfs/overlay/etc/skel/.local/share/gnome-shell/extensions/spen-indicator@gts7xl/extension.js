import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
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

        // Нажатие на индикатор в панели переключает режим Указка / Жесты
        this._indicator.connect('button-press-event', () => {
            GLib.spawn_command_line_async(
                'bash -c \'M=$(cat /var/lib/gts7xl-spen/mode 2>/dev/null); [ "$M" = "pointer" ] && N="gestures" || N="pointer"; echo "$N" | sudo tee /var/lib/gts7xl-spen/mode >/dev/null; notify-send -t 1500 -i input-tablet "S Pen" "Режим: $N"\''
            );
        });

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
