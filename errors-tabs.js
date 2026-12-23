/* شاشة واحدة «أخطاء العملاء» بتابين: الموقع / التطبيق */
(function () {
  var site = VIEWS.errorsSite || VIEWS.errors || null;
  var app = VIEWS.errorsapp || null;
  if (site) VIEWS.errorsSite = site;
  var STYLE = '<style>.errtabs{display:flex;gap:6px;margin:0 0 12px}.errtabs button{border:1px solid var(--line,#e6e6e6);background:#fff;border-radius:999px;padding:7px 16px;font:inherit;font-size:13px;cursor:pointer;color:inherit}.errtabs button.on{background:var(--or,#F26522);border-color:var(--or,#F26522);color:#fff;font-weight:700}</style>';
  VIEWS.errors = {
    title: 'أخطاء العملاء',
    /* async عشان أي خطأ جوه التاب يوصل لـshowErr في الراوتر */
    render: async function (el) {
      var which = 'site';
      el.innerHTML = STYLE + '<div class="errtabs"><button data-t="site" class="on">أخطاء الموقع</button><button data-t="app">أخطاء التطبيق</button></div><div id="errTabBody"></div>';
      var body = el.querySelector('#errTabBody');
      async function paint() {
        var b = el.querySelectorAll('.errtabs button');
        for (var i = 0; i < b.length; i++) b[i].className = b[i].getAttribute('data-t') === which ? 'on' : '';
        body.innerHTML = '';
        var v = which === 'site' ? VIEWS.errorsSite : VIEWS.errorsapp;
        if (v && v.render) await v.render(body);
        else body.innerHTML = '<div class="muted">الشاشة مش متاحة.</div>';
      }
      el.querySelectorAll('.errtabs button').forEach(function (btn) {
        btn.onclick = function () { which = btn.getAttribute('data-t'); paint(); };
      });
      await paint();
    }
  };
})();
