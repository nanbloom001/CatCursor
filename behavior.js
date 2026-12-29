// The host owns pointer tracking, physics and the click hotspot. Gestures
// may steer the visible cat but never move the real pointer.
(() => {
    'use strict';
    const clips = {};
    function group(name, rows) {
        for (const [id,label,duration] of rows) clips[id] = {label,group:name,duration};
    }
    group('情绪', [
        ['happy','开心竖尾',1.8], ['angry','气鼓鼓',1.9], ['scared','弓背受惊',1.5],
        ['curious','好奇探身',2], ['annoyed','烦躁甩尾',2], ['cuddle','撒娇打滚',2.5],
        ['sad','委屈低头',2.2], ['bounce','兴奋侧跳',1.6]
    ]);
    group('互动', [
        ['rub','眯眼蹭蹭',2.1], ['stalk','伏低蓄势',1.5], ['pounce','飞扑',1.1],
        ['miss','扑空发愣',1.6], ['combo','连环拍爪',1.2], ['chaseTail','追尾巴',4.2],
        ['sulk','追累了',2.5], ['peek','探头偷看',2.1]
    ]);
    group('日常', [
        ['tilt','歪头',1.5], ['blink','慢眨眼',1.5], ['ears','抖耳朵',1.25],
        ['tail','尾巴拍地',2.1], ['look','左顾右盼',2.7], ['sniff','嗅一嗅',1.8],
        ['lick','舔爪',2.2], ['wash','洗脸',3.4], ['scratch','挠耳朵',1.8],
        ['groom','舔肚皮',2.9], ['knead','踩奶',3.6], ['loaf','揣手手',4],
        ['yawn','打哈欠',1.8], ['stretchWake','醒来伸懒腰',3.1]
    ]);
    group('睡眠', [
        ['curl','蜷成一团',4.7], ['sideNap','侧身睡',4.8], ['belly','露肚皮',4.5],
        ['dream','梦中抽爪',3], ['turnOver','翻个身',2.5], ['cover','捂眼睛',3.6]
    ]);
    const personalities = {
        gentle:  {label:'黏人', sleep:20, stroke:'rub', dash:'pounce', idle:['knead','cuddle','happy','blink','lick'],
            delay:260, wait:4300, pace:1, look:.29, reply:'rub'},
        playful: {label:'活泼', sleep:24, stroke:'happy', dash:'bounce', idle:['bounce','stalk','sniff','curious','tail'],
            delay:145, wait:3200, pace:1.24, look:.21, reply:'happy'},
        shy:     {label:'胆小', sleep:16, stroke:'blink', dash:'scared', idle:['peek','ears','sad','tilt','look'],
            delay:350, wait:3600, pace:.88, look:-.37, reply:'peek'},
        aloof:   {label:'高冷', sleep:14, stroke:'tail', dash:'annoyed', idle:['loaf','tail','annoyed','groom','wash'],
            delay:470, wait:2400, pace:.78, look:.12, reply:'yawn'}
    };
    const habits = ['look','tilt','blink','ears','tail','sniff','lick','wash','scratch','groom','knead','loaf'];
    const naps = ['curl','sideNap','belly','dream','turnOver','cover'];
    const clamp = n => Math.max(0, Math.min(1,n));
    // The rig shares these controls across instances. Reserve spins for an
    // intentional back-and-forth. Short swipes should just steer the chase.
    function tuneChase(quiet=false) {
        const tune=CatController.TUNE;
        Object.assign(tune.hard,{strokes:quiet?Infinity:8,within:1.1,len:120,speed:1450,each:950,even:.6});
        Object.assign(tune.soft,{strokes:quiet?Infinity:7,min:1.25,lenMin:32,lenMax:105,
            durMin:.12,speedMin:85,speed:520,even:.55});
        tune.cooldown=7;
    }
    function pose(id, t) {
        const draw = CatFeel[id] || CatLife[id];
        return draw(clamp(t));
    }
    // Require a closed trip around a centre, not just three direction changes.
    function circle(path,start,x,y,diameter) {
        let turn=0, travelled=0, previous;
        for (let i=start;i<path.length;i++) {
            const p=path[i];
            if (Math.hypot(p.x-x,p.y-y)<diameter*.22) return false;
            const a=Math.atan2(p.y-y,p.x-x);
            if (previous!==undefined) {
                const d=CatPose.wrap(a-previous);
                turn+=d;
                travelled+=Math.abs(d);
            }
            previous=a;
        }
        return Math.abs(turn)>5.8 && Math.abs(turn)>.85*travelled;
    }
    // Check once after the pointer settles. A lead-in, or another half turn
    // before the final loop, need not start at the same point as that loop.
    function endsInCircle(path) {
        if (path.length<9) return false;
        const end=path.at(-1);
        let l=end.x,r=l,t=end.y,b=t;
        for (let i=path.length-2;i>=0;i--) {
            const p=path[i];
            l=Math.min(l,p.x); r=Math.max(r,p.x);
            t=Math.min(t,p.y); b=Math.max(b,p.y);
            const d=Math.min(r-l,b-t);
            if (end.time-p.time<480 || d<54 || Math.max(r-l,b-t)>1.9*d ||
                Math.hypot(p.x-end.x,p.y-end.y)>.24*d) continue;
            if (circle(path,i,(l+r)/2,(t+b)/2,d)) return true;
        }
        return false;
    }
    function gesture(path) {
        if (path.length<6 || path.at(-1).time-path[0].time<220) return;
        const xs=path.map(p=>p.x), ys=path.map(p=>p.y);
        const width=Math.max(...xs)-Math.min(...xs), height=Math.max(...ys)-Math.min(...ys);
        const first=path[0], last=path.at(-1);
        const span=Math.hypot(last.x-first.x,last.y-first.y);
        if (last.time-first.time>=400 && span>=24 && span<=90) {
            let length=0;
            for (let i=1; i<path.length; i++)
                length+=Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y);
            if (length<1.2*span) return 'slow';
        }
        if (width<18 || width>116 || height>Math.max(23,width*.5)) return;
        let extreme=xs[0], direction=0, turns=0, travel=0;
        for (const [i,x] of xs.entries()) {
            if (i) {
                const dx=Math.abs(x-xs[i-1]);
                // A fast sweep followed by a slow drift can have the same
                // average speed as petting. Reject the sweep itself.
                if (dx>Math.max(10,(path[i].time-path[i-1].time)*.88)) return;
                travel+=dx;
            }
            const delta=x-extreme;
            if (Math.abs(delta)>=14 && Math.sign(delta)!==direction) {
                if (direction) turns++;
                direction=Math.sign(delta);
            }
            if (direction*delta>0) extreme=x;
        }
        const ms=last.time-first.time;
        if (turns>=2 && ms>=380 && travel/ms<=.52) return 'stroke';
    }

    function applyGaze({head,eyes},yaw,pitch,look,down,weight) {
        head.yaw+=(yaw-head.yaw)*weight;
        head.pitch+=(pitch-.78*head.pitch)*weight;
        head.y-=4*weight*clamp(down);
        eyes.lookX+=(look-eyes.lookX)*weight;
        eyes.lookY+=(-Math.min(.8,down)-eyes.lookY)*weight;
    }
    // The Windows atlas already selects the body direction at run time.
    // Pose the neck for a typical stride without baking extra angle variants.
    function aimForChase(pose) {
        const down=Math.atan2(pose.head.y-5,Math.max(22,48-pose.head.z*.7));
        applyGaze(pose,-.105*Math.sin(pose.root.yaw)**5,Math.min(.43,down*.53),0,down,1);
    }

    // Project the actual pointer onto the rig's ground plane. The body leads
    // its path, but the eyes and neck should attend to the current hotspot.
    function createGaze() {
        let yaw=0,pitch=0,look=0,weight=0,previous;
        const sin=Math.sin(CatRig.ELEVATION);
        const limit=(v,max)=>Math.max(-max,Math.min(max,v));
        return (p,now,rest,free)=>{
            const dt=previous===undefined?1/60:Math.max(0,Math.min(.05,(now-previous)/1000));
            previous=now;
            if (!free || !p.hotspot || !p.scale || !['idle','walk','run','sit'].includes(p.state)) {
                weight=0;
                return;
            }
            const {root,head,eyes}=p.pose;
            const x=(p.hotspot.x-p.x)/p.scale-root.x;
            const z=(p.hotspot.y-p.y)/(p.scale*sin)-root.z;
            const side=x*Math.cos(root.yaw)-z*Math.sin(root.yaw);
            const forward=x*Math.sin(root.yaw)+z*Math.cos(root.yaw);
            const distance=Math.hypot(side,forward);
            // Work from the neck, with a short dead zone directly underneath
            // it. Keep a consistent turn if the dot crosses behind the back.
            let angle=Math.atan2(side-head.x*.7,forward-Math.min(12,head.z*.55));
            if (Math.abs(angle)>2.7 && Math.abs(yaw)>.3) angle=Math.sign(yaw)*Math.abs(angle);
            // In profile, leave the nearer eye just visible above the cheek.
            const profile=Math.sin(root.yaw+angle);
            const target=limit(angle-.105*profile**5,.92)*clamp(distance/14);
            const down=Math.atan2(head.y-5,Math.max(22,distance-head.z*.7));
            if (!weight) {yaw=head.yaw; pitch=head.pitch; look=eyes.lookX;}
            yaw+=limit((target-yaw)*(1-Math.exp(-dt/.042)),dt*9.5);
            pitch+=(Math.min(.43,down*.53)-pitch)*(1-Math.exp(-dt/.078));
            look+=(limit(angle*1.6,1)-look)*(1-Math.exp(-dt/.022));
            const attention=clamp((1500-rest)/530);
            weight+=(attention-weight)*(1-Math.exp(-dt/.065));
            if (weight<.001) {weight=0;return;}
            applyGaze(p.pose,yaw,pitch,look,down,weight);
        };
    }

    function create(personality='gentle', random=Math.random) {
        tuneChase();
        const gaze=createGaze();
        let profile, action, previous, lastFrame, lastID, lastInput, quietSince, fade;
        let cooldown=0, nextIdle=0, nextNap=0, yawning=false, waking=false;
        let dragging=false, clicks=[], path=[], sprint=0, fastSince, pending, strokes=0, lastStroke=-Infinity;
        let slow=false, lastFast=-Infinity, bounds, reduced=false, sprintOrigin, checkLoop=false;
        let runUp=false, heldBack=false, newTrail=false;
        function setQuiet(enabled) {
            if (!!enabled===reduced) return;
            reduced=!!enabled;
            tuneChase(reduced);
            if (reduced) {
                if (action && action.kind!=='demo') endAction();
                clearPath();
                clicks=[];
            }
        }
        function clearPath() {
            path=[]; pending=null; sprint=0; fastSince=undefined; slow=checkLoop=runUp=false;
        }
        function breakTrail() {
            clearPath();
            newTrail=true;
        }
        const setPersonality = key => {
            profile=Object.hasOwn(personalities,key)?personalities[key]:personalities.gentle;
            // One desktop companion per JS context. Keep the rig seated long
            // enough for the idle sequence instead of falling asleep at 2 s.
            CatController.TUNE.sleepAfter=profile.sleep;
            strokes=0;
        };
        setPersonality(personality);
        function endAction(now) {
            if (action && lastFrame) {
                const roll=Math.abs(CatPose.wrap(lastFrame.pose.root.roll));
                fade={from:lastFrame,start:now,duration:165+155*roll/Math.PI};
            }
            action=null;
        }
        function play(id, now, kind='demo', then=null) {
            if (!Object.hasOwn(clips,id) || dragging) return;
            fade=null;
            action={id,start:now,kind,then,from:lastFrame,anchor:lastInput};
            if (id==='chaseTail') {
                clearPath();
                cooldown=now+clips[id].duration*1000+1000;
            }
            lastID=id;
            nextIdle=now+clips[id].duration*1000+650+random()*950;
        }
        function pick(options) {
            const choices=options.filter(id=>id!==lastID);
            return choices[Math.floor(random()*choices.length)];
        }
        function interact(id,now,route) {
            play(id,now,'gesture');
            if (route)action.route=route;
            clearPath();
            cooldown=Math.max(cooldown,now+(route?.duration??clips[id].duration*1000)+500);
        }
        function input(x,y,command,now,width,height,tracking=true) {
            bounds={width,height};
            runUp=false;
            const old=newTrail?undefined:lastInput;
            newTrail=false;
            lastInput={x,y,time:now};
            quietSince=now; nextIdle=now+1450; yawning=false;
            if (action) {
                // A completed circle earns the whole spin, wobble and recovery.
                // Keep the latest real pointer, but never replay its path later.
                if (action.id==='chaseTail' && !command) return;
                if (command || !action.anchor || action.kind!=='gesture' ||
                    Math.hypot(x-action.anchor.x,y-action.anchor.y)>14) endAction(now);
                else if (action.route) {
                    const route=action.route;
                    route.correction={from:route.aim||route.dot,to:lastInput,start:(now-action.start)/route.duration};
                }
            }
            dragging=command==='drag';
            if (reduced) return;
            if (command) {
                clearPath();
                action=null; waking=false;
                if (command==='left'||command==='right'||command==='both') {
                    clicks=clicks.filter(t=>now-t<700);
                    clicks.push(now);
                    if (clicks.length>=3) {
                        interact('combo',now); clicks=[];
                    }
                } else clicks=[];
                return;
            }
            if (!tracking) { clearPath(); return; }
            if (!old || now<cooldown || previous==='spinFall') return;
            const dt=now-old.time, dist=Math.hypot(x-old.x,y-old.y);
            if (dt>180) clearPath();
            if (!path.length || Math.hypot(x-path.at(-1).x,y-path.at(-1).y)>=4) {
                path.push(lastInput);
                checkLoop=true;
                while (path.length>120 || path[0].time<now-1400) path.shift();
                const match=gesture(path);
                slow=match==='slow';
                if (match==='stroke') {
                    pending=match;
                    return;
                }
            } else if (pending==='stroke') return;
            // Wait for a stop before reacting to a sprint or a visit to an edge.
            // A real mouse often reports a few slow pixels before coming to rest.
            if (now-lastFast>160) { sprint=0; fastSince=undefined; }
            // After a rest the time since the previous sample mostly measures
            // the rest itself. Count the first displacement, not that idle time.
            if (dist>0 && dt>=0 && (dt>180 || dist>dt*.78)) {
                if (!sprint) sprintOrigin=old;
                fastSince??=dt>180?now:old.time;
                sprint+=dist; lastFast=now;
            }
            const edge=Math.min(x,y,width-x,height-y)<12;
            const straight=sprint>0 && sprint>=1.05*(lastFast-fastSince) &&
                Math.hypot(x-sprintOrigin.x,y-sprintOrigin.y)>sprint*.67;
            if (edge) pending='peek';
            else if (sprint>850 && lastFast-fastSince>550) pending='sulk';
            else {
                runUp=straight && sprint>144 && profile.dash==='pounce';
                pending=straight && sprint>=210 ?profile.dash:slow?'tilt':null;
            }
        }
        function update(p,now,returning=false,visible=lastFrame) {
            quietSince??=now;
            const quiet=now-quietSince, sleeping=p.state==='sleep';
            const wasHeld=heldBack;
            heldBack=false;
            if (sleeping && previous!=='sleep') nextNap=now+1200;
            if (previous==='sleep' && p.state==='wake' && !dragging) waking=true;
            if (!reduced && waking && quiet>=180) {
                if (!action && !pending && ['wake','idle','sit'].includes(p.state))
                    play('stretchWake',now,'idle');
                waking=false;
            }
            if (p.state==='spinFall') {
                if (previous!=='spinFall') clearPath();
                action=null;
            }
            if (dragging || p.grip?.g>0 || p.state==='roll') action=null;
            if (action && now-action.start>=(action.route?.duration??clips[action.id].duration*1000)) {
                const follow=action.then;
                action=null;
                if (follow && quiet>200) play(follow,now,'gesture');
            }
            const free=!reduced && !dragging && !action && !p.grip?.g;
            if (free && runUp && visible?.scale && !returning &&
                    ['run','walk','idle','sit','wake'].includes(p.state)) {
                // A short pause is enough to read a landing target. Long,
                // curved or incomplete trips are left to the ordinary chase.
                const ready=pending==='pounce' && quiet>=50;
                if (ready && checkLoop && endsInCircle(path)) {
                    pending='circle';
                    runUp=checkLoop=false;
                } else {
                    const route=CatMotion.landing(visible,lastInput,bounds);
                    if (ready && (!route || route.travel<20 || quiet>450 || quietSince-lastFast>145)) {
                        pending=null;
                        runUp=false;
                    } else if (ready && route.travel<=170) {
                        interact('pounce',now,route);
                    } else if (route && (pending==='pounce' || quiet<25)) {
                        // Leave space for the last bound while the pointer is
                        // braking. Never put the body behind its visible frame.
                        const step=CatMotion.gap(visible,p);
                        const reserve=44*CatClips.tools.ss(144,210,sprint);
                        const limit=Math.max(0,route.travel-reserve)*visible.scale;
                        if (step>limit) {
                            p.x=visible.x+(p.x-visible.x)*limit/step;
                            p.y=visible.y+(p.y-visible.y)*limit/step;
                            heldBack=true;
                        }
                    }
                }
            }
            // A click or grab can arrive between braking and takeoff. Give it
            // the pose immediately, easing only the remaining ground distance.
            if (wasHeld && !heldBack && !fade && !action && !returning && visible)
                fade={from:visible,start:now-8,duration:115,positionOnly:true};
            if (free && !action && !returning) {
                if (checkLoop && quiet>=220) {
                    if (endsInCircle(path)) pending='circle';
                    checkLoop=false;
                }
                if (pending && !(pending==='pounce' && p.scale) &&
                    quiet>=(pending==='tilt'?330:220) && now>=cooldown &&
                    ['run','walk','idle','sit','wake'].includes(p.state)) {
                    if (pending==='stroke') {
                        strokes=now-lastStroke<6500 ? strokes+1 : 1;
                        lastStroke=now;
                        const extra=profile===personalities.aloof?'angry':profile===personalities.shy?'sad':'cuddle';
                        interact(strokes>=2?extra:profile.stroke,now);
                    } else interact(pending==='circle'?'chaseTail':pending,now);
                } else if (sleeping && now>=nextNap) {
                    play(pick(naps),now,'sleep');
                    nextNap=now+clips[action.id].duration*1000+6000+random()*6000;
                } else if (p.state==='sit' && quiet>1200 && now>=nextIdle) {
                    const remaining=profile.sleep*1000-quiet;
                    if (!yawning && remaining<3100 && remaining>1000) {
                        yawning=true;
                        play('yawn',now,'idle');
                    } else if (remaining>3100) {
                        const id=pick(random()<.58 ? profile.idle : habits);
                        if (clips[id].duration*1000>remaining-1800) nextIdle=now+remaining-2800;
                        else play(id,now,'idle',id==='stalk'?'pounce':null);
                    }
                }
            }
            if (action?.route) {
                CatMotion.fly(p,action.route,(now-action.start)/action.route.duration);
            } else if (action) {
                const {id,start,from,then}=action;
                const seconds=(now-start)/1000, duration=clips[id].duration;
                const spin=id==='chaseTail';
                const target=pose(id,seconds/duration);
                const enter=clamp(seconds/.16), leave=then || spin?1:clamp((duration-seconds)/.18);
                const mix=Math.min(enter,leave);
                const weight=mix*mix*(3-2*mix);
                let yaw=p.pose.root.yaw;
                if (spin) {
                    const base=action.base??={x:p.x,y:p.y,yaw:from?.pose.root.yaw??yaw};
                    p.x=base.x; p.y=base.y;
                    if (target.fx.stars>.1) action.recovering=true;
                    // End in three-quarter view so the eyes remain visible.
                    yaw=base.yaw+CatPose.wrap(-Math.PI/4-base.yaw)*CatClips.tools.ss(0,1.7,seconds);
                }
                // At an edge the normal rig can face out of the display.
                // Bring only the drawing inwards; never move the click target.
                if (bounds && p.scale) {
                    const {width,height}=bounds, s=p.scale;
                    const peek=id==='peek' && action.kind==='gesture';
                    const left=peek && lastInput.x<12, right=peek && width-lastInput.x<12;
                    if (peek) yaw=left ? Math.PI/4 : -Math.PI/4;
                    if (left) {
                        target.head.x*=-1;
                        target.head.yaw*=-1;
                        target.head.roll*=-1;
                        target.chest.x*=-1;
                        target.eyes.lookX*=-1;
                    }
                    const x=left ? 12*s : right ? width-12*s :
                        Math.max(50*s,Math.min(width-50*s,p.x));
                    const y=Math.max((peek?85:105)*s,Math.min(height-16*s,p.y));
                    p.x+=(x-p.x)*weight;
                    p.y+=(y-p.y)*weight;
                }
                target.root.yaw+=yaw;
                if (target.root.x || target.root.z) {
                    const {x,z}=target.root, angle=yaw+Math.PI/4;
                    target.root.x=x*Math.cos(angle)+z*Math.sin(angle);
                    target.root.z=z*Math.cos(angle)-x*Math.sin(angle);
                }
                p.pose=mix===1?target:CatPose.lerp(enter<1 && from?from.pose:p.pose,target,weight);
            }
            gaze(p,now,quiet,!action && !dragging && !p.grip?.g);
            if (fade) {
                fade.start??=now;
                const u=clamp((now-fade.start)/fade.duration), t=u*u*(3-2*u);
                const a=fade.from;
                if (u===1 || p.state==='spinFall') fade=null;
                else {
                    if (!fade.positionOnly) p.pose=CatPose.lerp(a.pose,p.pose,t);
                    p.x=a.x+(p.x-a.x)*t;
                    p.y=a.y+(p.y-a.y)*t;
                }
            }
            previous=p.state;
            lastFrame={...p};
            return p;
        }
        return {input,update,play,setPersonality,setQuiet,breakTrail,
            get leaping(){return !!action?.route;},
            get locked(){return action?.id==='chaseTail';},
            get spinStage(){
                if (action?.id!=='chaseTail') return;
                if (lastFrame?.pose.fx.stars>.1) return 'spinFall';
                return action.recovering?'recover':'chaseTail';
            },
            get current(){return action?.id||previous;}};
    }
    // Both the playground and the WebKit host own one scene. While seated at
    // the keyboard, do not advance the underlying sleep or gesture clocks.
    function createScene(notify=()=>{}, unavailable=()=>{}) {
        let typing=null;
        try {typing=globalThis.CatTyping?.create();} catch { /* keep mouse support */ }
        let key='gentle',controller,moods,point,view,last,blend,parked,owned=false;
        let dragging=false, priorityUntil=-Infinity;
        function setPersonality(name) {
            key=Object.hasOwn(personalities,name)?name:'gentle';
            moods?.setPersonality(key);
        }
        function restart(now) {
            controller=CatController.create({...point,scale:view.scale});
            controller.setBounds(view.width,view.height);
            moods=create(key);
            moods.setQuiet(typing?.quiet);
            moods.input(point.x,point.y,'',now,view.width,view.height);
        }
        function resume() {
            parked=null;
            blend=last && CatMotion.start(last);
            if (blend) blend.returning=true;
        }
        function checkSeat(now) {
            if (parked && !typing?.active && !typing?.keepSeat(parked,view,now)) resume();
        }
        function leave(now,park=false) {
            if (!owned) return;
            owned=false;
            notify(false);
            restart(now);
            resume();
            // When the field still has focus, waiting at the same spot avoids
            // a round trip through the text between two short bursts.
            if (park && last) {
                parked={x:last.x,y:last.y,scale:last.scale,yaw:last.pose.root.yaw,point,dock:park};
                controller.trigger('sit');
            }
        }
        function blocked(now) {
            return !controller || dragging || now<priorityUntil || moods.locked ||
                ['spinFall','roll'].includes(controller.state);
        }
        function input(x,y,command,dx,dy,now,viewport) {
            const resized=!view || view.width!==viewport.width || view.height!==viewport.height ||
                view.scale!==viewport.scale || view.ground!==viewport.ground;
            if (controller && resized)
                controller.setBounds(viewport.width,viewport.height);
            if (resized) view={...viewport};
            const moved=!point || point.x!==x || point.y!==y;
            point={x,y};
            typing?.move(x,y,command,now);
            if (!controller) restart(now);
            if (typing?.active) return;
            leave(now);
            if (parked && (command || CatMotion.gap(point,parked.point)>5)) resume();
            if (resized) checkSeat(now);
            if (command && controller.state==='spinFall') {
                restart(now);
                resume();
            }
            if (moods.locked && command) resume();
            controller.setScale(view.scale);
            if (command) {
                dragging=command==='drag';
                priorityUntil=now+(command==='drop'?40:160);
            }
            if (moved || command) {
                const airborne=moods.leaping;
                const near=!blend?.returning || CatMotion.gap(last,point)<80*view.scale;
                moods.input(x,y,command,now,view.width,view.height,near && !resized);
                // If the target escapes, leave from the visible body, even if
                // the underlying controller has already caught the new dot.
                if (airborne && !moods.leaping && !command && !dragging)resume();
            }
            if (moods.locked || parked) return;
            // The pointer controller may be hundreds of points ahead of the
            // visible body. It must not initiate a spin at that hidden anchor.
            if (blend?.returning) controller.pointerLeave();
            if (moved || command) controller.pointerMove(x,y,now);
            if (command==='scroll') controller.scroll(dx,dy,now);
            else if (command && command!=='drag' && command!=='drop') controller.press(command,x,y,now);
        }
        function configure(settings,now) {
            if (!typing) {
                if (settings.enabled) unavailable();
                return;
            }
            typing.configure(settings);
            if (!typing.active) leave(now);
            checkSeat(now);
            moods?.setQuiet(typing.quiet);
        }
        function context(event,now) {
            if (!typing) return;
            typing.environment(event,now,!blocked(now));
            if (!typing.active) leave(now);
            checkSeat(now);
        }
        function pulse(count,epoch,confirmed,now) {
            if (blocked(now) || !typing || !typing.pulse(count,epoch,confirmed,now)) return false;
            if (!owned && last?.state==='sleep') {
                restart(now);
                blend=CatMotion.start(last);
            }
            return true;
        }
        function disableTyping(now) {
            typing=null;
            leave(now);
            unavailable();
        }
        function update(dt,now) {
            if (typing && !blocked(now)) typing.prepare(now);
            if (typing?.active) {
                last??=moods.update(controller.update(dt,now),now);
                let p;
                try {p=typing.update(now,dt,last,view,personalities[key]);}
                catch {disableTyping(now);}
                if (p?.pose) {
                    if (!owned) notify(true);
                    owned=true;
                    blend=parked=null;
                    return last=p;
                }
                leave(now,p?.park);
            }
            const locked=moods.locked, falling=controller.state==='spinFall';
            const p=controller.update(dt,now);
            if (parked) {
                p.x=parked.x; p.y=parked.y; p.scale=parked.scale;
                p.pose.root.yaw=parked.yaw;
            }
            p.hotspot=point;
            moods.update(p,now,!!blend,last);
            if (locked && !moods.locked) {
                // Resume from the recovered pose. Only the latest destination
                // is relevant; traversing buffered mouse paths would retrigger.
                controller.pointerLeave();
                controller.pointerMove(point.x,point.y,now);
                resume();
                return last={...last,hotspot:point};
            }
            if (falling && p.state!=='spinFall') resume();
            if (moods.locked || p.state==='spinFall') blend=null;
            if (blend) {
                const target={x:p.x,y:p.y,scale:p.scale,yaw:p.pose.root.yaw};
                const done=CatMotion.advance(blend,target,dt,1.18,true);
                if (done) blend=null;
                else {
                    p.x=blend.x+(p.x-blend.x)*blend.handoff;
                    p.y=blend.y+(p.y-blend.y)*blend.handoff;
                    p.scale=blend.scale;
                    p.pose=CatMotion.blend(blend,p.pose);
                }
            }
            return last=typing?typing.decorate(p,now,blocked(now)):p;
        }
        function cancel(now) {
            typing?.reset();
            leave(now);
            checkSeat(now);
        }
        function reset(keepPose=false) {
            if (owned) notify(false);
            owned=dragging=false;
            priorityUntil=-Infinity;
            controller=moods=point=parked=null;
            if (!keepPose) last=null;
            blend=last && CatMotion.start(last);
            typing?.reset();
        }
        return {setPersonality,configure,input,context,pulse,update,cancel,reset,disableTyping,
            endPress(){if(!dragging)priorityUntil=-Infinity;},
            preview(name,now){if (controller && !dragging) typing?.preview(name,now);},
            status:()=>typing?.status(last)??{state:'follow',active:false,open:0,
                x:last?.x??0,y:last?.y??0,yaw:last?.pose.root.yaw??0},
            get typing(){return typing;},
            get settling(){return !!blend && !parked;},
            get returning(){return !!blend && !parked && blend.travel>3;},
            get cat(){return controller;},get behavior(){return moods;}};
    }
    globalThis.CatBehavior={clips,personalities,pose,create,createScene,aimForChase};
})();
