import{o as e}from"./markdown-CWL64mcG.js";function t(e){for(var t=1;t<arguments.length;t++){var n=arguments[t];for(var r in n)Object.prototype.hasOwnProperty.call(n,r)&&(e[r]=n[r])}return e}function n(e,t){return Array(t+1).join(e)}function r(e){return e.replace(/^\n*/,``)}function i(e){for(var t=e.length;t>0&&e[t-1]===`
`;)t--;return e.substring(0,t)}function a(e){return i(r(e))}var o=`ADDRESS.ARTICLE.ASIDE.AUDIO.BLOCKQUOTE.BODY.CANVAS.CENTER.DD.DIR.DIV.DL.DT.FIELDSET.FIGCAPTION.FIGURE.FOOTER.FORM.FRAMESET.H1.H2.H3.H4.H5.H6.HEADER.HGROUP.HR.HTML.ISINDEX.LI.MAIN.MENU.NAV.NOFRAMES.NOSCRIPT.OL.OUTPUT.P.PRE.SECTION.TABLE.TBODY.TD.TFOOT.TH.THEAD.TR.UL`.split(`.`);function s(e){return m(e,o)}var c=[`AREA`,`BASE`,`BR`,`COL`,`COMMAND`,`EMBED`,`HR`,`IMG`,`INPUT`,`KEYGEN`,`LINK`,`META`,`PARAM`,`SOURCE`,`TRACK`,`WBR`];function l(e){return m(e,c)}function u(e){return h(e,c)}var d=[`A`,`TABLE`,`THEAD`,`TBODY`,`TFOOT`,`TH`,`TD`,`IFRAME`,`SCRIPT`,`AUDIO`,`VIDEO`];function f(e){return m(e,d)}function p(e){return h(e,d)}function m(e,t){return t.indexOf(e.nodeName)>=0}function h(e,t){return e.getElementsByTagName&&t.some(function(t){return e.getElementsByTagName(t).length})}var g=[[/\\/g,`\\\\`],[/\*/g,`\\*`],[/^-/g,`\\-`],[/^\+ /g,`\\+ `],[/^(=+)/g,`\\$1`],[/^(#{1,6}) /g,`\\$1 `],[/`/g,"\\`"],[/^~~~/g,`\\~~~`],[/\[/g,`\\[`],[/\]/g,`\\]`],[/^>/g,`\\>`],[/_/g,`\\_`],[/^(\d+)\. /g,`$1\\. `]];function _(e){return g.reduce(function(e,t){return e.replace(t[0],t[1])},e)}var v={};v.paragraph={filter:`p`,replacement:function(e){return`

`+e+`

`}},v.lineBreak={filter:`br`,replacement:function(e,t,n){return n.br+`
`}},v.heading={filter:[`h1`,`h2`,`h3`,`h4`,`h5`,`h6`],replacement:function(e,t,r){var i=Number(t.nodeName.charAt(1));if(r.headingStyle===`setext`&&i<3){var a=n(i===1?`=`:`-`,e.length);return`

`+e+`
`+a+`

`}return`

`+n(`#`,i)+` `+e+`

`}},v.blockquote={filter:`blockquote`,replacement:function(e){return e=a(e).replace(/^/gm,`> `),`

`+e+`

`}},v.list={filter:[`ul`,`ol`],replacement:function(e,t){var n=t.parentNode;return n.nodeName===`LI`&&n.lastElementChild===t?`
`+e:`

`+e+`

`}},v.listItem={filter:`li`,replacement:function(e,t,n){var r=n.bulletListMarker+`   `,i=t.parentNode;if(i.nodeName===`OL`){var o=i.getAttribute(`start`),s=Array.prototype.indexOf.call(i.children,t);r=(o?Number(o)+s:s+1)+`.  `}var c=/\n$/.test(e);return e=a(e)+(c?`
`:``),e=e.replace(/\n/gm,`
`+` `.repeat(r.length)),r+e+(t.nextSibling?`
`:``)}},v.indentedCodeBlock={filter:function(e,t){return t.codeBlockStyle===`indented`&&e.nodeName===`PRE`&&e.firstChild&&e.firstChild.nodeName===`CODE`},replacement:function(e,t,n){return`

    `+t.firstChild.textContent.replace(/\n/g,`
    `)+`

`}},v.fencedCodeBlock={filter:function(e,t){return t.codeBlockStyle===`fenced`&&e.nodeName===`PRE`&&e.firstChild&&e.firstChild.nodeName===`CODE`},replacement:function(e,t,r){for(var i=((t.firstChild.getAttribute(`class`)||``).match(/language-(\S+)/)||[null,``])[1],a=t.firstChild.textContent,o=r.fence.charAt(0),s=3,c=RegExp(`^`+o+`{3,}`,`gm`),l;l=c.exec(a);)l[0].length>=s&&(s=l[0].length+1);var u=n(o,s);return`

`+u+i+`
`+a.replace(/\n$/,``)+`
`+u+`

`}},v.horizontalRule={filter:`hr`,replacement:function(e,t,n){return`

`+n.hr+`

`}},v.inlineLink={filter:function(e,t){return t.linkStyle===`inlined`&&e.nodeName===`A`&&e.getAttribute(`href`)},replacement:function(e,t){var n=b(t.getAttribute(`href`)),r=x(y(t.getAttribute(`title`))),i=r?` "`+r+`"`:``;return`[`+e+`](`+n+i+`)`}},v.referenceLink={filter:function(e,t){return t.linkStyle===`referenced`&&e.nodeName===`A`&&e.getAttribute(`href`)},replacement:function(e,t,n){var r=b(t.getAttribute(`href`)),i=y(t.getAttribute(`title`));i&&=` "`+x(i)+`"`;var a,o;switch(n.linkReferenceStyle){case`collapsed`:a=`[`+e+`][]`,o=`[`+e+`]: `+r+i;break;case`shortcut`:a=`[`+e+`]`,o=`[`+e+`]: `+r+i;break;default:var s=this.references.length+1;a=`[`+e+`][`+s+`]`,o=`[`+s+`]: `+r+i}return this.references.push(o),a},references:[],append:function(e){var t=``;return this.references.length&&(t=`

`+this.references.join(`
`)+`

`,this.references=[]),t}},v.emphasis={filter:[`em`,`i`],replacement:function(e,t,n){return e.trim()?n.emDelimiter+e+n.emDelimiter:``}},v.strong={filter:[`strong`,`b`],replacement:function(e,t,n){return e.trim()?n.strongDelimiter+e+n.strongDelimiter:``}},v.code={filter:function(e){var t=e.previousSibling||e.nextSibling,n=e.parentNode.nodeName===`PRE`&&!t;return e.nodeName===`CODE`&&!n},replacement:function(e){if(!e)return``;e=e.replace(/\r?\n|\r/g,` `);for(var t=/^`|^ .*?[^ ].* $|`$/.test(e)?` `:``,n="`",r=e.match(/`+/gm)||[];r.indexOf(n)!==-1;)n+="`";return n+t+e+t+n}},v.image={filter:`img`,replacement:function(e,t){var n=_(y(t.getAttribute(`alt`))),r=b(t.getAttribute(`src`)||``),i=y(t.getAttribute(`title`)),a=i?` "`+x(i)+`"`:``;return r?`![`+n+`](`+r+a+`)`:``}};function y(e){return e?e.replace(/(\n+\s*)+/g,`
`):``}function b(e){var t=e.replace(/([<>()])/g,`\\$1`);return t.indexOf(` `)>=0?`<`+t+`>`:t}function x(e){return e.replace(/"/g,`\\"`)}function S(e){for(var t in this.options=e,this._keep=[],this._remove=[],this.blankRule={replacement:e.blankReplacement},this.keepReplacement=e.keepReplacement,this.defaultRule={replacement:e.defaultReplacement},this.array=[],e.rules)this.array.push(e.rules[t])}S.prototype={add:function(e,t){this.array.unshift(t)},keep:function(e){this._keep.unshift({filter:e,replacement:this.keepReplacement})},remove:function(e){this._remove.unshift({filter:e,replacement:function(){return``}})},forNode:function(e){if(e.isBlank)return this.blankRule;var t;return(t=C(this.array,e,this.options))||(t=C(this._keep,e,this.options))||(t=C(this._remove,e,this.options))?t:this.defaultRule},forEach:function(e){for(var t=0;t<this.array.length;t++)e(this.array[t],t)}};function C(e,t,n){for(var r=0;r<e.length;r++){var i=e[r];if(w(i,t,n))return i}}function w(e,t,n){var r=e.filter;if(typeof r==`string`){if(r===t.nodeName.toLowerCase())return!0}else if(Array.isArray(r)){if(r.indexOf(t.nodeName.toLowerCase())>-1)return!0}else if(typeof r==`function`){if(r.call(e,t,n))return!0}else throw TypeError("`filter` needs to be a string, array, or function")}function T(e){var t=e.element,n=e.isBlock,r=e.isVoid,i=e.isPre||function(e){return e.nodeName===`PRE`};if(t.firstChild&&!i(t)){for(var a=null,o=!1,s=null,c=D(s,t,i);c!==t;){if(c.nodeType===3||c.nodeType===4){var l=c.data.replace(/[ \r\n\t]+/g,` `);if(a&&!/ $/.test(a.data)||o||l[0]!==` `||(l=l.substr(1)),!l){c=E(c);continue}c.data=l,a=c}else if(c.nodeType===1)n(c)||c.nodeName===`BR`?(a&&(a.data=a.data.replace(/ $/,``)),a=null,o=!1):r(c)||i(c)?(a=null,o=!0):a&&(o=!1);else{c=E(c);continue}var u=D(s,c,i);s=c,c=u}a&&(a.data=a.data.replace(/ $/,``),a.data||E(a))}}function E(e){var t=e.nextSibling||e.parentNode;return e.parentNode.removeChild(e),t}function D(e,t,n){return e&&e.parentNode===t||n(t)?t.nextSibling||t.parentNode:t.firstChild||t.nextSibling||t.parentNode}var O=typeof window<`u`?window:{};function k(){var e=O.DOMParser,t=!1;try{new e().parseFromString(``,`text/html`)&&(t=!0)}catch{}return t}function A(){var e=function(){};return j()?e.prototype.parseFromString=function(e){var t=new window.ActiveXObject(`htmlfile`);return t.designMode=`on`,t.open(),t.write(e),t.close(),t}:e.prototype.parseFromString=function(e){var t=document.implementation.createHTMLDocument(``);return t.open(),t.write(e),t.close(),t},e}function j(){var e=!1;try{document.implementation.createHTMLDocument(``).open()}catch{O.ActiveXObject&&(e=!0)}return e}var M=k()?O.DOMParser:A();function N(e,t){var n=typeof e==`string`?F().parseFromString(`<x-turndown id="turndown-root">`+e+`</x-turndown>`,`text/html`).getElementById(`turndown-root`):e.cloneNode(!0);return T({element:n,isBlock:s,isVoid:l,isPre:t.preformattedCode?I:null}),n}var P;function F(){return P||=new M}function I(e){return e.nodeName===`PRE`||e.nodeName===`CODE`}function L(e,t){return e.isBlock=s(e),e.isCode=e.nodeName===`CODE`||e.parentNode.isCode,e.isBlank=R(e),e.flankingWhitespace=z(e,t),e}function R(e){return!l(e)&&!f(e)&&/^\s*$/i.test(e.textContent)&&!u(e)&&!p(e)}function z(e,t){if(e.isBlock||t.preformattedCode&&e.isCode)return{leading:``,trailing:``};var n=B(e.textContent);return n.leadingAscii&&V(`left`,e,t)&&(n.leading=n.leadingNonAscii),n.trailingAscii&&V(`right`,e,t)&&(n.trailing=n.trailingNonAscii),{leading:n.leading,trailing:n.trailing}}function B(e){var t=e.match(/^(([ \t\r\n]*)(\s*))(?:(?=\S)[\s\S]*\S)?((\s*?)([ \t\r\n]*))$/);return{leading:t[1],leadingAscii:t[2],leadingNonAscii:t[3],trailing:t[4],trailingNonAscii:t[5],trailingAscii:t[6]}}function V(e,t,n){var r,i,a;return e===`left`?(r=t.previousSibling,i=/ $/):(r=t.nextSibling,i=/^ /),r&&(r.nodeType===3?a=i.test(r.nodeValue):n.preformattedCode&&r.nodeName===`CODE`?a=!1:r.nodeType===1&&!s(r)&&(a=i.test(r.textContent))),a}var H=Array.prototype.reduce;function U(e){if(!(this instanceof U))return new U(e);var n={rules:v,headingStyle:`setext`,hr:`* * *`,bulletListMarker:`*`,codeBlockStyle:`indented`,fence:"```",emDelimiter:`_`,strongDelimiter:`**`,linkStyle:`inlined`,linkReferenceStyle:`full`,br:`  `,preformattedCode:!1,blankReplacement:function(e,t){return t.isBlock?`

`:``},keepReplacement:function(e,t){return t.isBlock?`

`+t.outerHTML+`

`:t.outerHTML},defaultReplacement:function(e,t){return t.isBlock?`

`+e+`

`:e}};this.options=t({},n,e),this.rules=new S(this.options)}U.prototype={turndown:function(e){if(!J(e))throw TypeError(e+` is not a string, or an element/document/fragment node.`);if(e===``)return``;var t=W.call(this,new N(e,this.options));return G.call(this,t)},use:function(e){if(Array.isArray(e))for(var t=0;t<e.length;t++)this.use(e[t]);else if(typeof e==`function`)e(this);else throw TypeError(`plugin must be a Function or an Array of Functions`);return this},addRule:function(e,t){return this.rules.add(e,t),this},keep:function(e){return this.rules.keep(e),this},remove:function(e){return this.rules.remove(e),this},escape:function(e){return _(e)}};function W(e){var t=this;return H.call(e.childNodes,function(e,n){n=new L(n,t.options);var r=``;return n.nodeType===3?r=n.isCode?n.nodeValue:t.escape(n.nodeValue):n.nodeType===1&&(r=K.call(t,n)),q(e,r),e},[])}function G(e){var t=this;return this.rules.forEach(function(n){typeof n.append==`function`&&q(e,n.append(t.options))}),e.join(``).replace(/^[\t\r\n]+/,``).replace(/[\t\r\n\s]+$/,``)}function K(e){var t=this.rules.forNode(e),n=W.call(this,e).join(``),r=e.flankingWhitespace;return(r.leading||r.trailing)&&(n=n.trim()),r.leading+t.replacement(n,e,this.options)+r.trailing}function q(e,t){var n=e.pop()||``,a=i(n),o=r(t),s=Math.max(n.length-a.length,t.length-o.length),c=`

`.substring(0,s);a&&e.push(a),c&&e.push(c),o&&e.push(o)}function J(e){return e!=null&&(typeof e==`string`||e.nodeType&&(e.nodeType===1||e.nodeType===9||e.nodeType===11))}var Y=Object.freeze({headingStyle:`atx`,bulletListMarker:`-`,emDelimiter:`*`});function X(){let e=new U({...Y});return e.remove([`script`,`style`]),e.keep([`hr`]),e}function Z(t,n,{allowImages:r=!1}={}){let i=e(n,{allowImages:r,relayImages:!1}),a=t.turndown(i);return String(a||``).trim()}function Q(e){return String(e||``).replace(/\s+/g,` `).trim()}function $(e,t=null){return typeof document>`u`||typeof document.execCommand!=`function`?!1:document.execCommand(e,!1,t)}export{$ as i,Z as n,Q as r,X as t};