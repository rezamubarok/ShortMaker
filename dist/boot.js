(function () {
  var fallbackTag = 'v1.7.0';
  var repo = 'rezamubarok/ShortMaker';
  var fallbackBase = 'https://cdn.jsdelivr.net/gh/' + repo + '@latest/dist';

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
        injectAssets(fallbackBase, 'latest-' + Date.now(), false);
      } else {
        showErr('Gagal memuat ShortMaker dari CDN. Periksa koneksi internet lalu coba lagi.');
      }
    };
    document.head.appendChild(script);
  }

  // Auto-resolve newest Git tag directly from GitHub API (zero jsDelivr @main mirror lag!)
  var settled = false;
  function launchWithTag(tag) {
    if (settled) return;
    settled = true;
    var base = 'https://cdn.jsdelivr.net/gh/' + repo + '@' + tag + '/dist';
    injectAssets(base, tag, true);
  }

  var timer = setTimeout(function () {
    launchWithTag(fallbackTag);
  }, 1500);

  try {
    fetch('https://api.github.com/repos/' + repo + '/tags?per_page=1', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (tags) {
        clearTimeout(timer);
        var liveTag = tags && tags[0] && tags[0].name ? String(tags[0].name) : fallbackTag;
        launchWithTag(liveTag);
      })
      .catch(function () {
        clearTimeout(timer);
        launchWithTag(fallbackTag);
      });
  } catch (e) {
    clearTimeout(timer);
    launchWithTag(fallbackTag);
  }
})();
