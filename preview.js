(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const {clips, personalities} = CatBehavior;
    const ids = Object.keys(clips);
    const descriptions = {
        gentle:'轻轻来回抚摸，它会眯眼蹭你。再摸一次，看看它怎样撒娇。',
        playful:'快速划过草地再停下，它会兴奋地侧跳。闲下来也喜欢玩。',
        shy:'轻抚时会慢慢眨眼，突然冲到它面前会把它吓一跳。',
        aloof:'更喜欢安静。摸一下甩甩尾巴，摸个不停就要生气了。'
    };
    const labels = {
        idle:'等你来玩', walk:'跟着走', run:'追红点', sit:'坐下', lieDown:'趴下',
        sleep:'睡着了', wake:'醒来', pawLeft:'左爪拍', pawRight:'右爪拍', pawBoth:'双爪拍',
        spinFall:'转晕了', recover:'缓缓回神', purr360:'呼噜转圈', stretch:'推毛线球', roll:'翻滚',
        observe:'悄悄观察', approach:'走去就位', settle:'转身坐好', ready:'准备陪写', unfold:'展开键盘', typing:'一起打字',
        think:'等你想一想', stow:'收起键盘', pillow:'枕着键盘', shake:'甩甩爪子'
    };
    const area=$('play'), dot=$('dot'), tour=$('tour'), grid=$('clips');
    const pad=$('pad'), paper=$('paper'), ground=$('grassland'), counts=$('counts');
    const corner=$('corner'), replay=$('show'), gestures=document.querySelector('.gestures');
    const capMode=$('cap-mode'), trial=$('cap-demo');
    let keyFxMode='keys';
    let help=$('why').textContent;
    const buttons = new Map();
    let coat='black', group='情绪', timer, lastState, press, lastPoint, drag=false;
    let zoom=1, scale=1, current, simulation, epoch=0, composing=false;
    // A fixed distribution keeps the field still when the viewport changes.
    function plantMeadow() {
        const svg='http://www.w3.org/2000/svg';
        let seed=402;
        const random=()=>((seed=seed*16807%2147483647)/2147483647);
        const scatter=(type,x,y,s)=>{
            const node=document.createElementNS(svg,'use');
            node.setAttribute('href','#'+type);
            node.setAttribute('transform','translate('+x+' '+y+') rotate('+Math.round(36*random()-18)+') scale('+s+')');
            $('petals').append(node);
        };
        for(let i=0;i<80;i++) {
            const x=Math.round(random()*950), y=Math.round(294+random()*266);
            if(y<438 && x>280 && x<703)continue;
            const s=(.22+random()*.64)*(y-170)/370;
            scatter(i%4===0?'daisy':'tuft',x,y,s.toFixed(2));
        }
        const lights=document.querySelector('.fireflies');
        for(let i=0;i<46;i++) {
            const light=document.createElement('i');
            if(i%3)light.className='star';
            light.style.left=(random()*98+1)+'%';
            light.style.top=(i%3?1+random()*32:52+random()*44)+'%';
            light.style.animationDelay=(-random()*7)+'s';
            lights.append(light);
        }
    }
    plantMeadow();

    const minimalMotion=matchMedia('(prefers-reduced-motion: reduce)');
    const night=$('night'), expand=$('expand'), guide=$('instructions');
    const expanded=()=>document.body.classList.contains('expanded');
    night.onclick=()=>{
        const dark=area.classList.toggle('night');
        document.documentElement.classList.toggle('moonlit',dark);
        night.setAttribute('aria-pressed',String(dark));
        night.title=dark?'切换到白天':'切换到夜晚';
        if(!minimalMotion.matches) $('garden').animate([{opacity:.7},{opacity:1}],{duration:380});
    };
    function toggleStage() {
        const big=document.body.classList.toggle('expanded');
        for(const node of document.querySelectorAll('header,#right,.config,footer'))node.inert=big;
        expand.setAttribute('aria-pressed',String(big));
        expand.title=big?'还原场景 (Esc)':'放大场景';
        expand.setAttribute('aria-label',big?'还原场景':'放大场景');
        resize();
        if(!big)expand.focus({preventScroll:true});
    }
    expand.onclick=toggleStage;
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape' && !e.isComposing && !composing && expanded())toggleStage();
    });
    $('guide').onclick=()=>{interrupt();guide.showModal();};
    $('close-guide').onclick=()=>guide.close();
    $('guide-replay').onclick=()=>{guide.close();startReplay();};
    guide.onclick=e=>{
        const b=guide.getBoundingClientRect();
        if(e.target===guide && (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom))guide.close();
    };
    if(matchMedia('(pointer:coarse)').matches) help=$('why').textContent='用手指点点草地，拖动就能玩毛线球';

    function select(container,btn) {
        for (const b of container.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b===btn));
    }
    function configure() {
        const yaw=$('manual').checked ? +$('angle').value*Math.PI/180 : null;
        const reason=counts.checked?'仅模拟次数':$('quiet').checked?'安静模式':'';
        const caps=reason?'off':keyFxMode;
        for(const btn of capMode.children) {
            btn.disabled=!!reason;
            btn.setAttribute('aria-pressed',String(btn.dataset.fx===caps));
        }
        trial.hidden=!!reason;
        trial.disabled=caps==='off';
        $('cap-paused').textContent=reason;
        $('cap-paused').hidden=!reason;
        configureCompanion({
            enabled:true, corner:corner.value, epoch, yaw, bones:$('bones').checked, keyFx:caps,
            quiet:$('quiet').checked, leisure:$('leisure').checked
        });
    }
    // Both the editor exclusion zone and pointer path use desktop.js logical points.
    function editorRect() {
        const a=area.getBoundingClientRect(), b=paper.getBoundingClientRect();
        // offsetLeft is the destination, even while the paper slides across.
        return {x:paper.offsetLeft/zoom,y:(b.top-a.top)/zoom,w:b.width/zoom,h:b.height/zoom};
    }
    function context(kind) {
        if (!counts.checked) typingContext({
            kind, epoch, rect:kind==='none'?null:editorRect(), composing
        });
    }
    function syncContext() {
        if (simulation?.replay) context(simulation.kind);
        else context(document.activeElement===pad ? 'focus' : pad.matches(':hover') ? 'hover' : 'none');
    }
    function reset(center=true) {
        stopTour();
        stopSimulation();
        press=null; drag=false;
        dot.hidden=true;
        stopCat(true);
        layout();
        epoch++;
        configure();
        if (center) {
            const margin=area.clientWidth<=680?82:48;
            const offset=(area.classList.contains('flip')?-margin:margin)-30*scale;
            lastPoint={x:width()/2+offset,y:height()*.74};
            input(lastPoint.x,lastPoint.y,coat,scale,'',0,0);
        }
    }
    function layout() {
        const w=area.clientWidth,h=area.clientHeight;
        const bigPortrait=expanded() && h>w && w<=680;
        zoom=Math.min(w/(bigPortrait?276:362),h/242,2.65);
        stage.style.width=w/zoom+'px';
        stage.style.height=h/zoom+'px';
        stage.style.transform='scale('+zoom+')';
        // The hills fill the available space. Keep flowers round in portrait.
        const aspect=Math.min(1.18,Math.max(.25,w*560/(960*h)));
        $('garden').style.setProperty('--round-flower',aspect.toFixed(3));
        $('garden').style.setProperty('--plant-height',Math.sqrt(aspect).toFixed(3));
        const bounds=area.getBoundingClientRect();
        keyFx?.avoid?.([...area.querySelectorAll('.skybar > *')].map(node=>{
            const box=node.getBoundingClientRect();
            return {x:(box.left-bounds.left-2)/zoom,y:0,
                w:(box.width+4)/zoom,h:(box.bottom-bounds.top+2)/zoom};
        }));
        scale=+$('size').value;
    }
    function reveal() {
        const box=area.getBoundingClientRect();
        if (box.top<0 || box.bottom>innerHeight) area.scrollIntoView({block:'start'});
    }
    function stopTour() {
        clearTimeout(timer); timer=null;
        tour.querySelector('span').textContent='连续播放';
        tour.setAttribute('aria-pressed','false');
    }
    function show(id, autoplay=false) {
        current=id;
        if (group!==clips[id].group) changeGroup(clips[id].group);
        reset();
        behavior.play(id,performance.now());
        if (autoplay) {
            tour.querySelector('span').textContent='停止连播';
            tour.setAttribute('aria-pressed','true');
            timer=setTimeout(()=>show(ids[(ids.indexOf(id)+1)%ids.length],true),clips[id].duration*1000+300);
        }
    }
    const moments={combo:.28,scared:.31,blink:.43,chaseTail:.35,bounce:.33,pounce:.48,
        wash:.36,lick:.47,turnOver:.5,yawn:.53,look:.3,ears:.3,miss:.44};
    let previewing;
    function miniature(icon,id,phase) {
        const c=icon.getContext('2d');
        const p=CatBehavior.pose(id,phase);
        p.root.yaw-=Math.PI/4;
        c.clearRect(0,0,icon.width,icon.height);
        CatRig.draw(c,p,{x:144,y:178,coat,scale:1.74});
    }
    function endPreview() {
        if(!previewing)return;
        const {icon,id}=previewing;
        previewing=null;
        miniature(icon,id,moments[id]??.52);
    }
    function animateIcon(icon,id) {
        if(minimalMotion.matches || previewing?.icon===icon)return;
        endPreview();
        previewing={icon,id,start:performance.now(),duration:clips[id].duration*1000};
    }
    function changeGroup(name) {
        endPreview();
        group=name;
        const container=$('groups');
        select(container,[...container.children].find(b=>b.textContent===group));
        grid.replaceChildren();
        buttons.clear();
        for (const [id,clip] of Object.entries(clips)) {
            if (clip.group!==group) continue;
            const b=document.createElement('button'), icon=document.createElement('canvas');
            b.type='button'; b.dataset.action=id;
            icon.width=288; icon.height=240;
            icon.setAttribute('aria-hidden','true');
            miniature(icon,id,moments[id]??.52);
            b.onpointerenter=e=>{if(e.pointerType==='mouse')animateIcon(icon,id);};
            b.onfocus=()=>{if(b.matches(':focus-visible'))animateIcon(icon,id);};
            b.onpointerleave=b.onblur=()=>{if(previewing?.icon===icon)endPreview();};
            b.append(icon,clip.label);
            b.onclick=()=>{reveal();show(id);};
            b.setAttribute('aria-pressed',String(id===lastState));
            grid.append(b); buttons.set(id,b);
        }
        if(buttons.size%3===2) {
            const lucky=$('lucky').content.firstElementChild.cloneNode(true);
            lucky.onclick=()=>{
                const choices=[...buttons.keys()].filter(id=>id!==current);
                reveal();
                show(choices[Math.floor(Math.random()*choices.length)]);
            };
            grid.append(lucky);
        }
    }
    function option(container,text,callback) {
        const b=document.createElement('button');
        b.type='button'; b.textContent=text;
        b.onclick=()=>{select(container,b); callback();};
        container.append(b);
        return b;
    }
    for (const [key,item] of Object.entries(personalities)) {
        const b=option($('personalities'),item.label,()=>{
            setPersonality(key);
            $('character').textContent=descriptions[key];
        });
        b.setAttribute('aria-pressed',String(key===personality));
    }
    $('character').textContent=descriptions[personality];
    for (const name of new Set(Object.values(clips).map(c=>c.group)))
        option($('groups'),name,()=>{stopTour(); changeGroup(name);});
    $('count').textContent=ids.length;
    $('count').setAttribute('aria-label','共 '+ids.length+' 个动作');
    for (const button of $('coats').children) button.onclick=()=>{
        select($('coats'),button);
        coat=button.dataset.coat;
        CatRig.coat=coat;
        changeGroup(group);
    };
    tour.onclick=()=>{
        if (timer) stopTour();
        else {reveal();show(buttons.has(current) ? current : buttons.keys().next().value,true);}
    };
    function point(e) {
        const box=area.getBoundingClientRect();
        return {x:Math.max(0,Math.min(width()-1,(e.clientX-box.left)/zoom)),
                y:Math.max(0,Math.min(height()-1,(e.clientY-box.top)/zoom))};
    }
    function feed(p,command='',dx=0,dy=0) {
        lastPoint=p;
        dot.hidden=command==='drag'; dot.style.left=p.x*zoom+'px'; dot.style.top=p.y*zoom+'px';
        input(p.x,p.y,coat,scale,command,dx,dy);
    }
    function stopSimulation() {
        select($('tricks'),null);
        if (!simulation) return;
        if (simulation.trial) {
            for (const cap of trial.children)cap.classList.remove('down');
            if (document.activeElement!==pad)context('none');
        }
        if (simulation.replay) {
            context('none');
            replay.setAttribute('aria-pressed','false');
            replay.querySelector('span').textContent='回放 10 秒';
            $('why').textContent=help;
            $('progress').hidden=true;
            $('bar').classList.remove('replaying');
            paper.classList.remove('previewing');
            $('sim').hidden=true;
        }
        simulation=null;
        select(gestures,null);
        if (held) feed(lastPoint,'drop');
        dot.hidden=true;
    }
    function interrupt() {
        if (timer) stopTour();
        if (simulation) stopSimulation();
    }

    // Dispatch only drags that started on the grass. Selection, native scroll
    // and context menus on the editor (including a drag out of it) stay native.
    ground.onpointerdown=e=>{
        if (!e.isPrimary) return;
        interrupt();
        const p=point(e);
        if (e.button===0) {
            ground.setPointerCapture(e.pointerId);
            press=p;
        }
        feed(p,e.button===0?'left':e.button===2?'right':'both');
    };
    ground.onpointermove=e=>{
        if (!e.isPrimary || (!press && e.buttons)) return;
        interrupt();
        const p=point(e);
        if (press && Math.hypot(p.x-press.x,p.y-press.y)>3) drag=true;
        feed(p,drag?'drag':'');
    };
    function release() {
        if (press && !drag) scene.endPress();
        press=null;
        if (drag) { drag=false; feed(lastPoint,'drop'); }
    }
    ground.onpointerup=ground.onpointercancel=ground.onlostpointercapture=release;
    // A new visit to the grass must not count the distance travelled outside.
    ground.onpointerenter=()=>{if (!simulation) scene.behavior?.breakTrail();};
    ground.onpointerleave=()=>{
        if (simulation) return;
        scene.behavior?.breakTrail();
        dot.hidden=true;
    };
    ground.oncontextmenu=e=>e.preventDefault();
    ground.addEventListener('wheel',e=>{
        if (e.ctrlKey || drag) return;
        interrupt();
        e.preventDefault();
        feed(point(e),'scroll',e.deltaX,e.deltaY);
    },{passive:false});

    function pulse(cap) {
        showKeyBeat();
        typingPulse(1,epoch,!counts.checked,counts.checked?[]:[cap]);
    }
    pad.onpointerenter=()=>{
        interrupt();
        if (document.activeElement!==pad) context('hover');
    };
    pad.onpointerleave=()=>{
        if (!simulation && document.activeElement!==pad) context('none');
    };
    pad.onfocus=()=>{
        interrupt();
        dot.hidden=true;
        context('focus');
    };
    pad.onblur=()=>context('none');
    bindTypingInput({
        editor:pad,
        showCaps:()=>keyFxState().mode!=='off',
        clearCaps:clearKeyFx,
        composition(active) {
            composing=active;
            if (active) interrupt();
            context(document.activeElement===pad ? 'focus' : 'none');
        },
        beat(editing,cap) {
            if (simulation?.trial) stopSimulation();
            if (press || drag || held || (!editing && (timer || simulation))) return;
            if (editing) {
                interrupt();
                context('focus');
            }
            showKeyBeat();
            typingPulse(1,epoch,editing && !counts.checked,counts.checked?[]:[cap]);
        }
    });

    for(const btn of capMode.children) btn.onclick=()=>{
        if (simulation?.trial)stopSimulation();
        keyFxMode=btn.dataset.fx;
        configure();
    };
    // The sample is a visual rehearsal, not an edit. Wait for the tray
    // before showing the first label, so the two origins are easy to compare.
    trial.onclick=()=>{
        if (held || press || composing) return;
        interrupt();
        reveal();
        clearKeyFx();
        context('focus');
        typingPulse(1,epoch,true);
        let first=null,index=0;
        const caps=['N','I','空格'];
        simulation={trial:true,start:performance.now(),duration:5000,step(ms) {
            if (first===null && companionState().open===1)first=ms;
            if (first===null)return;
            const age=ms-first;
            if(index<caps.length && age>=index*238) {
                if (index===0) {
                    showKeyBeat();
                    keyFx?.emit(caps[0],performance.now());
                } else pulse(caps[index]);
                index++;
            }
            [...trial.children].forEach((cap,i)=>cap.classList.toggle('down',
                age>=i*238 && age<i*238+145));
            if(age>1530)stopSimulation();
        }};
    };

    // Replay the original paths through the real gesture recogniser.
    function simulate(button) {
        reveal(); reset(false);
        select(gestures,button);
        const name=button.dataset.gesture;
        const duration={stroke:950,dash:3500,circle:1050,tap:450,drag:1350,slow:820}[name];
        const right=!area.classList.contains('flip');
        const x=name==='circle'?width()*(right?.67:.33):width()/2-12, y=height()*.73;
        let taps=0, ready;
        function step(ms) {
            const t=ms/duration;
            if (name==='stroke') feed({x:x+38*Math.sin(4*Math.PI*t),y:y-22});
            if (name==='dash') {
                // Let the cat arrive at the start before sweeping the dot.
                // Hold it at the destination until both paws have landed.
                if (ms>=250 && ready===undefined && !scene.settling) {
                    ready=ms;
                    simulation.duration=ms+1090;
                }
                const w=width(), edge=Math.min(46,w*.09);
                const span=Math.min(315,w-edge*2);
                const travel=ready===undefined?0:Math.min(1,(ms-ready)/178);
                const end=w-edge-span*(1-travel);
                feed({x:right?end:w-end,y:height()*.85});
            }
            if (name==='circle') feed({x:x+62*Math.cos(2*Math.PI*t),y:y-20+53*Math.sin(2*Math.PI*t)});
            if (name==='slow') feed({x:x-30+60*t,y});
            if (name==='tap' && taps<3 && t>=taps/3) { feed({x,y},'left'); taps++; }
            if (name==='drag') feed({x:x-65+130*t,y:y+13*Math.sin(2*Math.PI*t)},t===1?'drop':'drag');
        }
        simulation={start:performance.now(),duration,step};
        step(0);
    }
    for (const button of gestures.querySelectorAll('button')) button.onclick=()=>simulate(button);
    for (const button of $('tricks').children) button.onclick=()=>{
        reveal(); reset();
        select($('tricks'),button);
        // Stories also respect the selected fallback when no field is focused.
        clearCorner();
        previewTrick(button.dataset.trick);
    };

    // Same ten-second path in both modes. The overlay is synthetic and
    // never replaces, saves or restores the user's actual textarea contents.
    function startReplay() {
        reveal(); reset(false);
        replay.setAttribute('aria-pressed','true');
        replay.querySelector('span').textContent='停止回放';
        $('bar').classList.add('replaying');
        $('progress').hidden=false;
        const times=[2000,2300,2440,2630,2770,3020,3160,3380,3550,3780,4000,5200,5330,5460,5600,5730];
        const keys=['N','I','空格','H','A','O','空格',',','M','A','O','M','A','O','空格','1'];
        const sample=['n','ni','你','你h','你ha','你hao','你好','你好，','你好，m','你好，ma',
            '你好，mao','你好，maom','你好，maoma','你好，maomao','你好，猫猫','你好，猫猫！'];
        let index=0, pressed=false, dropped=false;
        const smooth=t=>CatClips.tools.ss(0,1,t);
        function step(ms) {
            const r=editorRect(), w=width(), h=height();
            const sign=r.x<w/2?1:-1, edge=sign>0?r.x+r.w:r.x;
            const near=edge+sign*(counts.checked?66:6);
            const ball=edge+sign*(counts.checked?145:78);
            const y=h*.71;
            const kind=ms>=5830?'none':ms>=1300?'focus':ms>=1000?'hover':'none';
            if (kind!==simulation.kind) {
                simulation.kind=kind; context(kind);
                paper.classList.toggle('previewing',kind==='focus');
                $('sim').hidden=kind!=='focus';
                if (kind==='focus') $('sim').textContent='';
            }
            if (ms<1300) {
                // Approach the near edge instead of driving the cat through
                // the middle of the paper and immediately reversing it.
                const t=smooth(ms/1230);
                const run=Math.min(w*.32,Math.abs((sign>0?w:0)-near)-16);
                feed({x:near+sign*run*(1-t),y:y+.11*h*Math.sin(t*Math.PI*1.8)});
            }
            while (index<times.length && ms>=times[index]) {
                pulse(keys[index]);
                $('sim').textContent=sample[index++];
            }
            if (ms>=5830 && ms<6320) {
                const t=smooth((ms-5830)/310);
                feed({x:near+(ball-near)*t,y:y-.064*h*Math.sin((1-t)*Math.PI/2)});
            }
            if (ms>=6320 && !pressed) {
                feed({x:ball,y},'left');
                pressed=true;
            }
            const end=sign>0?w-33:33;
            if (ms>=6320 && !dropped) {
                const t=smooth((ms-6320)/820);
                feed({x:ball+(end-ball)*t,y:y+h*.12*Math.sin(t*Math.PI)},t===1?'drop':'drag');
                dropped=t===1;
            } else if (ms>7140) {
                const t=(ms-7140)/2860;
                feed({x:end-sign*w*.16*(1-Math.cos(t*2.4*Math.PI)),y:y-.105*h*Math.sin(t*Math.PI*3)});
            }
            if (kind!=='none') dot.hidden=true;
            $('progress').style.transform='scaleX('+ms/10000+')';
            const message=ms<1000?'跟着红点靠近便笺':ms<2000?'找个位置坐好':ms<4000?'双爪跟着敲':
                ms<5200?'停笔 1.2 秒':ms<5830?'接着写':ms<6320?'收好键盘':
                ms<7140?'拖出毛线球':'松开，继续追红点';
            if ($('why').textContent!==message) $('why').textContent=message;
        }
        simulation={replay:true,start:performance.now(),duration:10000,kind:'none',step};
        step(0);
    }
    replay.onclick=()=>{
        if (simulation?.replay) stopSimulation();
        else startReplay();
    };

    function clearCorner() {
        if (corner.value.startsWith('t')) area.classList.toggle('flip',corner.value==='tl');
    }
    function options() {
        // In count-only mode the model receives no editor geometry. Keep the
        // note itself out of the chosen upper corner in this playground.
        if (counts.checked) clearCorner();
        $('explain').textContent=counts.checked
            ? '连续按两次键，小猫会'+(corner.value==='auto'?'在附近坐下。':'走到选定的角落。')
            : '点击便笺，小猫会走到旁边坐下。试试打几个字，或点「换边」看它转身。';
        configure();
        syncContext();
    }
    // Mouse clicks on presentation controls shouldn't blur the editor.
    // Tab navigation and native selection inside the textarea keep working.
    for (const id of ['swap','coats','night','personalities','quiet','leisure','bones','manual','caps']) {
        const control=$(id);
        (control.closest('label')||control).onmousedown=e=>{
            if (document.activeElement===pad) e.preventDefault();
        };
    }
    $('swap').onclick=()=>{
        const before=paper.getBoundingClientRect().left;
        area.classList.toggle('flip');
        paper.getAnimations().filter(a=>a.id==='swap').forEach(a=>a.cancel());
        const offset=before-paper.getBoundingClientRect().left;
        paper.animate([{translate:offset+'px 0'},{translate:'0 0'}],
            {id:'swap',duration:minimalMotion.matches?0:480,easing:'cubic-bezier(.45,0,.28,1)'});
        if (counts.checked && corner.value!=='auto') corner.value=corner.value[0]+(corner.value[1]==='l'?'r':'l');
        options();
    };
    counts.onchange=()=>{ interrupt(); epoch++; options(); };
    $('size').onchange=resize;
    corner.onchange=options;
    for (const name of ['quiet','leisure']) $(name).onchange=configure;
    // Turning the dial is an explicit request to try a pose. Show one
    // synthetic beat even when the editor has just lost focus to the slider.
    function tryAngle() {
        configure();
        if (simulation || held || composing) return;
        stopTour();
        if (document.activeElement!==pad) context('focus');
        typingPulse(1,epoch,true);
    }
    $('manual').onchange=tryAngle;
    $('bones').onchange=()=>{if ($('bones').checked) tryAngle(); else configure();};
    $('angle').oninput=()=>{ $('manual').checked=true; tryAngle(); };
    function resize() {
        layout();
        if (!lastPoint) return;
        lastPoint={x:Math.min(width()-1,lastPoint.x),y:Math.min(height()-1,lastPoint.y)};
        input(lastPoint.x,lastPoint.y,coat,scale,'',0,0);
        syncContext();
    }
    new ResizeObserver(entries=>{
        const {width:w,height:h}=entries[0].contentRect;
        if (Math.abs(w-width()*zoom)>zoom || Math.abs(h-height()*zoom)>zoom) resize();
    }).observe(area);
    window.addEventListener('blur',()=>{
        endPreview();
        release();
        composing=false;
        interrupt();
        context('none');
        scene.behavior?.breakTrail();
        dot.hidden=true;
    });
    window.addEventListener('focus',syncContext);
    function observe(now) {
        if(previewing) {
            const {icon,id,start,duration}=previewing;
            if(now-start>=duration || minimalMotion.matches)endPreview();
            else miniature(icon,id,Math.max(0,now-start)/duration);
        }
        if (simulation) {
            const ms=Math.max(0,Math.min(simulation.duration,now-simulation.start));
            simulation.step(ms);
            if (ms===simulation?.duration) stopSimulation();
        }
        const status=companionState();
        const id=held?'stretch':status.state!=='follow'?status.state:
            scene.behavior?.spinStage??(scene.returning?'walk':behavior.current);
        if (id && id!==lastState) {
            lastState=id;
            $('reaction').textContent=labels[id]||clips[id]?.label||id;
            select(grid,buttons.get(scene.behavior?.locked?'chaseTail':id));
            if (status.state==='follow') select($('tricks'),null);
        }
        if (!simulation?.replay) {
            const message=simulation?.trial?'试敲 N、I、空格，便笺内容保持不变':
                scene.behavior?.leaping?'前爪扑向红点，移开鼠标就会接着追':
                id==='spinFall' || id==='recover' ? '等它站稳，再接着追红点':
                id==='chaseTail'?'绕了一圈，发现自己的尾巴':
                id==='approach'?'找个空位，走过去坐好':
                status.active && !counts.checked && document.activeElement===pad ?
                    '试试继续输入，或点便笺上的「换边」':help;
            if ($('why').textContent!==message) $('why').textContent=message;
        }
        if (!$('manual').checked && status.active && Number.isFinite(status.yaw)) {
            const angle=Math.round(CatPose.wrap(status.yaw)*180/Math.PI);
            if ($('angle').valueAsNumber!==angle) $('angle').value=angle;
        }
        const degrees=$('angle').value+'°';
        if ($('degrees').textContent!==degrees) $('degrees').textContent=degrees;
        requestAnimationFrame(observe);
    }
    changeGroup(group);
    reset();
    options();
    // Demo links play the existing sample once. Ordinary visits stay interactive.
    if (!minimalMotion.matches) {
        if(location.hash==='#demo')startReplay();
        if(location.hash==='#pounce')simulate(gestures.querySelector('[data-gesture="dash"]'));
    }
    requestAnimationFrame(observe);
})();
