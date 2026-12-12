import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const LED_PATH = '/sys/class/leds/white:flash/brightness';
const ON_BRIGHTNESS = '110';

const FlashlightToggle = GObject.registerClass(
class FlashlightToggle extends QuickSettings.QuickToggle {
    _init() {
        super._init({
            title: 'Flashlight',
            iconName: 'weather-clear-symbolic',
            toggleMode: true,
        });

        this._file = Gio.File.new_for_path(LED_PATH);
        this._syncState();

        this._monitor = this._file.monitor_file(Gio.FileMonitorFlags.NONE, null);
        this._monitorId = this._monitor.connect('changed', () => this._syncState());

        this._clickedId = this.connect('clicked', () => {
            this._setBrightness(this.checked ? ON_BRIGHTNESS : '0');
        });
    }

    _syncState() {
        try {
            const [ok, contents] = this._file.load_contents(null);
            if (ok) {
                const val = parseInt(new TextDecoder().decode(contents).trim(), 10);
                this.checked = val > 0;
            }
        } catch (e) {
            logError(e, 'FlashlightToggle: failed to read brightness');
        }
    }

    _setBrightness(val) {
        try {
            const bytes = new TextEncoder().encode(val);
            this._file.replace_contents(bytes, null, false, Gio.FileCreateFlags.NONE, null);
        } catch (e) {
            logError(e, 'FlashlightToggle: failed to write brightness');
            this._syncState();
        }
    }

    destroy() {
        if (this._monitorId) {
            this._monitor.disconnect(this._monitorId);
            this._monitorId = 0;
        }
        this._monitor?.cancel();
        this._monitor = null;

        if (this._clickedId) {
            this.disconnect(this._clickedId);
            this._clickedId = 0;
        }
        super.destroy();
    }
});

const FlashlightIndicator = GObject.registerClass(
class FlashlightIndicator extends QuickSettings.SystemIndicator {
    _init() {
        super._init();
        this._toggle = new FlashlightToggle();
        this.quickSettingsItems.push(this._toggle);
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

export default class FlashlightExtension extends Extension {
    enable() {
        this._indicator = new FlashlightIndicator();
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
