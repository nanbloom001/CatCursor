// Motion between two owners of the same rig. All positions are floor anchors
// in screen points. Only the ground-plane heading needs inverse projection.
(() => {
    'use strict';
    const sin=Math.sin(CatRig.ELEVATION);
    const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
    const ease=x=>clamp(x)**2*(3-2*clamp(x));
    const heading=(a,b)=>Math.atan2(b.x-a.x,(b.y-a.y)/sin);
    const gap=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
    const turn=(yaw,target,dt)=>{
        const delta=CatPose.wrap(target-yaw);
        const step=Math.min(8.7*dt,Math.abs(delta)*(1-Math.exp(-dt*21)));
        return yaw+(Math.abs(delta)<.014 ? delta : Math.sign(delta)*step);
    };
    function start(p) {
        const {x,y,scale,pose}=p;
        return {x,y,scale,yaw:pose.root.yaw,pose,speed:0,stride:0,run:0,time:0,
            gait:0,travel:0,settle:0,arrived:false};
    }

    // Re-evaluate the distance each step, so a moving editor can change the
    // destination without starting the cat over or stretching one fixed clip.
    function advance(m,target,dt,pace=1,following=false) {
        const scale=Math.max(.35,target.scale);
        const speed=clamp(pace,.86,1.2);
        // A moving cursor has a nonzero arrival speed. Braking to zero at
        // every sampled destination leaves the cat permanently a step behind.
        const velocity=following && m.target && dt>0?
            Math.min(870*scale,gap(m.target,target)/dt):0;
        m.target=target;
        // A dropped frame can complete an in-place sit, never a journey.
        const still=gap(m,target)<.05 && Math.abs(CatPose.wrap(target.yaw-m.yaw))<.015 &&
            Math.abs(m.scale-target.scale)<.001;
        if (still && !following && dt+m.settle>=.18) {
            m.extra=dt+m.settle-.18;
            m.arrived=true;
            m.yaw+=CatPose.wrap(target.yaw-m.yaw);
            return true;
        }
        for (let left=Math.min(dt,.064);left>0;left-=.008) {
            const sec=Math.min(left,.008), distance=gap(m,target);
            const moving=distance>.05;
            m.time+=sec;
            const remaining=distance/scale;
            const align=ease((remaining-3)/38);
            const aim=moving ? heading(m,target) : target.yaw;
            // Stay on the short arc when the final heading is opposite to
            // the walk. Do the last part of a turn with the paws planted.
            const yaw=aim+CatPose.wrap(target.yaw-aim)*(1-align);
            const previous=m.yaw;
            m.yaw=turn(previous,yaw,sec);
            const pivot=Math.abs(m.yaw-previous);
            m.scale+=clamp(target.scale-m.scale,-1.9*sec,1.9*sec);
            let step=0;
            if (moving) {
                const accel=scale*3000*speed;
                const limit=(following?920:Math.min(920,430+remaining*.36))*scale*speed;
                const goal=Math.min(limit,Math.sqrt(2*accel*distance)+velocity)*
                    (1-.8*align*ease((Math.abs(CatPose.wrap(aim-m.yaw))-.55)/1.65));
                m.speed+=clamp(goal-m.speed,-accel*sec,accel*sec);
                step=Math.min(distance,m.speed*sec);
                m.x+=(target.x-m.x)*step/distance;
                m.y+=(target.y-m.y)*step/distance;
                m.travel+=step/scale;
            } else {
                m.x=target.x; m.y=target.y; m.speed=Math.min(m.speed,velocity);
            }
            // Taper out of a run before pivoting. Keep stepping through a
            // large turn instead of freezing whichever foot was in the air.
            const beat=Math.max(step/scale,12*pivot);
            m.run+=(ease((m.speed/scale-185)/160)-m.run)*(1-Math.exp(-sec*20));
            m.gait+=(ease(beat/(sec*105))-m.gait)*(1-Math.exp(-sec*22));
            m.stride=(m.stride+Math.min(5.9*sec,beat/(67+24*m.run)))%1;
            if (!following) {
                m.arrived=!moving && Math.abs(CatPose.wrap(target.yaw-m.yaw))<.015 &&
                    Math.abs(m.scale-target.scale)<.001;
                m.settle=m.arrived?Math.min(.18,m.settle+sec):Math.max(0,m.settle-sec*2);
            }
        }
        if (following) {
            // Start handing back control when the bodies meet, even when
            // the red dot is still moving along a curve.
            m.arrived=gap(m,target)<6*scale && Math.abs(CatPose.wrap(target.yaw-m.yaw))<.9 &&
                Math.abs(m.scale-target.scale)<.001;
            m.settle=m.arrived?Math.min(.18,m.settle+dt):Math.max(0,m.settle-dt*2);
            m.handoff=ease(m.settle/.18);
        }
        return m.settle>=.18;
    }

    function blend(m,destination) {
        const enter=ease(m.time/.14), seated=ease(m.settle/.18);
        if (seated===1) return destination;
        const clips=CatClips.clips;
        const walk=clips.walk.pose(m.stride,m.yaw);
        const gait=m.run>.001?CatPose.lerp(walk,clips.run.pose(m.stride,m.yaw),m.run):walk;
        const standing=CatPose.lerp(clips.idle.pose(m.time%1,m.yaw),gait,m.gait);
        const weight=ease(m.travel/12)*(1-seated);
        const arrive=CatPose.lerp(standing,destination,1-weight);
        const p=enter===1?arrive:CatPose.lerp(m.pose,arrive,enter);
        // Changing gait or passing through +/−π must never steer the body.
        p.root.yaw=m.yaw+(m.handoff||0)*CatPose.wrap(destination.root.yaw-m.yaw);
        return p;
    }
    // The authored pounce includes a short local lunge for the gallery. A
    // chase replaces that displacement with the actual trip across the floor.
    // Measure the reach once from the two solved paws, including their height.
    const contact=.66, release=.75;
    let reach;
    function landing(from,dot,bounds) {
        if (!reach) {
            const pose=CatFeel.pounce(contact);
            pose.root.x=pose.root.z=0;
            const {legFL:a,legFR:b}=CatRig.solve(pose);
            reach={forward:(a.paw.z+b.paw.z)/2,
                up:(a.paw.y+b.paw.y)*Math.cos(CatRig.ELEVATION)/2};
        }
        const s=from.scale;
        const yaw=heading(from,{x:dot.x,y:dot.y+reach.up*s});
        const x=dot.x-Math.sin(yaw)*s*reach.forward;
        const y=dot.y-(Math.cos(yaw)*sin*reach.forward-reach.up)*s;
        // When the dot is already under the paws, never back up just to jump.
        if ((x-from.x)*(dot.x-from.x)+(y-from.y)*(dot.y-from.y)<=0 ||
            x<24*s || x>bounds.width-24*s || y<76*s || y>bounds.height-10*s) return;
        const travel=Math.hypot(x-from.x,y-from.y)/s;
        return {from,x,y,yaw,travel,dot,duration:clamp(420+1.4*travel,460,680)};
    }

    function fly(p,route,t) {
        const {from,x,y,yaw}=route;
        const pose=CatFeel.pounce(t);
        pose.root.x=pose.root.z=0;
        pose.root.yaw=yaw;
        pose.head.yaw=0;
        // Compress, push off, plant the forepaws, then give the live chase
        // controller its normal standing clearance as the legs retract.
        const enter=ease(t/.20), move=ease((t-.12)/(contact-.12));
        const settle=ease((t-release)/(1-release));
        // Small shifts steer the remaining flight without changing the
        // cancellation radius or waiting for the first paw contact frame.
        if (route.correction) {
            const {from:a,to:b,start}=route.correction;
            const k=ease((t-start)/clamp(contact-start,.08,.16));
            route.aim={x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k};
        }
        const aim=route.aim||route.dot;
        const px=from.x+(x-from.x+aim.x-route.dot.x)*move;
        const py=from.y+(y-from.y+aim.y-route.dot.y)*move;
        p.x=px+(p.x-px)*settle;
        p.y=py+(p.y-py)*settle;
        p.pose=enter<1?CatPose.lerp(from.pose,pose,enter):
            settle>0?CatPose.lerp(pose,p.pose,settle):pose;
        // Squash shortens the torso on touchdown. Compensate at the paws so
        // they hold the dot while the chest sinks and the back legs settle.
        if (t>.61 && t<.83) {
            const plant=ease((t-.61)/.05)*(1-ease((t-release)/.08));
            const legs=CatRig.solve(p.pose);
            const l=CatRig.project(legs.legFL.paw),r=CatRig.project(legs.legFR.paw);
            p.x+=(aim.x-p.x-(l.x+r.x)*p.scale/2)*plant;
            p.y+=(aim.y-p.y-(l.y+r.y)*p.scale/2)*plant;
        }
    }
    globalThis.CatMotion={heading,gap,turn,start,advance,blend,landing,fly};
})();
