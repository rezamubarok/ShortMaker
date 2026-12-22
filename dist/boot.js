(function () {
  var tag = 'v1.9.0';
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
