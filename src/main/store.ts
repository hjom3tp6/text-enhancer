import Store from 'electron-store';

interface StoreSchema {
  hotkey: string;
  model: string;
}

const store = new Store<StoreSchema>({
  defaults: {
    hotkey: 'Option+Space',
    model: 'openai/gpt-4o-mini',
  },
});

export default store;
