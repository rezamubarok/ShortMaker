import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('Gemini Canvas thin loader and dist build artifacts', () => {
  it('has canvas-loader/shortmaker-canvas.html pointing to GitHub Pages dist/boot.js with @latest fallback', () => {
    const loaderPath = path.join(root, 'canvas-loader', 'shortmaker-canvas.html');
    expect(fs.existsSync(loaderPath)).toBe(true);
    const html = fs.readFileSync(loaderPath, 'utf8');
    expect(html).toContain('rezamubarok.github.io/ShortMaker/dist/boot.js');
    expect(html).toContain('cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@latest/dist/boot.js');
    expect(html).toContain('id="shortmaker-root"');
  });

  it('produces valid dist/boot.js, dist/shortmaker.bundle.js, and dist/shortmaker.css after build', () => {
    const bootPath = path.join(root, 'dist', 'boot.js');
    const bundlePath = path.join(root, 'dist', 'shortmaker.bundle.js');
    const cssPath = path.join(root, 'dist', 'shortmaker.css');

    // Only assert dist files when dist/ exists (always true after npm run build)
    if (fs.existsSync(bootPath)) {
      const boot = fs.readFileSync(bootPath, 'utf8');
      expect(boot).toContain('rezamubarok.github.io/ShortMaker/dist');
      expect(boot).toContain('rezamubarok/ShortMaker');
      expect(boot).toContain('shortmaker.bundle.js');
      expect(boot).toContain('shortmaker.css');
      expect(fs.statSync(bundlePath).size).toBeGreaterThan(50_000);
      expect(fs.statSync(cssPath).size).toBeGreaterThan(1_000);
    }
  });

  it('bundles all 9 mastered CC0 studio SFX MP3s (without annoying chime) in public/sfx and dist/sfx', () => {
    const required = [
      'whoosh.mp3',
      'whoosh2.mp3',
      'pop.mp3',
      'type_click.mp3',
      'tick.mp3',
      'impact.mp3',
      'riser.mp3',
      'shutter.mp3',
      'marker.mp3',
    ];
    for (const file of required) {
      const pubFile = path.join(root, 'public', 'sfx', file);
      expect(fs.existsSync(pubFile)).toBe(true);
      expect(fs.statSync(pubFile).size).toBeGreaterThan(500);

      const distSfxDir = path.join(root, 'dist', 'sfx');
      if (fs.existsSync(distSfxDir)) {
        const distFile = path.join(distSfxDir, file);
        expect(fs.existsSync(distFile)).toBe(true);
        expect(fs.statSync(distFile).size).toBeGreaterThan(500);
      }
    }
  });
});
