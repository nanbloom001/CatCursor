'use strict';
// The local playground uses the same renderer, input and yarn as WebKit.
const stage = document.getElementById('world');
const canvas = document.querySelector('canvas');
const width = () => stage ? stage.offsetWidth : innerWidth;
const height = () => stage ? stage.offsetHeight : innerHeight;
function statusMessage(message) {
    if (stage) {
        if (message !== 'drawn' && message !== 'ready' && !message.startsWith('fps ')) {
            document.getElementById('reaction').textContent = message;
        }
    } else webkit.messageHandlers.status.postMessage(message);
}
window.onerror = message => statusMessage(String(message));
const ctx = canvas.getContext('2d');
const ratio = stage ? Math.min(4,devicePixelRatio*2) : devicePixelRatio;
canvas.width = canvas.height = 300 * ratio;
ctx.scale(ratio, ratio);
const keyFx=globalThis.CatKeyFX?.create();
const scene=CatBehavior.createScene(active=>{
    if (!stage) statusMessage(active?'typing:on':'typing:off');
},()=>{
    keyFx?.configure('off');
    statusMessage(stage?'键盘暂不可用':'typing:unavailable');
});
function keyFxState(){return keyFx?.state()??{mode:'off',active:0};}
function clearKeyFx(){keyFx?.clear();}
let personality = 'gentle';
// Stable handle for the preview, even when the controller is recreated.
const behavior={
    play(...args){scene.behavior?.play(...args);},
    get current(){return scene.behavior?.current||'idle';}
};
function setPersonality(key) {
    personality = key;
    scene.setPersonality(key);
}
function configureCompanion(settings) {
    scene.configure(settings,performance.now());
    if (settings.epoch===scene.typing?.epoch)
        keyFx?.configure(settings.enabled && !settings.quiet?settings.keyFx:'off',settings.epoch);
}
function typingPulse(count,epoch,confirmed=false,labels=[]) {
    const now=performance.now();
    if (scene.pulse(count,epoch,confirmed,now) && Array.isArray(labels)) {
        for (const label of labels.slice(0,Math.min(6,count)))keyFx?.emit(label,now);
    }
}
function typingContext(event) {
    if (event.epoch===scene.typing?.epoch && event.kind!=='focus')clearKeyFx();
    scene.context(event,performance.now());
}
function companionState() {return scene.status();}
function previewTrick(name) {
    if (stage) scene.preview(name,performance.now());
}
function cancelCompanion() {clearKeyFx();scene.cancel(performance.now());}
let last, frame, reported;
let frameCount = 0, started = 0, worst = 0;
// The macOS low-power toggle caps drawing even if the display schedules
// requestAnimationFrame at its native refresh rate.
let limited = false, nextDraw = 0;
function setLowPower(enabled) {
    limited = enabled;
    nextDraw = frameCount = started = worst = 0;
}
function tick(now) {
    if (limited) {
        if (now + 2 < nextDraw) {
            frame = requestAnimationFrame(tick);
            return;
        }
        const interval = 1000 / 60;
        if (!nextDraw || now - nextDraw > interval) nextDraw = now;
        nextDraw += interval;
    }
    if (!started) started = now;
    if (now > started + 500) {
        frameCount++;
        worst = Math.max(worst,now-last);
        if (now > started+3500) {
            statusMessage("fps "+(1000*frameCount/(now-started-500)).toFixed(1)+" worstMs "+worst.toFixed(1));
            started = frameCount = worst = 0;
        }
    }
    const dt = Math.min(.05, Math.max(.001, (now-last)/1000));
    last = now;
    const p = scene.update(dt,now);
    // Keep the original world coordinates for the rig, but repaint only the cat.
    const x = Math.round(p.x)-150, y = Math.round(p.y)-190;
    canvas.style.transform = 'translate3d('+x+'px,'+y+'px,0)';
    ctx.clearRect(0,0,300,300);
    ctx.save();
    ctx.translate(-x,-y);
    if (p.open>0) drawKeyboard(p,now);
    const solved=CatRig.draw(ctx,p.pose,{x:p.x,y:p.y,scale:p.scale,
        shadow:!p.open,view:[0,0,width(),height()]});
    if (p.open>0 && scene.typing) drawKeyboard(p,now,solved);
    if (scene.typing && keyFx?.active) {
        if (p.state==='stow')clearKeyFx();
        else keyFx.draw(ctx,now,p,solved,scene.typing.model,{
            width:width(),height:height(),editor:scene.typing.editor,minimum:stage?.92:1.13
        });
    }
    ctx.restore();
    drawYarn(p,dt,now);
    if (!reported) {
        reported = true;
        statusMessage('drawn');
    }
    frame = requestAnimationFrame(tick);
}
function drawKeyboard(p,now,solved) {
    ctx.save();
    try {
        ctx.translate(p.x,p.y);
        ctx.scale(p.scale,p.scale);
        const {model,bones}=scene.typing;
        if (solved) {
            model.drawDetails(ctx,p.pose,now,p.open,solved,stage && bones);
        } else {
            ctx.beginPath();
            ctx.ellipse(0,3,36,8,0,0,Math.PI*2);
            ctx.fillStyle='#33211424';
            ctx.fill();
            model.drawBoard(ctx,p.pose,now,p.open);
        }
    } catch {
        scene.disableTyping(now);
    } finally {
        ctx.restore();
    }
}
function input(x,y,coat,scale,action,dx,dy) {
    const now = performance.now();
    if (action)clearKeyFx();
    CatRig.coat = coat;
    if (!scene.cat) {
        last = now-16;
        frame = requestAnimationFrame(tick);
    }
    const view={width:width(),height:height(),scale};
    if (stage) view.ground=view.height*.55;
    scene.input(x,y,held && !action ? 'drag' : action,dx,dy,now,view);
    if (action==='drag' && !held) beginYarn(x,y,scale);
    if (action==='drop' && held) releaseYarn(now);
}
function stopCat(keepPose=false) {
    clearKeyFx();
    nextDraw = frameCount = started = worst = 0;
    cancelAnimationFrame(frame);
    held = false;
    scene.reset(keepPose);
    yarn = null;
    ballCanvas.hidden = true;
    ctx.clearRect(0,0,300,300);
}
// Separate layer lets the released ball travel independently of the cat.
const ballCanvas = canvas.cloneNode();
canvas.parentNode.append(ballCanvas);
const brush = ballCanvas.getContext('2d');
brush.scale(ratio,ratio);
const sin = Math.sin(CatRig.ELEVATION), cos = Math.cos(CatRig.ELEVATION);
let yarn, held = false, released, gripTime, grabbed;
function beginYarn(x,y,scale) {
    yarn = createYarn();
    yarn.bounds(0,width(),0,height(),scale,true);
    const b = yarn.b;
    b.x = x;
    b.z = (y+b.r*cos)/sin;
    for (const [i,t] of b.tail.entries()) {
        t.x = x+i*b.r*.2;
        t.z = b.z+Math.sin(i*.62)*b.r*.42;
    }
    held = true;
    gripTime = 0;
    grabbed = scene.cat.grab({height:b.r*1.45/scale,dy:b.r*cos});
}
function releaseYarn(now) {
    scene.cat.drop();
    held = false;
    released = now;
    const b = yarn.b;
    const speed = Math.hypot(b.vx,b.vz);
    const factor = speed < 60 ? 0 : Math.min(1,1100/speed);
    b.vx *= factor;
    b.vz *= factor;
}
function drawYarn(p,dt,now) {
    if (!yarn) return;
    const b = yarn.b;
    if (held) {
        if (!grabbed) grabbed = scene.cat.grab({height:b.r*1.45/p.scale,dy:b.r*cos});
        gripTime += dt;
        const g = p.grip?.g || 0, angle = p.pose.root.yaw;
        const x = p.hotspot.x, y = p.hotspot.y+b.r*cos;
        const tx = x+g*((p.grip?.x || 0)+Math.sin(angle)*b.r*.85-x);
        const ty = y+g*((p.grip?.y || 0)+Math.cos(angle)*b.r*.85*sin-y);
        const blend = Math.max(1-Math.exp(-dt/.035),Math.min(1,gripTime/.3));
        yarn.carry(b.x+(tx-b.x)*blend,b.z+(ty/sin-b.z)*blend,dt);
    } else if (now-released>=900) {
        ballCanvas.hidden = true;
        yarn = null;
        return;
    }
    yarn.step(dt,held);
    const x = Math.round(b.x)-150, y = Math.round(b.z*sin)-150;
    ballCanvas.hidden = false;
    ballCanvas.style.opacity = held ? 1 : Math.min(1,(900-now+released)/500);
    ballCanvas.style.transform = 'translate3d('+x+'px,'+y+'px,0)';
    brush.clearRect(0,0,300,300);
    brush.save();
    brush.translate(-x,-y);
    yarn.draw(brush);
    brush.restore();
}

statusMessage('ready');
