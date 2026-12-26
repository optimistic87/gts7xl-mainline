import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const CONF_PATH = '/etc/gts7xl-charge-limit.conf';
const MODES = [
    [60,  '60% — Режим хранения (55–60%)'],
    [80,  '80% — Защита батареи (75–80%)'],
    [85,  '85% — Сбалансированный'],
    [90,  '90% — Повышенный запас'],
    [100, '100% — Полный заряд'],
];

const ChargeLimitToggle = GObject.registerClass(
class ChargeLimitToggle extends QuickSettings.QuickMenuToggle {
    _init() {
        super._init({
            title: 'Заряд батареи',
            subtitle: 'Защита (80%)',
            iconName: 'battery-good-symbolic',
            toggleMode: true,
        });

        this.menu.setHeader('battery-good-symbolic', 'Лимит заряда (Tab S7+)');
        this._items = {};
        for (const [val, label] of MODES) {
            const item = new PopupMenu.PopupMenuItem(label);
            item.connect('activate', () => this._setLimit(val));
            this.menu.addMenuItem(item);
            this._items[val] = item;
        }
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const guiItem = new PopupMenu.PopupMenuItem('Параметры и ток батареи...');
        guiItem.connect('activate', () => {
            GLib.spawn_command_line_async('/usr/local/bin/gts7xl-charge-gui');
        });
        this.menu.addMenuItem(guiItem);

        this._file = Gio.File.new_for_path(CONF_PATH);
        this._syncState();

        try {
            this._monitor = this._file.monitor_file(Gio.FileMonitorFlags.NONE, null);
            this._monitorId = this._monitor.connect('changed', () => this._syncState());
        } catch (e) {
            this._monitorId = 0;
        }

        this._clickedId = this.connect('clicked', () => {
            this._setLimit(this.checked ? 80 : 100);
        });
    }

    _syncState() {
        let lim = 80;
        try {
            const [ok, contents] = this._file.load_contents(null);
            if (ok) {
                const v = parseInt(new TextDecoder().decode(contents).trim(), 10);
                if (!Number.isNaN(v)) lim = v;
            }
        } catch (e) {}

        const names = {
            60:  'Хранение (60%)',
            80:  'Защита (80%)',
            85:  'Баланс (85%)',
            90:  'Запас (90%)',
            100: 'Полный (100%)',
        };
        this.checked = (lim < 100);
        this.subtitle = names[lim] || `Лимит ${lim}%`;
        for (const [val, item] of Object.entries(this._items)) {
            item.setOrnament(Number(val) === lim ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
        }
    }

    _setLimit(val) {
        try {
            GLib.spawn_command_line_async(`pkexec /usr/local/sbin/gts7xl-charge-limit-set ${val}`);
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => {
                this._syncState();
                return GLib.SOURCE_REMOVE;
            });
        } catch (e) {
            logError(e, 'ChargeLimitToggle: failed to set limit');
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

const ChargeLimitIndicator = GObject.registerClass(
class ChargeLimitIndicator extends QuickSettings.SystemIndicator {
    _init() {
        super._init();
        this._toggle = new ChargeLimitToggle();
        this.quickSettingsItems.push(this._toggle);
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

export default class ChargeLimitExtension extends Extension {
    enable() {
        this._indicator = new ChargeLimitIndicator();
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
