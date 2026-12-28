import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const MODES = [
    ['off',    'Выкл'],
    ['light',  'Лёгкий (1/4)'],
    ['medium', 'Средний (1/2)'],
];

const PixelShiftToggle = GObject.registerClass(
class PixelShiftToggle extends QuickSettings.QuickMenuToggle {
    _init(ext) {
        super._init({
            title: 'Защита AMOLED',
            subtitle: 'Выкл',
            iconName: 'video-display-symbolic',
            toggleMode: true,
        });
        this._ext = ext;
        this.menu.setHeader('video-display-symbolic', 'Pixel Shift (защита экрана)');
        this._items = {};
        for (const [id, label] of MODES) {
            const item = new PopupMenu.PopupMenuItem(label);
            item.connect('activate', () => this._ext.setMode(id));
            this.menu.addMenuItem(item);
            this._items[id] = item;
        }
        this.connect('clicked', () => {
            const order = ['off', 'light', 'medium'];
            const next = order[(order.indexOf(this._ext.mode) + 1) % order.length];
            this._ext.setMode(next);
        });
    }

    sync(mode) {
        this.checked = mode !== 'off';
        const found = MODES.find(([id]) => id === mode);
        this.subtitle = found ? found[1] : 'Выкл';
        for (const [id, item] of Object.entries(this._items))
            item.setOrnament(id === mode ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
    }
});

const PixelShiftIndicator = GObject.registerClass(
class PixelShiftIndicator extends QuickSettings.SystemIndicator {
    _init(ext) {
        super._init();
        this._toggle = new PixelShiftToggle(ext);
        this.quickSettingsItems.push(this._toggle);
    }

    sync(mode) {
        this._toggle.sync(mode);
    }

    destroy() {
        this.quickSettingsItems.forEach(i => i.destroy());
        super.destroy();
    }
});

export default class PixelShiftExtension extends Extension {
    enable() {
        this._confDir = `${GLib.get_user_config_dir()}/gts7xl`;
        this._confPath = `${this._confDir}/pixelshift.conf`;
        this.mode = this._loadMode();
        this._phase = 0;

        this._overlay = new St.Widget({
            reactive: false,
            can_focus: false,
            visible: false,
        });
        Main.layoutManager.addChrome(this._overlay, {
            affectsInputRegion: false,
            trackFullscreen: false,
        });

        this._indicator = new PixelShiftIndicator(this);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);

        this._monSig = Main.layoutManager.connect('monitors-changed', () => this._apply());
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
            if (this.mode !== 'off') {
                this._phase = (this._phase + 1) % 4;
                this._apply();
            }
            return GLib.SOURCE_CONTINUE;
        });

        this._apply();
    }

    _loadMode() {
        for (const p of [this._confPath, '/etc/gts7xl/pixelshift.conf']) {
            try {
                const [ok, bytes] = GLib.file_get_contents(p);
                if (!ok) continue;
                const txt = new TextDecoder().decode(bytes);
                const m = txt.match(/^\s*PIXELSHIFT\s*=\s*(off|light|medium)\s*$/m);
                if (m) return m[1];
            } catch (_e) {}
        }
        return 'off';
    }

    setMode(newMode) {
        this.mode = newMode;
        this._phase = 0;
        try {
            GLib.mkdir_with_parents(this._confDir, 0o755);
            GLib.file_set_contents(this._confPath, `PIXELSHIFT=${newMode}\nINTERVAL=60\n`);
        } catch (_e) {}
        this._apply();
    }

    _findDsiMonitor() {
        const mons = Main.layoutManager.monitors || [];
        return mons.find(m =>
            (m.connector && m.connector.includes('DSI')) ||
            (Math.max(m.width, m.height) === 1400 && Math.min(m.width, m.height) === 876) ||
            (Math.max(m.width, m.height) === 2800 && Math.min(m.width, m.height) === 1752)
        ) || Main.layoutManager.primaryMonitor;
    }

    _apply() {
        if (this._indicator)
            this._indicator.sync(this.mode);
        if (!this._overlay)
            return;
        if (this.mode === 'off') {
            this._overlay.hide();
            this._overlay.set_style('');
            return;
        }
        const mon = this._findDsiMonitor();
        if (!mon) {
            this._overlay.hide();
            return;
        }
        const idx = this.mode === 'medium' ? (this._phase % 2) : (this._phase % 4);
        const pngPath = `${this.path}/patterns/${this.mode}-${idx}.png`;
        this._overlay.set_position(mon.x, mon.y);
        this._overlay.set_size(mon.width, mon.height);
        this._overlay.set_style(
            `background-image: url("file://${pngPath}"); ` +
            `background-repeat: repeat; ` +
            `background-size: 1px 1px;`
        );
        this._overlay.show();
    }

    disable() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = null;
        }
        if (this._monSig) {
            Main.layoutManager.disconnect(this._monSig);
            this._monSig = null;
        }
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
        if (this._overlay) {
            Main.layoutManager.removeChrome(this._overlay);
            this._overlay.destroy();
            this._overlay = null;
        }
    }
}
