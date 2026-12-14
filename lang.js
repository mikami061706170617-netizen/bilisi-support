/* 言語切り替え（英語⇔日本語）。data-ja を持つ要素の中身を入れ替える。
   ?lang=ja / #ja / 前回の選択 を覚える。 */
(function(){
  var KEY='site-lang';
  var els=[].slice.call(document.querySelectorAll('[data-ja]'));
  els.forEach(function(e){e.dataset.en=e.innerHTML;});
  function set(l){
    els.forEach(function(e){e.innerHTML=l==='ja'?e.dataset.ja:e.dataset.en;});
    document.documentElement.lang=l;
    document.querySelectorAll('[data-lang]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.lang===l);});
    try{localStorage.setItem(KEY,l);}catch(_){}
  }
  var q=(location.search.match(/lang=(ja|en)/)||[])[1]||(location.hash==='#ja'?'ja':null);
  var saved=null;try{saved=localStorage.getItem(KEY);}catch(_){}
  set(q||saved||((navigator.language||'').indexOf('ja')===0?'ja':'en'));
  document.addEventListener('click',function(ev){var b=ev.target.closest('[data-lang]');if(b)set(b.dataset.lang);});
})();
