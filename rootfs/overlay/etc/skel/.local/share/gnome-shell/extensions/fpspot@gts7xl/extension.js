import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const EVENTS = '/run/gts7xl-fp/events.sock';
const PANEL_W = 2800, PANEL_H = 1752, PX_PER_MM = 2800 / 267;
const SENSOR_X = PANEL_W - 13.3 * PX_PER_MM, SENSOR_Y = PANEL_H / 2, SENSOR_D = 9.1 * PX_PER_MM;
const ZONE = 2.5;

export default class FpSpot extends Extension {
    enable() {
        this._mask = new St.Widget({reactive: false, visible: false, style: 'background-color: rgba(0,0,0,0.85);'});
        this._spot = new St.Widget({reactive: false, visible: false});
        Main.uiGroup.add_child(this._mask);
        Main.uiGroup.add_child(this._spot);
        this._active = false;
        this._seq = null;
        this._prevFocus = null;
        this._transform = 0;
        this._scale = 2;
        this._cancel = new Gio.Cancellable();
        this._touchId = global.stage.connect('captured-event', (a, ev) => this._touch(ev));
        this._monId = Main.layoutManager.connect('monitors-changed', () => this._readTransform());
        this._modeId = Main.sessionMode.connect('updated', () => this._sendPassive());
        this._readTransform();
        this._connect();
    }

    disable() {
        global.stage.disconnect(this._touchId);
        Main.layoutManager.disconnect(this._monId);
        Main.sessionMode.disconnect(this._modeId);
        this._cancel.cancel();
        if (this._retry)
            GLib.source_remove(this._retry);
        this._retry = 0;
        this._conn?.close(null);
        this._conn = null;
        this._mask.destroy();
        this._spot.destroy();
        this._mask = this._spot = null;
    }

    _dsiMonitor() {
        const mons = Main.layoutManager.monitors || [];
        return mons.find(m =>
            (m.connector && m.connector.startsWith('DSI')) ||
            (Math.max(m.width, m.height) === 1400 && Math.min(m.width, m.height) === 876) ||
            (Math.max(m.width, m.height) === 2800 && Math.min(m.width, m.height) === 1752)
        ) || Main.layoutManager.primaryMonitor;
    }

    _readTransform() {
        Gio.DBus.session.call('org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig',
            'org.gnome.Mutter.DisplayConfig', 'GetCurrentState', null, null,
            Gio.DBusCallFlags.NONE, -1, this._cancel, (c, res) => {
                try {
                    const [, , logical] = c.call_finish(res).recursiveUnpack();
                    for (const [, , scale, transform, primary, mons] of logical) {
                        if (mons.some(m => m[0].startsWith('DSI')) || primary) {
                            this._transform = transform;
                            this._scale = scale;
                            if (mons.some(m => m[0].startsWith('DSI')))
                                break;
                        }
                    }
                } catch (e) {
                    console.warn(`fpspot: display state: ${e}`);
                }
            });
    }

    _sensor() {
        const m = this._dsiMonitor();
        let x, y;
        switch (this._transform & 3) {
        case 1: x = PANEL_H - SENSOR_Y; y = SENSOR_X; break;
        case 2: x = PANEL_W - SENSOR_X; y = PANEL_H - SENSOR_Y; break;
        case 3: x = SENSOR_Y; y = PANEL_W - SENSOR_X; break;
        default: x = SENSOR_X; y = SENSOR_Y;
        }
        return [m.x + x / this._scale, m.y + y / this._scale, SENSOR_D / this._scale];
    }

    _ring() {
        const [x, y, d0] = this._sensor();
        const d = Math.round(d0);
        this._spot.set_size(d, d);
        this._spot.set_position(Math.round(x - d / 2), Math.round(y - d / 2));
        this._spot.style = 'background-color: rgba(255,255,255,0.10); border: 2px solid rgba(255,255,255,0.85); border-radius: 4px;';
        this._mask.hide();
        this._raise();
        this._spot.show();
    }

    _lit() {
        const m = this._dsiMonitor();
        const [x, y, d0] = this._sensor();
        const d = Math.round(d0 * 2.2);
        this._mask.set_position(m.x, m.y);
        this._mask.set_size(m.width, m.height);
        this._spot.set_size(d, d);
        this._spot.set_position(Math.round(x - d / 2), Math.round(y - d / 2));
        this._spot.style = `background-color: white; border-radius: ${d / 2}px;`;
        this._mask.show();
        this._spot.show();
        this._raise();
    }

    _raise() {
        const p = this._spot.get_parent();
        p?.set_child_above_sibling(this._mask, null);
        p?.set_child_above_sibling(this._spot, null);
    }

    _send(line) {
        try {
            this._conn?.get_output_stream().write_all(`${line}\n`, null);
        } catch {}
    }

    _sendPassive() {
        this._send(Main.sessionMode.isLocked ? 'PASSIVE 1' : 'PASSIVE 0');
    }

    _restoreFocus() {
        try {
            if (this._prevFocus && global.display.focus_window !== this._prevFocus)
                this._prevFocus.activate(global.get_current_time());
        } catch (_e) {}
    }

    _touch(ev) {
        if (!this._active)
            return Clutter.EVENT_PROPAGATE;
        const t = ev.type();
        if (t === Clutter.EventType.TOUCH_BEGIN || t === Clutter.EventType.BUTTON_PRESS) {
            const [x, y] = ev.get_coords();
            const [sx, sy, d] = this._sensor();
            if (Math.hypot(x - sx, y - sy) > d * ZONE)
                return Clutter.EVENT_PROPAGATE;
            this._seq = true;
            this._lit();
            this._send('TOUCH DOWN');
            this._restoreFocus();
            return Clutter.EVENT_STOP;
        }
        if (!this._seq)
            return Clutter.EVENT_PROPAGATE;
        if (t === Clutter.EventType.TOUCH_UPDATE || t === Clutter.EventType.MOTION) {
            return Clutter.EVENT_STOP;
        }
        if (t === Clutter.EventType.TOUCH_END || t === Clutter.EventType.TOUCH_CANCEL ||
            t === Clutter.EventType.BUTTON_RELEASE) {
            this._seq = null;
            this._send('TOUCH UP');
            this._ring();
            this._restoreFocus();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _event(line) {
        if (line === 'ACTIVE 1') {
            this._active = true;
            this._prevFocus = global.display.focus_window;
            this._ring();
        } else if (line === 'FINGER DOWN' && this._active && !this._seq) {
            this._lit();
        } else if (line === 'FINGER UP' && this._active && !this._seq) {
            this._ring();
        } else if (line === 'ACTIVE 0') {
            this._active = false;
            this._seq = null;
            this._mask.hide();
            this._spot.hide();
            this._restoreFocus();
            this._prevFocus = null;
        }
    }

    _connect() {
        const client = new Gio.SocketClient();
        client.connect_async(new Gio.UnixSocketAddress({path: EVENTS}), this._cancel, (c, res) => {
            try {
                this._conn = c.connect_finish(res);
            } catch {
                if (!this._cancel.is_cancelled())
                    this._retry = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 3, () => {
                        this._retry = 0;
                        this._connect();
                        return GLib.SOURCE_REMOVE;
                    });
                return;
            }
            this._send('HELLO');
            this._sendPassive();
            this._read(new Gio.DataInputStream({base_stream: this._conn.get_input_stream()}));
        });
    }

    _read(stream) {
        stream.read_line_async(GLib.PRIORITY_DEFAULT, this._cancel, (s, res) => {
            let line = null;
            try {
                [line] = s.read_line_finish_utf8(res);
            } catch {}
            if (line === null) {
                this._event('ACTIVE 0');
                this._conn = null;
                if (!this._cancel.is_cancelled())
                    this._connect();
                return;
            }
            this._event(line.trim());
            this._read(s);
        });
    }
}
