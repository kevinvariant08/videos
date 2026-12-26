/* Likes, comments and anonymous counts for the videos page. */
(function () {
  var URL_ = 'https://xwehgfrvinqvujhmpoiu.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_9ZBLBN17ke1uv34O4WxTmQ_Z01GoNsH';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var id = get('vid_id');
  if (!/^[0-9a-f-]{36}$/.test(id || '')) {
    id = '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); });
    set('vid_id', id);
  }
  /* Kevin's own browsers are skipped, and so are local previews. */
  var count = get('vid_me') !== '1' && location.hostname === 'kevinvariant.com' && !navigator.webdriver;
  function rpc(name, body, keep) {
    return fetch(URL_ + name, { method: 'POST', keepalive: !!keep, headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) { return t ? JSON.parse(t) : null; });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function visit() {
    var ref = '';
    try { ref = new URLSearchParams(location.search).get('from') || (document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''); } catch (e) {}
    rpc('vid_visit', { p_visitor: id, p_ref: ref }).catch(function () {});
  }
  /* Someone signed in to Kevinvariant might be Kevin, so ask before counting anything. */
  if (count && get('sb-xwehgfrvinqvujhmpoiu-auth-token')) {
    count = false;
    var lib = document.createElement('script');
    lib.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
    lib.onload = function () {
      var db = window.supabase.createClient('https://xwehgfrvinqvujhmpoiu.supabase.co', KEY);
      db.auth.getSession().then(function (r) {
        if (!r.data.session) return false;
        return db.rpc('vid_mine', { p_visitor: id }).then(function (q) { if (q.error) throw q.error; return q.data; });
      }).then(function (mine) { if (mine) set('vid_me', '1'); else { count = true; visit(); send_all(); } }).catch(function () {});
    };
    document.head.append(lib);
  } else if (count) visit();
  var senders = [];
  function send_all() { senders.forEach(function (f) { f(); }); }

  var cards = {};
  document.querySelectorAll('.video').forEach(function (card) {
    var slug = card.id, video = card.querySelector('video'), title = card.querySelector('h3').textContent;

    /* Watching time: only seconds that really play. A view is counted from ten seconds. */
    var secs = 0, sent = 0;
    function send(keep) { if (count && secs >= 10 && secs > sent) { sent = secs; rpc('vid_watch', { p_visitor: id, p_slug: slug, p_secs: secs }, keep).catch(function () {}); } }
    senders.push(send);
    setInterval(function () { if (!video.paused && !video.ended && video.readyState > 2) { secs++; if (secs === 10 || secs - sent >= 30) send(); } }, 1000);
    video.addEventListener('pause', function () { send(true); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) send(true); });
    addEventListener('pagehide', function () { send(true); });

    var bar = el('div', 'bar'), like = el('button', '', 'Like'), talk = el('button', '', 'Comments'), panel = el('div', 'talk');
    like.type = talk.type = 'button'; bar.hidden = true; panel.hidden = true;
    panel.id = 'talk-' + slug; talk.setAttribute('aria-controls', panel.id); talk.setAttribute('aria-expanded', 'false');
    bar.append(like, talk); card.append(bar, panel);
    var on = false, n = 0;
    function paint() { like.textContent = (on ? 'Liked' : 'Like') + (n ? ' · ' + n : ''); like.setAttribute('aria-pressed', String(on)); like.setAttribute('aria-label', (on ? 'Liked ' : 'Like ') + title + (n ? ', ' + n + (n === 1 ? ' like' : ' likes') : '')); }
    like.addEventListener('click', function () {
      on = !on; n = Math.max(0, n + (on ? 1 : -1)); paint(); like.disabled = true;
      rpc('vid_like', { p_visitor: id, p_slug: slug, p_on: on }).then(function (r) { n = r; }, function () { on = !on; n = Math.max(0, n + (on ? 1 : -1)); }).then(function () { like.disabled = false; paint(); });
    });
    talk.addEventListener('click', function () { panel.hidden = !panel.hidden; talk.setAttribute('aria-expanded', String(!panel.hidden)); });

    var list = el('div', 'list'), form = el('form'), l1 = el('label', '', 'Name'), name = el('input'), l2 = el('label', '', 'Comment'), body = el('textarea'), go = el('button', '', 'Send'), note = el('p', 'note', 'Comments appear once Kevin has approved them.');
    name.maxLength = 40; name.required = true; name.autocomplete = 'given-name'; body.maxLength = 1000; body.required = true; body.rows = 3; note.setAttribute('role', 'status');
    l1.append(name); l2.append(body); form.append(l1, l2, go, note); panel.append(list, form);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); go.disabled = true; note.textContent = 'Sending';
      rpc('vid_comment', { p_visitor: id, p_slug: slug, p_name: name.value, p_body: body.value }).then(function (r) {
        if (r.ok) { body.value = ''; note.textContent = 'Thank you. Your comment will appear once Kevin has approved it.'; } else note.textContent = r.error;
      }, function () { note.textContent = 'Your comment was not sent. Check your connection and try again.'; }).then(function () { go.disabled = false; });
    });
    cards[slug] = function (d) {
      n = d.likes; on = d.liked; paint(); bar.hidden = false;
      talk.textContent = 'Comments' + (d.comments.length ? ' · ' + d.comments.length : '');
      list.textContent = '';
      d.comments.forEach(function (c) { var q = el('div', 'one'); q.append(el('strong', '', c.name), el('span', '', new Date(c.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })), el('p', '', c.body)); list.append(q); });
    };
  });
  rpc('vid_public', { p_visitor: id }).then(function (d) { Object.keys(d).forEach(function (s) { if (cards[s]) cards[s](d[s]); }); }).catch(function () {});
})();
