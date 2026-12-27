(() => {
    'use strict';
    const { CatPose, CatClips } = globalThis;
    const { DEG, TAU, ss, bump, win } = CatClips.tools;
    const { sin, cos } = Math;
    const sit = (t, changes) => CatPose.merge(CatClips.clips.sit.pose(t, 0), changes);
    const stand = (t, changes) => CatPose.merge(CatClips.clips.idle.pose(t, 0), changes);
    const hold = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));

    // The host adds heading after sampling. Offsets here are in the default
    // three-quarter view, with forward along the cat's nose and up along Y.
    function offset(side, forward, up = 0) {
        return { x: (side - forward) * Math.SQRT1_2, y: up, z: (side + forward) * Math.SQRT1_2 };
    }

    function tilt(t) {
        const lean = hold(t, .08, .29, .73, .98) + .21 * bump(t, .28, .10);
        return sit(t, {
            head: { x: 5 * lean, y: 63 - 3 * lean, yaw: DEG * (27 + 13 * lean), roll: DEG * (8 - 41 * lean) },
            earL: { splay: DEG * 18 * bump(t, .57, .07) },
            eyes: { open: 1 + .17 * lean, lookY: .7 * lean },
        });
    }

    function blink(t) {
        const close = hold(t, .11, .40, .56, .94);
        return sit(t, {
            eyes: { open: 1 - close },
            head: { yaw: DEG * 40, roll: DEG * (6 - 7 * close), pitch: DEG * (7 * close - 5), y: 63 - 3 * close },
            earL: { splay: DEG * 9 * close },
            earR: { splay: DEG * 9 * close },
        });
    }

    function ears(t) {
        const flick = bump(t, .23, .10) + .56 * bump(t, .38, .07) + .85 * bump(t, .74, .09);
        const listen = win(t, .18, .94, .17);
        return sit(t, {
            earL: { pitch: DEG * 47 * flick, splay: DEG * 55 * flick },
            head: { yaw: DEG * (27 + 16 * listen), roll: DEG * (7 - 12 * listen + 5 * flick) },
            eyes: { lookX: listen, lookY: .65 * listen, open: 1 - .42 * flick },
        });
    }

    function tail(t) {
        const up = hold(t, .02, .20, .22, .30) + .48 * bump(t, .35, .06)
            + hold(t, .40, .62, .64, .72) + .40 * bump(t, .77, .06);
        return sit(t, {
            tail: { lift: DEG * (-13 + 40 * up), side: DEG * 84, curlSide: DEG * (8 + 20 * up),
                curlUp: DEG * (8 + 31 * up) },
            earL: { splay: DEG * 20 * (bump(t, .33, .06) + bump(t, .75, .06)) },
            eyes: { open: .72 - .59 * bump(t, .54, .15) },
        });
    }

    function look(t) {
        const glance = u => hold(u, .07, .23, .34, .53) - hold(u, .34, .53, .75, .97);
        const turn = glance(t);
        return sit(t, {
            head: { x: 5 * turn, yaw: DEG * (31 + 50 * turn), roll: DEG * (6 - 9 * turn) },
            eyes: { lookX: glance(t + .07), open: 1 - .92 * bump(t, .42, .05) },
            earL: { splay: DEG * 19 * Math.max(0, -turn) },
            earR: { splay: DEG * 19 * Math.max(0, turn) },
        });
    }

    function sniff(t) {
        const reach = hold(t, .03, .27, .77, .98);
        const breath = bump(t, .29, .08) + bump(t, .45, .08) + bump(t, .69, .10);
        return stand(t, {
            chest: { y: 29 - 10 * reach, z: 14 + 5 * reach },
            head: { y: 52 - 25 * reach - 3 * breath, z: 23 + 11 * reach + 2 * breath,
                pitch: DEG * (21 * reach + 10 * breath), yaw: DEG * (14 + 12 * sin(TAU * t)) },
            legFL: { y: 5 * bump(t, .18, .12), z: 17 + 10 * reach },
            eyes: { lookY: -.9, open: .96 - .51 * breath },
            tail: { curlSide: DEG * 45 * sin(TAU * t) },
        });
    }

    function happy(t) {
        const joy = hold(t, .03, .23, .81, .99);
        const step = sin(TAU * 3 * t) * joy;
        return stand(t, {
            chest: { y: 30 + 4 * Math.abs(step), x: 2 * step },
            head: { y: 54 + 5 * Math.abs(step), yaw: DEG * 32, pitch: DEG * -11, roll: DEG * 10 * step },
            legFL: { y: 11 * Math.max(0, step), z: 20 },
            legFR: { y: 11 * Math.max(0, -step), z: 20 },
            tail: { lift: DEG * (50 + 28 * joy), curlUp: DEG * 44, curlSide: DEG * 31 * step,
                wave: .24, phase: 3 * TAU * t },
            eyes: { happy: joy }, mouth: { open: .4 * joy },
            fx: { hearts: joy, phase: 1.55 * t },
        });
    }

    function angry(t) {
        const hiss = hold(t, .05, .22, .70, .97);
        const puff = bump(t, .34, .19) + .75 * bump(t, .64, .14);
        const shake = sin(TAU * 9 * t) * puff;
        return sit(t, {
            root: { squash: 1 - .10 * puff },
            chest: { y: 33 - 5 * hiss, z: 5 + 4 * puff },
            head: { x: 1.7 * shake, y: 61 - 10 * hiss, z: 12 + 8 * hiss, yaw: DEG * 36,
                roll: DEG * 3 * shake, pitch: DEG * (12 * hiss - 9 * puff) },
            earL: { splay: DEG * 68 * hiss, pitch: DEG * 35 * hiss },
            earR: { splay: DEG * 68 * hiss, pitch: DEG * 35 * hiss },
            eyes: { open: 1 - .53 * hiss, lookY: .87 * hiss },
            mouth: { open: .68 * puff },
            tail: { side: DEG * 92, curlSide: DEG * 59 * sin(TAU * 3 * t), lift: DEG * 9 },
            fx: { meow: win(t, .21, .72, .09), boil: t },
        });
    }

    function scared(t) {
        const arch = hold(t, .06, .18, .71, 1);
        const jump = bump(t, .20, .13);
        const shake = sin(TAU * 8 * t) * arch;
        return stand(t, {
            root: { ...offset(0, -12 * arch, 13 * jump), yaw: -DEG * 23 * arch },
            pelvis: { y: 28 + 13 * arch, z: -16 + 6 * arch },
            chest: { y: 30 + 8 * arch, z: 14 - 4 * arch },
            head: { x: 1.3 * shake, y: 53 - 10 * arch, z: 23 + 4 * arch, yaw: DEG * (18 + 28 * arch) },
            earL: { pitch: DEG * 56 * arch, splay: DEG * 27 * arch },
            earR: { pitch: DEG * 56 * arch, splay: DEG * 27 * arch },
            legFL: { z: 18 + 7 * arch, y: 8 * jump }, legFR: { z: 18 + 4 * arch, y: 4 * jump },
            legBL: { z: -17 - 7 * arch }, legBR: { z: -17 - 5 * arch },
            tail: { lift: DEG * (42 + 22 * arch), curlUp: DEG * -50, curlSide: DEG * 11 * shake },
            eyes: { open: 1 + .25 * arch }, mouth: { open: .7 * jump + .2 * arch },
            shadow: { scale: 1 - .21 * jump, alpha: 1 - .38 * jump },
        });
    }

    function curious(t) {
        const lean = hold(t, .02, .40, .76, 1);
        const lift = win(t, .26, .91, .18);
        return sit(t, {
            chest: { x: -3 * lean, y: 33 - 6 * lean, z: 4 + 11 * lean },
            head: { y: 63 - 20 * lean, z: 12 + 21 * lean, yaw: DEG * (27 - 15 * lean),
                pitch: DEG * 8 * lean, roll: DEG * 18 * lift },
            legFL: { x: 10, y: 17 * lift, z: 18 + 17 * lift, curl: .78 * lift },
            legFR: { z: 18 + 7 * lean },
            earL: { pitch: -DEG * 16 * lift }, earR: { pitch: -DEG * 16 * lift },
            eyes: { open: 1 + .24 * lift, lookY: -.58 * lean },
        });
    }

    function annoyed(t) {
        const swish = sin(TAU * (2.65 * t - .1));
        const turn = win(t, .09, .98, .22);
        return sit(t, {
            head: { yaw: DEG * (29 - 39 * turn), pitch: -DEG * 9 * turn, roll: DEG * 3 * swish },
            earL: { splay: DEG * 44 * turn, pitch: DEG * 25 * turn },
            earR: { splay: DEG * 25 * turn },
            eyes: { open: 1 - .51 * turn, lookX: turn },
            tail: { side: DEG * (59 + 38 * swish), lift: DEG * 16, curlUp: 0,
                curlSide: DEG * 80 * sin(TAU * (2.65 * t - .32)) },
        });
    }

    function cuddle(t) {
        const flop = hold(t, .04, .31, .74, .98);
        const kick = sin(TAU * 4 * t) * flop;
        const lying = CatPose.make({
            root: { ...offset(-13, 0), pivotY: 14, roll: DEG * (148 + 19 * kick) },
            pelvis: { y: 13, z: -13 }, chest: { y: 13, z: 10 },
            head: { x: 2, y: 10, z: 24, yaw: -DEG * 42, pitch: DEG * (30 - 11 * kick),
                roll: DEG * (-74 - 9 * kick) },
            earL: { pitch: DEG * 19 }, earR: { pitch: DEG * 24 },
            legFL: { x: 11, y: -17 - 7 * kick, z: 23, curl: .92 },
            legFR: { x: -9, y: -17 + 7 * kick, z: 19, curl: .92 },
            legBL: { x: 14, y: -8 + 5 * kick, z: -3, curl: .68 },
            legBR: { x: -13, y: -9 - 5 * kick, z: -6, curl: .71 },
            tail: { side: DEG * -22, lift: 0, curlUp: 0, curlSide: DEG * (-42 + 18 * kick) },
            eyes: { happy: 1 }, mouth: { open: .20 + .15 * kick },
            fx: { hearts: 1, purr: .6 },
        });
        const pose = CatPose.lerp(stand(t, {}), lying, flop);
        pose.root.pivotY = 14;
        // Clear the tucked paws while the weight rolls over the shoulder.
        pose.root.y = 9 * sin(Math.PI * flop);
        pose.fx.phase = 2 * t;
        return pose;
    }

    function sad(t) {
        const droop = hold(t, .07, .49, .85, 1);
        const sigh = bump(t, .58, .18);
        return sit(t, {
            chest: { y: 33 - 9 * droop, z: 4 + 2 * droop },
            head: { y: 63 - 19 * droop - 3 * sigh, z: 12 + 7 * droop, yaw: DEG * 38,
                pitch: DEG * 24 * droop, roll: -DEG * 10 * droop },
            earL: { splay: DEG * 40 * droop, pitch: DEG * 22 * droop },
            earR: { splay: DEG * 40 * droop, pitch: DEG * 22 * droop },
            eyes: { open: 1 - .33 * droop - .65 * sigh, lookY: -.7 + 1.65 * ss(.58, .78, t) },
            tail: { side: DEG * 106, curlSide: DEG * 126, curlUp: 0 },
        });
    }

    // Parabolic flight with separate compression before takeoff and on contact.
    function arc(t, start, end) {
        const u = (t - start) / (end - start);
        return Math.max(0, 4 * u * (1 - u));
    }

    function bounce(t) {
        const out = arc(t, .17, .46), back = arc(t, .56, .85);
        const jump = out + back;
        const land = bump(t, .14, .07) + bump(t, .51, .07) + bump(t, .88, .07);
        return stand(t, {
            root: { ...offset(29 * hold(t, .14, .49, .53, .88), 0, 26 * jump),
                squash: 1 - .19 * land, roll: DEG * 15 * (back - out), pivotY: 19 },
            head: { yaw: DEG * (33 + 19 * (out - back)), pitch: DEG * -9 * jump, y: 53 - 5 * land },
            legFL: { x: 10 + 9 * out, y: 14 * back + 5 * out, z: 17 + 9 * jump, curl: .7 * jump },
            legFR: { x: -10 - 9 * back, y: 14 * out + 5 * back, z: 17 + 9 * jump, curl: .7 * jump },
            legBL: { y: 9 * out, z: -17 - 5 * jump }, legBR: { y: 9 * back, z: -17 - 5 * jump },
            tail: { lift: DEG * 63, curlSide: DEG * 65 * (back - out) },
            eyes: { happy: jump }, mouth: { open: .5 * jump },
            shadow: { scale: 1 - .28 * jump, alpha: 1 - .5 * jump },
        });
    }

    function rub(t) {
        const close = win(t, .05, .98, .17);
        const cheek = close * sin(TAU * (1.6 * t - .16));
        return sit(t, {
            chest: { x: 5 * cheek, y: 33 - 5 * close, z: 4 + 6 * close },
            head: { x: 13 * cheek, y: 63 - 12 * close + 7 * Math.abs(cheek), z: 12 + 10 * close,
                yaw: DEG * (35 - 20 * cheek), roll: DEG * 31 * cheek, pitch: -DEG * 12 * close },
            earL: { splay: DEG * 28 * Math.max(0, cheek) },
            earR: { splay: DEG * 28 * Math.max(0, -cheek) },
            eyes: { happy: close, open: 1 - .82 * close },
            fx: { purr: close, hearts: .7 * close, phase: 1.7 * t },
        });
    }

    function stalk(t) {
        const low = ss(.03, .38, t);
        const wiggle = win(t, .21, 1, .19) * sin(TAU * (2 * t + 2 * t * t));
        return stand(t, {
            pelvis: { x: 5 * wiggle, y: 28 - 5 * low, z: -16 - 4 * low, roll: DEG * 9 * wiggle },
            chest: { y: 30 - 16 * low, z: 14 - 5 * low },
            head: { y: 53 - 25 * low, z: 23 + 2 * low, yaw: DEG * 13, pitch: DEG * 4 },
            earL: { pitch: DEG * 22 * low }, earR: { pitch: DEG * 22 * low },
            legFL: { x: 12, z: 18 + 11 * low }, legFR: { x: -12, z: 18 + 9 * low },
            tail: { lift: DEG * (50 - 32 * low), side: DEG * 18 * wiggle, curlUp: DEG * 18,
                curlSide: DEG * 38 * cos(TAU * (2 * t + 2 * t * t)) },
            eyes: { open: 1 + .19 * low, lookY: -.59 * low },
        });
    }

    function pounce(t) {
        const jump = arc(t, .21, .62);
        const flight = hold(t, .17, .34, .57, .70);
        const reach = hold(t, .22, .48, .76, .99);
        const land = bump(t, .66, .09);
        return CatPose.merge(stalk(1), {
            root: { ...offset(0, 32 * ss(.18, .66, t) - 8 * ss(.01, .20, t), 21 * jump), squash: 1 - .22 * land },
            pelvis: { y: 23 + 7 * jump, z: -20 - 4 * jump },
            chest: { y: 14 + 17 * flight, z: 9 + 9 * reach },
            head: { y: 28 + 16 * flight - 5 * land, z: 25 + 9 * reach, pitch: DEG * (6 + 11 * reach) },
            legFL: { x: 9, y: 17 * flight, z: 29 + 23 * reach },
            legFR: { x: -9, y: 14 * flight, z: 27 + 22 * reach },
            legBL: { y: 11 * flight, z: -17 - 21 * jump },
            legBR: { y: 9 * flight, z: -17 - 18 * jump },
            tail: { lift: DEG * (20 - 24 * flight + 19 * land), curlUp: DEG * 13, curlSide: DEG * 14 },
            shadow: { scale: 1 - .24 * jump, alpha: 1 - .46 * jump },
            eyes: { open: 1.2 - 1.18 * land },
            fx: { impactL: land, impactR: land },
        });
    }

    function miss(t) {
        const dazed = win(t, .04, .86, .15);
        const rise = ss(.13, .34, t);
        const pose = CatPose.lerp(pounce(1), sit(t, {}), ss(.70, 1, t));
        pose.head.y += 16 * rise * (1 - ss(.66, .92, t));
        pose.head.yaw += DEG * 28 * rise * (1 - ss(.70, 1, t));
        pose.head.pitch -= DEG * 12 * rise * (1 - ss(.70, 1, t));
        pose.head.roll += DEG * 19 * bump(t, .54, .26);
        pose.eyes.open = 1.24 - 1.2 * bump(t, .60, .065);
        pose.eyes.lookY = .85 * rise;
        pose.mouth.open = .48 * dazed;
        pose.fx.stars = dazed;
        pose.fx.phase = 1.5 * t;
        return pose;
    }

    function combo(t) {
        // Each strike includes the raised paw, contact burst and recoil.
        const hits = (u, width = .12) => bump(u, .23, width) + bump(u, .61, width);
        const left = hits(t), right = hits(t - .19);
        const pose = stand(t, {
            chest: { x: 4 * (left - right), y: 24 - 4 * (left + right), z: 17 },
            head: { y: 44 - 5 * (left + right), z: 26, yaw: DEG * 12, pitch: DEG * 13,
                roll: DEG * 9 * (left - right) },
            earL: { pitch: DEG * 24 }, earR: { pitch: DEG * 24 },
            tail: { curlSide: DEG * 49 * (right - left) },
            fx: { impactL: hits(t - .02, .085), impactR: hits(t - .21, .085) },
        });
        for (const [leg, sign, time] of [[pose.legFL, 1, t], [pose.legFR, -1, t - .19]]) {
            const lift = hits(time + .11);
            leg.x = sign * (10 - 5 * hits(time));
            leg.y = 23 * lift;
            leg.z = 17 + 30 * hits(time) + 6 * lift;
            leg.curl = .85 * lift;
        }
        return pose;
    }

    function chaseTail(t) {
        // Two complete turns, then the paws plant before the head catches
        // up. Give the wobble its own time rather than fading out mid-turn.
        const turn = ss(.035, .49, t);
        const bend = hold(t, .01, .14, .38, .51);
        const pose = CatClips.clips.run.pose((turn * 6) % 1, 0);
        const angle = 2 * TAU * turn;
        CatPose.merge(pose, {
            root: offset(10 * (1 - cos(angle)), 10 * sin(angle)),
            chest: { x: 5 * bend, roll: -DEG * 16 * bend },
            head: { x: 15 * bend, z: 24, yaw: DEG * (21 + 75 * bend), pitch: DEG * 11 * bend },
            tail: { lift: DEG * 36, side: DEG * 49 * bend, curlSide: DEG * (99 + 17 * sin(2 * angle)) * bend,
                curlUp: DEG * 9 },
            eyes: { lookX: bend },
        });
        const dizzy=hold(t,.43,.52,.82,.93);
        const sway=sin((t-.45)*TAU*5.5)*hold(t,.41,.5,.66,.97);
        const recover=bump(t,.92,.036);
        const seated=sit(t,{
            chest:{x:5*sway, y:34-6*dizzy, roll:-.18*sway},
            head:{x:10*sway, y:63-12*dizzy-4*recover, z:13+5*dizzy,
                yaw:.4-.22*sway, roll:.12-.46*sway, pitch:.15*dizzy+.2*recover},
            earL:{splay:.42*dizzy}, earR:{splay:.33*dizzy},
            eyes:{open:1-.92*recover}, tail:{side:.5*sway},
        });
        const result=CatPose.lerp(pose,seated,ss(.42,.55,t));
        // Keep the unwrapped rotation and the orbit clock continuous through
        // the pose crossfade. Both are sampled by the native sprite baker.
        result.root.yaw=angle;
        result.eyes.dizzy=result.fx.stars=dizzy;
        result.eyes.phase=TAU*7*t;
        result.fx.phase=t*3;
        return result;
    }

    function sulk(t) {
        const sag = ss(.08, .44, t);
        const slump = ss(.35, .56, t);
        const sigh = bump(t, .70, .17);
        return stand(t, {
            pelvis: { y: 28 - 15 * sag },
            chest: { y: 30 - 17 * sag - 2 * sigh },
            head: { y: 53 - 22 * sag - 13 * slump, z: 23 + 5 * sag, yaw: DEG * 29, roll: -DEG * 17 * slump },
            earL: { splay: DEG * 32 * sag }, earR: { splay: DEG * 27 * sag },
            legFL: { x: 10 + 6 * sag, z: 17 + 23 * sag }, legFR: { x: -10 - 6 * sag, z: 17 + 20 * sag },
            legBL: { z: -17 - 18 * sag }, legBR: { z: -17 - 17 * sag },
            tail: { lift: DEG * (50 - 64 * sag), curlUp: DEG * (40 - 39 * sag), curlSide: DEG * 33 * sigh },
            eyes: { open: 1 - .76 * sag - .23 * sigh }, mouth: { open: .48 * sigh },
        });
    }

    function peek(t) {
        const peek = .52 * win(t, .08, .41, .13) + hold(t, .42, .61, .82, .98);
        return CatPose.merge(stalk(1), {
            chest: { x: 7 * peek, y: 14 + 11 * peek },
            head: { x: 16 * peek, y: 28 + 22 * peek, z: 22, yaw: DEG * (24 + 19 * peek),
                roll: -DEG * 24 * peek },
            legFL: { x: 13 + 5 * peek, z: 24 },
            earL: { splay: DEG * 24 * bump(t, .72, .07) },
            eyes: { open: .78 + .46 * peek, lookX: .85, lookY: .74 },
            tail: { lift: DEG * -8, curlUp: 0, curlSide: DEG * 26 * peek },
        });
    }

    globalThis.CatFeel = {
        tilt, blink, ears, tail, look, sniff, happy, angry, scared, curious, annoyed, cuddle, sad, bounce,
        rub, stalk, pounce, miss, combo, chaseTail, sulk, peek,
    };
})();
