import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { App } from './app/App';
import { createFetchApi } from './app/api';
import './index.css';

const container = document.getElementById('root');
const api = createFetchApi();

if (container) {
  createRoot(container).render(
    <StrictMode>
      <App
        variant="inline"
        api={api}
        onEnterRoom={(event) => {
          requestExpandedMode(event, 'game');
        }}
      />
    </StrictMode>
  );
}
