import Store from 'electron-store';

interface StoreSchema {
  hotkey: string;
  model: string;
}

const store = new Store<StoreSchema>({
  defaults: {
    hotkey: 'Option+Space',
    model: 'google/gemini-2.5-flash-lite-preview',
  },
});

export default store;
