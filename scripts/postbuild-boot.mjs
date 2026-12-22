import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = String(pkg.version || '1.0.0').trim();
const distDir = path.join(rootDir, 'dist');
const bundlePath = path.join(distDir, 'shortmaker.bundle.js');
const cssPath = path.join(distDir, 'shortmaker.css');
const bootPath = path.join(distDir, 'boot.js');

if (!fs.existsSync(bundlePath)) {
  throw new Error(`Bundle tidak ditemukan: ${bundlePath}`);
}
if (!fs.existsSync(cssPath)) {
  throw new Error(`CSS bundle tidak ditemukan: ${cssPath}`);
}

const bootCode = `(function () {
  var tag = 'v${version}';
  var repo = 'rezamubarok/ShortMaker';
  var primaryBase = 'https://rezamubarok.github.io/ShortMaker/dist';
  var fallbackBase = 'https://cdn.jsdelivr.net/gh/' + repo + '@' + tag + '/dist';

  function showErr(msg) {
    var sub = document.getElementById('sm-loader-sub');
    if (sub) {
      sub.innerHTML =
        '<p style="color:#f87171;margin:8px 0 14px;">' + msg + '</p>' +
        '<button class="sm-err-btn" onclick="location.reload()">Muat Ulang</button>';
    }
  }

  function injectAssets(base, tagLabel, allowFallback) {
    var bust = '?v=' + encodeURIComponent(tagLabel);
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = base + '/shortmaker.css' + bust;
    document.head.appendChild(link);

    var script = document.createElement('script');
    script.src = base + '/shortmaker.bundle.js' + bust;
    script.async = true;
    script.onerror = function () {
      if (allowFallback) {
        injectAssets(fallbackBase, tag + '-cdn', false);
      } else {
        showErr('Gagal memuat ShortMaker. Periksa koneksi internet lalu coba lagi.');
      }
    };
    document.head.appendChild(script);
  }

  injectAssets(primaryBase, tag, true);
})();
`;

fs.writeFileSync(bootPath, bootCode, 'utf8');
const bundleKb = (fs.statSync(bundlePath).size / 1024).toFixed(1);
const cssKb = (fs.statSync(cssPath).size / 1024).toFixed(1);
console.log(
  `[postbuild] Generated GitHub Pages dist/boot.js (@v${version}, bundle: ${bundleKb} kB, css: ${cssKb} kB)`
);
