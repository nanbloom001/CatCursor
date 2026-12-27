'use strict';

// The three lamps give immediate, anonymous feedback even while a paw is
// still in the air or the tray is unfolding. No key labels or history.
let nextLamp=0;
function showKeyBeat() {
    const lights=document.getElementById('key-beat')?.children;
    if (!lights?.length) return;
    const light=lights[nextLamp];
    nextLamp=(nextLamp+1)%lights.length;
    light.getAnimations?.().forEach(a=>a.cancel());
    light.animate?.([
        {backgroundColor:'#dc7a1f',transform:'translateY(2px)'},
        {backgroundColor:'#ffb955',transform:'translateY(0)',offset:.48},
        {}
    ],{duration:310,easing:'ease-out'});
}

// Observe the native edit without retaining an event or editor contents.
// Each keydown starts a new beat. For keyboards that omit it, the first
// available stage of start -> update -> input supplies the beat instead.
function bindTypingInput({editor, beat, composition, showCaps=()=>false, clearCaps}) {
    const modifiers = new Set(['Shift','Control','Alt','Meta','AltGraph','Fn','FnLock',
        'CapsLock','NumLock','ScrollLock','Hyper','Super','Symbol','SymbolLock','OS']);
    let pending=null, composing=false, commitTimer, updateFrame;

    function cancelUpdate() {
        if (updateFrame!==undefined) cancelAnimationFrame(updateFrame);
        updateFrame=undefined;
    }
    function unpairedUpdate(editing) {
        if (!composing) { beat(editing); return; }
        // Chromium can send a final update + input just before compositionend.
        // Only wait on the fallback path. Physical presses always fire now.
        if (updateFrame!==undefined) return;
        updateFrame=requestAnimationFrame(()=>{
            updateFrame=undefined;
            if (composing) beat(editing);
        });
    }

    function clear() {
        clearCaps?.();
        clearTimeout(commitTimer);
        cancelUpdate();
        pending=null;
        if (composing) {
            composing=false;
            composition?.(false);
        }
    }
    function observe(e) {
        const target=e.target===window || e.target===document ? document.activeElement : e.target;
        const editing=target===editor;
        if (document.hidden || (editing ? editor!==document.activeElement || editor.readOnly ||
            editor.disabled || editor.type==='password' || editor.autocomplete==='one-time-code' :
            target?.closest('input,textarea,select,button,a,label,summary,dialog,[contenteditable],[role="button"]'))) return;

        switch (e.type) {
        case 'keydown':
            pending=null;
            if (e.metaKey || e.ctrlKey || e.altKey || modifiers.has(e.key)) return;
            cancelUpdate();
            // Process / 229 and composing keydowns are ordinary physical beats.
            pending='key';
            beat(editing,showCaps()?globalThis.CatKeyFX?.fromEvent(e):undefined);
            break;
        case 'keyup':
            if (pending==='key') pending=null;
            break;
        case 'compositionstart':
            if (composing) return;
            composing=true;
            if (editing) composition?.(true);
            if (pending!=='key') beat(editing);
            pending='start';
            break;
        case 'compositionupdate':
            if (pending!=='key' && pending!=='start') unpairedUpdate(editing);
            pending='update';
            break;
        case 'compositionend':
            if (!composing) return;
            cancelUpdate();
            composing=false;
            if (editing) composition?.(false);
            // Some engines follow end with an unmarked insertText in this
            // task. A new keydown, start or paste always takes precedence.
            pending='commit';
            clearTimeout(commitTimer);
            commitTimer=setTimeout(()=>{ if (pending==='commit') pending=null; },0);
            break;
        case 'input': {
            const previous=pending;
            pending=null;
            if (e.inputType==='insertFromComposition' || e.inputType==='deleteByComposition') return;
            if (e.inputType==='insertFromPaste') {
                if (previous!=='key') beat(editing);
            } else if (!previous && (!composing || e.isComposing || e.inputType==='insertCompositionText')) {
                unpairedUpdate(editing);
            }
            break;
        }
        }
    }
    // Capture also sees non-bubbling composition events. No focus changes,
    // preventDefault or propagation changes, including for candidate selection.
    for (const type of ['keydown','keyup','compositionstart','compositionupdate','compositionend','input'])
        window.addEventListener(type,observe,true);
    window.addEventListener('blur',clear,true);
    window.addEventListener('focus',clear,true);
    document.addEventListener('visibilitychange',clear);
}
