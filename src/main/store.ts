import Store from 'electron-store';
import { join } from 'path';
import { homedir } from 'os';

interface StoreSchema {
  hotkey: string;
  model: string;
}

const store = new Store<StoreSchema>({
  cwd: join(homedir(), '.config', 'text-enhancer'),
  defaults: {
    hotkey: 'Option+Space',
    model: 'google/gemini-2.5-flash-lite',
  },
});

export default store;
