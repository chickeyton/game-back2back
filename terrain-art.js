'use strict';
// Static architecture is baked into the level canvas. Only moving hazards,
// charged plates and changing garden beds are painted during combat.
function districtFloor(g,index,rect,rand) {
  if (index>=6) return coastFloor(g,index,rect,rand);
  if (index===0) {
    for (const track of tramTracks) {
      const y=track.y*16;
      rect(80,y-26,880,52,'#242334');
      for (let x=80;x<960;x+=11) {
        rect(x,y-17,6,34,'#59414a');
        rect(x,y-17,2,34,'#846056');
        for (const side of [-1,1]) {
          rect(x,y+side*23-2,7,4,'#edb155');
          rect(x,y+side*14-1,2,2,'#151624');
        }
      }
      for (const side of [-1,1]) {
        rect(80,y+side*10-2,880,5,'#121829');
        rect(80,y+side*10-2,880,3,'#8a7e88');
        rect(80,y+side*10-2,880,1,'#ddd2b8');
        rect(80,y+side*28,880,1,'#dbab71');
      }
    }
  } else if (index===3) {
    g.save();
    for (let lane=-1;lane<=4;lane++) {
      const i=lane<0?2:lane;
      g.beginPath();
      g.roundRect(140+i*19,183+i*19,760-i*38,674-i*38,210-i*19);
      g.strokeStyle=lane<0 ? '#8c5245' : '#c99372';
      g.lineWidth=lane<0 ? 80 : 2;
      g.stroke();
    }
    g.restore();
    for (let x=457;x<576;x+=8) for(let j=0;j<3;j++)
      rect(x,183+j*8,8,8,(Math.floor(x/8)+j)%2?'#c1ae91':'#473839');
    // Paint the short sprint straight between the two outer bends.
    rect(140,483,760,74,'#884d418c');
    for (const y of [483,507,531,555]) rect(140,y,760,2,'#edc29673');
    for (const x of [260,764]) for (let j=0;j<9;j++)
      rect(x+j%2*8,484+j*8,8,8,'#eadbb69c');
    for (const p of sprintPads) {
      const x=p.x*16,y=p.y*16;
      for (let i=-2;i<=2;i++) rect(x+i*15-2,y-32,4,64,'#c4b28930');
    }
  } else if (index===1) {
    for (let i=0;i<1400;i++) {
      const x=rand(1024),y=rand(1024);
      rect(x,y,5,2,'#42695b');
      rect(x+2,y-2,2,4,'#54805b');
      if (rand(10)===0) rect(x+2,y-3,2,2,'#e2ae79');
    }
    for (let i=80;i<960;i+=80) {
      rect(i,80,2,880,'#203740');
      rect(80,i,880,2,'#203740');
      rect(i+2,80,1,880,'#617965');
      rect(80,i+2,880,1,'#617965');
    }
  } else {
    const tower=index===2;
    for(let y=80;y<960;y+=40) for(let x=80;x<960;x+=40) {
      rect(x,y,39,39,tower?'#39365a99':'#593e4899');
      rect(x,y,40,1,tower?'#616089':'#946556');
      rect(x,y,1,40,tower?'#2a2449':'#37242e');
      for (const d of [3,34]) rect(x+d,y+3,2,2,tower?'#7973a7':'#b47960');
      if (!rand(5)) for(let i=0;i<5;i++) rect(x+12,y+10+i*4,15,2,tower?'#252645':'#37212c');
    }
  }
}
function districtWalls(index,grid,rect,rand) {
  for (let y=0;y<64;y++) for(let x=0;x<64;x++) {
    const i=y*64+x, a=x*16,b=y*16;
    if (!grid[i]) continue;
    if (index>=6) {
      coastWall(index,a,b,rect,rand);
      for (const [n,dx,dy,w,h] of [[i-1,0,0,2,16],[i+1,14,0,2,16],[i-64,0,0,16,2],[i+64,0,14,16,2]])
        if (grid[n]===0) rect(a+dx,b+dy,w,h,index===6?'#83b6ba':index===7?'#df8547':'#9eab72');
    } else if (index===2) {
      // Gaps in the elevated walkway look down onto a city at night.
      rect(a,b,16,16,'#111229');
      if (rand(3)) {
        rect(a+1,b+1,14,15,'#1d1c38');
        rect(a+1,b,14,1,'#303050');
        for (let j=0;j<6;j++) if (!rand(3))
          rect(a+3+j%3*4,b+4+Math.floor(j/3)*5,2,2,rand(4)?'#554e88':'#b08a5d');
      }
      for (const [n,dx,dy,w,h] of [[i-1,0,0,3,16],[i+1,13,0,3,16],[i-64,0,0,16,3],[i+64,0,13,16,3]]) {
        if (grid[n]!==0) continue;
        rect(a+dx,b+dy,w,h,'#7563b4');
        rect(a+dx+1,b+dy+1,w-2,h-2,'#dec2ff');
      }
    } else if (index===1) {
      rect(a,b,16,16,'#162d34');
      for(let j=0;j<6;j++) {
        const u=a+rand(13),v=b+rand(14);
        rect(u,v,6,4,'#255642');
        rect(u+1,v-2,4,4,rand(3)?'#47824a':'#6a9c52');
        if (!rand(9)) rect(u+1,v-2,3,3,rand(2)?'#ef97ac':'#efc367');
      }
      if (x%5===0) rect(a,b,3,16,'#94aa86');
      if (y%5===0) rect(a,b,16,3,'#94aa86');
      if (!grid[i+64]) rect(a,b+12,16,4,'#182b31');
    } else if (index===0) {
      // Long platform canopies have a corrugated roof and a striped lip.
      rect(a,b,16,16,'#352f42');
      rect(a,b,15,14,'#514153');
      for (let j=0;j<4;j++) rect(a+j*4,b,2,14,'#604e60');
      if (y%5===0) rect(a,b,16,3,'#8a6a6c');
      if (!grid[i+64]) {
        rect(a,b+5,16,11,'#2b2636');
        rect(a,b+5,16,3,'#99715d');
        rect(a+2,b+10,12,3,x%3?'#755141':'#d99b5c');
      }
    } else if (index===5) {
      if (x%5===0 || y%5===0) {
        rect(a,b,16,16,'#29202c');
        rect(a+1,b+1,14,10,'#59414b');
        for(let j=0;j<3;j++) rect(a+2,b+3+j*3,11,1,'#291d29');
        rect(a+3,b+12,9,2,'#ba5c37');
      }
    } else if (index===3) {
      rect(a,b,16,16,'#2a2735');
      rect(a+1,b+1,14,11,'#775244');
      rect(a+1,b+1,14,3,(x+y)%2?'#e49957':'#d9c09c');
      rect(a+3,b+6,10,4,'#513e40');
    }
  }
}
function drawPlate(g,p,sprint,remaining) {
  const x=p.x*16,y=p.y*16,r=(sprint?sprintRadius:groundRadius)*16;
  const color=remaining>0?'#768098':sprint?'#76ffbe':'#74e4ff';
  const base=sprint?'#10423e':'#15375d';
  arc(g,x,y,r,'#10182e',4,0,TAU,remaining>0?'#222637dd':base+'eb');
  arc(g,x,y,r-1,color,2);
  arc(g,x,y,r-6,color+'66',1);
  if (remaining>0) arc(g,x,y,r-1,sprint?'#76ffbe':'#74e4ff',3,-Math.PI/2,TAU*(1-remaining/(sprint?sprintRecharge:groundRecharge))-Math.PI/2);
  const shape=sprint?[[1,-13],[9,-13],[3,-3],[10,-3],[-5,14],[-2,3],[-10,3]]:
    [[0,-14],[12,-10],[11,3],[7,10],[0,15],[-7,10],[-11,3],[-12,-10]];
  g.beginPath();
  for (const [a,b] of shape) g.lineTo(x+a,y+b);
  g.closePath();
  g.fillStyle=color;
  g.fill();
  if (!sprint) {
    g.fillStyle=base;
    g.fillRect(x-5,y-6,10,2);
    g.fillRect(x-2,y-5,4,13);
    g.fillRect(x-6,y+2,12,2);
    g.fillRect(x-4,y+6,8,2);
  }
}
function drawBed(g,wet,t) {
  g.fillStyle=wet?'#145464':'#315639';
  g.fillRect(-40,-40,80,80);
  g.fillStyle=wet?'#237b88':'#518444';
  g.fillRect(-38,-38,76,76);
  for(let j=0;j<20;j++) {
    const x=(j*23)%58-33,y=(j*17)%66-33;
    if (wet) {
      g.fillStyle=j%3?'#479ca5':'#76c6c4';
      g.fillRect(x+Math.round(Math.sin(t*2+j)*4),y,7+j%6,1);
      if(j%5) continue;
    }
    g.fillStyle='#20483c';
    g.fillRect(x,y+1,9,6);
    g.fillStyle=wet?'#77ac61':'#84b947';
    g.fillRect(x+1,y,8,5);
    g.fillStyle=wet?'#29695e':j%2?'#ffadbb':'#ffde76';
    g.fillRect(x+4,y-2,3,5);
    if (!wet) g.fillRect(x+3,y,6,2);
  }
}
function drawBelt(g,zone,t) {
  g.rotate(Math.atan2(zone.dy,zone.dx));
  const phase=beltPhase(t);
  const amber=t%8>=6.5;
  g.fillStyle='#191c29';
  g.fillRect(-40,-40,80,80);
  for (const side of [-1,1]) {
    g.fillStyle='#816053';
    g.fillRect(-40,side*36-4,80,8);
    g.fillStyle=amber?'#ffbd44':'#a2aaa3';
    for(let j=-37;j<40;j+=10) g.fillRect(j,side*36-2,5,4);
  }
  // The highlight moves with the tread. Pause freezes both on the same frame.
  const offset=Math.floor((phase>0?t%8:8-t%8)*40)%16;
  for (let i=-56+offset;i<40;i+=16) {
    const l=Math.max(-40,i),r=Math.min(40,i+14);
    if (r<=l) continue;
    g.fillStyle='#4a4955';
    g.fillRect(l,-30,r-l,60);
    g.fillStyle=amber?'#ffc363':'#918998';
    const edge=phase>0?i+11:i;
    if(edge>=-40 && edge<=37) g.fillRect(edge,-30,3,60);
    if (i>=-40 && i<=26) {
      g.fillStyle='#2f303e';
      for (let y=-24;y<=24;y+=8) g.fillRect(i+4,y,6,2);
    }
  }
}
function drawCrossing(g,track,battle) {
  const tram=tramAt(track,battle?.t||0);
  const y=track.y*16, alert=battle && tram.warning;
  const bright=!profile.settings.flash || Math.floor((battle?.t||0)*4)%2;
  if (alert || tram.active) {
    g.fillStyle=alert && bright?'#f3454a55':'#ef383927';
    g.fillRect(80,y-18,880,36);
  }
  for(let x=120;x<960;x+=80) {
    for(const dy of [-22,22]) {
      g.fillStyle='#181828';
      g.fillRect(x-7,y+dy-4,14,8);
      g.fillStyle=alert || tram.active ? bright?'#ffdf8b':'#ff4d41' : '#70c7aa';
      g.fillRect(x-5,y+dy-2,10,4);
    }
    if (alert && (x-120)%160===0) label(g,'TRAM',x,y+5,'#ffe193',14);
  }
  if (!tram.active) return;
  g.save();
  g.beginPath();
  g.rect(80,y-24,880,48);
  g.clip();
  g.translate(Math.round(tram.x*16),y);
  g.scale(track.sign,1);
  const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  box(-64,-17,128,36,'#111426');
  box(-62,-15,124,30,'#b63f39');
  box(-61,-14,121,20,'#e6c58e');
  box(-60,-13,115,6,'#fff1bf');
  box(-61,9,121,3,'#ffae42');
  for (let i=-58;i<44;i+=13) {
    box(i,-5,11,10,'#152139');
    box(i+1,-4,7,6,'#477183');
    box(i+1,-4,3,5,'#87c2c3');
  }
  box(48,-11,12,17,'#122036');
  box(50,-9,8,10,'#529dab');
  for(const x of [-42,15]){
    box(x,-16,21,8,'#544c54');
    for(let j=2;j<20;j+=4) box(x+j,-15,2,6,'#928684');
  }
  for(const v of [-12,9]) {
    box(59,v-1,5,6,'#ffec74');
    box(60,v,4,4,'#fffde1');
    box(64,v,12,4,'#ffe27255');
  }
  g.restore();
}
// The coast road. Keep masonry and large floor motifs in the cached backdrop.
function coastFloor(g,index,rect,rand) {
  if (index===6) {
    for (let y=80;y<960;y+=10) for(let x=80;x<960;x+=80) {
      rect(x,y,80,9,rand(3)?'#455d68':'#4b646d');
      rect(x,y,80,1,'#718991');
      rect(x+4,y+4,2,2,'#233a48');
      rect(x+74,y+4,2,2,'#233a48');
      rect(x+rand(32),y+6,rand(32)+4,1,'#394d58');
    }
    for (const p of [...storyPoints(6,'X'),ferry]) {
      const x=p.x*16,y=p.y*16;
      rect(x-37,y-36,74,72,'#223644');
      rect(x-34,y-33,68,66,'#3b505d');
      for(let k=-30;k<=30;k+=12) for(const side of [-1,1]) rect(x+k-3,y+side*29,6,3,'#ffbd52');
    }
  } else if (index===7) {
    for (const vertical of [false,true]) for (const sign of [-1,1]) {
      g.save();
      g.translate(520,520);
      if (vertical) g.rotate(Math.PI/2);
      rect(-440,sign*34-4,880,8,'#221d29');
      rect(-440,sign*34-2,880,4,'#964e36');
      for (let x=-440;x<440;x+=16) rect(x,sign*34-2,8,4,'#ffc05d');
      g.restore();
    }
    for (const r of [96,89,66]) arc(g,520,520,r,'#ffba6944',3);
  } else {
    // Inlaid star tiles and a worn red carpet from the nave to the altar.
    for (let x=100;x<960;x+=40) for(let y=100;y<960;y+=40) {
      rect(x-20,y-20,39,39,rand(2)?'#544963':'#594d67');
      rect(x-2,y-19,4,38,'#615570');
      rect(x-19,y-2,38,4,'#615570');
      rect(x-3,y-3,6,6,'#79647a');
    }
    rect(484,180,72,380,'#652c50');
    for(const x of [487,550]) rect(x,181,3,378,'#ba8361');
    for(const p of [storyPoints(8,'X')[0],...bells]) {
      const x=p.x*16,y=p.y*16;
      arc(g,x,y,62,'#b78a72',2,0,TAU,'#36283f');
      for(let i=0;i<8;i++) {
        const a=i*TAU/8;
        arc(g,x+Math.cos(a)*31,y+Math.sin(a)*31,21,'#a38583',2,0,TAU,i%2?'#7c3d65':'#483867');
      }
      arc(g,x,y,26,'#d9aa69',2,0,TAU,'#2b223d');
    }
    for(let i=0;i<1300;i++) rect(rand(880)+80,rand(880)+80,3,2,rand(2)?'#b35d82':'#e2868e');
  }
}
function coastWall(index,a,b,rect,rand) {
  if (index===6) {
    rect(a,b,16,16,'#123242');
    for(let j=0;j<3;j++) rect(a+rand(11),b+rand(16),5,1,rand(4)?'#154356':'#21677c');
  } else if (index===7) {
    rect(a,b,16,16,'#281b2a');
    rect(a,b,15,7,'#58313a');
    rect(a,b+8,15,7,'#432736');
    if(!rand(4)) {
      rect(a+1,b+1,14,14,'#231c28');
      for(let i=0;i<3;i++) rect(a+3+i*4,b+4,2,8,rand(2)?'#be4927':'#f38734');
    }
  } else {
    rect(a,b,16,16,'#142435');
    for(let j=0;j<5;j++){
      const x=a+rand(11),y=b+rand(12);
      rect(x,y,6,4,'#245347');
      rect(x+1,y,3,2,'#508063');
      if(!rand(8)) rect(x+2,y,3,3,'#db5d84');
    }
  }
}
function drawCoast(g,index,battle,visible) {
  const t=battle?.t||0;
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),w,h)};
  if (index===6) {
    for(const p of channels) {
      const x=p.x*16,y=p.y*16;
      if (!visible(x,y)) continue;
      const wet=!battle||highTide(p,battle);
      rect(x-40,y-40,80,80,wet?'#18677e':'#374b53');
      for(let k=0;k<16;k++) {
        const row=y-37+k*5;
        if (wet) {
          const dx=Math.sin(k*3+t*2)*6;
          rect(x-33+k*13%39+dx,row,12+k%8,2,k%3?'#469eab':'#90d4cd');
        } else rect(x-34,row,68,2,'#455c61');
      }
      for(const side of [-1,1]) {
        rect(x+side*37-3,y-40,6,80,'#1a3044');
        for(let k=-34;k<36;k+=12) rect(x+side*37-2,y+k,4,6,wet?'#7defff':'#7c998b');
      }
    }
    if (battle && !battle.survival && battle.targets.length) {
      g.save();g.globalAlpha=.6;
      Art.fit(g,'ferry',ferry.x*16,ferry.y*16,32);
      g.restore();
    }
  } else if(index===7) {
    grates.forEach((p,i)=>{
      const x=p.x*16,y=p.y*16;
      if (!visible(x,y)) return;
      const phase=gratePhase(i,t), active=phase>=6;
      rect(x-40,y-40,80,80,'#23202d');
      for(let k=-35;k<36;k+=7) {
        rect(x-35,y+k,70,4,'#62525b');
        rect(x-35,y+k,70,1,'#8b7675');
      }
      for(const sign of [-1,1]) for(let k=-36;k<36;k+=9)
        rect(x+sign*37-2,y+k,4,6,active?'#b0f3ff':phase>=4.5?'#ffa145':'#8f5745');
      if(active) for(let k=0;k<16;k++) {
        const rise=(t*1.7+k*.37)%1;
        const u=x-30+(k*27)%60+Math.sin(k+t*5)*4,v=y+26-k*19%46-rise*18;
        rect(u-4,v,10,6,'#d5faff73');
        rect(u-7,v+4,15,5,'#a6efff66');
        rect(u-2,v+9,4,9,'#e2ffff77');
      }
    });
  } else if(!(battle?.survival || (!battle && profile.mode==='survival'))) {
    bells.forEach((p,i)=>{
      const x=p.x*16,y=p.y*16;
      if(!visible(x,y)) return;
      if (battle && !battle.district.bells[i]) {
        label(g,'QUIET',x,y+4,'#9bdacb',12);
        return;
      }
      arc(g,x,y,22+Math.sin(t*4)*2,'#ffda7b',2);
      Art.fit(g,'bell',x,y,28);
      if(battle) label(g,'BELL',x,y-26,'#ffdd81',13);
    });
  }
}
function drawDistrict(g,index,battle,cx=0,cy=0) {
  const visible=(x,y)=>!battle || (x>cx-41 && x<cx+681 && y>cy-41 && y<cy+401);
  if (index>=6) return drawCoast(g,index,battle,visible);
  if (index===0) {
    for(const track of tramTracks) if(visible(cx,track.y*16)) drawCrossing(g,track,battle);
  } else if (index===3 || index===2) {
    const pads=index===3?sprintPads:groundPads;
    pads.forEach((p,i)=>{
      if (visible(p.x*16,p.y*16)) drawPlate(g,p,index===3,battle?battle.district.ready[i]-battle.t:0);
    });
  } else {
    for(const zone of terrainFeatures[index].features) {
      if (!visible(zone.x*16,zone.y*16)) continue;
      g.save();
      g.translate(zone.x*16,zone.y*16);
      if (zone.case) drawBed(g,flooded(zone,battle),battle?.t||0);
      else drawBelt(g,zone,battle?.t||0);
      g.restore();
    }
  }
}
