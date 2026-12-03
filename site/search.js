// 全部文章頁的搜尋：輸入關鍵字，只顯示標題、說明或內文有這些字的文章（多個字用空白隔開，要全部符合）。
// 也接受網址 ?q=關鍵字（首頁的搜尋框會帶過來）。
(function () {
  var input = document.getElementById('post-search');
  var cards = document.getElementById('post-cards');
  var msg = document.getElementById('search-msg');
  if (!input || !cards) return;
  var items = [].slice.call(cards.querySelectorAll('.card'));
  var index = null, loading = null, timer = null;

  function load() {
    if (index) return Promise.resolve(index);
    if (!loading) loading = fetch('/search-index.json').then(function (r) { return r.json(); }).then(function (j) { index = j; return j; }).catch(function () { index = {}; return index; });
    return loading;
  }
  function run() {
    var q = input.value.trim().toLowerCase();
    var url = new URL(location.href);
    if (q) url.searchParams.set('q', input.value.trim()); else url.searchParams.delete('q');
    history.replaceState(null, '', url);
    if (!q) {
      items.forEach(function (c) { c.hidden = false; cards.appendChild(c); });
      msg.hidden = true;
      return;
    }
    load().then(function (idx) {
      var terms = q.split(/\s+/).filter(Boolean);
      var hits = [];
      items.forEach(function (c, i) {
        var text = idx[c.dataset.slug] || c.textContent.toLowerCase();
        var ok = terms.every(function (t) { return text.indexOf(t) >= 0; });
        c.hidden = !ok;
        if (!ok) return;
        // 相關程度：標題有這個字最前面，其次是說明，再來看內文出現幾次
        var title = (c.querySelector('h3') || c).textContent.toLowerCase();
        var desc = (c.querySelector('p') || c).textContent.toLowerCase();
        var score = 0;
        terms.forEach(function (t) {
          if (title.indexOf(t) >= 0) score += 100;
          if (desc.indexOf(t) >= 0) score += 20;
          score += Math.min(10, text.split(t).length - 1);
        });
        hits.push({ c: c, score: score, i: i });
      });
      hits.sort(function (a, b) { return b.score - a.score || a.i - b.i; });
      hits.forEach(function (h) { cards.appendChild(h.c); });
      var n = hits.length;
      msg.hidden = false;
      msg.textContent = n ? '找到 ' + n + ' 篇和「' + input.value.trim() + '」有關的文章' : '沒有找到和「' + input.value.trim() + '」有關的文章，換個關鍵字試試看，或直接傳訊息問我。';
    });
  }
  input.form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 250); });
  input.addEventListener('focus', load, { once: true });
  var q0 = new URLSearchParams(location.search).get('q');
  if (q0) { input.value = q0; run(); }
})();
