(() => {
'use strict';
const $=id=>document.getElementById(id), view=$('view'),c=document.querySelector('canvas').getContext('2d');
const model=CatKeyboard3D.create(), DEG=Math.PI/180;
const caps=CatKeyFX.create(), samples=['C','A','T','空格','N','I','空格','H','A','O','空格','回车'];
caps.configure('keys');
const clamp=v=>Math.min(1,Math.max(0,v)),smooth=v=>clamp(v)**2*(3-2*clamp(v));
const directions=[['正面',0],['右前',45],['右侧',90],['右后',135],['背面',180],['左后',-135],['左侧',-90],['左前',-45]];
let rot=-49*DEG, goal=rot,spinning=true,auto=true, show=true, open=1,coat='orange',drag=null,speed=34;
let pending=false, draggingSlider=false;
let last=performance.now(),next=last+120,manual=-Infinity,number=0,grace=last+940,lastHit=-Infinity;
function spin(flag){
    spinning=flag;
    $('spin').setAttribute('aria-pressed',flag);
    $('spin').querySelector('span').textContent=flag?'暂停转动':'继续转动';
    if(flag){goal=rot;grace=0}
}
function angle(v){spin(false);goal=v*DEG;$('yaw').value=Math.round(v)}
function tapping(flag){auto=flag;$('typing').setAttribute('aria-pressed',flag);next=performance.now();manual=-Infinity}
function take(flag){
    show=flag;
    $('take').textContent=flag?'收起键盘':'掏出键盘';
    $('take').setAttribute('aria-pressed',flag);
    if(!flag){model.reset(); caps.clear(); pending=false; manual=lastHit=-Infinity;}
}
function tap(){
    if(!show)take(true);
    manual=performance.now();
    pending=true;
}
for(const [text,d] of directions){
    const b=document.createElement('button');b.textContent=text;b.dataset.d=d;
    b.onclick=()=>{angle(d);view.focus({preventScroll:true})};$('presets').append(b);
}
for (const id of ['orange','black'])$(id).onclick=()=>{
    coat=id;for(const k of ['orange','black'])$(k).setAttribute('aria-pressed',coat===k);
    view.focus({preventScroll:true});
};
$('spin').onclick=()=>{spin(!spinning);if(!spinning)goal=rot;view.focus({preventScroll:true})};
$('typing').onclick=()=>{tapping(!auto);view.focus({preventScroll:true})};
$('take').onclick=()=>{take(!show);view.focus({preventScroll:true})};
$('yaw').oninput=e=>angle(+e.target.value);
$('pace').oninput=e=>{
    speed=+e.target.value;
    $('pace-readout').textContent=`${speed}° / 秒`;
};
$('yaw').onpointerdown=()=>{draggingSlider=true;};
window.addEventListener('pointerup',()=>{draggingSlider=false;});
window.addEventListener('pointercancel',()=>{draggingSlider=false;});
$('debug').onchange=e=>{$('skeleton').hidden=!e.target.checked;view.focus({preventScroll:true})};
for(const button of $('cap-mode').children) if(button.dataset.fx) button.onclick=()=>{
    caps.configure(button.dataset.fx);
    for(const b of $('cap-mode').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));
    view.focus({preventScroll:true});
};
view.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    drag={x:e.clientX,initial:rot,moved:false};view.setPointerCapture(e.pointerId);
};
view.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    let dx=e.clientX-drag.x;
    if(Math.abs(dx)>3||drag.moved){
        spin(false);drag.moved=true;goal=rot=drag.initial+dx*2*Math.PI/view.clientWidth;
    }
};
view.onpointerup=e=>{if(!e.isPrimary)return;if(drag && !drag.moved)tap();drag=null;};
view.onpointercancel=view.onlostpointercapture=()=>drag=null;
bindTypingInput({
    showCaps:()=>caps.state().mode!=='off',
    clearCaps:caps.clear,
    beat(editing,label) {
        if (drag || draggingSlider) return;
        showKeyBeat();
        caps.emit(label,performance.now());
        tap();
    }
});
function draw(t) {
    const dt=Math.min(.06,Math.max(0,(t-last)/1000));last=t;
    const sceneScale=view.clientWidth<=700?3.4:3.08;
    if(spinning&&t>grace){goal=rot+=dt*speed*DEG;}
    else rot+=CatPose.wrap(goal-rot)*(1-Math.exp(-dt*10));
    open=clamp(open+dt*(show?2.35:-2.8));
    const amount=smooth(open);
    const degrees=Math.round(CatPose.wrap(rot)/DEG);
    if(!draggingSlider && (spinning || drag || Math.abs(CatPose.wrap(goal-rot))<.5*DEG))
        $('yaw').value=degrees;
    const nearest=directions.find(([_,d])=>Math.abs(CatPose.wrap(rot-d*DEG))<=Math.PI/8);
    $('angle').textContent=nearest[0]+' · '+degrees+'°';
    for(const b of $('presets').children)b.setAttribute('aria-pressed',+b.dataset.d===nearest[1]);
    // Keep just one beat while the tray unfolds, then land on a full-sized key.
    if(pending && open===1 && show && t-lastHit>=76){
        model.strike(t);
        pending=false;
        lastHit=manual=t;
    } else if(auto && t-manual>2200 && t>next && open===1 && show){
        const rhythm=[190,210,310,200,160,169,151,148,145,128,148,260,205,920];
        caps.emit(samples[number%samples.length],t);
        model.strike(t);lastHit=t;next=t+rhythm[number++%rhythm.length];
    }
    $('state').textContent=!show?'休息一下':t-manual<2200?'跟着你敲':auto?'自动敲击':'等你打字';
    const pose=model.typing(t,rot,t-lastHit);
    const base=CatClips.clips.sit.pose(t/4000%1,0);base.root.yaw=rot;
    base.head.yaw*=.54;
    const p=CatPose.lerp(base,pose,amount),lift=Math.sin(open*Math.PI);
    p.legFL.x+=14*lift;p.legFL.y+=10*lift;p.legFL.z+=7*lift;p.head.yaw+=lift*.5;
    c.setTransform(2,0,0,2,0,0);
    const grad=c.createLinearGradient(0,0,0,500);
    grad.addColorStop(0,'#c7e6e2');grad.addColorStop(.56,'#dceee0');grad.addColorStop(1,'#f8efcf');c.fillStyle=grad;c.fillRect(0,0,960,500);
    const glow=c.createRadialGradient(480,312,12,480,312,370);
    glow.addColorStop(0,'#fff8d842');glow.addColorStop(1,'#fff8d900');c.fillStyle=glow;c.fillRect(0,0,960,500);
    c.translate(480,319);c.scale(sceneScale,sceneScale);
    function oval(x,y,w,h,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill()}
    const sy=Math.sin(CatRig.ELEVATION);
    oval(0,10,119,119*sy,'#536d6122');
    oval(0,6,116,116*sy,'#a5c6b9');oval(0,2.6,116,116*sy,'#d4e6cb');oval(0,0,116,116*sy,'#fffaf0');
    oval(0,0,105,105*sy,'#f4f0df');
    c.beginPath();c.ellipse(0,0,101,101*sy,0,0,Math.PI*2);c.strokeStyle='#d8dccd';c.lineWidth=.6;c.stroke();
    c.beginPath();c.ellipse(0,0,96,96*sy,0,0,Math.PI*2);c.strokeStyle='#fffdf5';c.lineWidth=.48;c.stroke();
    for(let i=0;i<72;i++){
        const a=i*Math.PI/36,h=i%9?1:3.5;
        c.beginPath();c.strokeStyle=i%9?'#cdddcd':'#80a994';c.lineWidth=i%9?.55:1;
        c.moveTo(Math.cos(a)*(109-h),Math.sin(a)*(109-h)*sy);c.lineTo(Math.cos(a)*111,Math.sin(a)*111*sy);c.stroke()
    }
    for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
        const x=103*Math.cos(a),y=103*Math.sin(a)*sy;
        oval(x,y,1.8,1.8*sy,'#e3ddca');oval(x-.25,y-.25,1,1*sy,'#9a9d87');
    }
    const pos=CatRig.project({x:Math.sin(rot)*108,y:0,z:Math.cos(rot)*108});
    c.beginPath();c.ellipse(pos.x,pos.y,5,5*sy,0,0,Math.PI*2);c.strokeStyle='#b86c3e77';c.lineWidth=.7;c.stroke();
    oval(pos.x,pos.y,2.5,2.5*sy,'#ce7641');
    oval(0,2,34,8,'#53401e21');
    const solved=model.draw(c,p,t,amount,coat,$('debug').checked);
    c.setTransform(2,0,0,2,0,0);
    caps.draw(c,t,{x:480,y:319,scale:sceneScale,pose:p,open:amount},solved,model,{width:960,height:500});
    requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
})();
