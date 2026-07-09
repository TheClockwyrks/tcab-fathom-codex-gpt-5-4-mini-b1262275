# Fathom

Fathom is a browser-based deep-sea maze chase built with Canvas 2D and Vite.
You play a glowing forager through a dark trench, eating plankton while three
predators hunt by different signals: light, sound, and flare-light.

## Install

```bash
npm install
```

## Development

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

The production site is written to `dist/`.

## Controls

- Move: Arrow keys or `WASD`
- Sonar pulse: `Space`
- Ink: `Shift`
- Pause: `Esc` or `P`
- Menus: `Up`/`Down` or `W`/`S`, `Enter` or `Space` to select

## Notes

- The game runs entirely in the browser with no backend.
- The build is configured to work from a relative base path, so it can be served
  from a subdirectory.
