// compare-template.js
// Client-side behaviour of the icon comparison report: status and path
// filters, dark/light background toggle (remembered in localStorage).

(function () {
  var root = document.documentElement;
  var toggle = document.getElementById('themeToggle');

  function theme() { return root.getAttribute('data-theme') || 'light'; }
  function refreshToggle() {
    toggle.textContent = theme() === 'dark' ? 'Light background' : 'Dark background';
  }
  try { root.setAttribute('data-theme', localStorage.getItem('compare-theme') || 'light'); } catch (e) {}
  refreshToggle();
  toggle.addEventListener('click', function () {
    var next = theme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('compare-theme', next); } catch (e) {}
    refreshToggle();
  });

  var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
  var q = document.getElementById('q');
  var status = document.getElementById('status');
  var count = document.getElementById('count');

  function apply() {
    var term = q.value.trim().toLowerCase();
    var wanted = status.value;
    var visible = 0;
    cards.forEach(function (card) {
      var s = card.dataset.status;
      var statusOk = wanted === 'all' || s === wanted || (wanted === 'diff' && s !== 'same');
      var ok = statusOk && (term === '' || card.dataset.path.toLowerCase().indexOf(term) !== -1);
      card.hidden = !ok;
      if (ok) visible++;
    });
    count.textContent = visible + ' / ' + cards.length;
  }

  q.addEventListener('input', apply);
  status.addEventListener('change', apply);
  apply();
})();
