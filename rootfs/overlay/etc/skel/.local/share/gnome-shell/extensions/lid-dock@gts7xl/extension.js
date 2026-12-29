import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const CONF = '/etc/systemd/logind.conf.d/power.conf';

const LidDockToggle = GObject.registerClass(
class LidDockToggle extends QuickSettings.QuickToggle {
    _init() {
        super._init({
            title: 'Крышка с хабом',
            subtitle: 'Сон',
            iconName: 'computer-laptop-symbolic',
            toggleMode: true,
        });
        this._sync();
        this.connect('clicked', () => {
            const next = this._readMode() === 'suspend' ? 'ignore' : 'suspend';
            try {
                Gio.Subprocess.new(
                    ['pkexec', '/usr/local/sbin/gts7xl-lid-dock-set', next],
                    Gio.SubprocessFlags.NONE
                );
            } catch (_e) {}
            this._applyUi(next);
        });
    }

    _readMode() {
        try {
            const [ok, bytes] = GLib.file_get_contents(CONF);
            if (ok) {
                const txt = new TextDecoder().decode(bytes);
                const m = txt.match(/^\s*HandleLidSwitchDocked\s*=\s*(suspend|ignore)\s*$/m);
                if (m) return m[1];
            }
        } catch (_e) {}
        return 'suspend';
    }

    _applyUi(mode) {
        const isSleep = mode === 'suspend';
        this.checked = isSleep;
        this.subtitle = isSleep ? 'Сон' : 'Работать на мониторе';
    }

    _sync() {
        this._applyUi(this._readMode());
    }
});

const LidDockIndicator = GObject.registerClass(
class LidDockIndicator extends QuickSettings.SystemIndicator {
    _init() {
        super._init();
        this.quickSettingsItems.push(new LidDockToggle());
    }

    destroy() {
        this.quickSettingsItems.forEach(i => i.destroy());
        super.destroy();
    }
});

export default class LidDockExtension extends Extension {
    enable() {
        this._ind = new LidDockIndicator();
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._ind);
    }

    disable() {
        if (this._ind) {
            this._ind.destroy();
            this._ind = null;
        }
    }
}
