import { createRoot } from 'react-dom/client';
import { App } from '../src/client/app/App';
import { createMockApi } from './mockApi';
import '../src/client/index.css';

const params = new URLSearchParams(window.location.search);
const variant = params.get('variant') === 'inline' ? 'inline' : 'expanded';

const container = document.getElementById('root');

if (container) {
  createRoot(container).render(
    <App
      variant={variant}
      api={createMockApi()}
      onEnterRoom={() => {
        document.body.dataset.enteredExpanded = 'true';
      }}
      onOpenLink={(url) => {
        console.info('open link', url);
      }}
    />
  );
}
