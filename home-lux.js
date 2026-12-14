(function(){
  var h=document.querySelector('header');
  function s(){if(h)h.classList.toggle('hl-solid',window.scrollY>window.innerHeight*0.6);}
  window.addEventListener('scroll',s,{passive:true});s();
  if(!('IntersectionObserver' in window))return;
  var els=document.querySelectorAll('section:not(.hl-hero) h2, section:not(.hl-hero)>div>div');
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('hl-in');io.unobserve(e.target);}});},{rootMargin:'0px 0px -8% 0px'});
  els.forEach(function(el){el.classList.add('hl-rise');io.observe(el);});
})();
