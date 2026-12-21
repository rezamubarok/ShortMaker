import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

function mountShortMaker(container?: HTMLElement | null): void {
  const target =
    container ||
    document.getElementById('shortmaker-root') ||
    (() => {
      const div = document.createElement('div');
      div.id = 'shortmaker-root';
      document.body.appendChild(div);
      return div;
    })();

  createRoot(target).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

if (typeof window !== 'undefined') {
  window.ShortMakerMount = mountShortMaker;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountShortMaker());
  } else {
    mountShortMaker();
  }
}
