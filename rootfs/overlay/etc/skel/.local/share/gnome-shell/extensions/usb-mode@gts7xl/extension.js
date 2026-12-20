import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const STATE_PATH = '/var/lib/gts7xl-usb/gadget';
const MODES = [
    ['network', 'Сеть USB-C (Второй экран)'],
    ['debug',   'Отладка (Сеть + Serial)'],
    ['none',    'Только зарядка'],
];

const UsbModeToggle = GObject.registerClass(
class UsbModeToggle extends QuickSettings.QuickMenuToggle {
    _init() {
        super._init({
            title: 'USB-C',
            subtitle: 'Сеть',
            iconName: 'network-wired-symbolic',
            toggleMode: true,
        });

        this.menu.setHeader('network-wired-symbolic', 'Режим USB-C (Tab S7+)');
        this._items = {};
        for (const [code, label] of MODES) {
            const item = new PopupMenu.PopupMenuItem(label);
            item.connect('activate', () => this._setMode(code));
            this.menu.addMenuItem(item);
            this._items[code] = item;
        }
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const guiItem = new PopupMenu.PopupMenuItem('Параметры и питание USB-C...');
        guiItem.connect('activate', () => {
            GLib.spawn_command_line_async('/usr/local/bin/gts7xl-usb-gui');
        });
        this.menu.addMenuItem(guiItem);

        this._file = Gio.File.new_for_path(STATE_PATH);
        this._syncState();

        try {
            this._monitor = this._file.monitor_file(Gio.FileMonitorFlags.NONE, null);
            this._monitorId = this._monitor.connect('changed', () => this._syncState());
        } catch (e) {
            this._monitorId = 0;
        }

        this._clickedId = this.connect('clicked', () => {
            this._setMode(this.checked ? 'network' : 'none');
        });
    }

    _syncState() {
        let mode = 'debug';
        try {
            const [ok, contents] = this._file.load_contents(null);
            if (ok) {
                const s = new TextDecoder().decode(contents).trim();
                if (s) mode = s;
            }
        } catch (e) {}

        const names = {
            network: 'Сеть (2-й экран)',
            debug:   'Отладка + Сеть',
            serial:  'Serial',
            none:    'Только зарядка',
        };
        this.checked = (mode === 'network' || mode === 'debug');
        this.subtitle = names[mode] || mode;
        for (const [code, item] of Object.entries(this._items)) {
            item.setOrnament(code === mode ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
        }
    }

    _setMode(mode) {
        try {
            GLib.spawn_command_line_async(`pkexec /usr/local/sbin/gts7xl-usb-mode gadget ${mode}`);
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
                this._syncState();
                return GLib.SOURCE_REMOVE;
            });
        } catch (e) {
            logError(e, 'UsbModeToggle: failed to switch mode');
        }
    }

    destroy() {
        if (this._monitorId && this._monitor) {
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

const UsbModeIndicator = GObject.registerClass(
class UsbModeIndicator extends QuickSettings.SystemIndicator {
    _init() {
        super._init();
        this._toggle = new UsbModeToggle();
        this.quickSettingsItems.push(this._toggle);
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

export default class UsbModeExtension extends Extension {
    enable() {
        this._indicator = new UsbModeIndicator();
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
