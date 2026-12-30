var _JUPYTERLAB;
(() => {
  'use strict';
  let e, r;
  var n,
    t,
    i,
    o,
    u,
    a,
    l,
    c,
    s,
    f,
    p,
    h,
    d,
    g,
    v,
    m,
    y,
    b,
    k,
    S,
    j,
    w,
    E,
    M,
    x,
    T,
    V,
    q,
    A,
    O,
    P,
    C,
    D,
    _,
    I,
    L,
    z,
    K,
    N = {
      O(e, r, n) {
        var t = {
            './index': () => n.e(9).then(() => () => n('j')),
            './extension': () => n.e(9).then(() => () => n('j')),
            './style': () => n.e('k').then(() => () => n('q'))
          },
          i = function (e, r) {
            return (
              (n.R = r),
              (r = n.o(t, e)
                ? t[e]()
                : Promise.resolve().then(() => {
                    throw Error('Module "' + e + '" does not exist in container.');
                  })),
              (n.R = void 0),
              r
            );
          },
          o = function (e, r) {
            if (n.S) {
              var t = 'default',
                i = n.S[t];
              if (i && i !== e)
                throw Error(
                  'Container initialization failed as it has already been initialized with a different share scope'
                );
              return ((n.S[t] = e), n.I(t, r));
            }
          };
        n.d(r, { get: () => i, init: () => o });
      }
    },
    R = {};
  function U(e) {
    var r = R[e];
    if (void 0 !== r) return r.exports;
    var n = (R[e] = { id: e, exports: {} });
    return (N[e](n, n.exports, U), n.exports);
  }
  ((U.m = N),
    (U.c = R),
    (U.n = e => {
      var r = e && e.__esModule ? () => e.default : () => e;
      return (U.d(r, { a: r }), r);
    }),
    (U.d = (e, r, n) => {
      var t = (r, n) => {
        for (var t in r) U.o(r, t) && !U.o(e, t) && Object.defineProperty(e, t, { enumerable: !0, [n]: r[t] });
      };
      (t(r, 'get'), t(n, 'value'));
    }),
    (U.f = {}),
    (U.e = e => Promise.all(Object.keys(U.f).reduce((r, n) => (U.f[n](e, r), r), []))),
    (e = { 9: 'dad4bb7a6afc141f', k: '645e2b9bab3b0f98' }),
    (r = { 9: 'dad4bb7a6afc141f', k: '645e2b9bab3b0f98' }),
    (U.u = n => n + '.' + e[n] + '.js?v=' + r[n]),
    (U.g = (() => {
      if ('object' == typeof globalThis) return globalThis;
      try {
        return this || Function('return this')();
      } catch (e) {
        if ('object' == typeof window) return window;
      }
    })()),
    (U.o = (e, r) => Object.prototype.hasOwnProperty.call(e, r)),
    ($ = {}),
    (U.l = function (e, r, n, t) {
      if ($[e]) return void $[e].push(r);
      if (void 0 !== n)
        for (var i, o, u = document.getElementsByTagName('script'), a = 0; a < u.length; a++) {
          var l = u[a];
          if (l.getAttribute('src') == e || l.getAttribute('data-rspack') == 'jupyterlab-reactive:' + n) {
            i = l;
            break;
          }
        }
      (i ||
        ((o = !0),
        ((i = document.createElement('script')).timeout = 120),
        U.nc && i.setAttribute('nonce', U.nc),
        i.setAttribute('data-rspack', 'jupyterlab-reactive:' + n),
        (i.src = e)),
        ($[e] = [r]));
      var c = (r, n) => {
          ((i.onerror = i.onload = null), clearTimeout(s));
          var t = $[e];
          if ((delete $[e], i.parentNode?.removeChild(i), t?.forEach(e => e(n)), r)) return r(n);
        },
        s = setTimeout(c.bind(null, void 0, { type: 'timeout', target: i }), 12e4);
      ((i.onerror = c.bind(null, i.onerror)), (i.onload = c.bind(null, i.onload)), o && document.head.appendChild(i));
    }),
    (U.r = e => {
      Object.defineProperties(e, { [Symbol.toStringTag]: { value: 'Module' }, __esModule: { value: !0 } });
    }),
    (U.nc = void 0),
    (U.S = {}),
    (U.initializeSharingData = {
      scopeToSharingDataMapping: {
        default: [
          {
            name: 'jupyterlab-reactive',
            version: '0.0.0',
            factory: () => U.e(9).then(() => () => U('j')),
            eager: 0,
            treeShakingMode: null
          }
        ]
      },
      uniqueName: 'jupyterlab-reactive'
    }),
    (B = {}),
    (J = {}),
    (U.I = function (e, r) {
      r || (r = []);
      var n = J[e];
      if ((n || (n = J[e] = {}), !(r.indexOf(n) >= 0))) {
        if ((r.push(n), B[e])) return B[e];
        U.o(U.S, e) || (U.S[e] = {});
        var t = U.S[e],
          i = function (e) {
            'u' > typeof console && console.warn && console.warn(e);
          },
          o = U.initializeSharingData.uniqueName,
          u = function (e, r, n, i) {
            var u = (t[e] = t[e] || {}),
              a = u[r];
            (!a || (!a.loaded && (!i != !a.eager ? i : o > a.from))) && (u[r] = { get: n, from: o, eager: !!i });
          },
          a = function (n) {
            var t = function (e) {
              i('Initialization of sharing external failed: ' + e);
            };
            try {
              var o = U(n);
              if (!o) return;
              var u = function (n) {
                return n && n.init && n.init(U.S[e], r);
              };
              if (o.then) return l.push(o.then(u, t));
              var a = u(o);
              if (a && a.then) return l.push(a.catch(t));
            } catch (e) {
              t(e);
            }
          },
          l = [],
          c = U.initializeSharingData.scopeToSharingDataMapping;
        return (c[e] &&
          c[e].forEach(function (e) {
            'object' == typeof e ? u(e.name, e.version, e.factory, e.eager) : a(e);
          }),
        l.length)
          ? (B[e] = Promise.all(l).then(function () {
              return (B[e] = 1);
            }))
          : (B[e] = 1);
      }
    }),
    U.g.importScripts && (Y = U.g.location + ''));
  var $,
    B,
    J,
    Y,
    F = U.g.document;
  if (
    !Y &&
    F &&
    (F.currentScript && 'SCRIPT' === F.currentScript.tagName.toUpperCase() && (Y = F.currentScript.src), !Y)
  )
    for (var Z = F.getElementsByTagName('script'), X = Z.length; X && (!Y || !/^https?:/.test(Y));) Y = Z[--X].src;
  if (!Y) throw Error('Automatic publicPath is not supported in this browser');
  ((U.p = Y.replace(/^blob:|[?#].*$/g, '').replace(/\/[^/]+$/, '/')),
    (U.consumesLoadingData = {
      chunkMapping: { 9: ['s', 'F', 'A', 'I', 'y', 'Z'] },
      moduleIdToConsumeDataMapping: {
        A: {
          shareScope: 'default',
          shareKey: '@jupyterlab/notebook',
          import: null,
          requiredVersion: '^4.6.7',
          strictVersion: !1,
          singleton: !0,
          eager: !1,
          fallback: void 0,
          treeShakingMode: null
        },
        F: {
          shareScope: 'default',
          shareKey: '@jupyterlab/cells',
          import: null,
          requiredVersion: '^4.6.7',
          strictVersion: !1,
          singleton: !1,
          eager: !1,
          fallback: void 0,
          treeShakingMode: null
        },
        I: {
          shareScope: 'default',
          shareKey: '@lumino/coreutils',
          import: null,
          requiredVersion: '^2.0.0',
          strictVersion: !1,
          singleton: !0,
          eager: !1,
          fallback: void 0,
          treeShakingMode: null
        },
        Z: {
          shareScope: 'default',
          shareKey: '@lumino/widgets',
          import: null,
          requiredVersion: '^2.3.1-alpha.1',
          strictVersion: !1,
          singleton: !0,
          eager: !1,
          fallback: void 0,
          treeShakingMode: null
        },
        s: {
          shareScope: 'default',
          shareKey: '@jupyterlab/apputils',
          import: null,
          requiredVersion: '^4.7.7',
          strictVersion: !1,
          singleton: !0,
          eager: !1,
          fallback: void 0,
          treeShakingMode: null
        },
        y: {
          shareScope: 'default',
          shareKey: '@lumino/signaling',
          import: null,
          requiredVersion: '^2.0.0',
          strictVersion: !1,
          singleton: !0,
          eager: !1,
          fallback: void 0,
          treeShakingMode: null
        }
      },
      initialConsumes: []
    }),
    (n = function (e) {
      return e.split('.').map(function (e) {
        return +e == e ? +e : e;
      });
    }),
    (t = function (e) {
      var r = function (e) {
          var r = /^([^-+]+)?(?:-([^+]+))?(?:\+(.+))?$/.exec(e),
            t = r[1] ? [0].concat(n(r[1])) : [0];
          r[2] && (t.length++, t.push.apply(t, n(r[2])));
          let i = t[t.length - 1];
          for (; t.length && (void 0 === i || /^[*xX]$/.test(i));) (t.pop(), (i = t[t.length - 1]));
          return t;
        },
        t = function (e) {
          return 1 === e.length
            ? [0]
            : 2 === e.length
              ? [1].concat(e.slice(1))
              : 3 === e.length
                ? [2].concat(e.slice(1))
                : [e.length].concat(e.slice(1));
        },
        i = function (e) {
          return [-e[0] - 1].concat(e.slice(1));
        },
        o = function (e) {
          let n = /^(\^|~|<=|<|>=|>|=|v|!)/.exec(e),
            o = n ? n[0] : '',
            u = r(o.length ? e.slice(o.length).trim() : e.trim());
          switch (o) {
            case '^':
              if (u.length > 2 && 0 === u[1]) {
                if (u.length > 3 && 0 === u[2]) return [3].concat(u.slice(1));
                return [2].concat(u.slice(1));
              }
              return [Math.min(1, u.length - 1)].concat(u.slice(1));
            case '~':
              return [Math.min(2, u.length - 1)].concat(u.slice(1));
            case '>=':
              return u;
            case '=':
            case 'v':
            case '':
              return t(u);
            case '<':
              return i(u);
            case '>':
              return [, t(u), 0, u, 2];
            case '<=':
              return [, t(u), i(u), 1];
            case '!':
              return [, t(u), 0];
            default:
              throw Error('Unexpected start value');
          }
        },
        u = function (e, r) {
          if (1 === e.length) return e[0];
          let n = [];
          for (let r of e.slice().reverse()) 0 in r ? n.push(r) : n.push.apply(n, r.slice(1));
          return [,].concat(
            n,
            e.slice(1).map(() => r)
          );
        };
      return u(
        e.split(/\s*\|\|\s*/).map(function (e) {
          let n = e.split(/\s+-\s+/);
          if (1 === n.length) {
            e = e.trim();
            let r = [],
              n = /[-0-9A-Za-z]\s+/g;
            for (var a, l = 0; (a = n.exec(e));) {
              let n = a.index + 1;
              (r.push(o(e.slice(l, n).trim())), (l = n));
            }
            return (r.push(o(e.slice(l).trim())), u(r, 2));
          }
          let c = r(n[0]),
            s = r(n[1]);
          return [, t(s), i(s), 1, c, 2];
        }),
        1
      );
    }),
    (i = function (e) {
      var r = /^([^-+]+)?(?:-([^+]+))?(?:\+(.+))?$/.exec(e),
        t = r[1] ? n(r[1]) : [];
      return (r[2] && (t.length++, t.push.apply(t, n(r[2]))), r[3] && (t.push([]), t.push.apply(t, n(r[3]))), t);
    }),
    (o = function (e, r) {
      ((e = i(e)), (r = i(r)));
      for (var n = 0; ;) {
        if (n >= e.length) return n < r.length && 'u' != (typeof r[n])[0];
        var t = e[n],
          o = (typeof t)[0];
        if (n >= r.length) return 'u' == o;
        var u = r[n],
          a = (typeof u)[0];
        if (o == a) {
          if ('o' != o && 'u' != o && t != u) return t < u;
          n++;
        } else {
          if ('o' == o && 'n' == a) return !0;
          return 's' == a || 'u' == o;
        }
      }
    }),
    (u = function (e) {
      var r = e[0],
        n = '';
      if (1 === e.length) return '*';
      if (r + 0.5) {
        n += 0 == r ? '>=' : -1 == r ? '<' : 1 == r ? '^' : 2 == r ? '~' : r > 0 ? '=' : '!=';
        for (var t = 1, i = 1; i < e.length; i++) {
          var o = e[i],
            a = (typeof o)[0];
          (t--, (n += 'u' == a ? '-' : (t > 0 ? '.' : '') + ((t = 2), o)));
        }
        return n;
      }
      for (var l = [], i = 1; i < e.length; i++) {
        var o = e[i];
        l.push(
          0 === o
            ? 'not(' + c() + ')'
            : 1 === o
              ? '(' + c() + ' || ' + c() + ')'
              : 2 === o
                ? l.pop() + ' ' + l.pop()
                : u(o)
        );
      }
      return c();
      function c() {
        return l.pop().replace(/^\((.+)\)$/, '$1');
      }
    }),
    (a = function (e, r) {
      if (0 in e) {
        r = i(r);
        var n = e[0],
          t = n < 0;
        t && (n = -n - 1);
        for (var o = 0, u = 1, l = !0; ; u++, o++) {
          var c,
            s,
            f = u < e.length ? (typeof e[u])[0] : '';
          if (o >= r.length || 'o' == (s = (typeof (c = r[o]))[0])) {
            if (!l) return !0;
            if ('u' == f) return u > n && !t;
            return ('' == f) != t;
          }
          if ('u' == s) {
            if (!l || 'u' != f) return !1;
          } else if (l)
            if (f == s)
              if (u <= n) {
                if (c != e[u]) return !1;
              } else {
                if (t ? c > e[u] : c < e[u]) return !1;
                c != e[u] && (l = !1);
              }
            else if ('s' != f && 'n' != f) {
              if (t || u <= n) return !1;
              ((l = !1), u--);
            } else {
              if (u <= n || s < f != t) return !1;
              l = !1;
            }
          else 's' != f && 'n' != f && ((l = !1), u--);
        }
      }
      for (var p = [], h = p.pop.bind(p), o = 1; o < e.length; o++) {
        var d = e[o];
        p.push(1 == d ? h() | h() : 2 == d ? h() & h() : d ? a(d, r) : !h());
      }
      return !!h();
    }),
    (l = function (e, r) {
      var n = U.S[e];
      if (!n || !U.o(n, r)) throw Error('Shared module ' + r + " doesn't exist in shared scope " + e);
      return n;
    }),
    (c = function (e) {
      return Object.keys(e).reduce(function (r, n) {
        return (e[n].eager && (r[n] = e[n]), r);
      }, {});
    }),
    (s = function (e, r, n) {
      var t = n ? c(e[r]) : e[r],
        r = Object.keys(t).reduce(function (e, r) {
          return !e || o(e, r) ? r : e;
        }, 0);
      return r && t[r];
    }),
    (f = function (e, r, n) {
      var t = n ? c(e[r]) : e[r];
      return Object.keys(t).reduce(function (e, r) {
        return !e || (!t[e].loaded && o(e, r)) ? r : e;
      }, 0);
    }),
    (p = function (e, r, n, t) {
      return (
        'Unsatisfied version ' +
        n +
        ' from ' +
        (n && e[r][n].from) +
        ' of shared singleton module ' +
        r +
        ' (required ' +
        u(t) +
        ')'
      );
    }),
    (h = function (e, r, n) {
      var t = f(e, r, n);
      return S(e[r][t]);
    }),
    (d = function (e, r, n, t) {
      var i = f(e, r, t);
      return (a(n, i) || b(p(e, r, i, n)), S(e[r][i]));
    }),
    (g = function (e, r, n, t) {
      var i = f(e, r, t);
      if (!a(n, i)) throw Error(p(e, r, i, n));
      return S(e[r][i]);
    }),
    (v = function (e, r, n, t) {
      var i = t ? c(e[r]) : e[r],
        r = Object.keys(i).reduce(function (e, r) {
          return a(n, r) && (!e || o(e, r)) ? r : e;
        }, 0);
      return r && i[r];
    }),
    (m = function (e, r, n, t, i) {
      var o = e[n];
      return (
        'No satisfying version (' +
        u(t) +
        ')' +
        (i ? ' for eager consumption' : '') +
        ' of shared module ' +
        n +
        ' found in shared scope ' +
        r +
        '.\nAvailable versions: ' +
        Object.keys(o)
          .map(function (e) {
            return e + ' from ' + o[e].from;
          })
          .join(', ')
      );
    }),
    (y = function (e, r, n, t, i) {
      var o = v(e, n, t, i);
      if (o) return S(o);
      throw Error(m(e, r, n, t, i));
    }),
    (b = function (e) {
      'u' > typeof console && console.warn && console.warn(e);
    }),
    (k = function (e, r, n, t, i) {
      b(m(e, r, n, t, i));
    }),
    (S = function (e) {
      return ((e.loaded = 1), e.get());
    }),
    (w = (j = function (e) {
      return function (r, n, t, i, o) {
        var u = U.I(r),
          a = U.S[r];
        return !t && u && u.then ? u.then(e.bind(e, r, a, n, t, i, o)) : e(r, a, n, t, i, o);
      };
    })(function (e, r, n, t) {
      return (l(e, n), S(s(r, n, t)));
    })),
    (E = j(function (e, r, n, t, i) {
      return r && U.o(r, n) ? S(s(r, n, t)) : i();
    })),
    (M = j(function (e, r, n, t, i) {
      return (l(e, n), S(v(r, n, i, t) || k(r, e, n, i, t) || s(r, n, t)));
    })),
    (x = j(function (e, r, n, t) {
      return (l(e, n), h(r, n, t));
    })),
    (T = j(function (e, r, n, t, i) {
      return (l(e, n), d(r, n, i, t));
    })),
    (V = j(function (e, r, n, t, i) {
      return (l(e, n), y(r, e, n, i, t));
    })),
    (q = j(function (e, r, n, t, i) {
      return (l(e, n), g(r, n, i, t));
    })),
    (A = j(function (e, r, n, t, i, o) {
      return r && U.o(r, n) ? S(v(r, n, i, t) || k(r, e, n, i, t) || s(r, n, t)) : o();
    })),
    (O = j(function (e, r, n, t, i) {
      return r && U.o(r, n) ? h(r, n, t) : i();
    })),
    (P = j(function (e, r, n, t, i, o) {
      return r && U.o(r, n) ? d(r, n, i, t) : o();
    })),
    (C = j(function (e, r, n, t, i, o) {
      var u = r && U.o(r, n) && v(r, n, i, t);
      return u ? S(u) : o();
    })),
    (D = j(function (e, r, n, t, i, o) {
      return r && U.o(r, n) ? g(r, n, i, t) : o();
    })),
    (_ = function (e) {
      var r = !1,
        n = !1,
        i = !1,
        o = !1,
        u = [e.shareScope, e.shareKey, e.eager];
      return (e.requiredVersion
        ? (e.strictVersion && (r = !0), e.singleton && (n = !0), u.push(t(e.requiredVersion)), (i = !0))
        : e.singleton && (n = !0),
      e.fallback && ((o = !0), u.push(e.fallback)),
      r && n && i && o)
        ? function () {
            return D.apply(null, u);
          }
        : r && i && o
          ? function () {
              return C.apply(null, u);
            }
          : n && i && o
            ? function () {
                return P.apply(null, u);
              }
            : r && n && i
              ? function () {
                  return q.apply(null, u);
                }
              : n && o
                ? function () {
                    return O.apply(null, u);
                  }
                : i && o
                  ? function () {
                      return A.apply(null, u);
                    }
                  : r && i
                    ? function () {
                        return V.apply(null, u);
                      }
                    : n && i
                      ? function () {
                          return T.apply(null, u);
                        }
                      : n
                        ? function () {
                            return x.apply(null, u);
                          }
                        : i
                          ? function () {
                              return M.apply(null, u);
                            }
                          : o
                            ? function () {
                                return E.apply(null, u);
                              }
                            : function () {
                                return w.apply(null, u);
                              };
    }),
    (I = {}),
    (U.f.consumes = function (e, r) {
      var n = U.consumesLoadingData.moduleIdToConsumeDataMapping,
        t = U.consumesLoadingData.chunkMapping;
      U.o(t, e) &&
        t[e].forEach(function (e) {
          if (U.o(I, e)) return r.push(I[e]);
          var t = function (r) {
              ((I[e] = 0),
                (U.m[e] = function (n) {
                  (delete U.c[e], (n.exports = r()));
                }));
            },
            i = function (r) {
              (delete I[e],
                (U.m[e] = function (n) {
                  throw (delete U.c[e], r);
                }));
            };
          try {
            var o = _(n[e])();
            o.then ? r.push((I[e] = o.then(t).catch(i))) : t(o);
          } catch (e) {
            i(e);
          }
        });
    }),
    (L = { g: 0 }),
    (U.f.j = function (e, r) {
      var n = U.o(L, e) ? L[e] : void 0;
      if (0 !== n)
        if (n) r.push(n[2]);
        else {
          var t = new Promise((r, t) => (n = L[e] = [r, t]));
          r.push((n[2] = t));
          var i = Error();
          U.l(
            U.p + U.u(e),
            function (r) {
              if (U.o(L, e) && (0 !== (n = L[e]) && (L[e] = void 0), n)) {
                var t = r && ('load' === r.type ? 'missing' : r.type),
                  o = r && r.target && r.target.src;
                ((i.message = 'Loading chunk ' + e + ' failed.\n(' + t + ': ' + o + ')'),
                  (i.name = 'ChunkLoadError'),
                  (i.type = t),
                  (i.request = o),
                  n[1](i));
              }
            },
            'chunk-' + e,
            e
          );
        }
    }),
    (z = (e, r) => {
      var n,
        t,
        [i, o, u] = r,
        a = 0;
      if (i.some(e => 0 !== L[e])) {
        for (n in o) U.o(o, n) && (U.m[n] = o[n]);
        u && u(U);
      }
      for (e && e(r); a < i.length; a++) ((t = i[a]), U.o(L, t) && L[t] && L[t][0](), (L[t] = 0));
    }),
    (K = self.rspackChunkjupyterlab_reactive = self.rspackChunkjupyterlab_reactive || []).forEach(z.bind(null, 0)),
    (K.push = z.bind(null, K.push.bind(K))));
  var G = U('O');
  (_JUPYTERLAB = void 0 === _JUPYTERLAB ? {} : _JUPYTERLAB)['jupyterlab-reactive'] = G;
})();
