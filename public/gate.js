// A password screen in front of the site. GitHub Pages serves files to anyone,
// so this only keeps casual visitors out: the pages and their files stay
// public to anyone who looks for them directly. Only a hash of the password is
// kept here. Loaded as a plain script at the top of each page, so the page is
// hidden before anything else draws.
(function () {
  var KEY = 'whynot-unlocked';
  var HASH = 'ad6e8dff79632558101c3f54f55b6540b6cb710b65ff3e1f60d9bd78574e6da5'; // SHA-256 of WHYNOT

  try { if (localStorage.getItem(KEY) === HASH) return; } catch (e) {}

  var root = document.documentElement;
  root.classList.add('gate-locked');
  var style = document.createElement('style');
  style.textContent =
    'html.gate-locked body > *:not(.gate){visibility:hidden!important}' +
    'html.gate-locked,html.gate-locked body{overflow:hidden!important;background:#08090b!important}' +
    '.gate{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;' +
    'background:#08090b;color:#f4f4f0;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif}' +
    '.gate form{width:min(360px,100%);text-align:center}' +
    '.gate h1{margin:0 0 6px;font-weight:500;font-size:clamp(44px,9vw,72px);letter-spacing:-0.02em;line-height:1}' +
    '.gate p{margin:0 0 28px;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:rgba(244,244,240,.6)}' +
    '.gate input{width:100%;box-sizing:border-box;padding:14px 16px;border:1px solid rgba(244,244,240,.35);border-radius:0;' +
    'background:transparent;color:#f4f4f0;font:inherit;font-size:16px;letter-spacing:0.18em;text-align:center;text-transform:uppercase;outline:none}' +
    '.gate input:focus{border-color:#f4f4f0}' +
    '.gate button{width:100%;margin-top:10px;padding:14px 16px;border:1px solid #f4f4f0;background:#f4f4f0;color:#08090b;' +
    'font:inherit;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;cursor:pointer}' +
    '.gate .gate-error{min-height:16px;margin:14px 0 0;color:#ff5a1f}';
  (document.head || root).appendChild(style);

  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }

  function show() {
    var gate = document.createElement('div');
    gate.className = 'gate';
    gate.innerHTML =
      '<form autocomplete="off">' +
      '<h1>WHY NOT.</h1><p>Private preview · enter the password</p>' +
      '<input type="password" aria-label="Password" autocapitalize="characters" spellcheck="false" />' +
      '<button type="submit">Enter</button>' +
      '<p class="gate-error" role="alert"></p>' +
      '</form>';
    document.body.appendChild(gate);
    var input = gate.querySelector('input');
    var error = gate.querySelector('.gate-error');
    input.focus();
    gate.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      // Case and spaces don't matter: "why not" works too.
      sha256(input.value.replace(/\s+/g, '').toUpperCase()).then(function (h) {
        if (h !== HASH) {
          error.textContent = 'Wrong password';
          input.select();
          return;
        }
        try { localStorage.setItem(KEY, HASH); } catch (err) {}
        root.classList.remove('gate-locked');
        gate.remove();
        // Let canvases that sized themselves while hidden measure again.
        window.dispatchEvent(new Event('resize'));
      });
    });
  }

  if (document.body) show();
  else document.addEventListener('DOMContentLoaded', show);
})();
