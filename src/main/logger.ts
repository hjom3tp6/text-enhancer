import log from 'electron-log';
import { app } from 'electron';
import { join } from 'path';

log.transports.file.resolvePathFn = () =>
  join(app.getPath('logs'), 'main.log');

log.transports.file.level = 'debug';
log.transports.console.level = 'debug';

export default log;
