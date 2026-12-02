import './style.css';
import { App, parseDevDay } from './app';

const root = document.getElementById('app')!;
const dev = parseDevDay(location.search);
if (dev === 'invalid') {
  root.innerHTML = '<p class="notice">Dev mode needs <code>?day=YYYY-MM-DD</code>.</p>';
} else {
  new App(root, { dev }).route();
}
