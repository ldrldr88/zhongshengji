const menu=document.querySelector('#directory'),back=document.querySelector('#back'),progress=document.querySelector('#progress');
document.addEventListener('click',e=>{if(!menu.contains(e.target)||e.target.closest('a'))menu.open=false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus()}});
function update(){back.hidden=scrollY<innerHeight;progress.style.width=100*scrollY/(document.documentElement.scrollHeight-innerHeight)+'%'}
addEventListener('scroll',update,{passive:true});addEventListener('resize',update);update();back.onclick=()=>window.scrollTo(0,0);
try { localStorage.setItem('anniversary-language',document.documentElement.lang); } catch {}
