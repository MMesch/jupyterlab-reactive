"use strict";(self.rspackChunkjupyterlab_reactive=self.rspackChunkjupyterlab_reactive||[]).push([["k"],{e(e,r,t){var o=t("IU"),a=t.n(o),i=t("T"),n=(t.n(i))()(a());n.push([e.id,`/* Colours: blue for what a cell uses, green for what uses it, amber for effects and stale cells, in a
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

/* the graph: the side panel on a wide screen, full screen on a phone (.jp-reactive-full) */
.jp-reactive-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--jp-layout-color1);
  color: var(--jp-ui-font-color1);
  font-family: var(--jp-ui-font-family);
  font-size: var(--jp-ui-font-size1);
}
.jp-reactive-bar {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid var(--jp-border-color2);
  flex: none;
}
.jp-reactive-back {
  display: none;
  max-width: 40%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 0;
  background: none;
  color: var(--jp-reactive-link);
  font: inherit;
  font-weight: 600;
  padding: 0 4px;
  min-height: 36px;
  cursor: pointer;
}
.jp-reactive-full .jp-reactive-back {
  display: block;
}
.jp-reactive-find {
  flex: 1;
  min-width: 0;
  min-height: 30px;
  padding: 0 8px;
  border: 1px solid var(--jp-border-color1);
  border-radius: 4px;
  background: var(--jp-layout-color0);
  color: var(--jp-ui-font-color1);
  font: inherit;
}
.jp-reactive-full .jp-reactive-bar {
  flex-wrap: wrap;
}
.jp-reactive-full .jp-reactive-find {
  order: 10;
  flex-basis: 100%;
  min-height: 36px;
  font-size: 16px; /* no zoom on focus in iOS */
}
.jp-reactive-layout {
  flex: none;
  max-width: 34%;
  min-height: 30px;
  border: 1px solid var(--jp-border-color1);
  border-radius: 4px;
  background: var(--jp-layout-color1);
  color: var(--jp-ui-font-color1);
  font: inherit;
}
.jp-reactive-full .jp-reactive-layout {
  min-height: 36px;
  font-size: 16px;
}
.jp-reactive-full .jp-reactive-back {
  max-width: none;
  flex: 1;
  text-align: left;
}
.jp-reactive-section {
  fill: var(--jp-ui-font-color1);
  font-size: 12px;
  font-weight: 600;
}
.jp-reactive-section-rule {
  stroke: var(--jp-border-color2);
}
.jp-reactive-zoom {
  flex: none;
  width: 30px;
  min-height: 30px;
  border: 1px solid var(--jp-border-color1);
  border-radius: 4px;
  background: var(--jp-layout-color1);
  color: var(--jp-ui-font-color1);
  cursor: pointer;
}
.jp-reactive-full .jp-reactive-zoom {
  width: 36px;
  min-height: 36px;
}
.jp-reactive-legend {
  flex: none;
  padding: 4px 10px;
  color: var(--jp-ui-font-color2);
  font-size: var(--jp-ui-font-size0);
  line-height: 1.4;
}
.jp-reactive-found {
  flex: none;
  padding: 6px 10px;
  line-height: 1.8;
  border-bottom: 1px solid var(--jp-border-color2);
  color: var(--jp-ui-font-color1);
}
.jp-reactive-canvas {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 4px;
  /* one finger scrolls; two pinch the graph (panel.ts), not the page */
  touch-action: pan-x pan-y;
}
.jp-reactive-conflict {
  fill: none;
  stroke: var(--jp-reactive-problem);
  stroke-width: 1.8;
  stroke-dasharray: 5 3;
}
.jp-reactive-edge.jp-reactive-cycle {
  stroke: var(--jp-reactive-problem);
  stroke-width: 2;
}
.jp-reactive-arrow-problem {
  fill: var(--jp-reactive-problem);
}
.jp-reactive-label.jp-reactive-label-problem {
  fill: var(--jp-reactive-problem);
  cursor: pointer;
}
.jp-reactive-note {
  padding: 0 8px;
}
.jp-reactive-card {
  flex: none;
  max-height: 48%;
  overflow: auto;
  padding: 8px 10px 10px;
  border-top: 1px solid var(--jp-border-color1);
  background: var(--jp-layout-color0);
  box-shadow: 0 -2px 6px rgb(0 0 0 / 8%);
}
.jp-reactive-card-head {
  display: flex;
  gap: 8px;
  align-items: baseline;
}
.jp-reactive-card-ref {
  font-family: var(--jp-code-font-family);
  font-weight: 700;
}
.jp-reactive-card-defines {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--jp-ui-font-color2);
}
.jp-reactive-card-close {
  margin-left: auto;
  border: 0;
  background: none;
  color: var(--jp-ui-font-color2);
  font-size: 18px;
  min-width: 32px;
  min-height: 32px;
  cursor: pointer;
}
.jp-reactive-card-state {
  color: var(--jp-reactive-effect);
  font-size: var(--jp-ui-font-size0);
  margin: 2px 0 4px;
}
.jp-reactive-card-code {
  margin: 4px 0;
  padding: 6px 8px;
  border-radius: 4px;
  background: var(--jp-cell-editor-background);
  font-family: var(--jp-code-font-family);
  font-size: var(--jp-code-font-size);
  white-space: pre;
  overflow-x: auto;
}
.jp-reactive-card-output {
  font-family: var(--jp-code-font-family);
  font-size: var(--jp-ui-font-size0);
  color: var(--jp-ui-font-color2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 4px;
}
.jp-reactive-card-output.jp-reactive-card-error {
  color: var(--jp-reactive-problem);
}
.jp-reactive-card-row {
  line-height: 1.9;
}
.jp-reactive-card-actions {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}
.jp-reactive-card-actions button {
  flex: 1;
  min-height: 36px;
  border-radius: 4px;
  border: 1px solid var(--jp-border-color1);
  background: var(--jp-layout-color1);
  color: var(--jp-ui-font-color1);
  font: inherit;
  cursor: pointer;
}
.jp-reactive-card-actions .jp-reactive-card-run {
  background: var(--jp-brand-color1);
  border-color: var(--jp-brand-color1);
  color: white;
}
.jp-reactive-card-actions button:disabled {
  opacity: 0.6;
  cursor: default;
}
.jp-reactive-ref,
.jp-reactive-name-link,
.jp-reactive-chip {
  border: 0;
  background: none;
  padding: 2px 3px;
  font: inherit;
  font-family: var(--jp-code-font-family);
  font-weight: 600;
  color: var(--jp-reactive-link);
  cursor: pointer;
}
.jp-reactive-chip {
  margin: 0 4px 4px 0;
  padding: 2px 8px;
  border: 1px solid var(--jp-border-color1);
  border-radius: 12px;
  font-weight: 400;
}
.jp-reactive-name {
  font-weight: 700;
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
.jp-reactive-node .jp-reactive-node-status {
  fill: var(--jp-reactive-effect);
  font-size: 10px;
}
.jp-reactive-node.jp-reactive-node-fresh rect {
  fill: var(--jp-layout-color1);
}
.jp-reactive-node.jp-reactive-node-fresh .jp-reactive-node-status {
  fill: var(--jp-ui-font-color2);
}
.jp-reactive-node.jp-reactive-node-error .jp-reactive-node-status {
  fill: var(--jp-reactive-problem);
}
.jp-reactive-node.jp-reactive-node-running .jp-reactive-node-status {
  fill: var(--jp-brand-color1);
}
.jp-reactive-node.jp-reactive-node-running rect {
  stroke: var(--jp-brand-color1);
}
/* finding a name: the cells that define it and use it stand out, the rest fade */
.jp-reactive-finding .jp-reactive-node {
  opacity: 0.45;
}
.jp-reactive-finding .jp-reactive-node.jp-reactive-node-defines,
.jp-reactive-finding .jp-reactive-node.jp-reactive-node-uses {
  opacity: 1;
}
.jp-reactive-node.jp-reactive-node-defines rect {
  stroke: var(--jp-reactive-up);
  stroke-width: 2.5;
}
.jp-reactive-node.jp-reactive-node-uses rect {
  stroke: var(--jp-reactive-down);
  stroke-width: 2.5;
}
.jp-reactive-edge.jp-reactive-carries {
  stroke: var(--jp-reactive-up);
  stroke-width: 2.5;
}
.jp-reactive-edge-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14;
  cursor: pointer;
}
.jp-reactive-label-tap {
  cursor: pointer;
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
`,""]),t.d(r,{},{A:n})},T(e){e.exports=function(e){var r=[];return r.toString=function(){return this.map(function(r){var t="",o=void 0!==r[5];return r[4]&&(t+="@supports (".concat(r[4],") {")),r[2]&&(t+="@media ".concat(r[2]," {")),o&&(t+="@layer".concat(r[5].length>0?" ".concat(r[5]):""," {")),t+=e(r),o&&(t+="}"),r[2]&&(t+="}"),r[4]&&(t+="}"),t}).join("")},r.i=function(e,t,o,a,i){"string"==typeof e&&(e=[[null,e,void 0]]);var n={};if(o)for(var p=0;p<this.length;p++){var c=this[p][0];null!=c&&(n[c]=!0)}for(var l=0;l<e.length;l++){var v=[].concat(e[l]);o&&n[v[0]]||(void 0!==i&&(void 0===v[5]||(v[1]="@layer".concat(v[5].length>0?" ".concat(v[5]):""," {").concat(v[1],"}")),v[5]=i),t&&(v[2]&&(v[1]="@media ".concat(v[2]," {").concat(v[1],"}")),v[2]=t),a&&(v[4]?(v[1]="@supports (".concat(v[4],") {").concat(v[1],"}"),v[4]=a):v[4]="".concat(a)),r.push(v))}},r}},IU(e){e.exports=function(e){return e[1]}},l(e){var r=[];function t(e){for(var t=-1,o=0;o<r.length;o++)if(r[o].identifier===e){t=o;break}return t}function o(e,o){for(var a={},i=[],n=0;n<e.length;n++){var p=e[n],c=o.base?p[0]+o.base:p[0],l=a[c]||0,v="".concat(c," ").concat(l);a[c]=l+1;var d=t(v),s={css:p[1],media:p[2],sourceMap:p[3],supports:p[4],layer:p[5]};if(-1!==d)r[d].references++,r[d].updater(s);else{var f=function(e,r){var t=r.domAPI(r);return t.update(e),function(r){r?(r.css!==e.css||r.media!==e.media||r.sourceMap!==e.sourceMap||r.supports!==e.supports||r.layer!==e.layer)&&t.update(e=r):t.remove()}}(s,o);o.byIndex=n,r.splice(n,0,{identifier:v,updater:f,references:1})}i.push(v)}return i}e.exports=function(e,a){var i=o(e=e||[],a=a||{});return function(e){e=e||[];for(var n=0;n<i.length;n++){var p=t(i[n]);r[p].references--}for(var c=o(e,a),l=0;l<i.length;l++){var v=t(i[l]);0===r[v].references&&(r[v].updater(),r.splice(v,1))}i=c}}},J(e){var r={};e.exports=function(e,t){var o=function(e){if(void 0===r[e]){var t=document.querySelector(e);if(window.HTMLIFrameElement&&t instanceof window.HTMLIFrameElement)try{t=t.contentDocument.head}catch(e){t=null}r[e]=t}return r[e]}(e);if(!o)throw Error("Couldn't find a style target. This probably means that the value for the 'insert' parameter is invalid.");o.appendChild(t)}},V(e){e.exports=function(e){var r=document.createElement("style");return e.setAttributes(r,e.attributes),e.insert(r,e.options),r}},a(e,r,t){e.exports=function(e){var r=t.nc;r&&e.setAttribute("nonce",r)}},r(e){e.exports=function(e){if("u"<typeof document)return{update:function(){},remove:function(){}};var r=e.insertStyleElement(e);return{update:function(t){var o,a,i;o="",t.supports&&(o+="@supports (".concat(t.supports,") {")),t.media&&(o+="@media ".concat(t.media," {")),(a=void 0!==t.layer)&&(o+="@layer".concat(t.layer.length>0?" ".concat(t.layer):""," {")),o+=t.css,a&&(o+="}"),t.media&&(o+="}"),t.supports&&(o+="}"),(i=t.sourceMap)&&"u">typeof btoa&&(o+="\n/*# sourceMappingURL=data:application/json;base64,".concat(btoa(unescape(encodeURIComponent(JSON.stringify(i))))," */")),e.styleTagTransform(o,r,e.options)},remove:function(){var e;null===(e=r).parentNode||e.parentNode.removeChild(e)}}}},Gy(e){e.exports=function(e,r){if(r.styleSheet)r.styleSheet.cssText=e;else{for(;r.firstChild;)r.removeChild(r.firstChild);r.appendChild(document.createTextNode(e))}}},q(e,r,t){var o=t("l"),a=t.n(o),i=t("r"),n=t.n(i),p=t("J"),c=t.n(p),l=t("a"),v=t.n(l),d=t("V"),s=t.n(d),f=t("Gy"),j=t.n(f),u=t("e"),h={};h.styleTagTransform=j(),h.setAttributes=v(),h.insert=c().bind(null,"head"),h.domAPI=n(),h.insertStyleElement=s(),a()(u.A,h),u.A&&u.A.locals&&u.A.locals}}]);