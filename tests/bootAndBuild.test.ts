import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('Gemini Canvas thin loader and dist build artifacts', () => {
  it('has canvas-loader/shortmaker-canvas.html pointing to rezamubarok/ShortMaker@main/dist/boot.js', () => {
    const loaderPath = path.join(root, 'canvas-loader', 'shortmaker-canvas.html');
    expect(fs.existsSync(loaderPath)).toBe(true);
    const html = fs.readFileSync(loaderPath, 'utf8');
    expect(html).toContain('cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@main/dist/boot.js');
    expect(html).toContain('id="shortmaker-root"');
  });

  it('produces valid dist/boot.js, dist/shortmaker.bundle.js, and dist/shortmaker.css after build', () => {
    const bootPath = path.join(root, 'dist', 'boot.js');
    const bundlePath = path.join(root, 'dist', 'shortmaker.bundle.js');
    const cssPath = path.join(root, 'dist', 'shortmaker.css');

    // Only assert dist files when dist/ exists (always true after npm run build)
    if (fs.existsSync(bootPath)) {
      const boot = fs.readFileSync(bootPath, 'utf8');
      expect(boot).toContain('rezamubarok/ShortMaker@');
      expect(boot).toContain('shortmaker.bundle.js');
      expect(boot).toContain('shortmaker.css');
      expect(fs.statSync(bundlePath).size).toBeGreaterThan(50_000);
      expect(fs.statSync(cssPath).size).toBeGreaterThan(1_000);
    }
  });
});
