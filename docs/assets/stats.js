(function () {
  var OWNER = "stanochillart";
  var CACHE_KEY = "sca-gh-stats-v1";
  var CACHE_MS = 6 * 60 * 60 * 1000;

  var I18N = {
    en: {
      dl1: "download",
      dl: "downloads",
      st1: "star",
      st: "stars",
      family: "{n} downloads across the family."
    },
    sk: {
      dl1: "stiahnutie",
      dl: "stiahnutí",
      st1: "hviezdička",
      st: "hviezdičky",
      family: "{n} stiahnutí v celej rodine."
    },
    cs: {
      dl1: "stažení",
      dl: "stažení",
      st1: "hvězdička",
      st: "hvězdičky",
      family: "{n} stažení v celé rodině."
    },
    pl: {
      dl1: "pobranie",
      dl: "pobrań",
      st1: "gwiazdka",
      st: "gwiazdki",
      family: "{n} pobrań w całej rodzinie."
    },
    de: {
      dl1: "Download",
      dl: "Downloads",
      st1: "Stern",
      st: "Sterne",
      family: "{n} Downloads in der Familie."
    },
    hu: {
      dl1: "letöltés",
      dl: "letöltés",
      st1: "csillag",
      st: "csillag",
      family: "{n} letöltés a családban."
    },
    it: {
      dl1: "download",
      dl: "download",
      st1: "stella",
      st: "stelle",
      family: "{n} download in tutta la famiglia."
    },
    es: {
      dl1: "descarga",
      dl: "descargas",
      st1: "estrella",
      st: "estrellas",
      family: "{n} descargas en toda la familia."
    },
    ja: {
      dl1: "件のダウンロード",
      dl: "件のダウンロード",
      st1: "スター",
      st: "スター",
      family: "ファミリー全体で{n}件のダウンロード。"
    },
    zh: {
      dl1: "次下载",
      dl: "次下载",
      st1: "星标",
      st: "星标",
      family: "全系列共 {n} 次下载。"
    }
  };

  var lang = document.documentElement.lang || "en";
  var ui = I18N[lang] || I18N.en;

  function fmt(n) {
    try {
      return n.toLocaleString(lang);
    } catch (e) {
      return String(n);
    }
  }

  function skWord(n, one, few, many) {
    if (n === 1) return one;
    var mod10 = n % 10;
    var mod100 = n % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function labelDownloads(n) {
    if (lang === "sk") return fmt(n) + " " + skWord(n, "stiahnutie", "stiahnutia", "stiahnutí");
    if (n === 1) return "1 " + ui.dl1;
    return fmt(n) + " " + ui.dl;
  }

  function labelStars(n) {
    if (lang === "sk") return fmt(n) + " " + skWord(n, "hviezdička", "hviezdičky", "hviezdičiek");
    if (n === 1) return "1 " + ui.st1;
    return fmt(n) + " " + ui.st;
  }

  function line(downloads, stars) {
    var parts = [];
    if (downloads > 0) parts.push(labelDownloads(downloads));
    if (stars > 0) parts.push(labelStars(stars));
    return parts.join(" · ");
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      var bag = JSON.parse(raw);
      if (!bag || !bag.ts || Date.now() - bag.ts > CACHE_MS) return {};
      return bag.repos || {};
    } catch (e) {
      return {};
    }
  }

  function writeCache(repos) {
    try {
      var prev = {};
      var raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        var bag = JSON.parse(raw);
        if (bag && bag.repos) prev = bag.repos;
      }
      var all = {};
      Object.keys(prev).forEach(function (k) { all[k] = prev[k]; });
      Object.keys(repos).forEach(function (k) { all[k] = repos[k]; });
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), repos: all }));
    } catch (e) {}
  }

  function get(url) {
    return fetch(url, { headers: { Accept: "application/vnd.github+json" } }).then(function (res) {
      if (!res.ok) throw new Error("github " + res.status);
      return res.json();
    });
  }

  function sumDownloads(releases) {
    var n = 0;
    (releases || []).forEach(function (rel) {
      (rel.assets || []).forEach(function (a) {
        n += a.download_count || 0;
      });
    });
    return n;
  }

  function fill(el, text, inline) {
    if (!text) return;
    el.textContent = inline ? " · " + text : text;
  }

  var nodes = Array.prototype.slice.call(document.querySelectorAll(".gh-stats[data-repo]"));
  var familyEl = document.querySelector(".gh-family");
  var names = [];
  nodes.forEach(function (el) {
    var name = el.getAttribute("data-repo");
    if (name && names.indexOf(name) === -1) names.push(name);
  });
  if (!names.length && !familyEl) return;

  var cache = readCache();
  var missing = names.filter(function (n) { return !cache[n]; });

  function paint(stats) {
    nodes.forEach(function (el) {
      var s = stats[el.getAttribute("data-repo")];
      if (!s) return;
      var inline = !!el.closest(".meta");
      fill(el, line(s.downloads, s.stars), inline);
    });
    if (familyEl) {
      var total = 0;
      names.forEach(function (n) {
        if (stats[n]) total += stats[n].downloads;
      });
      if (total > 0) familyEl.textContent = ui.family.replace("{n}", fmt(total));
    }
  }

  if (!missing.length) {
    paint(cache);
    return;
  }

  var pending = {};
  names.forEach(function (n) {
    if (cache[n]) pending[n] = cache[n];
  });

  Promise.all(missing.map(function (name) {
    return Promise.all([
      get("https://api.github.com/repos/" + OWNER + "/" + name),
      get("https://api.github.com/repos/" + OWNER + "/" + name + "/releases?per_page=100")
    ]).then(function (pair) {
      pending[name] = {
        stars: pair[0].stargazers_count || 0,
        downloads: sumDownloads(pair[1])
      };
    }).catch(function () {
      pending[name] = cache[name] || { stars: 0, downloads: 0 };
    });
  })).then(function () {
    writeCache(pending);
    paint(pending);
  });
})();
