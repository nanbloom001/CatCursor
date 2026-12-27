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
    globalThis.CatMotion={heading,gap,turn,start,advance,blend};
})();
