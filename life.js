(() => {
    'use strict';

    const { CatPose, CatClips } = globalThis;
    const { DEG, TAU, ss: ease, bump, mix } = CatClips.tools;
    const base = (name, t) => CatClips.clips[name].pose(t, 0);
    const tune = CatPose.merge;
    const blend = CatPose.lerp;
    const rad = (degrees) => degrees * DEG;

    function section(t, first, last) {
        return ease(first, last, t);
    }

    function hold(t, riseStart, riseEnd, fallStart, fallEnd) {
        return section(t, riseStart, riseEnd) * (1 - section(t, fallStart, fallEnd));
    }

    // Raise the paw to the muzzle first. A wash continues the same arc up to the ear.
    function pawToFace(t, lift, stroke, wipe = 0) {
        const seated = base('sit', t);
        const pose = tune(base('sit', t), {
            chest: { x: -3, y: 30 + 2 * wipe, z: 6 },
            head: { x: 0, y: 51 - 4 * stroke - 4 * wipe, z: 14 - wipe, yaw: rad(28 - 8 * wipe),
                pitch: rad(5 + 5 * stroke - 3 * wipe), roll: rad(-9 - 10 * wipe) },
            earL: { splay: rad(7 + 20 * wipe), pitch: rad(11 * wipe) },
            legFL: { x: 13 + 7 * wipe, y: 24 + 4 * stroke + 23 * wipe, z: 33 - 3 * wipe, curl: .68 },
            legFR: { x: -9, z: 19 },
            eyes: { open: .53 - .51 * Math.max(stroke, wipe), lookY: -.6 },
            mouth: { open: .35 * stroke },
            tail: { curlSide: seated.tail.curlSide + rad(10 * stroke) },
        });
        return blend(seated, pose, lift);
    }

    function lick(t) {
        const lift = hold(t, .04, .22, .82, .98);
        const stroke = bump(t, .29, .075) + bump(t, .47, .07) + bump(t, .65, .09);
        return pawToFace(t, lift, stroke);
    }

    function wash(t) {
        const lift = hold(t, .03, .18, .88, 1);
        const lickPaw = bump(t, .22, .067) + .85 * bump(t, .61, .055);
        const swipe = (start, top, end) => section(t, start, top) * (1 - section(t, top, end));
        const wipe = swipe(.27, .35, .45) + .92 * swipe(.43, .51, .60)
            + .95 * swipe(.65, .72, .81) + .85 * swipe(.78, .84, .91);
        return pawToFace(t, lift, lickPaw, wipe);
    }

    function scratch(t) {
        const seated = base('sit', t);
        const lean = hold(t, .02, .27, .75, .98);
        const kicks = bump(t, .31, .037) + bump(t, .40, .037) + bump(t, .49, .037)
            + bump(t, .58, .037) + bump(t, .67, .04) + .65 * bump(t, .76, .036);
        const pose = tune(base('sit', t), {
            pelvis: { x: 4, y: 15, z: -8, roll: rad(-9) },
            chest: { x: -5, y: 20, z: 8, roll: rad(12) },
            head: { x: -3, y: 41 - 2 * kicks, z: 14, yaw: rad(22), pitch: rad(9), roll: rad(-44 + 5 * kicks) },
            earL: { splay: rad(17 + 25 * kicks), pitch: rad(29 - 11 * kicks) },
            earR: { splay: rad(8), pitch: rad(14) },
            legFL: { x: 9, z: 19 },
            legFR: { x: -14, z: 19 },
            legBL: { x: 32 - 3 * kicks, y: 16 + 15 * kicks, z: -3 + 4 * kicks, curl: .28 - .05 * kicks },
            legBR: { x: -19, z: 4 },
            eyes: { open: .48 - .46 * kicks },
            tail: { side: rad(127), curlSide: rad(-111 + 19 * kicks) },
        });
        return blend(seated, pose, lean);
    }

    function groom(t) {
        const seated = base('sit', t);
        const lean = hold(t, .04, .26, .78, .99);
        const stroke = bump(t, .32, .06) + bump(t, .46, .06) + bump(t, .61, .067) + .8 * bump(t, .75, .063);
        const pose = tune(base('sit', t), {
            pelvis: { x: 6, y: 15, z: -5, roll: rad(25) },
            chest: { x: -9, y: 26, z: 3, roll: rad(18) },
            head: { x: -10 + 3 * stroke, y: 45 - 6 * stroke, z: 21 - 2 * stroke, yaw: rad(51 + 15 * stroke),
                pitch: rad(13 + 12 * stroke), roll: rad(-10) },
            earL: { pitch: rad(18), splay: rad(14) },
            earR: { pitch: rad(25), splay: rad(9) },
            legFL: { x: 3, z: 15, curl: .3 },
            legFR: { x: -14, z: 13 },
            legBL: { x: 29, y: 41 - 2 * stroke, z: -7, curl: .06 },
            legBR: { x: -6, z: 19 },
            eyes: { open: .32 - .28 * stroke, lookY: -.8 },
            mouth: { open: .22 * stroke },
            tail: { lift: rad(-2), side: rad(90), curlSide: rad(-61 - 10 * stroke) },
        });
        return blend(seated, pose, lean);
    }

    function knead(t) {
        const weight = hold(t, .05, .19, .85, .99);
        const phase = TAU * (4.2 * t + .03 * Math.sin(TAU * t));
        const step = Math.sin(phase);
        const left = (.5 + .5 * step) ** 2 * weight;
        const right = (.5 - .5 * step) ** 2 * weight;
        return tune(base('idle', t), {
            pelvis: { y: 20, z: -12, roll: rad(3 * step) * weight },
            chest: { x: 2.3 * step * weight, y: 22 - 2.8 * Math.abs(step) * weight, z: 13,
                roll: rad(7 * step) * weight },
            head: { x: 2.5 * step * weight, y: 36 - 2.9 * Math.abs(step) * weight, z: 23,
                yaw: rad(9), pitch: rad(16), roll: rad(-5 * step) * weight },
            legFL: { x: 12 - 2 * left, y: 9 * left, z: 26 - 6 * left, curl: .88 * left },
            legFR: { x: -12 + 2 * right, y: 9 * right, z: 26 - 6 * right, curl: .88 * right },
            legBL: { x: 12, z: -12 },
            legBR: { x: -12, z: -12 },
            tail: { lift: rad(12), side: rad(32), curlUp: rad(8), curlSide: rad(23), wave: .08, phase: TAU * t },
            eyes: { open: .54 - .31 * bump(t, .62, .12), lookY: -.48 },
        });
    }

    function loaf(t) {
        const breath = .5 - .5 * Math.cos(TAU * 1.5 * Math.max(0, t - .3));
        const left = section(t, .25, .48);
        const right = section(t, .13, .34);
        const settle = section(t, .08, .49);
        return tune(base('sleep', 0), {
            root: { squash: .91 + .025 * breath },
            pelvis: { x: 0, y: 14 + breath, z: -12 },
            chest: { x: 0, y: 17 - 3 * settle + 1.1 * breath, z: 7 },
            head: { x: -.9, y: 38 - 5 * settle + 1.1 * breath, z: 15, yaw: rad(22), pitch: rad(1), roll: rad(-3) },
            earL: { pitch: rad(5), splay: rad(7 + 5 * bump(t, .78, .03)) },
            earR: { pitch: rad(4), splay: rad(6) },
            legFL: { x: mix(11, 6, left), y: 3 * bump(t, .37, .12), z: mix(20, 6, left), curl: .98 * left },
            legFR: { x: mix(-11, -6, right), y: 3 * bump(t, .23, .11), z: mix(20, 6, right), curl: .98 * right },
            legBL: { x: 12, z: -7, curl: .85 },
            legBR: { x: -12, z: -8, curl: .85 },
            tail: { lift: rad(-3), side: rad(103), curlUp: 0, curlSide: rad(121 + 4 * breath) },
            eyes: { open: .8 - .47 * settle - .31 * bump(t, .68, .12) },
            fx: { zzz: 0 },
        });
    }

    function yawn(t) {
        const seated = base('sit', t);
        const jaw = hold(t, .15, .47, .60, .86);
        const inhale = bump(t, .20, .13);
        const exhale = bump(t, .82, .15);
        const raise = .40 * inhale + jaw - .26 * exhale;
        seated.chest.y += 6 * raise;
        seated.chest.z += 2 * raise;
        seated.head.y += 8 * raise;
        seated.head.z += 3 * raise;
        seated.head.yaw += rad(8 * jaw);
        seated.head.pitch -= rad(20 * raise);
        seated.head.roll *= 1 - .76 * jaw;
        seated.earL.splay += rad(25 * jaw);
        seated.earR.splay += rad(21 * jaw);
        seated.earL.pitch += rad(24 * jaw);
        seated.earR.pitch += rad(22 * jaw);
        seated.eyes.open *= 1 - .98 * Math.max(.70 * inhale, jaw, .85 * exhale);
        seated.mouth.open = 1.12 * jaw;
        return seated;
    }

    function curl(t) {
        const breath = .5 - .5 * Math.cos(TAU * t);
        return tune(base('sleep', t), {
            root: { squash: .96 + .025 * breath },
            pelvis: { x: 5, y: 12 + breath, z: -13 },
            chest: { x: -8, y: 11 + 1.35 * breath, z: 6 },
            head: { x: -3, y: 17 + .7 * breath, z: 15, yaw: rad(93), pitch: rad(19), roll: rad(16) },
            earL: { pitch: rad(13), splay: rad(12 + 11 * bump(t, .68, .035)) },
            earR: { pitch: rad(16), splay: rad(9) },
            legFL: { x: 9, z: 3, curl: 1 },
            legFR: { x: -11, z: 10, curl: 1 },
            legBL: { x: 13, z: -1, curl: .98 },
            legBR: { x: -6, z: -7, curl: .98 },
            tail: { lift: rad(-8), side: rad(73), curlUp: rad(5), curlSide: rad(155 + 6 * breath) },
            shadow: { scale: 1.02 },
            fx: { zzz: .72, phase: t },
        });
    }

    function sideNap(t) {
        const breath = .5 - .5 * Math.cos(TAU * t);
        return tune(base('sleep', t), {
            root: { pivotY: 16, roll: rad(68), squash: 1 + .025 * breath },
            pelvis: { x: 2, y: 15 + breath, z: -17, roll: rad(3) },
            chest: { x: -1, y: 17 + 1.2 * breath, z: 10, roll: rad(-4) },
            head: { x: -3, y: 21 + .65 * breath, z: 24, yaw: rad(20), pitch: rad(13), roll: rad(-31) },
            earL: { pitch: rad(15), splay: rad(15 + 7 * bump(t, .69, .045)) },
            earR: { pitch: rad(21), splay: rad(10) },
            legFL: { x: 8, y: 4, z: 29, curl: .48 },
            legFR: { x: -9, y: -1, z: 40, curl: .17 },
            legBL: { x: 8, y: 1, z: -2, curl: .35 },
            legBR: { x: -9, y: -9, z: -6, curl: .16 },
            tail: { lift: rad(-24), side: rad(-14), curlUp: rad(-76), curlSide: rad(-28 + 4 * breath) },
            shadow: { scale: 1.04 },
            fx: { zzz: .83, phase: t },
        });
    }

    function belly(t) {
        const breath = .5 - .5 * Math.cos(TAU * t);
        return tune(base('sleep', t), {
            root: { pivotY: 12, roll: rad(180), yaw: rad(-8), squash: 1 - .035 * breath },
            pelvis: { x: 0, y: 10 - .9 * breath, z: -16 },
            chest: { x: 0, y: 10 - breath, z: 11 },
            head: { x: -2, y: 7, z: 31, yaw: rad(-38), pitch: rad(12), roll: rad(-28) },
            earL: { pitch: rad(18), splay: rad(13 + 7 * bump(t, .62, .06)) },
            earR: { pitch: rad(19), splay: rad(17) },
            legFL: { x: 11, y: -22 - 1.2 * breath, z: 16, curl: .97 },
            legFR: { x: -14, y: -22 - 2.2 * breath, z: 19, curl: .93 },
            legBL: { x: 6, y: -19, z: -8, curl: .67 },
            legBR: { x: -17, y: -17, z: -5, curl: .79 },
            tail: { lift: rad(25), side: rad(-26), curlUp: 0, curlSide: rad(34 + 4 * breath) },
            shadow: { scale: 1.07 },
            fx: { zzz: .73, phase: t },
        });
    }

    function stretchWake(t) {
        const sleep = curl(0);
        const rise = tune(base('sleep', 0), {
            pelvis: { x: 0, y: 14, z: -14 },
            chest: { x: 0, y: 19, z: 13 },
            head: { x: 0, y: 36, z: 22, yaw: rad(22), pitch: rad(12), roll: 0 },
            legFL: { x: 9, z: 25, curl: .15 },
            legFR: { x: -9, z: 24, curl: .16 },
            legBL: { x: 13, z: -9, curl: .4 },
            legBR: { x: -13, z: -10, curl: .5 },
            tail: { lift: rad(1), side: rad(75), curlSide: rad(60) },
            eyes: { open: .50 },
            fx: { zzz: 0 },
        });
        const reach = base('stretch', .6 * t);
        reach.chest.y = 12;
        reach.head.y = 24;
        reach.head.pitch = rad(10);
        reach.legFL.z = 46;
        reach.legFR.z = 41;
        reach.tail.lift = rad(80);
        reach.eyes.open = .22;

        const tilt = section(t, .09, .32);
        const lengthen = section(t, .32, .64);
        const stand = section(t, .72, 1);
        let pose = blend(blend(sleep, rise, tilt), reach, lengthen);
        pose = blend(pose, base('idle', t), stand);
        pose.head.y += 2.4 * bump(t, .36, .09);
        pose.legFL.y += 3.6 * bump(t, .36, .075);
        pose.legFR.y += 3.2 * bump(t, .43, .078);
        pose.eyes.open *= 1 - .77 * bump(t, .73, .072);
        pose.fx.zzz = .72 * (1 - section(t, .04, .17));
        return pose;
    }

    function dream(t) {
        const pose = sideNap(t);
        const paw = bump(t, .31, .035) + .67 * bump(t, .37, .028) + .85 * bump(t, .58, .046);
        const hind = .62 * bump(t, .39, .036) + bump(t, .61, .031) + .56 * bump(t, .68, .037);
        pose.legFL.x += 4 * paw;
        pose.legFL.y -= 7 * paw;
        pose.legFL.z += 7 * paw;
        pose.legFL.curl += .50 * paw;
        pose.legBL.x += 3 * hind;
        pose.legBL.y -= 5 * hind;
        pose.legBL.z -= 6 * hind;
        pose.earL.pitch += rad(27 * paw);
        pose.earR.splay += rad(12 * hind);
        pose.head.roll -= rad(6 * paw);
        pose.mouth.open = .07 * bump(t, .44, .045);
        pose.tail.curlSide += rad(25 * hind - 10 * paw);
        return pose;
    }

    function oppositeSide(pose) {
        pose.root.roll = TAU - pose.root.roll;
        pose.head.yaw *= -1;
        pose.head.roll *= -1;
        for (const part of ['pelvis', 'chest', 'head']) pose[part].x *= -1;
        for (const part of ['pelvis', 'chest']) pose[part].roll *= -1;
        for (const [left, right] of [['legFL', 'legFR'], ['legBL', 'legBR']]) {
            [pose[left], pose[right]] = [pose[right], pose[left]];
            pose[left].x *= -1;
            pose[right].x *= -1;
        }
        [pose.earL, pose.earR] = [pose.earR, pose.earL];
        pose.tail.side *= -1;
        pose.tail.curlSide *= -1;
        return pose;
    }

    function turnOver(t) {
        const firstSide = sideNap(0);
        const otherSide = oppositeSide(sideNap(0));
        const back = belly(0);
        const rise = section(t, .12, .50);
        const fall = section(t, .50, .85);
        const pose = blend(blend(firstSide, back, rise), otherSide, fall);
        const push = hold(t, .10, .35, .64, .82);
        // Keep the face tipped as the body crosses its back, then let the cheek settle.
        const tuck = bump(t, .31, .19);
        pose.head.pitch += rad(21 * tuck - 24 * fall);
        pose.head.yaw += rad(15 * tuck + 10 * fall);
        pose.head.roll = mix(firstSide.head.roll, back.head.roll, section(t, .08, .54));
        pose.head.roll = mix(pose.head.roll, otherSide.head.roll, section(t, .55, .88));
        pose.head.y += 3 * bump(t, .84, .11);
        pose.root.y += .8 * push;
        pose.legFL.y -= 3 * push;
        pose.legBR.z -= 4 * push;
        pose.eyes.open = .23 * bump(t, .12, .085);
        pose.fx.zzz *= 1 - .9 * push;
        pose.fx.phase = t;
        return pose;
    }

    function cover(t) {
        const pose = sideNap(t);
        const touch = hold(t, .09, .33, .79, .98);
        const squeeze = bump(t, .40, .09) + .48 * bump(t, .69, .08);
        pose.legFL.x = mix(pose.legFL.x, 10 - 2 * squeeze, touch);
        pose.legFL.y = mix(pose.legFL.y, 18 - 2 * squeeze, touch);
        pose.legFL.z = mix(pose.legFL.z, 41, touch);
        pose.legFL.curl = mix(pose.legFL.curl, .58, touch);
        pose.head.yaw -= rad(11 * touch);
        pose.head.roll += rad(11 * touch);
        pose.head.pitch += rad(8 * touch);
        pose.earL.splay += rad(9 * squeeze);
        pose.fx.zzz *= 1 - .42 * touch;
        return pose;
    }

    globalThis.CatLife = {
        lick, wash, scratch, groom, knead, loaf, yawn, stretchWake,
        curl, sideNap, belly, dream, turnOver, cover,
    };
})();
