import { Tray, Menu, nativeImage, app } from 'electron';
import { join } from 'path';
import log from './logger';

let tray: Tray | null = null;

export function createTray(onSettings: () => void): Tray {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(__dirname, '../../resources/icon.png');
  const icon = nativeImage.createFromPath(iconPath);
  // Use Template image on macOS for auto dark/light mode adaptation
  icon.setTemplateImage(true);

  tray = new Tray(icon);
  tray.setToolTip('Text Enhancer');

  const menu = Menu.buildFromTemplate([
    { label: 'Text Enhancer', enabled: false },
    { type: 'separator' },
    { label: 'Settings', click: onSettings },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);

  tray.setContextMenu(menu);
  log.info('[tray] created');
  return tray;
}

export function destroyTray(): void {
  tray?.destroy();
  tray = null;
}
