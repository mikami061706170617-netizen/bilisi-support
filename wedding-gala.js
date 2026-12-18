(function(){
  var top=document.querySelector('.top');
  function sc(){top.classList.toggle('solid',scrollY>innerHeight*.5);}
  addEventListener('scroll',sc,{passive:true});sc();
  var hero=document.querySelector('.hero'),box=hero.querySelector('.slides'),dots=hero.querySelector('.dots');
  var srcs=(hero.dataset.slides||'').split('|').filter(Boolean),i=0,imgs=[];
  srcs.forEach(function(s,k){var im=new Image();im.src=s;im.alt='';if(!k)im.className='on';box.appendChild(im);imgs.push(im);
    var d=document.createElement('button');d.type='button';d.setAttribute('aria-label','Photo '+(k+1));if(!k)d.className='on';dots.appendChild(d);
    d.addEventListener('click',function(){go(k);});});
  function go(n){imgs[i].className='';dots.children[i].className='';i=n;imgs[i].className='on';dots.children[i].className='on';}
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&imgs.length>1)setInterval(function(){go((i+1)%imgs.length);},6000);
  document.querySelectorAll('.jp-mosaic img').forEach(function(im){function x(){im.remove();}if(im.complete&&!im.naturalWidth)x();else im.addEventListener('error',x);});
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{rootMargin:'0px 0px -10% 0px'});
    document.querySelectorAll('.intro,.plan,.gallery h2,.mosaic img,.japan-txt,.why-txt,.team,.faq,.contact-in').forEach(function(el){el.classList.add('rise');io.observe(el);});
  }
})();
