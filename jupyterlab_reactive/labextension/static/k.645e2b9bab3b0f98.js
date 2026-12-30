'use strict';
(self.rspackChunkjupyterlab_reactive = self.rspackChunkjupyterlab_reactive || []).push([
  ['k'],
  {
    e(e, t, r) {
      var a = r('IU'),
        o = r.n(a),
        i = r('T'),
        n = r.n(i)()(o());
      (n.push([
        e.id,
        `/* Colours: blue for what a cell uses, green for what uses it, amber for effects and stale cells, in a
   variant for light and one for dark themes (JupyterLab marks every theme with data-jp-theme-light).
   Lines come from the theme's text colour. From jupyterlite-purescript-kernel (BSD-3, same author). */
body {
  --jp-reactive-ink: var(--jp-ui-font-color1);
  --jp-reactive-muted: color-mix(in srgb, var(--jp-ui-font-color1) 50%, transparent);
  --jp-reactive-up: #2563eb;
  --jp-reactive-down: #0a7a50;
  --jp-reactive-effect: #b4500a;
  --jp-reactive-link: #1d4ed8;
  --jp-reactive-problem: #b91c1c;
}

body[data-jp-theme-light='false'] {
  --jp-reactive-up: #7aa5ff;
  --jp-reactive-down: #4cc99a;
  --jp-reactive-effect: #f2a65a;
  --jp-reactive-link: #93b6ff;
  --jp-reactive-problem: #f87171;
}

/* stale: the output does not match the code or its inputs any more */
.jp-Cell.jp-reactive-stale {
  box-shadow: inset 4px 0 0 var(--jp-reactive-effect);
}
.jp-Cell.jp-reactive-stale .jp-OutputArea {
  opacity: 0.55;
}
.jp-Cell.jp-reactive-blocked {
  box-shadow: inset 4px 0 0 var(--jp-reactive-problem);
}

/* under the prompt: "stale", "+2" (running the cell also runs two others) */
.jp-InputPrompt[data-reactive]::after {
  content: attr(data-reactive);
  display: block;
  color: var(--jp-reactive-effect);
  font-family: var(--jp-ui-font-family);
  font-size: var(--jp-ui-font-size0, 10px);
  line-height: 1.2;
}

/* the line under a cell */
.jp-reactive-line {
  margin: 2px 0 2px var(--jp-cell-prompt-width, 64px);
  padding: 2px 8px;
  font-family: var(--jp-ui-font-family);
  font-size: var(--jp-ui-font-size0);
  color: var(--jp-ui-font-color2);
}
.jp-reactive-line-ref {
  color: var(--jp-reactive-link);
  font-weight: 600;
  cursor: pointer;
  font-family: var(--jp-code-font-family);
}
.jp-reactive-line-ref:hover {
  text-decoration: underline;
}
.jp-reactive-line-button {
  font-size: var(--jp-ui-font-size0);
  padding: 0 8px;
  min-height: 24px;
  cursor: pointer;
}

/* the cells upstream and downstream of the active one (view on) */
.jp-reactive-view .jp-Cell.jp-reactive-up {
  box-shadow: inset 3px 0 0 var(--jp-reactive-up);
}
.jp-reactive-view .jp-Cell.jp-reactive-down {
  box-shadow: inset 3px 0 0 var(--jp-reactive-down);
}

/* the side panel */
.jp-reactive-panel {
  overflow: auto;
  padding: 8px;
  background: var(--jp-layout-color1);
  color: var(--jp-ui-font-color1);
  font-family: var(--jp-ui-font-family);
  font-size: var(--jp-ui-font-size1);
}
.jp-reactive-node rect {
  fill: var(--jp-layout-color2);
  stroke: var(--jp-reactive-muted);
  stroke-width: 1;
  cursor: pointer;
}
.jp-reactive-node text {
  fill: var(--jp-ui-font-color1);
  font-size: 11px;
  pointer-events: none;
}
.jp-reactive-node .jp-reactive-node-title {
  font-family: var(--jp-code-font-family);
  font-weight: 600;
}
.jp-reactive-node .jp-reactive-node-names {
  fill: var(--jp-ui-font-color2);
}
.jp-reactive-node.jp-reactive-node-stale rect {
  stroke: var(--jp-reactive-effect);
  stroke-dasharray: 4 2;
}
.jp-reactive-node.jp-reactive-node-blocked rect {
  stroke: var(--jp-reactive-problem);
  stroke-width: 2;
}
.jp-reactive-node.jp-reactive-active rect {
  stroke: var(--jp-reactive-ink);
  stroke-width: 2.5;
}
.jp-reactive-node.jp-reactive-up rect {
  stroke: var(--jp-reactive-up);
  stroke-width: 2;
}
.jp-reactive-node.jp-reactive-down rect {
  stroke: var(--jp-reactive-down);
  stroke-width: 2;
}
.jp-reactive-edge {
  fill: none;
  stroke: var(--jp-reactive-muted);
  stroke-width: 1.5;
}
.jp-reactive-edge-handle {
  stroke: var(--jp-reactive-effect);
  stroke-dasharray: 5 3;
}
.jp-reactive-edge-global {
  stroke-dasharray: 2 3;
}
.jp-reactive-edge.jp-reactive-lit {
  stroke-width: 2.5;
}
.jp-reactive-arrow-name,
.jp-reactive-arrow-global {
  fill: var(--jp-reactive-muted);
}
.jp-reactive-arrow-handle {
  fill: var(--jp-reactive-effect);
}
.jp-reactive-label {
  fill: var(--jp-ui-font-color2);
  font-size: 10px;
}
.jp-reactive-label-handle {
  fill: var(--jp-reactive-effect);
}
`,
        ''
      ]),
        r.d(t, {}, { A: n }));
    },
    T(e) {
      e.exports = function (e) {
        var t = [];
        return (
          (t.toString = function () {
            return this.map(function (t) {
              var r = '',
                a = void 0 !== t[5];
              return (
                t[4] && (r += '@supports ('.concat(t[4], ') {')),
                t[2] && (r += '@media '.concat(t[2], ' {')),
                a && (r += '@layer'.concat(t[5].length > 0 ? ' '.concat(t[5]) : '', ' {')),
                (r += e(t)),
                a && (r += '}'),
                t[2] && (r += '}'),
                t[4] && (r += '}'),
                r
              );
            }).join('');
          }),
          (t.i = function (e, r, a, o, i) {
            'string' == typeof e && (e = [[null, e, void 0]]);
            var n = {};
            if (a)
              for (var c = 0; c < this.length; c++) {
                var p = this[c][0];
                null != p && (n[p] = !0);
              }
            for (var l = 0; l < e.length; l++) {
              var s = [].concat(e[l]);
              (a && n[s[0]]) ||
                (void 0 !== i &&
                  (void 0 === s[5] ||
                    (s[1] = '@layer'.concat(s[5].length > 0 ? ' '.concat(s[5]) : '', ' {').concat(s[1], '}')),
                  (s[5] = i)),
                r && (s[2] && (s[1] = '@media '.concat(s[2], ' {').concat(s[1], '}')), (s[2] = r)),
                o &&
                  (s[4]
                    ? ((s[1] = '@supports ('.concat(s[4], ') {').concat(s[1], '}')), (s[4] = o))
                    : (s[4] = ''.concat(o))),
                t.push(s));
            }
          }),
          t
        );
      };
    },
    IU(e) {
      e.exports = function (e) {
        return e[1];
      };
    },
    l(e) {
      var t = [];
      function r(e) {
        for (var r = -1, a = 0; a < t.length; a++)
          if (t[a].identifier === e) {
            r = a;
            break;
          }
        return r;
      }
      function a(e, a) {
        for (var o = {}, i = [], n = 0; n < e.length; n++) {
          var c = e[n],
            p = a.base ? c[0] + a.base : c[0],
            l = o[p] || 0,
            s = ''.concat(p, ' ').concat(l);
          o[p] = l + 1;
          var v = r(s),
            f = { css: c[1], media: c[2], sourceMap: c[3], supports: c[4], layer: c[5] };
          if (-1 !== v) (t[v].references++, t[v].updater(f));
          else {
            var u = (function (e, t) {
              var r = t.domAPI(t);
              return (
                r.update(e),
                function (t) {
                  t
                    ? (t.css !== e.css ||
                        t.media !== e.media ||
                        t.sourceMap !== e.sourceMap ||
                        t.supports !== e.supports ||
                        t.layer !== e.layer) &&
                      r.update((e = t))
                    : r.remove();
                }
              );
            })(f, a);
            ((a.byIndex = n), t.splice(n, 0, { identifier: s, updater: u, references: 1 }));
          }
          i.push(s);
        }
        return i;
      }
      e.exports = function (e, o) {
        var i = a((e = e || []), (o = o || {}));
        return function (e) {
          e = e || [];
          for (var n = 0; n < i.length; n++) {
            var c = r(i[n]);
            t[c].references--;
          }
          for (var p = a(e, o), l = 0; l < i.length; l++) {
            var s = r(i[l]);
            0 === t[s].references && (t[s].updater(), t.splice(s, 1));
          }
          i = p;
        };
      };
    },
    J(e) {
      var t = {};
      e.exports = function (e, r) {
        var a = (function (e) {
          if (void 0 === t[e]) {
            var r = document.querySelector(e);
            if (window.HTMLIFrameElement && r instanceof window.HTMLIFrameElement)
              try {
                r = r.contentDocument.head;
              } catch (e) {
                r = null;
              }
            t[e] = r;
          }
          return t[e];
        })(e);
        if (!a)
          throw Error(
            "Couldn't find a style target. This probably means that the value for the 'insert' parameter is invalid."
          );
        a.appendChild(r);
      };
    },
    V(e) {
      e.exports = function (e) {
        var t = document.createElement('style');
        return (e.setAttributes(t, e.attributes), e.insert(t, e.options), t);
      };
    },
    a(e, t, r) {
      e.exports = function (e) {
        var t = r.nc;
        t && e.setAttribute('nonce', t);
      };
    },
    r(e) {
      e.exports = function (e) {
        if ('u' < typeof document) return { update: function () {}, remove: function () {} };
        var t = e.insertStyleElement(e);
        return {
          update: function (r) {
            var a, o, i;
            ((a = ''),
              r.supports && (a += '@supports ('.concat(r.supports, ') {')),
              r.media && (a += '@media '.concat(r.media, ' {')),
              (o = void 0 !== r.layer) && (a += '@layer'.concat(r.layer.length > 0 ? ' '.concat(r.layer) : '', ' {')),
              (a += r.css),
              o && (a += '}'),
              r.media && (a += '}'),
              r.supports && (a += '}'),
              (i = r.sourceMap) &&
                'u' > typeof btoa &&
                (a += '\n/*# sourceMappingURL=data:application/json;base64,'.concat(
                  btoa(unescape(encodeURIComponent(JSON.stringify(i)))),
                  ' */'
                )),
              e.styleTagTransform(a, t, e.options));
          },
          remove: function () {
            var e;
            null === (e = t).parentNode || e.parentNode.removeChild(e);
          }
        };
      };
    },
    Gy(e) {
      e.exports = function (e, t) {
        if (t.styleSheet) t.styleSheet.cssText = e;
        else {
          for (; t.firstChild;) t.removeChild(t.firstChild);
          t.appendChild(document.createTextNode(e));
        }
      };
    },
    q(e, t, r) {
      var a = r('l'),
        o = r.n(a),
        i = r('r'),
        n = r.n(i),
        c = r('J'),
        p = r.n(c),
        l = r('a'),
        s = r.n(l),
        v = r('V'),
        f = r.n(v),
        u = r('Gy'),
        d = r.n(u),
        j = r('e'),
        h = {};
      ((h.styleTagTransform = d()),
        (h.setAttributes = s()),
        (h.insert = p().bind(null, 'head')),
        (h.domAPI = n()),
        (h.insertStyleElement = f()),
        o()(j.A, h),
        j.A && j.A.locals && j.A.locals);
    }
  }
]);
