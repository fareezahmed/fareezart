/*
 * dc-lite: a small renderer for the page templates designed on the Claude canvas (.dc.html).
 *
 * A page is an HTML template plus a `class Component extends DCLogic` script. The template uses
 *   {{ path }}                          dotted lookups into what renderVals() returns
 *   <sc-if value="{{ x }}">             conditional blocks
 *   <sc-for list="{{ xs }}" as="x">     loops, with {{ $index }} in scope
 *   onClick="{{ fn }}"                  event handlers
 * and the class is a React class component without render().
 *
 * The same file runs in Node (build-time HTML) and in the browser (hydration), so both sides build
 * the exact same element tree. Templates arrive as a small JSON tree: a string is a text node,
 * {t, a, c} is an element with tag, attributes and children.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('react'));
  else root.DCLite = factory(root.React);
})(typeof self !== 'undefined' ? self : this, function (React) {
  'use strict';
  var h = React.createElement;
  var Fragment = React.Fragment;

  var BOOL = {
    disabled: 1, checked: 1, selected: 1, hidden: 1, required: 1, multiple: 1, open: 1, readonly: 1,
    autofocus: 1, autoplay: 1, controls: 1, loop: 1, muted: 1, playsinline: 1, novalidate: 1,
    reversed: 1, inert: 1, allowfullscreen: 1, async: 1, defer: 1, nomodule: 1
  };
  var RENAME = {
    'class': 'className', 'for': 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly',
    maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete', autofocus: 'autoFocus',
    autoplay: 'autoPlay', colspan: 'colSpan', rowspan: 'rowSpan', srcset: 'srcSet',
    crossorigin: 'crossOrigin', novalidate: 'noValidate', enctype: 'encType',
    allowfullscreen: 'allowFullScreen', playsinline: 'playsInline', spellcheck: 'spellCheck',
    contenteditable: 'contentEditable', datetime: 'dateTime', inputmode: 'inputMode',
    'accept-charset': 'acceptCharset', 'http-equiv': 'httpEquiv', referrerpolicy: 'referrerPolicy',
    frameborder: 'frameBorder', usemap: 'useMap', enterkeyhint: 'enterKeyHint',
    'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', 'xmlns:xlink': 'xmlnsXlink'
  };
  var RAW_TEXT = { style: 1, script: 1 };
  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  var WHOLE = /^\{\{\s*([^}]*?)\s*\}\}$/;

  function lookup(path, scopes) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (path === 'undefined' || path === '') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var q = path.charAt(0);
    if ((q === '"' || q === "'") && path.charAt(path.length - 1) === q) return path.slice(1, -1);
    var parts = path.split('.');
    var head = parts[0];
    var cur;
    for (var i = scopes.length - 1; i >= 0; i--) {
      var s = scopes[i];
      if (s != null && head in Object(s)) { cur = s[head]; break; }
    }
    for (var j = 1; j < parts.length; j++) {
      if (cur == null) return undefined;
      cur = cur[parts[j]];
    }
    return cur;
  }

  function str(v) { return v == null || v === false ? '' : String(v); }

  // A whole-value hole keeps its raw value (number, function, boolean); mixed text becomes a string.
  function interpolate(text, scopes) {
    if (typeof text !== 'string' || text.indexOf('{{') < 0) return text;
    var m = WHOLE.exec(text);
    if (m) return lookup(m[1], scopes);
    return text.replace(HOLE, function (_, p) { return str(lookup(p, scopes)); });
  }

  // Inline CSS text to a React style object; keeps ; inside url(...) and quotes intact.
  function parseStyle(s) {
    var out = {};
    var decls = [];
    var depth = 0, quote = null, start = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (quote) { if (c === quote && s.charAt(i - 1) !== '\\') quote = null; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ';' && depth === 0) { decls.push(s.slice(start, i)); start = i + 1; }
    }
    decls.push(s.slice(start));
    for (var k = 0; k < decls.length; k++) {
      var d = decls[k];
      var colon = d.indexOf(':');
      if (colon < 0) continue;
      var name = d.slice(0, colon).trim();
      var val = d.slice(colon + 1).trim();
      if (!name || val === '') continue;
      if (name.slice(0, 2) !== '--') {
        name = name.toLowerCase();
        if (name.slice(0, 4) === '-ms-') name = name.slice(1);
        name = name.replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); });
      }
      out[name] = val;
    }
    return out;
  }

  function propName(name) {
    var lower = name.toLowerCase();
    if (RENAME[lower]) return RENAME[lower];
    if (name.indexOf('-') > 0 && !/^(data|aria)-/.test(lower)) {
      return name.replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); });
    }
    return name;
  }

  function textOf(children) {
    var t = '';
    for (var i = 0; i < (children || []).length; i++) if (typeof children[i] === 'string') t += children[i];
    return t;
  }

  function buildProps(node, scopes, key) {
    var props = {};
    if (key != null) props.key = key;
    var attrs = node.a || {};
    var tag = node.t.toLowerCase();
    for (var name in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, name)) continue;
      if (name.slice(0, 5) === 'hint-') continue;
      var raw = attrs[name];
      var v = interpolate(raw, scopes);
      if (/^on[A-Z]/.test(name)) { if (typeof v === 'function') props[name] = v; continue; }
      var lower = name.toLowerCase();
      var pn = propName(name);
      if (pn === 'style') { props.style = typeof v === 'string' ? parseStyle(v) : v; continue; }
      var bound = typeof raw === 'string' && raw.indexOf('{{') >= 0;
      if (BOOL[lower]) {
        v = typeof v === 'string' ? (v === '' || v.toLowerCase() === lower || v === 'true') : !!v;
      }
      // Literal values on form fields stay editable (uncontrolled), as in the design tool.
      if (!bound && (tag === 'input' || tag === 'textarea' || tag === 'select')) {
        if (pn === 'value') pn = 'defaultValue';
        else if (pn === 'checked') pn = 'defaultChecked';
      }
      props[pn] = v;
    }
    if (tag === 'textarea' && props.defaultValue == null && props.value == null) {
      var t = interpolate(textOf(node.c), scopes);
      if (t) props.defaultValue = str(t);
    }
    if (tag === 'select' && props.defaultValue == null && props.value == null) {
      (node.c || []).forEach(function (o) {
        if (o && typeof o === 'object' && o.t.toLowerCase() === 'option' && o.a && 'selected' in o.a) {
          props.defaultValue = o.a.value != null ? o.a.value : textOf(o.c);
        }
      });
    }
    return props;
  }

  function kids(children, scopes) {
    var out = [];
    for (var i = 0; i < (children || []).length; i++) out.push(build(children[i], scopes, null));
    return out;
  }

  function build(node, scopes, key) {
    if (typeof node === 'string') return str(interpolate(node, scopes));
    var tag = node.t;
    var lower = tag.toLowerCase();
    if (lower === 'sc-if') {
      var cond = interpolate((node.a || {}).value, scopes);
      return cond ? h.apply(null, [Fragment, key != null ? { key: key } : null].concat(kids(node.c, scopes))) : null;
    }
    if (lower === 'sc-for') {
      var list = interpolate((node.a || {}).list, scopes) || [];
      var as = (node.a || {}).as || 'item';
      var items = Array.prototype.map.call(list, function (item, i) {
        var scope = { $index: i };
        scope[as] = item;
        return h.apply(null, [Fragment, { key: i }].concat(kids(node.c, scopes.concat([scope]))));
      });
      return h(Fragment, key != null ? { key: key } : null, items);
    }
    var props = buildProps(node, scopes, key);
    if (RAW_TEXT[lower]) {
      props.dangerouslySetInnerHTML = { __html: textOf(node.c) };
      return h(tag, props);
    }
    if (lower === 'textarea') return h(tag, props);
    var ch = kids(node.c, scopes);
    return h.apply(null, [tag, props].concat(ch));
  }

  function renderTemplate(ast, vals) {
    return h.apply(null, [Fragment, null].concat(kids(ast, [vals || {}])));
  }

  function DCLogic(props) { React.Component.call(this, props); }
  DCLogic.prototype = Object.create(React.Component.prototype);
  DCLogic.prototype.constructor = DCLogic;
  Object.setPrototypeOf(DCLogic, React.Component);
  DCLogic.prototype.renderVals = function () { return {}; };
  DCLogic.prototype.render = function () {
    return renderTemplate(this.constructor.__dcAst || [], this.renderVals() || {});
  };

  // Renders no markup of its own; its componentDidMount runs after the page's, so site scripts can
  // wait for 'dc:ready' before touching the page.
  function Ready(props) { React.Component.call(this, props); }
  Ready.prototype = Object.create(React.Component.prototype);
  Ready.prototype.constructor = Ready;
  Ready.prototype.componentDidMount = function () {
    self.__dcReady = true;
    document.dispatchEvent(new Event('dc:ready'));
  };
  Ready.prototype.render = function () { return this.props.children; };

  function hydrate(Component, ast, container) {
    Component.__dcAst = ast;
    var ReactDOM = (typeof self !== 'undefined' && self.ReactDOM) || null;
    if (!ReactDOM) throw new Error('ReactDOM is not loaded');
    return ReactDOM.hydrateRoot(container, h(Ready, null, h(Component, {})));
  }

  return { DCLogic: DCLogic, renderTemplate: renderTemplate, hydrate: hydrate, parseStyle: parseStyle };
});
