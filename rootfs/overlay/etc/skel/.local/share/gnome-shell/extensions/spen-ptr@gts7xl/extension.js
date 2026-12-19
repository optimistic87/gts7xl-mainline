import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class SPenPtrExtension {
    enable() {
        this._last = '';
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            try {
                if (Main.sessionMode.isLocked || !Main.layoutManager.monitors.length)
                    return GLib.SOURCE_CONTINUE;
                const [px, py] = global.get_pointer();
                const sw = global.stage.width || 2800;
                const sh = global.stage.height || 1752;
                const x = Math.round((px * 2800) / sw);
                const y = Math.round((py * 1752) / sh);
                const s = `${x} ${y}`;
                if (s !== this._last) {
                    this._last = s;
                    GLib.file_set_contents('/tmp/spen-pointer', s);
                }
            } catch (e) {}
            return GLib.SOURCE_CONTINUE;
        });
    }

    disable() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = null;
        }
    }
}
