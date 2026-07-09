const MANIFEST = import.meta.glob('../assets/**/*.png', {
  eager: true,
  import: 'default',
  query: '?url',
});

const ASSET_GROUPS = {
  glimmerfin: 8,
  lanternjaw: 16,
  gloamfin: 8,
  flarefish: 8,
  'sonar-pulse': 8,
  'flare-bloom': 8,
  'trench-walls': 19,
};

export function buildAssetUrls() {
  const out = {};
  for (const [group, frames] of Object.entries(ASSET_GROUPS)) {
    out[group] = [];
    for (let i = 0; i < frames; i += 1) {
      const suffix = `../assets/${group}/${i}.png`;
      const url = MANIFEST[suffix];
      if (!url) {
        throw new Error(`Missing asset frame: ${suffix}`);
      }
      out[group].push(url);
    }
  }
  return out;
}

export async function loadImages() {
  const urls = buildAssetUrls();
  const images = {};
  const loads = [];

  for (const [group, frames] of Object.entries(urls)) {
    images[group] = [];
    frames.forEach((src, index) => {
      loads.push(
        new Promise((resolve, reject) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => resolve();
          img.onerror = reject;
          img.src = src;
          images[group][index] = img;
        }),
      );
    });
  }

  await Promise.all(loads);
  return images;
}
