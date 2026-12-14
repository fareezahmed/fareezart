// Sends the Contact and Workshops forms to the form service (forms/handler.mjs).
// The pages call window.fzSendForm(form, extras); it resolves once the message is accepted.
(function () {
  var loadedAt = Date.now();
  window.fzSendForm = function (form, extras) {
    var url = window.FZ_FORM_ENDPOINT;
    if (!url) return Promise.reject(new Error('No form endpoint configured'));
    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = String(v); });
    for (var k in extras) if (Object.prototype.hasOwnProperty.call(extras, k)) data[k] = extras[k];
    data.elapsed = Date.now() - loadedAt; // bots tend to submit instantly
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (timer) clearTimeout(timer);
        if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
        return j;
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  };
})();
