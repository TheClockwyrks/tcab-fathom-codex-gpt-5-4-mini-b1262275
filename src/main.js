import './styles.css';
import { loadImages } from './assets.js';
import { Game } from './game.js';

const app = document.getElementById('app');
const canvas = document.createElement('canvas');
canvas.width = 1280;
canvas.height = 720;
app.appendChild(canvas);

loadImages().then((images) => {
  const game = new Game(canvas, images);
  window.__fathom = game;
  const loop = (now) => {
    game.frame(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
