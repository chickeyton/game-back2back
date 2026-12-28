'use strict';
// Keep the camera transform alongside the hit regions from the last drawn frame.
// This works at every canvas scale, including letterboxed windows.
let squadHits=[];
function squadDock() {
  if (!run.groups) return '';
  const groups=run.groups.filter(Boolean);
  const step=(dir,sign,name)=>groups.length>1 ?
    '<button data-act="cycle:'+dir+'" aria-label="'+name+' squad">'+sign+'</button>' : '';
  return '<div id="squadDock"><div class="switchRow"><strong>Squads</strong>'+step(-1,'&lt;','Previous')+step(1,'&gt;','Next')+'</div>'+
    groups.map(g=>`<button data-act="control:${g.unit}" id="team-${g.unit}"
      style="--team:${unitColors[g.unit]}" aria-pressed="${g===activeUnit()}">
      <span>${callSigns[g.unit]}</span><b></b><i><em></em></i></button>`) .join('')+'</div>';
}
function updateSquadDock() {
  for (const g of run.groups) {
    if (!g) continue;
    const button=$('team-'+g.unit);
    const text=g.hp ? g.hp+'/'+g.max : 'Down';
    if (button.lastElementChild.dataset.hp===text) continue;
    button.lastElementChild.dataset.hp=text;
    button.disabled=!g.hp;
    button.querySelector('b').textContent=text;
    button.querySelector('em').style.width=100*g.hp/g.max+'%';
  }
  const bus=run.beacon;
  if (!bus) return;
  const status=$('busStatus');
  status.textContent='Defend the bus · '+bus.hp+'/'+bus.max;
  status.classList.toggle('danger',bus.hp<=bus.max*0.35 || bus.hitUntil>run.t);
}
function busHealth(g,bus,x,y,width) {
  const ratio=clamp(bus.hp/bus.max,0,1);
  g.fillStyle='#100f21';
  g.fillRect(x-width/2-1,y-1,width+2,7);
  g.fillStyle='#542d41';
  g.fillRect(x-width/2,y,width,5);
  g.fillStyle=ratio<0.3 ? '#ff685b' : '#78ffe1';
  g.fillRect(x-width/2,y,Math.ceil(width*ratio),5);
}

function drawTeams(g,cx,cy,teams) {
  squadHits=[];
  const bus=run.beacon;
  if (bus) {
    const color=bus.hp<90 || bus.hitUntil>run.t ? '#ff735c' : '#78ffe1';
    label(g,'SURVIVOR BUS',512,486,color,11);
    busHealth(g,bus,512,528,48);
  }
  for (const team of teams) {
    const h=team.members[0],x=Math.round(h.x*16),y=Math.round(h.y*16);
    if (x<cx-20 || x>cx+660 || y<cy-20 || y>cy+380) continue;
    const tint=unitColors[team.unit], selected=team===activeUnit();
    const top=Math.min(...team.members.map(f=>f.y))*16;
    const base=Math.max(...team.members.map(f=>f.y))*16;
    const ty=Math.round(top<cy+60 ? base+23 : top-19);
    const tx=clamp(x,cx+25,cx+615);
    g.save();
    if (!selected) g.globalAlpha*=0.6;
    g.fillStyle='#0b1024e8';
    g.fillRect(tx-23,ty-11,46,17);
    if (selected) {
      g.strokeStyle=tint;
      g.lineWidth=1;
      g.strokeRect(tx-23.5,ty-11.5,47,18);
    }
    label(g,callSigns[team.unit].toUpperCase(),tx,ty-2,tint,11);
    g.fillStyle='#613547';
    g.fillRect(tx-20,ty+1,40,3);
    g.fillStyle=team.hp/team.max<0.3?'#ff735c':tint;
    g.fillRect(tx-20,ty+1,Math.ceil(40*team.hp/team.max),3);
    g.restore();
    squadHits.push({unit:team.unit,x:tx-cx,y:ty-cy-3,w:25,h:11});
    for (const f of team.members) squadHits.push({unit:team.unit,x:f.x*16-cx,y:f.y*16-cy,w:12,h:12});
  }
}
function clickTeam(event) {
  const box=field.getBoundingClientRect();
  const x=(event.clientX-box.left)*640/box.width,y=(event.clientY-box.top)*360/box.height;
  const hit=squadHits.filter(b=>Math.abs(x-b.x)<=b.w && Math.abs(y-b.y)<=b.h)
    .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
  if (hit) switchTeam(hit.unit);
}
