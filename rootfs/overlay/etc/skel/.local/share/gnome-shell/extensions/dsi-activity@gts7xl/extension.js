import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class DsiActivityExtension extends Extension {
    enable() {
        this._path = `${GLib.get_user_runtime_dir()}/gts7xl-focus-mon`;
        this._sig = global.display.connect('notify::focus-window', () => this._write());
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._write();
            return GLib.SOURCE_CONTINUE;
        });
        this._write();
    }

    _write() {
        try {
            let conn = 'NONE';
            const fw = global.display.focus_window;
            if (fw) {
                const idx = fw.get_monitor();
                const mon = Main.layoutManager.monitors[idx];
                if (mon && mon.connector)
                    conn = mon.connector;
            }
            GLib.file_set_contents(this._path, conn);
        } catch (_e) {}
    }

    disable() {
        if (this._sig) {
            global.display.disconnect(this._sig);
            this._sig = null;
        }
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = null;
        }
    }
}
