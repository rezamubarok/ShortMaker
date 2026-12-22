(function () {
  var tag = 'v1.7.0';
  var primaryBase = 'https://cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@' + tag + '/dist';
  var fallbackBase = 'https://cdn.jsdelivr.net/gh/rezamubarok/ShortMaker@main/dist';
  var bust = '?v=' + encodeURIComponent(tag);

  function showErr(msg) {
    var sub = document.getElementById('sm-loader-sub');
    if (sub) {
      sub.innerHTML =
        '<p style="color:#f87171;margin:8px 0 14px;">' + msg + '</p>' +
        '<button class="sm-err-btn" onclick="location.reload()">Muat Ulang</button>';
    }
  }

  function injectAssets(base, allowFallback) {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = base + '/shortmaker.css' + bust;
    document.head.appendChild(link);

    var script = document.createElement('script');
    script.src = base + '/shortmaker.bundle.js' + bust;
    script.async = true;
    script.onerror = function () {
      if (allowFallback) {
        injectAssets(fallbackBase, false);
      } else {
        showErr('Gagal memuat ShortMaker dari CDN. Periksa koneksi internet lalu coba lagi.');
      }
    };
    document.body.appendChild(script);
  }

  injectAssets(primaryBase, true);
})();
