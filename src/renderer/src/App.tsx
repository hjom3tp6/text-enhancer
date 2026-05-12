import { useEffect, useState } from 'react';
import Settings from './Settings';
import Toast from './Toast';
import InputBox from './InputBox';

type WindowType = 'settings' | 'toast' | 'input';

function getWindowType(): WindowType {
  const params = new URLSearchParams(window.location.search);
  return (params.get('window') as WindowType) ?? 'settings';
}

export default function App(): JSX.Element {
  const [windowType] = useState<WindowType>(getWindowType);

  useEffect(() => {
    document.title = windowType === 'settings' ? 'Text Enhancer — Settings' : '';
  }, [windowType]);

  if (windowType === 'toast') return <Toast />;
  if (windowType === 'input') return <InputBox />;
  return <Settings />;
}
