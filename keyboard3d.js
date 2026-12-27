// Orthonormal world frame: the same X (left paw), Y (height) and Z (forward)
// as CatRig. No screen-space rotation or bitmap stretching.
(() => {
'use strict';
const {cos,sin,PI}=Math;
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=x=>sat(x)**2*(3-2*sat(x));
const lerp=(a,b,k)=>a+(b-a)*k;
const yawPoint=(x,y,z,a)=>({x:x*cos(a)+z*sin(a),y,z:z*cos(a)-x*sin(a)});
const project=p=>CatRig.project(p);
const pitch=8, rowStep=7.7, center=37.4;
const keys=[];
for(let r=0;r<4;r++)for(let col=0;col<11;col++){
    if(!r && col>3 && col<7)continue;
    const space=!r&&col===3;
    keys.push({r,col,x:space?-pitch/2:(col-5)*pitch,z:center+(r-1.5)*rowStep,
        width:space?30.7:6.8,color:space?'#efc58b':col===10&&r===3?'#f38a65':
        col===0||col===10||r===0?'#8ec2ad':'#fff8e6'});
}
// The tray is a rigid parent. Keycaps translate only along their local up axis.
function geometry(yaw,open=1){
    const skew=(1-open)*.68, lift=3.2*sin(PI*open), turn=yaw-skew;
    const pivot=yawPoint(57*(1-open),lift,center-16*(1-open),yaw);
    const scale=.34+.66*open;
    function world(x,y,z){
        const a=yawPoint(x*scale,y*scale,(z-center)*scale,turn);
        return {x:a.x+pivot.x,y:a.y+pivot.y,z:a.z+pivot.z};
    }
    return {world,toScreen:(x,y,z)=>project(world(x,y,z)),turn,pivot};
}
function ring(x,z,w,d,r){
    const out=[];
    for(let i=0;i<4;i++) {
        const cx=x+((i===0||i===3)?1:-1)*(w/2-r),cz=z+(i<2?1:-1)*(d/2-r);
        for(let j=0;j<=3;j++){
            const a=PI*(i+j/3)/2;
            out.push([cx+r*cos(a),cz+r*sin(a)]);
        }
    }
    return out;
}
const tray=ring(0,center,93,35,3.8), inset=ring(0,center,89.2,31.9,2.6);
for(const k of keys)k.shape=ring(k.x,k.z,k.width,6.35,1.2);
function solid(c,geo,shape,bottom,top,face,edge,shade){
    const topRing=shape.map(([x,z])=>geo.toScreen(x,top,z));
    const floor=shape.map(([x,z])=>geo.toScreen(x,bottom,z));
    function draw(points,color,stroke){
        c.beginPath();c.moveTo(points[0].x,points[0].y);
        for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
        c.closePath();c.fillStyle=color;c.fill();
        if(stroke){c.lineWidth=.26;c.strokeStyle=color;c.stroke();}
    }
    for(let i=0;i<topRing.length;i++){
        const j=(i+1)%topRing.length, a=topRing[i], b=topRing[j];
        if(a.x>b.x)draw([a,b,floor[j],floor[i]],b.y-a.y>.01?shade:edge,true);
    }
    draw(topRing,face);
}
function link(c,a,b,color,width){
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
    c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
}
function dot(c,p,r,color){
    c.beginPath();c.arc(p.x,p.y,r,0,PI*2);c.fillStyle=color;c.fill();
}
function setup(){
    const paws=[{at:-1e6,x:-12,z:31,fromX:-12,fromZ:31}, {at:-1e6,x:12,z:31,fromX:12,fromZ:31}];
    let serial=0, last=-1e6, run=0, tempo=0, joy=-1e6, joyStart=-1e6;
    function reset(){
        serial=run=tempo=0;last=joy=joyStart=-1e6;
        for(let i=0;i<2;i++)Object.assign(paws[i],{at:-1e6,x:i?12:-12,z:31,key:null});
    }
    function plan(p,i,t){
        const u=t-p.at;
        const push=smooth(u/70)*(1-smooth((u-86)/102));
        const rest=smooth((u-165)/260);
        return {x:lerp(lerp(p.fromX,p.x,smooth(u/64)),i?12:-12,rest),
                z:lerp(lerp(p.fromZ,p.z,smooth(u/64)),31,rest),
                down:push,travel:1.55*smooth((u-30)/42)*(1-smooth((u-88)/72)),
                lit:1-smooth((u-85)/170)};
    }
    // During a glance the left paw hovers. The other can still strike.
    function strike(t,onePaw=false) {
        if(onePaw && serial%2)serial++;
        const i=serial%2,p=paws[i],prev=plan(p,i,t),interval=t-last;
        run=interval>720?1:run+1;tempo=interval>680?0:lerp(tempo,sat((360-interval)/235),.46);
        const seq=Math.floor(serial/2)%8;
        const col=5+(i?1:-1)*[2,1,3,2,1,2,3,1][seq];
        const r=[1,2,1,0,2,1,1,0][(seq+2*i)%8];
        const k=keys.find(k=>k.r===(r===0&&col>2&&col<7?1:r)&&k.col===col);
        Object.assign(p,{at:t,x:k.x,z:k.z,fromX:prev.x,fromZ:prev.z,key:k});
        serial++;last=t;
        if(run>=7 && tempo>.42) {
            if(t>=joy)joyStart=t;
            joy=t+700;
        }
    }
    function sample(t){return paws.map((p,i)=>({...plan(p,i,t),key:p.key}))}
    function typing(t,yaw,age=t-last) {
        const phase=t/1000, feel=sample(t), force=Math.max(...feel.map(f=>f.down));
        const thought=smooth((age-730)/530), active=1-thought;
        const cat=CatClips.clips.sit.pose(phase*.2%1,0), sign=serial%2?-1:1;
        cat.root.yaw=yaw;
        cat.chest.y=31+.72*sin(phase*2)-force*2.2;cat.chest.z=6+force*2;
        cat.head.y=61+sin(phase*2)-4*active-2.6*force;cat.head.z=13+2*active;
        cat.head.yaw=thought*(-.3+.08*sin(phase))+.085*sign*force;
        cat.head.pitch=.25*active-.08*thought;cat.head.roll=.27*thought+.055*sign*force;
        cat.earL.pitch=.23*force;cat.earR.splay=.19*force;
        cat.eyes.lookX=-.64*thought+.48*sign*force;cat.eyes.lookY=-.98*active+.4*thought;
        cat.eyes.open=1-.97*Math.max(0,1-Math.abs(phase%3.8-3.6)/.15);
        const smile=smooth((t-joyStart)/170)*smooth((joy-t)/230);
        cat.eyes.happy=.96*smile;
        cat.tail.lift=.08+.4*tempo*active;
        cat.tail.side=2.25+.23*sin(phase*2.5);
        cat.tail.curlSide=-1.5+.48*sin(phase*1.9);
        cat.fx.hearts=smile;cat.fx.phase=phase%1;
        // Align the pad (midpoint between foot and toe, minus its radius)
        // with the moving key top, then let the existing rig solve the elbows.
        const targets=feel.map(f=>yawPoint(f.x,6.1-f.travel+(1-f.down)*(6.8+3.5*active),f.z,yaw));
        const legs=['legFR','legFL'];
        for(const [i,id] of legs.entries()){
            const q=cat[id],f=feel[i];
            q.x=f.x;q.z=f.z-5;q.curl=.1*(1-f.down);q.y=targets[i].y;
        }
        for(let pass=0;pass<2;pass++){
            const s=CatRig.solve(cat);
            for(const [i,id] of legs.entries()){
                const pad=padCenter(s[id]),goal=targets[i];
                const d=yawPoint(goal.x-pad.x,goal.y-pad.y,goal.z-pad.z,-yaw);
                cat[id].x+=d.x;cat[id].y+=d.y;cat[id].z+=d.z;
            }
        }
        return cat;
    }
    function drawBoard(c,pose,t,open){
        const g=geometry(pose.root.yaw,open), f=sample(t);
        if(open>.001) {
            c.save();c.globalAlpha*=smooth(open*3);
            const shadow=tray.map(([x,z])=>g.toScreen(x+1,-.8,z+2));
            c.beginPath();for(const q of shadow)c.lineTo(q.x,q.y);c.closePath();c.fillStyle='#69442c28';c.fill();
            solid(c,g,tray,0,3.7,'#f5e9d4','#857763','#a99b86');
            solid(c,g,inset,3.7,3.8,'#767b70');
            const sorted=keys.map(k=>({k,depth:g.toScreen(k.x,4,k.z).depth})).sort((a,b)=>a.depth-b.depth);
            for(const {k} of sorted) {
                const pressed=f.find(a=>a.key===k);
                const y=6.1-(pressed?.travel||0);
                solid(c,g,k.shape,3.8,y,pressed?.lit>.1?'#ffbc47':k.color,'#b9ac95','#c7bea8');
                const half=k.width>10?4.2:.6;
                link(c,g.toScreen(k.x-half,y,k.z),g.toScreen(k.x+half,y,k.z),pressed?.lit>.1?'#fff':'#5b756852',.64);
            }
            c.restore();
        }
    }
    function drawDetails(c,pose,t,open,solved,bones=false) {
        const g=geometry(pose.root.yaw,open), f=sample(t);
        for(const [i,id] of ['legFR','legFL'].entries()) {
            const a=f[i],leg=solved[id];
            if(a.key && a.down>.4 && open>.95 && cos(pose.root.yaw)>-.25){
                const pt=g.toScreen(a.key.x,6.1-a.travel,a.key.z);
                for(const j of [-1,1]) link(c,{x:pt.x+j*6,y:pt.y+1},{x:pt.x+j*9,y:pt.y+2*a.down},'#f0a53f',1);
            }
            if(bones){
                const color=i?'#e5575a':'#2884cc';
                const pts=[leg.hip,leg.knee,leg.foot,padCenter(leg)].map(project);
                for(let j=1;j<pts.length;j++)link(c,pts[j-1],pts[j],color,.85);
                for(const pt of pts){dot(c,pt,1.75,'white');dot(c,pt,1.25,color)}
                const aim=g.toScreen(a.x,6.1-a.travel,a.z);
                link(c,pts[3],aim,color,.48);dot(c,aim,1.4,color);
            }
        }
        if(bones && open>.1){
            const o=g.toScreen(0,7,center);
            link(c,o,g.toScreen(47,7,center),'#ce5545',.7);
            link(c,o,g.toScreen(0,7,center+21),'#2876ad',.7);
            link(c,o,g.toScreen(0,26,center),'#299972',.7);
        }
    }
    // Convenience for isolated turntable views. The desktop compositor
    // inserts its one existing rig draw between these two layers.
    function draw(c,pose,t,open,coat,bones=false) {
        drawBoard(c,pose,t,open);
        const solved=CatRig.draw(c,pose,{x:0,y:0,scale:1,coat,shadow:false});
        drawDetails(c,pose,t,open,solved,bones);
        return solved;
    }
    return {strike,reset,sample,typing,drawBoard,drawDetails,draw,get happyUntil(){return joy},
        // Only the synthetic contact on this 41-key tray. The model has no
        // knowledge of physical keys, labels or typed content.
        get impact(){return serial?{key:paws[(serial-1)%2].key,at:last}:null;}};
}
function padCenter(leg) {
    const a=leg.foot,b=leg.toe;
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2-4.4,z:(a.z+b.z)/2};
}
globalThis.CatKeyboard3D={create:setup,geometry,padCenter,keys};
})();
