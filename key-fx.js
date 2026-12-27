// A short-lived visual layer. Accept only physical keycap names, never
// committed text, editor values, composition strings or clipboard contents.
(() => {
    'use strict';
    const names=new Map(Object.entries({
        Space:'空格',Enter:'回车',NumpadEnter:'回车',Backspace:'退格',Delete:'删除',Tab:'Tab',
        ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Escape:'Esc',
        Comma:',',Period:'.',Slash:'/',Backslash:'\\',Semicolon:';',Quote:"'",Minus:'-',Equal:'=',
        BracketLeft:'[',BracketRight:']',Backquote:String.fromCharCode(96),
        NumpadAdd:'+',NumpadSubtract:'-',NumpadMultiply:'×',NumpadDivide:'÷',NumpadDecimal:'.'
    }));
    for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')names.set('Key'+ch,ch);
    for(const ch of '0123456789') {
        names.set('Digit'+ch,ch);
        names.set('Numpad'+ch,ch);
    }
    const caps=new Set(names.values());
    function fromEvent(e) {
        if (e.type!=='keydown'||e.ctrlKey||e.metaKey||e.altKey||e.repeat) return '';
        if (e.code) return names.get(e.code)||'';
        // Some engines omit code. Never derive a label from IME pre-edit data.
        if (e.isComposing || e.keyCode===229) return '';
        if (e.key===' ')return '空格';
        if (/^[a-zA-Z0-9]$/.test(e.key)) return e.key.toUpperCase();
        return names.get(e.key)||'';
    }

    const colors=[
        ['#ffda83','#dda149'],['#a3e6ce','#60bba0'],['#ffbdb0','#e58d7c'],['#badaff','#80acd5']
    ];
    const clip=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
    const ease=t=>clip(t)**2*(3-2*clip(t));
    const life=860;
    function keycap(c,label,i) {
        const w=label.length===1?18:label==='Tab'||label==='Esc'?29:32;
        const [fill,base]=colors[i%colors.length];
        const box=(y,h,r,color)=>{
            c.beginPath();c.roundRect(-w/2,y,w,h,r);c.fillStyle=color;c.fill();
        };
        box(-8.8,18.7,5.7,base);
        c.strokeStyle='#fffef5';c.lineWidth=1.7;c.stroke();
        box(-8.1,15.7,4.9,fill);
        c.beginPath();c.moveTo(3-w/2,-6);c.lineTo(6-w/2,-6);
        c.strokeStyle='#fff9';c.lineCap='round';c.lineWidth=1.1;c.stroke();
        c.font=(label.length===1?'800 11.8px':'700 10px')+
            ' -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
        c.textAlign='center';c.textBaseline='middle';c.fillStyle='#183e37';
        c.fillText(label,0,.55);
    }

    // Project once at launch. The cap leaves the paw in the same 3D view
    // as the tray, then floats in screen space, always upright.
    function launch(item,p,hx,hy,impact,mode,view) {
        const s=p.scale, u=clip(s,view.minimum??.9,2.2);
        const n=item.index;
        const half=(item.label.length===1?11:18)*u;
        let x0,y0,x1,y1;
        if (mode==='keys' && p.open>.92 && impact) {
            const g=CatKeyboard3D.geometry(p.pose.root.yaw,p.open);
            const pt=g.toScreen(impact.key.x,5,impact.key.z);
            x0=p.x+s*pt.x; y0=p.y+s*pt.y-5*u;
            // A frontal keyboard splits left/right. In profile, both paws
            // send their caps up the keyboard side, clear of the face.
            const side=Math.abs(x0-hx)>5*s?Math.sign(x0-hx):n%2?1:-1;
            const lane=(n%3);
            x1=hx+side*(22*s+half+(2+lane*13)*u);
            y1=Math.min(y0-50*u,hy-(15+8*(lane%2))*u);
        } else {
            const lane=[-1,0,1,-2,2][n%5];
            x0=hx+lane*11*u; y0=hy-32*s-5*u;
            x1=hx+lane*23*u; y1=y0-(37+5*(1-Math.abs(lane)))*u;
            // At the top of a screen, fan out beside the ears instead.
            if (y0<19*u) {
                const dir=hx<view.width/2?1:-1;
                x0=hx+dir*(25*s+9*u); y0=hy-8*s;
                x1=x0+dir*(28+13*(n%3))*u;
                y1=y0-(14+17*(n%2))*u;
            }
        }
        return {x0,y0,x1,y1,u,half};
    }

    // Insert the newest cap first. A readable slot is either the proposed
    // point or adjacent to a blocking rectangle. Retain some displacement
    // while rising, so a cap doesn't jump back when its neighbour fades.
    function place(item,now,x,y,w,h,view,obstacles) {
        const {u}=item.path, pad=1.2*u;
        const l=w+pad,r=view.width-l,t=h+pad,b=view.height-t;
        if(l>r || t>b)return null;
        const keep=Math.exp(-Math.max(0,now-(item.updated??now))/170);
        const X=clip(x+(item.dx||0)*keep,l,r),Y=clip(y+(item.dy||0)*keep,t,b);
        const free=(cx,cy)=>!obstacles.some(q=>Math.abs(cx-q.x)<w+q.w+pad &&
            Math.abs(cy-q.y)<h+q.h+pad);
        let best=null, score=Infinity;
        function tryAt(cx,cy) {
            if(cx<l || cx>r || cy<t || cy>b)return;
            const cost=(cx-X)**2+(cy-Y)**2*(cy>Y?2.8:1);
            if(cost<score && free(cx,cy)){best={x:cx,y:cy,w,h};score=cost;}
        }
        tryAt(X,Y);
        if(!best) {
            const xs=[X],ys=[Y];
            for(const q of obstacles) {
                xs.push(q.x-w-q.w-pad-.01,q.x+w+q.w+pad+.01);
                ys.push(q.y-h-q.h-pad-.01,q.y+h+q.h+pad+.01);
            }
            for(const cx of xs)for(const cy of ys)tryAt(cx,cy);
        }
        if(best) {
            item.updated=now;
            item.dx=best.x-x; item.dy=best.y-y;
        }
        return best;
    }

    function create() {
        let mode='off',epoch,index=0;
        const live=[];
        let controls=[];
        // The browser playground has two floating tool groups. Supply their
        // bounds once on layout instead of reading the DOM on every frame.
        function avoid(rects) {
            controls=rects.map(({x,y,w,h})=>({x:x+w/2,y:y+h/2,w:w/2,h:h/2}));
        }
        function clear(){live.length=0;index=0;}
        function configure(next,session) {
            const value=['keys','head'].includes(next)?next:'off';
            if (mode!==value || epoch!==session)clear();
            mode=value;epoch=session;
        }
        function emit(label,now) {
            if (mode==='off' || !caps.has(label) || !Number.isFinite(now)) return;
            if (live.length>=10)live.shift();
            live.push({label,at:now,index:index++});
        }
        function draw(c,now,p,solved,model,view) {
            if (!live.length)return;
            while(live.length && now-live[0].at>=life)live.shift();
            if (!live.length)return;
            const impact=mode==='keys'?model?.impact:null;
            const head=CatRig.project(solved.head);
            const hx=p.x+head.x*p.scale,hy=p.y+head.y*p.scale;
            const rect=view.editor;
            const occupied=[{x:hx,y:hy-2*p.scale,w:20*p.scale,h:23*p.scale},...controls];
            if (rect)occupied.push({x:rect.x+rect.w/2,y:rect.y+rect.h/2,w:rect.w/2,h:rect.h/2});
            for(let i=live.length-1;i>=0;i--) {
                const item=live[i];
                const elapsed=now-item.at;
                // Wait only for the downstroke of a visible paw. The first
                // keys during an approach already get an overhead response.
                if (item.delay===undefined) item.delay=mode==='keys' && p.open>.92?54:0;
                if (elapsed<item.delay)continue;
                if (!item.path && item.delay && elapsed<108 &&
                    (!impact || impact.at<item.at-18 || now-impact.at<42))continue;
                item.path??=launch(item,p,hx,hy,impact,mode,view);
                const {x0,y0,x1,y1,u,half}=item.path;
                const t=clip((elapsed-item.delay)/(life-item.delay));
                const pop=1-(1-clip(t/.135))**3;
                const zoom=(.52+.48*pop+.12*Math.sin(Math.PI*clip(t/.235)))*(1-.18*ease((t-.7)/.3));
                const opacity=ease(t/.055)*(1-ease((t-.63)/.37));
                if(opacity<=.015)continue;
                const x=x0+(x1-x0)*(1-(1-clip(t*2.25))**3)+2.4*u*Math.sin(Math.PI*t*2+item.index)*pop;
                const y=y0+(y1-y0)*t*(1.48-.48*t);
                const at=place(item,now,x,y,half*zoom,11*u*zoom,view,occupied);
                if (!at)continue;
                occupied.push(at);
                c.save();
                c.translate(at.x,at.y); c.scale(u*zoom,u*zoom);c.globalAlpha*=opacity;
                keycap(c,item.label,item.index);
                c.restore();
            }
        }
        const state=()=>({mode,active:live.length});
        return {configure,emit,draw,clear,state,avoid,get active(){return live.length>0;}};
    }
    globalThis.CatKeyFX={create,fromEvent};
})();
