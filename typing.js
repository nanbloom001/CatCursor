// Desk geometry, input intent and the keyboard timeline. Time is monotonic
// milliseconds. No DOM, native event objects, key identities or text here.
(() => {
    'use strict';
    const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
    const ease=t=>clamp(t)**2*(3-2*clamp(t));
    const mix=(a,b,t)=>a+(b-a)*t;
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const validRect=r=>r && [r.x,r.y,r.w,r.h].every(Number.isFinite) && r.w>0 && r.h>0;
    const gap=850, watchTime=460, shakeTime=560, restStart=7000, restEnd=12000;

    // Choose a floor anchor beside the editor. The reserved silhouette
    // includes the rotating tray, the cat's ears and the candidate pane.
    // An existing seat is preferred while the editor remains alongside it.
    function place({width:w,height:h,scale,ground},origin,rect,corner='auto',previous,work) {
        if (!(w>0 && h>0 && scale>0)) return null;
        const known=validRect(rect);
        const bounds=validRect(work)?work:{x:0,y:0,w,h};
        const at=previous||origin;
        for (const factor of [1,.85,.7,.55]) {
            const s=scale*factor, pad=Math.min(14,Math.min(w,h)*.025);
            const half=78*s, up=100*s, down=34*s;
            const l=Math.max(0,bounds.x)+half+pad,r=Math.min(w,bounds.x+bounds.w)-half-pad;
            const t=Math.max(0,bounds.y)+up+pad,b=Math.min(h,bounds.y+bounds.h)-down-pad;
            if (r<l || b<t) continue;
            if (!known) {
                if (corner==='auto') return {x:clamp(at.x,l,r),y:clamp(at.y,t,b),scale:s,
                    side:corner,yaw:at.yaw??at.pose?.root.yaw??-Math.PI/4,safe:false};
                const x=corner.endsWith('l')?l:r, y=corner.startsWith('t')?t:b;
                return {x,y,scale:s,side:corner,yaw:CatMotion.heading({x,y},{x:w/2,y:h/2}),safe:false};
            }
            const x0=rect.x, y0=rect.y, x1=x0+rect.w, y1=y0+rect.h;
            const center={x:(x0+x1)/2,y:(y0+y1)/2};
            const choices=[];
            // An adjacent cat can stay where it is. Keep a little slack for
            // editor resize jitter without knowingly overlapping the field.
            function retain(pos,edge,sign) {
                const delta=(pos-edge)*sign;
                return delta>=0 && delta<=54*s ? pos : edge;
            }
            function add(side,x,y,penalty=0) {
                if (x<l || x>r || y<t || y>b) return;
                const yaw=CatMotion.heading({x,y},center);
                const target={x,y,scale:s,side,yaw,safe:true};
                const travel=dist(at,target);
                const kept=previous?.side===side && previous.scale===s;
                const cost=travel+penalty*s-(kept?75*s:0);
                const steady=kept && travel<Math.min(4,pad*.5) &&
                    Math.abs(CatPose.wrap(previous.yaw-yaw))<.025;
                choices.push({target:steady?previous:target,cost});
            }
            const row=clamp(ground??clamp(at.y,y0-18*s,y1+10*s),t,b);
            const col=clamp(clamp(at.x,x0,x1),l,r);
            add('left',retain(at.x,x0-half-pad,-1),row);
            add('right',retain(at.x,x1+half+pad,1),row);
            add('above',col,retain(at.y,y0-down-pad,-1),65);
            add('below',col,retain(at.y,y1+Math.min(112,h*.16)+up+pad,1),125);
            if (choices.length) return choices.sort((a,b)=>a.cost-b.cost)[0].target;
        }
        // Never cover a full-screen editor even at the smallest usable size.
        return null;
    }

    function create() {
        const model=CatKeyboard3D.create();
        let config={enabled:false,epoch:0,corner:'auto',quiet:false,leisure:false};
        let context, entered, first, twitch, pointer, path, seat, phase;
        let lastWatch, lastShake, lastRest, pendingFocus;
        function reset() {
            context={kind:'none'};
            entered=first=twitch=lastWatch=lastShake=lastRest=-Infinity;
            phase='follow';
            pendingFocus=false;
            path=[];
            release();
        }
        function release() {
            seat=null;
            first=-Infinity;
            model.reset();
            phase='follow';
            path=[];
        }
        reset();

        function configure(c) {
            if (!Number.isSafeInteger(c?.epoch) || c.epoch<config.epoch) return;
            if (!c.enabled || c.epoch!==config.epoch) reset();
            config={
                enabled:c.enabled===true, epoch:c.epoch,
                corner:['bl','br','tl','tr'].includes(c.corner)?c.corner:'auto',
                quiet:!!c.quiet, leisure:!!c.leisure, bones:!!c.bones,
                yaw:Number.isFinite(c.yaw)?CatPose.wrap(c.yaw):null, work:c.work
            };
            if (seat && config.quiet) seat.watch=seat.shake=seat.accent=-Infinity;
        }
        function begin(now) {
            if (seat) return;
            seat={
                start:now,motion:null,dock:null,beat:-Infinity,writing:false,
                progress:0,velocity:0,updated:now,queued:0,lastStrike:-Infinity,
                shake:-Infinity,watch:-Infinity,accent:-Infinity,story:null,
                count:0,runStart:now,blocked:false,resting:false
            };
            path=pointer?[{...pointer,time:now}]:[];
        }
        function environment(c,now,canStart=true) {
            if (!config.enabled || c?.epoch!==config.epoch ||
                !['none','hover','focus'].includes(c.kind)) return;
            const change=context.kind!==c.kind;
            if (change) entered=now;
            if (seat && c.kind==='focus' && validRect(c.rect) &&
                (!context.rect || dist(c.rect,context.rect)>64 ||
                Math.abs(c.rect.w-context.rect.w)>64 || Math.abs(c.rect.h-context.rect.h)>64))
                seat.replan=true;
            if (context.composing && !c.composing && seat?.writing) seat.beat=now;
            if (context.kind==='focus' && c.kind!=='focus') stow();
            context={kind:c.kind,rect:validRect(c.rect)?{...c.rect}:null,
                composing:c.kind==='focus' && !!c.composing};
            if (change) {
                const anticipate=c.kind==='focus' && c.anticipate!==false;
                pendingFocus=anticipate && !canStart;
                if (anticipate && canStart) begin(now);
            }
        }
        function prepare(now) {
            // An AX response can arrive during a click. The click gets its
            // own frames first, then the still-current focus may take a seat.
            if (pendingFocus && now-entered<500) begin(now);
            pendingFocus=false;
        }
        // The board can be put away while the field is still focused. A
        // relocated editor or changed display must also move this idle seat.
        function keepSeat(at,viewport,now) {
            if (!config.enabled || context.kind!=='focus') return false;
            const next=place(viewport,at,context.rect,config.corner,at.dock,config.work);
            if (!next) return false;
            if (dist(at,next)>.05 || Math.abs(next.scale-at.scale)>.001 ||
                Math.abs(CatPose.wrap((config.yaw??next.yaw)-at.yaw))>.025) begin(now);
            return true;
        }
        function stow() {
            first=-Infinity;
            if (!seat) return;
            seat.blocked=true;
            seat.queued=0;
            seat.resting=false;
            seat.watch=seat.shake=-Infinity;
            seat.story=null;
            if (!seat.progress) release();
        }
        function move(x,y,command,now) {
            const old=pointer;
            pointer={x,y};
            if (command) {
                release();
                pendingFocus=false;
                twitch=-Infinity;
                context.composing=false;
                return;
            }
            if (!seat || !old || (old.x===x && old.y===y)) return;
            // Include the last location before a discrete jump, even if the
            // mouse had been stationary longer than the observation window.
            while (path.length>1 && path[1].time<now-130) path.shift();
            if (!path.length) path.push(old);
            const travel=dist(path[0],pointer);
            seat.peek=now;
            path.push({x,y,time:now});
            if ((travel>=38 && now-seat.beat>160) || (seat.resting && travel>=5)) {
                seat.departing=true;
                stow();
            } else if (!config.quiet && seat.writing && !seat.blocked && travel>=5 &&
                       now-lastWatch>1500 && now-seat.beat<gap) {
                lastWatch=seat.watch=now;
            }
        }
        function pulse(count,epoch,confirmed,now) {
            if (!config.enabled || config.epoch!==epoch || !Number.isInteger(count) || count<1) return false;
            count=Math.min(count,6);
            if (!confirmed && context.kind!=='focus' && !seat?.writing && count===1 && now-first>700) {
                first=twitch=now;
                return true;
            }
            first=-Infinity;
            begin(now);
            if (!seat.writing) seat.confirmedAt=now;
            if (seat.blocked && seat.progress>0 && !config.quiet) seat.accent=now;
            if (now-seat.beat>=gap || seat.blocked) {
                seat.runStart=now;
                seat.count=0;
            }
            seat.count+=count;
            // Keep a short first syllable through the reveal. Only discrete
            // editor beats can queue, never a batch of desktop activity.
            if (confirmed && now-seat.beat>=76) seat.queued=Math.min(3,seat.queued+1);
            else seat.queued=Math.max(1,seat.queued);
            seat.shake=-Infinity;
            seat.story=null;
            seat.forceRest=false;
            seat.wait=null;
            seat.departing=seat.blocked=seat.resting=false;
            seat.writing=true;
            seat.beat=now;
            return true;
        }

        // Synthetic previews run the same geometry and interrupt paths.
        function preview(name,now) {
            if (!config.enabled || !['watch','return','pillow','shake'].includes(name)) return;
            release();
            pulse(2,config.epoch,true,now);
            seat.story={name,at:null};
        }
        function playStory(s,now) {
            const story=s.story;
            if (story.at===null) {
                if (s.progress<1) return;
                story.at=now;
            }
            const age=now-story.at;
            if (story.name==='return') {
                if (age>430 && !s.blocked) s.blocked=true;
                if (s.blocked && s.progress<=.45) {
                    s.blocked=false;
                    s.accent=s.beat=now;
                    s.queued=1;
                    s.story=null;
                }
            } else if (story.name==='watch') {
                if (age>230 && !Number.isFinite(s.watch)) s.watch=now;
                if (age<1100 && now-s.lastStrike>170) s.queued=1;
                if (age>=1100) s.story=null;
            } else if (story.name==='shake') {
                if (age>260) {s.shake=now;s.story=null;}
            } else if (age>300) {
                s.beat=now-restStart;
                s.resting=true;
                s.forceRest=true;
                s.story=null;
            }
        }
        function update(now,dt,from,viewport,profile) {
            if (!seat || !from) return null;
            const s=seat;
            const rect=context.kind==='focus'?context.rect:null;
            const target=s.blocked && s.dock?s.dock:
                place(viewport,from,rect,config.corner,s.replan?null:s.dock,config.work);
            s.replan=false;
            if (!target) {release();return null;}
            const elapsed=Math.max(0,(now-s.updated)/1000);
            if (elapsed>gap/1000 && now-s.beat>=gap) s.queued=0;
            s.updated=now;
            if (!s.dock) {
                s.startProfile=profile;
                s.motion=CatMotion.start(from);
                s.x=from.x; s.y=from.y; s.scale=from.scale;
            }
            s.dock=target;
            const prep=s.startProfile;
            const aim=config.yaw??target.yaw;
            const moving=dist(s,target)>.05 || Math.abs(s.scale-target.scale)>.001;
            // Fold in place before moving to a new side. A manual dial change
            // only turns the seated rig, including the keys and paws together.
            if (moving && !s.progress && !s.motion) {
                s.motion=CatMotion.start(from);
                s.arrived=null;
                s.watch=s.shake=-Infinity;
            }
            if (s.motion) {
                const m=s.motion;
                const settled=CatMotion.advance(m,{...target,yaw:aim},elapsed,prep.pace);
                s.x=m.x; s.y=m.y; s.scale=m.scale; s.yaw=m.yaw;
                if (settled) {
                    s.motion=null;
                    s.arrived=now-1000*(m.extra||0);
                }
            } else if (!moving) s.yaw=CatMotion.turn(s.yaw,aim,Math.min(elapsed,.064));
            if (s.story) playStory(s,now);
            if (s.writing) s.wait??=profile.wait;
            const age=now-(s.forceRest?s.beat:Math.max(s.beat,s.lastStrike));
            const working=s.writing && !s.blocked;
            // Travel across a wide display can take longer than the entire
            // pause threshold. Never time out a beat still waiting to land.
            if (working && !s.queued && !s.story && !context.composing && !s.motion && !moving) {
                const run=s.beat-s.runStart;
                if (!config.quiet && run>=1800 && s.count>=12 && age>=gap && age<gap+shakeTime &&
                    now-lastShake>12000) lastShake=s.shake=now;
                const canRest=config.leisure && !config.quiet && target.safe &&
                    run>=4000 && now-lastRest>60000;
                if (canRest && age>=restStart && age<restEnd && !s.resting) {
                    s.resting=true;
                    lastRest=now;
                }
                if (s.resting && !s.forceRest && (!config.leisure || config.quiet || !target.safe))
                    s.resting=false;
                if ((age>=s.wait && !canRest && !s.resting) || age>=restEnd) s.blocked=true;
            }
            if (!s.writing && s.arrived!=null && now-s.arrived>=2200) s.blocked=true;

            // The reversible hinge never advances while walking or sitting
            // down. Count only elapsed time after arrival, even on a slow frame.
            const want=s.writing && !s.blocked && !s.motion && !moving;
            if (want || s.progress && (s.blocked || moving)) {
                const rate=(want?3.25:-4.1)*prep.pace;
                const seconds=want?Math.min(elapsed,(now-Math.max(s.confirmedAt,s.arrived))/1000):elapsed;
                for (let left=Math.min(.55,seconds);left>0;left-=.008) {
                    const step=Math.min(left,.008);
                    s.velocity+=clamp(rate-s.velocity,-155*step,155*step);
                    s.progress=clamp(s.progress+step*s.velocity);
                    if (!s.progress || s.progress===1) s.velocity=0;
                }
            }
            if (s.blocked && !s.progress) {
                const park=context.kind==='focus' && !s.departing ? s.dock : null;
                release();
                return {park};
            }
            const open=ease(s.progress), watching=now-s.watch<watchTime;
            const shaking=now-s.shake<shakeTime;
            if (s.queued && want && s.progress===1 && now-s.lastStrike>=76 && !s.resting && !shaking) {
                model.strike(now,watching);
                s.lastStrike=now;
                s.queued--;
            }
            const visualAge=now-Math.max(s.beat,s.lastStrike);
            phase=s.motion?(s.motion.arrived?'settle':'approach'):
                s.blocked || moving?'stow':!s.writing?'ready':s.progress<1?'unfold':
                s.resting?'pillow':shaking?'shake':visualAge>=gap?'think':'typing';
            let pose=posture(s,now,open,s.resting?age:visualAge,profile,watching,shaking);
            if (s.motion) pose=CatMotion.blend(s.motion,pose);
            return {x:s.x,y:s.y,pose,state:phase,scale:s.scale,open,hotspot:{...pointer},grip:null};
        }

        function posture(s,now,open,age,profile,watching,shaking) {
            const phase=now/1000;
            const base=CatClips.clips.sit.pose(phase*.2%1,0);
            base.root.yaw=s.yaw;
            base.head.yaw=s.dock.safe ? 0 : clamp((pointer.x-s.x)/220,-.36,.36);
            base.head.roll=profile.look*(1-open);
            base.eyes.lookX=s.dock.safe ? 0 : clamp((pointer.x-s.x)/160,-1,1);
            base.earL.splay=.29*(1-open);
            base.legFL.y=4*ease((now-s.start)/s.startProfile.delay)*(1-open);
            if (!open) return base;
            const type=model.typing(now,s.yaw,age);
            const side=clamp(-Math.sin(s.yaw)*4,-1,1);
            type.head.roll+=ease((age-730)/530)*(profile.look-.27);
            type.head.yaw*=side;
            type.eyes.lookX*=side;
            if (config.quiet) type.fx.hearts=type.eyes.happy=0;
            if (now-s.peek<300 && !watching) {
                const glance=.48*ease((s.peek+300-now)/200);
                type.eyes.lookX=mix(type.eyes.lookX,clamp((pointer.x-s.x)/90,-1,1),glance);
                type.eyes.lookY=mix(type.eyes.lookY,clamp((s.y-pointer.y)/90,-1,1),glance);
            }
            if (watching) {
                const t=(now-s.watch)/watchTime, weight=ease(t*6)*ease((1-t)*4);
                const look=clamp((pointer.x-s.x)/100,-1,1);
                type.eyes.lookX=mix(type.eyes.lookX,look,weight);
                type.eyes.lookY=mix(type.eyes.lookY,clamp((s.y-pointer.y)/100,-1,1),weight);
                type.head.yaw+=.42*look*weight;
                // Do not lift a paw while its pad is on a key.
                const hover=weight*(1-model.sample(now)[1].down);
                type.legFL.y+=7*hover;
                type.legFL.curl+=.38*hover;
            }
            if (shaking) {
                const t=(now-s.shake)/shakeTime, wave=Math.sin(t*Math.PI);
                type.legFR.y+=14*wave;
                type.legFR.x+=10*wave*Math.cos(t*5*Math.PI);
                type.legFR.curl+=.6*wave;
                type.head.roll-=.45*wave;
            }
            if (s.resting) {
                const u=ease((age-restStart)/680)*ease((restEnd-age)/460);
                type.head.y-=(32+Math.sin(phase*2))*u;
                type.head.z+=16*u;type.head.roll+=.16*u;
                type.chest.y-=12*u;type.chest.z+=6*u;
                type.legFL.y-=5*u;type.legFR.y-=5*u;
                type.eyes.open*=1-u;type.fx.zzz=u;
            }
            if (now-s.accent<500) {
                const amt=Math.sin(Math.PI*clamp((now-s.accent)/500));
                if (profile.reply==='rub') {
                    type.head.pitch-=.38*amt;type.eyes.happy=amt;
                } else if (profile.reply==='happy') {
                    type.earL.pitch+=.55*amt;type.eyes.happy=amt;type.tail.lift+=amt;
                } else if (profile.reply==='peek') {
                    type.head.z+=4*amt;type.head.roll+=.3*amt;type.earR.splay+=.4*amt;
                } else {
                    type.tail.side-=.95*amt;type.eyes.open*=1-.52*amt;
                }
            }
            if (open===1) return type;
            const pose=CatPose.lerp(base,type,open), reach=Math.sin(Math.PI*s.progress);
            pose.legFL.x+=13*reach;pose.legFL.y+=11*reach;pose.legFL.z+=6*reach;
            pose.head.yaw+=.52*reach;pose.head.roll+=.18*reach;
            pose.chest.x+=3*reach;
            return pose;
        }
        function decorate(p,now,blocked) {
            const observe=!blocked && context.kind==='hover' && now-entered>=180 && now-entered<1650;
            phase=observe?'observe':'follow';
            if (!blocked && (observe || now-twitch<380)) {
                const u=clamp((now-entered-180)/1470);
                const tilt=observe?Math.sin(u*Math.PI):0;
                const ear=Math.sin(Math.PI*clamp((now-twitch)/380));
                p.pose.head.roll+=.29*tilt;
                p.pose.earL.pitch+=.37*tilt+.61*ear;
                p.pose.earR.splay+=.35*ear;
            }
            return p;
        }
        function status(p) {
            // Keep the pose unwrapped for interpolation. Host controls and
            // their eight direction presets use a single turn in [-π, π].
            return {state:phase,open:ease(seat?.progress||0),active:!!seat,side:seat?.dock?.side??null,
                x:p?.x??0,y:p?.y??0,yaw:CatPose.wrap(p?.pose.root.yaw??0)};
        }
        return {configure,environment,prepare,keepSeat,move,pulse,update,preview,decorate,status,reset,model,
            get epoch(){return config.epoch;},
            get editor(){return context.kind==='focus'?context.rect:null;},
            get active(){return !!seat;},get quiet(){return config.quiet;},
            get bones(){return config.bones;},get enabled(){return config.enabled;}};
    }
    globalThis.CatTyping={create,place};
})();
