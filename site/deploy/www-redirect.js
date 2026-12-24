// CloudFront Function (viewer request) on the fareez.art distribution, published as "fareez-art-www-redirect".
// Sends any www.fareez.art address to the same page on fareez.art with a permanent (301) redirect,
// and /index.html to /, so search engines see one copy of each page. Every other request passes
// through unchanged.
// It is not deployed by the GitHub workflow. To change it, update the function in the CloudFront console
// (or with `aws cloudfront update-function` and `publish-function`), then copy the new code here.

function handler(event) {
  var request = event.request;
  var host = request.headers.host && request.headers.host.value;
  var isIndex = request.uri === '/index.html';
  if (host !== 'www.fareez.art' && !isIndex) return request;

  var qs = [];
  var params = request.querystring;
  for (var key in params) {
    var p = params[key];
    var values = p.multiValue ? p.multiValue : [p];
    for (var i = 0; i < values.length; i++) {
      qs.push(values[i].value === '' ? key : key + '=' + values[i].value);
    }
  }

  return {
    statusCode: 301,
    statusDescription: 'Moved Permanently',
    headers: {
      location: { value: 'https://fareez.art' + (isIndex ? '/' : request.uri) + (qs.length ? '?' + qs.join('&') : '') },
      'cache-control': { value: 'public, max-age=86400' },
    },
  };
}
