(function () {
  var f = document.querySelector('iframe.demo');
  document.querySelector('.again').addEventListener('click', function () { f.src = f.getAttribute('src'); });
  document.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { f.contentWindow.postMessage('go:' + b.dataset.go, '*'); }); });
})();
