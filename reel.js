(function () {
  var anchor = document.getElementById('about');
  if (!anchor || document.getElementById('reel')) return;
  var host = anchor.closest('.band') || anchor;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var EO = 'cubic-bezier(.16,1,.3,1)';
  var EI = 'cubic-bezier(.7,0,.84,0)';
  var EP = 'cubic-bezier(.34,1.56,.64,1)';

  var st = document.createElement('style');
  st.textContent = `
#reel{max-width:1100px}
.rl-wrap{position:relative;perspective:1500px;border:2px solid #0b0b12;border-radius:28px;overflow:hidden;background:#07070c;box-shadow:8px 8px 0 #ff2fa6;height:clamp(470px,64vw,580px);touch-action:pan-y;user-select:none;-webkit-user-select:none}
.rl-world{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform}
.rl-scene{position:absolute;inset:0;transform-style:preserve-3d;backface-visibility:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-family:'Inter',sans-serif;will-change:transform,opacity}
.rl-scene{isolation:isolate;overflow:hidden}
.rl-scene::before{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;opacity:.16;background:linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px);background-size:36px 36px;mask-image:linear-gradient(135deg,#000,transparent 78%)}
.rl-scene::after{content:"";position:absolute;z-index:4;inset:-60% -35%;pointer-events:none;background:linear-gradient(112deg,transparent 42%,rgba(255,255,255,.15) 49%,rgba(255,255,255,.035) 53%,transparent 60%);transform:translateX(-70%) rotate(8deg);animation:rlSheen 6s ease-in-out infinite}
@keyframes rlSheen{0%,55%{transform:translateX(-70%) rotate(8deg)}100%{transform:translateX(70%) rotate(8deg)}}
.rl-scene.rl-fold-in{transform-origin:50% 0%;backface-visibility:hidden}
.rl-scene.rl-fold-out{transform-origin:50% 100%;backface-visibility:hidden}
.rl-z{z-index:2}
.rl-fx-layer{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none;transform-style:preserve-3d;contain:paint}
.rl-fx-bloom{position:absolute;width:48vmin;height:48vmin;border-radius:50%;filter:blur(28px);opacity:.2;mix-blend-mode:screen;animation:rlBloom 7s ease-in-out infinite alternate}
.rl-fx-ring{position:absolute;width:min(70vw,520px);aspect-ratio:1;border:1px solid rgba(255,255,255,.26);border-radius:50%;box-shadow:0 0 32px rgba(0,194,255,.22),inset 0 0 32px rgba(255,47,166,.12);animation:rlRing 9s linear infinite}
.rl-fx-ring:before,.rl-fx-ring:after{content:"";position:absolute;inset:9%;border:1px dashed rgba(255,255,255,.2);border-radius:50%}
.rl-fx-ring:after{inset:22%;border-style:solid;opacity:.55}
.rl-fx-scan{position:absolute;left:0;right:0;height:1px;top:-5%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.7),transparent);box-shadow:0 0 14px rgba(0,194,255,.8);animation:rlScan 4.8s ease-in-out infinite}
.rl-fx-particle{position:absolute;width:var(--p,5px);height:var(--p,5px);border-radius:50%;background:var(--c,#fff);box-shadow:0 0 12px var(--c,#fff);opacity:0;animation:rlFloat var(--d,4s) ease-in-out infinite;animation-delay:var(--delay,0s)}
.rl-fx-streak{position:absolute;width:34%;height:1px;background:linear-gradient(90deg,transparent,var(--c,#fff),transparent);filter:drop-shadow(0 0 5px var(--c,#fff));transform:rotate(var(--r,0deg));animation:rlStreak 3.6s ease-in-out infinite}
.rl-fx-grid{position:absolute;inset:0;opacity:.2;background:linear-gradient(rgba(255,255,255,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.18) 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(ellipse at center,#000,transparent 75%)}
.rl-fx-glint{position:absolute;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.22) 49%,transparent 61%);transform:translateX(-120%);animation:rlGlint 5.2s ease-in-out infinite}
@keyframes rlBloom{to{transform:translate3d(12%,8%,30px) scale(1.22);opacity:.34}}
@keyframes rlRing{to{transform:rotate(360deg) scale(1.06)}}
@keyframes rlScan{0%,100%{top:-5%;opacity:0}15%,75%{opacity:.75}90%{top:105%;opacity:0}}
@keyframes rlFloat{0%,100%{transform:translate3d(0,14px,0) scale(.55);opacity:0}35%,65%{opacity:.9}50%{transform:translate3d(16px,-24px,60px) scale(1.15)}}
@keyframes rlStreak{0%,100%{opacity:0;transform:translateX(-35%) rotate(var(--r,0deg))}35%,65%{opacity:.85}80%{transform:translateX(35%) rotate(var(--r,0deg));opacity:0}}
@keyframes rlGlint{0%,48%{transform:translateX(-120%)}78%,100%{transform:translateX(120%)}}
@media(prefers-reduced-motion:reduce){.rl-fx-layer *,.rl-fx-layer{animation:none!important}}
@media(prefers-reduced-motion:reduce){.rl-scene::after{animation:none}}
.rl-z{position:relative;transform-style:preserve-3d;transform:translateZ(var(--z,0px))}
.rl-a{transform-style:preserve-3d}
.s-dark{background:radial-gradient(circle at 18% 22%,rgba(123,44,255,.55),transparent 55%),radial-gradient(circle at 85% 82%,rgba(0,194,255,.4),transparent 55%),#0b0b12;color:#fff}
.s-orange{background:linear-gradient(160deg,#ff6a00 0%,#ff8a2b 45%,#fff 100%);color:#0b0b12}
.s-white{background:linear-gradient(180deg,#fff 0%,#f4ecff 60%,#e3f6ff 100%);color:#0b0b12}
.s-purple{background:linear-gradient(135deg,#5b21ff 0%,#c026d3 55%,#ff2fa6 100%);color:#fff}
.rl-hud{position:absolute;inset:0;z-index:5;pointer-events:none;font:700 .68rem ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#fff;mix-blend-mode:difference}
.rl-top{position:absolute;top:14px;left:18px;right:14px;display:flex;justify-content:space-between;align-items:center}
.rl-ctl{display:flex;align-items:center;gap:10px}
.rl-pause{pointer-events:auto;cursor:pointer;width:30px;height:30px;border-radius:50%;border:1.5px solid #fff;background:none;color:#fff;font-size:.6rem;display:flex;align-items:center;justify-content:center}
.rl-sound{pointer-events:auto;cursor:pointer;border:1px solid rgba(255,255,255,.65);border-radius:999px;background:rgba(0,0,0,.28);color:#fff;padding:6px 9px;font:700 .58rem ui-monospace,Menlo,monospace;letter-spacing:.08em}
.rl-bar{position:absolute;left:18px;right:18px;bottom:6px;display:flex;gap:6px}
.rl-seg{pointer-events:auto;position:relative;flex:1;height:24px;background:none;border:0;padding:0;cursor:pointer}
.rl-seg::before{content:"";position:absolute;left:0;right:0;top:10px;height:4px;border-radius:4px;background:rgba(255,255,255,.35)}
.rl-seg span{position:absolute;left:0;right:0;top:10px;height:4px;border-radius:4px;background:#fff;transform:scaleX(0);transform-origin:left}
.rl-chip{font:600 .72rem ui-monospace,Menlo,monospace;color:#d8c8ff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.25);padding:.35rem .7rem;border-radius:999px;white-space:nowrap}
.rl-term{width:min(84vw,560px);background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.22);border-radius:16px;padding:14px 18px 18px;font:500 clamp(.72rem,2.6vw,.95rem)/1.9 ui-monospace,Menlo,Consolas,monospace;color:#e9ddff;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.rl-dots{display:flex;gap:6px;margin-bottom:8px}
.rl-dots i{width:9px;height:9px;border-radius:50%;background:#ff2fa6}
.rl-dots i:nth-child(2){background:#ff6a00}.rl-dots i:nth-child(3){background:#00c2ff}
.rl-l1,.rl-l2{min-height:1.9em;white-space:pre-wrap;word-break:break-word}
.rl-caret::after{content:"";display:inline-block;width:9px;height:1em;background:#ff2fa6;margin-left:3px;vertical-align:-2px;animation:rlBl .7s steps(1) infinite}
@keyframes rlBl{50%{opacity:0}}
.rl-big{font:900 clamp(2rem,8.5vw,4.2rem)/1 'Outfit',sans-serif;letter-spacing:-.03em;color:#fff;text-align:center}
.rl-gl{display:inline-block;animation:rlGl .8s linear 2 forwards}
@keyframes rlGl{0%{transform:translate(0);text-shadow:none}10%{transform:translate(-5px,2px);text-shadow:4px 0 #00c2ff,-4px 0 #ff2fa6}20%{transform:translate(6px,-2px);text-shadow:-5px 0 #00c2ff,5px 0 #ff2fa6;clip-path:inset(10% 0 55% 0)}30%{transform:translate(-3px,3px);clip-path:inset(58% 0 6% 0)}40%{transform:translate(2px,0);clip-path:none}55%{transform:translate(-6px,-2px);text-shadow:5px 0 #00c2ff,-5px 0 #ff2fa6}70%{transform:translate(3px,1px);clip-path:inset(30% 0 40% 0)}85%{transform:none;clip-path:none}100%{transform:none;text-shadow:2px 0 rgba(0,194,255,.8),-2px 0 rgba(255,47,166,.8)}}
.rl-ext{display:grid;transform-style:preserve-3d}
.rl-lay{grid-area:1/1;font:900 clamp(3.8rem,17vw,9.5rem)/1 'Outfit',sans-serif;letter-spacing:-.04em;color:#3a10b8;transform-style:preserve-3d}
.rl-front{background:linear-gradient(135deg,#ff2fa6 0%,#7b2cff 55%,#00c2ff 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.rl-pill{font:700 .8rem 'Inter',sans-serif;letter-spacing:.14em;text-transform:uppercase;background:#0b0b12;color:#fff;padding:.6rem 1.2rem;border-radius:999px;box-shadow:4px 4px 0 #00c2ff;white-space:nowrap}
.rl-sh{display:block}
.k0{width:var(--s,14px);height:var(--s,14px);border-radius:50%;background:#ff2fa6}
.k1{width:var(--s,18px);height:var(--s,18px);border-radius:50%;border:3px solid #00c2ff}
.k2{width:var(--s,18px);height:var(--s,18px);color:#7b2cff;background:linear-gradient(currentColor,currentColor) center/100% 3px no-repeat,linear-gradient(currentColor,currentColor) center/3px 100% no-repeat}
.k3{width:var(--s,12px);height:var(--s,12px);background:#0b0b12;transform:rotate(45deg)}
.rl-word{font:900 clamp(2.8rem,12.5vw,6rem)/1.02 'Outfit',sans-serif;letter-spacing:-.04em;padding:0 .05em}
.rl-cap{font:600 clamp(.75rem,2.8vw,1rem) ui-monospace,Menlo,monospace;color:#4a4358;min-height:1.4em}
.rl-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;width:min(90vw,860px);transform-style:preserve-3d}
@media(min-width:760px){.rl-grid{grid-template-columns:repeat(4,1fr)}}
.rl-card{background:rgba(255,255,255,.16);border:1.5px solid rgba(255,255,255,.5);border-radius:20px;padding:18px 14px;color:#fff;box-shadow:0 18px 40px rgba(20,0,60,.35)}
.rl-card i{font-size:1.2rem;margin-bottom:12px;display:block}
.rl-lab{display:block;font:700 .68rem 'Inter',sans-serif;letter-spacing:.12em;text-transform:uppercase;opacity:.85;margin-bottom:4px}
.rl-val{display:block;font:800 1.15rem 'Outfit',sans-serif;letter-spacing:-.02em;font-variant-numeric:tabular-nums;word-break:break-word}
@media(min-width:760px){.rl-val{font-size:1.3rem}}
.rl-row{display:flex;align-items:center;justify-content:center;gap:40px}
.rl-side{display:none;max-width:300px}
@media(min-width:760px){.rl-side{display:block}}
.rl-side b{display:block;font:900 clamp(2rem,4vw,3rem)/1.05 'Outfit',sans-serif;letter-spacing:-.03em;margin-bottom:10px}
.rl-side span{font:600 .85rem ui-monospace,Menlo,monospace;color:#4a4358}
.rl-phone{position:relative;width:208px;height:392px;background:#fff;border:7px solid #0b0b12;border-radius:34px;box-shadow:16px 16px 0 rgba(255,47,166,.35);transform-style:preserve-3d;display:flex;flex-direction:column}
.rl-ph-h{display:flex;align-items:center;gap:8px;padding:12px 12px 10px;border-bottom:1px solid #eee;font:700 .78rem 'Inter',sans-serif;color:#0b0b12}
.rl-ph-h i{width:24px;height:24px;border-radius:8px;background:linear-gradient(135deg,#5b21ff,#ff2fa6);display:inline-block}
.rl-msgs{display:flex;flex-direction:column;gap:10px;padding:12px;transform-style:preserve-3d}
.rl-b{font:500 .74rem/1.35 'Inter',sans-serif;padding:.5rem .7rem;border-radius:14px;max-width:150px;background:#f1eefb;color:#0b0b12}
.rl-b.me{background:linear-gradient(120deg,#5b21ff,#e0208f);color:#fff}
.rl-stamp{font:900 1.05rem 'Outfit',sans-serif;letter-spacing:.1em;color:#e0208f;border:3px solid #e0208f;border-radius:8px;padding:.25rem .6rem;background:rgba(255,255,255,.92)}
.rl-chart{width:min(92vw,640px);height:auto;overflow:visible;filter:drop-shadow(0 0 10px rgba(255,47,166,.6))}
.rl-cta{position:relative;display:inline-flex;align-items:center;gap:.5rem;font:700 1rem 'Outfit',sans-serif;color:#fff;background:linear-gradient(120deg,#5b21ff,#e0208f);padding:.9rem 1.6rem;border-radius:14px;box-shadow:0 8px 28px rgba(224,32,143,.5);text-decoration:none}
.rl-cursor{position:absolute;left:50%;top:50%;width:34px;height:42px;z-index:4;pointer-events:none;filter:drop-shadow(0 3px 3px rgba(0,0,0,.65));opacity:0;transform:translate(0,0)}
.rl-coin{position:absolute;width:clamp(54px,10vw,92px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;font:900 clamp(1.5rem,4vw,2.5rem)/1 'Outfit',sans-serif;color:#fff;background:radial-gradient(circle at 30% 24%,#fff6c9 0 4%,#f7c85b 12%,#b87514 42%,#44220a 68%,#f4c75e 74%,#7a4a0b 82%,#ffe7a1 100%);border:2px solid #ffe9a8;box-shadow:0 0 0 5px rgba(255,194,66,.13),0 0 30px rgba(255,190,58,.38),inset 0 0 12px rgba(255,255,255,.65);transform-style:preserve-3d;backface-visibility:visible}
.rl-coin:before{content:"";position:absolute;inset:9%;border:1px solid rgba(255,255,255,.72);border-radius:50%;box-shadow:inset 0 0 10px rgba(255,255,255,.28)}
.rl-coin:after{content:"";position:absolute;inset:0;border-radius:50%;background:linear-gradient(115deg,transparent 28%,rgba(255,255,255,.7) 48%,transparent 63%);animation:rlCoinShine 3.4s ease-in-out infinite}
@keyframes rlCoinShine{0%,55%{transform:translateX(-85%)}100%{transform:translateX(85%)}}
.rl-brand-hud{position:absolute;inset:18px;z-index:2;pointer-events:none;border:1px solid rgba(255,255,255,.13);border-radius:18px;opacity:.8}
.rl-brand-hud:before,.rl-brand-hud:after{content:"";position:absolute;width:28px;height:28px;border-color:rgba(255,255,255,.65);border-style:solid}
.rl-brand-hud:before{left:-1px;top:-1px;border-width:2px 0 0 2px;border-radius:8px 0 0}
.rl-brand-hud:after{right:-1px;bottom:-1px;border-width:0 2px 2px 0;border-radius:0 0 8px}
.rl-hud-label{position:absolute;left:30px;bottom:30px;font:700 9px ui-monospace,Menlo,monospace;letter-spacing:.2em;color:rgba(255,255,255,.52);text-transform:uppercase;pointer-events:none}
.rl-shock{position:absolute;width:90px;height:90px;border:2px solid rgba(255,255,255,.85);border-radius:50%;pointer-events:none;z-index:3;box-shadow:0 0 24px rgba(0,194,255,.5);animation:rlShock 850ms cubic-bezier(.12,.72,.24,1) both}
@keyframes rlShock{0%{transform:translate(-50%,-50%) scale(.12);opacity:.9}100%{transform:translate(-50%,-50%) scale(4.8);opacity:0}}
.rl-card{backdrop-filter:blur(18px) saturate(1.35);-webkit-backdrop-filter:blur(18px) saturate(1.35)}
.rl-term,.rl-phone{backdrop-filter:blur(14px)}
.rl-cta{transition:filter .25s,box-shadow .25s}
.rl-cta:hover{filter:brightness(1.18);box-shadow:0 0 0 5px rgba(255,255,255,.12),0 12px 38px rgba(224,32,143,.68)}
.rl-word,.rl-big{filter:drop-shadow(0 12px 22px rgba(20,10,60,.18))}
.rl-note{font:500 .65rem ui-monospace,Menlo,monospace;color:#b9b1d6;letter-spacing:.08em;text-align:center}
.rl-sp{display:flex;justify-content:center;border:2px solid #0b0b12;border-radius:28px;padding:28px 18px;box-shadow:8px 8px 0 #ff2fa6}
`;
  document.head.appendChild(st);

  function mk(cls, html, parent, css) {
    var d = document.createElement('div');
    d.className = cls;
    if (html) d.innerHTML = html;
    if (css) d.style.cssText = css;
    if (parent) parent.appendChild(d);
    return d;
  }
  function layer(parent, z, css) {
    var w = mk('rl-z', null, parent, '--z:' + z + 'px;' + (css || ''));
    return mk('rl-a', null, w);
  }
  function fx(node, frames, ms, ease, delay, extra) {
    var o = { duration: ms, easing: ease || EO, delay: delay || 0, fill: 'both' };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return node.animate(frames, o);
  }

  var timers = [];
  function T(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function clearT() { timers.forEach(clearTimeout); timers = []; }

  // ---- node-bound sound effects + scene-relative beat scheduler ----
  // Browsers require a user gesture before audio can play; SFX starts muted.
  var sfxEnabled = false, audioCtx = null, noiseBuffer = null;
  var ambient = null, ambientScene = -1;
  // Final mixed audio tracks are hosted durably on the project's Cloudflare R2 bucket.
  var mixAudio = null, sceneStartedAt = 0;
  var SOUNDTRACK_URL = 'https://vibez-reel-audio.vibecoinonsol.workers.dev/audio/vibez-reel-soundtrack.mp3';
  var SFX_TRACK_URL = 'https://vibez-reel-audio.vibecoinonsol.workers.dev/audio/vibez-reel-sound-effects.mp3';
  var SCENE_OFFSETS = [0];
  function initMixAudio() {
    if (mixAudio) return mixAudio;
    var music = document.createElement('audio'), effects = document.createElement('audio');
    music.preload = effects.preload = 'auto';
    music.src = SOUNDTRACK_URL; effects.src = SFX_TRACK_URL;
    // The soundtrack is one continuous bed: loop it at the end of the full
    // track, never seek/restart it at individual scene transitions.
    music.loop = true; effects.loop = false;
    music.volume = 0.18; effects.volume = 0.96;
    music.setAttribute('aria-hidden', 'true'); effects.setAttribute('aria-hidden', 'true');
    music.style.display = effects.style.display = 'none';
    document.body.appendChild(music); document.body.appendChild(effects);
    mixAudio = { music: music, effects: effects };
    return mixAudio;
  }
  function currentMixOffset() {
    if (idx < 0) return 0;
    return (SCENE_OFFSETS[idx] || 0) + Math.max(0, Math.min(SC[idx].ms, Date.now() - sceneStartedAt)) / 1000;
  }
  function syncMixAudio() {
    if (!sfxEnabled) return;
    var mix = initMixAudio();
    // Start once on the user's sound-toggle gesture, then let both tracks run
    // uninterrupted across every scene. Seeking to a scene offset replayed
    // the soundtrack intro at each scene transition.
    [mix.music, mix.effects].forEach(function (audio) {
      if (audio.paused && !audio.ended) {
        var p = audio.play(); if (p && p.catch) p.catch(function () {});
      }
    });
  }
  function pauseMixAudio() {
    if (!mixAudio) return;
    mixAudio.music.pause(); mixAudio.effects.pause();
  }
  // Soft futuristic synth bed: deliberately restrained beneath the scene effects.
  var AMBIENT_CHORDS = [
    [110, 164.81, 220], [98, 146.83, 196], [130.81, 196, 261.63],
    [123.47, 185, 246.94], [110, 164.81, 220], [146.83, 220, 293.66]
  ];
  function startAmbient() {
    var ctx = initAudio(); if (!ctx || ambient) return;
    if (ctx.state === 'suspended') ctx.resume();
    var master = ctx.createGain(), filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 1050; filter.Q.value = 0.45;
    master.gain.value = 0.0001; master.gain.setTargetAtTime(0.052, ctx.currentTime, 0.9);
    filter.connect(master); master.connect(ctx.destination);
    var voices = [];
    [0,1,2].forEach(function (i) {
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      gain.gain.value = i === 0 ? 0.34 : 0.12;
      osc.frequency.value = AMBIENT_CHORDS[0][i];
      osc.connect(gain); gain.connect(filter); osc.start();
      voices.push(osc);
    });
    var sub = ctx.createOscillator(), subGain = ctx.createGain();
    sub.type = 'sine'; sub.frequency.value = 55; subGain.gain.value = 0.08;
    sub.connect(subGain); subGain.connect(master); sub.start();
    ambient = { master: master, filter: filter, voices: voices, sub: sub, subGain: subGain };
    setAmbientScene(Math.max(0, ambientScene));
  }
  function stopAmbient() {
    if (!ambient || !audioCtx) return;
    var a = ambient; ambient = null;
    a.master.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.18);
    setTimeout(function () {
      a.voices.forEach(function (o) { try { o.stop(); } catch (_) {} });
      try { a.sub.stop(); } catch (_) {}
    }, 900);
  }
  function setAmbientScene(index) {
    ambientScene = index;
    if (!ambient || !audioCtx) return;
    var now = audioCtx.currentTime, chord = AMBIENT_CHORDS[index] || AMBIENT_CHORDS[0];
    ambient.voices.forEach(function (o, i) { o.frequency.setTargetAtTime(chord[i], now, 0.65); });
    ambient.filter.frequency.setTargetAtTime([900,1250,1500,1050,1350,1750][index] || 1100, now, 0.8);
    ambient.sub.frequency.setTargetAtTime([55,49,65.4,61.7,55,73.4][index] || 55, now, 0.8);
  }
  function initAudio() {
    if (audioCtx) return audioCtx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    var length = Math.max(1, Math.floor(audioCtx.sampleRate * 0.28));
    noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return audioCtx;
  }
  function playSfx(kind, volume, playbackRate) {
    if (!sfxEnabled || (mixAudio && kind !== 'type_tick' && kind !== 'imessage' && kind !== 'money_bag' && kind !== 'pc_click')) return;
    var ctx = initAudio(); if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    var now = ctx.currentTime, amp = Math.max(0, Math.min(1.6, (volume == null ? 0.8 : volume) * 1.6)); // +4.1dB SFX lift, headroom retained
    var rate = Math.max(0.5, Math.min(2, playbackRate || 1));
    function env(g, peak, attack, decay) {
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, peak * amp), now + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    }
    function tone(freq, endFreq, wave, peak, duration) {
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = wave || 'triangle';
      osc.frequency.setValueAtTime(Math.max(20, freq * rate), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * rate), now + duration);
      env(g, peak, 0.006, duration);
      osc.connect(g); g.connect(ctx.destination); osc.start(now); osc.stop(now + duration + 0.01);
    }
    function noise(low, high, duration, peak, q) {
      var src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuffer; filter.type = 'bandpass'; filter.Q.value = q || 0.8;
      filter.frequency.setValueAtTime(low, now);
      filter.frequency.exponentialRampToValueAtTime(high, now + duration * 0.8);
      env(g, peak, 0.025, duration);
      src.connect(filter); filter.connect(g); g.connect(ctx.destination);
      src.start(now); src.stop(now + duration + 0.01);
    }
    switch (kind) {
      case 'whoosh': noise(360, 3200, 0.28, 0.09, 0.55); break;
      case 'pc_click': noise(1800, 720, 0.045, 0.12, 1.1); tone(1450, 720, 'square', 0.075, 0.035); break;
      case 'type_tick': tone(1850, 1250, 'square', 0.035, 0.022); break;
      case 'message_send': tone(520, 920, 'sine', 0.11, 0.11); tone(780, 1180, 'sine', 0.055, 0.08); break;
      case 'imessage':
        // Bright three-note iPhone-style incoming-message chime.
        [1318.51, 1567.98, 1760].forEach(function (freq, i) {
          var start = now + i * 0.065, osc = ctx.createOscillator(), g = ctx.createGain();
          osc.type = 'sine'; osc.frequency.setValueAtTime(freq, start);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.095 * amp), start + 0.009);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
          osc.connect(g); g.connect(ctx.destination); osc.start(start); osc.stop(start + 0.205);
        });
        break;
      case 'money_bag':
        // Coin-like cash chime as the ELIGIBLE stamp lands.
        tone(190, 95, 'sine', 0.16, 0.22);
        [987.77, 1318.51, 1760, 2349.32].forEach(function (freq, i) {
          var start = now + i * 0.045, osc = ctx.createOscillator(), g = ctx.createGain();
          osc.type = i === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, start);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.985, start + 0.24);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (0.075 - i * 0.009) * amp), start + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 0.29 + i * 0.025);
          osc.connect(g); g.connect(ctx.destination); osc.start(start); osc.stop(start + 0.34);
        });
        break;
      case 'sparkle': tone(1480, 2100, 'sine', 0.07, 0.18); tone(1980, 2460, 'sine', 0.035, 0.14); break;
      case 'soft_thump': tone(150, 58, 'sine', 0.19, 0.17); break;
      case 'bass_drop': tone(92, 34, 'sine', 0.34, 0.42); tone(54, 28, 'triangle', 0.2, 0.32); noise(90, 900, 0.16, 0.12, 0.45); break;
      case 'key_impact': tone(880, 190, 'triangle', 0.16, 0.13); tone(1320, 620, 'sine', 0.08, 0.075); break;
      case 'stamp_thud': tone(118, 42, 'sine', 0.3, 0.2); noise(110, 520, 0.12, 0.16, 0.7); break;
      case 'ui_pop': tone(720, 1180, 'sine', 0.12, 0.075); break;
      case 'counter_tick': tone(1640, 980, 'sine', 0.07, 0.042); break;
      case 'card_flip': noise(850, 2400, 0.16, 0.11, 1.8); tone(620, 420, 'triangle', 0.045, 0.11); break;
      case 'chord_resolve': tone(392, 392, 'sine', 0.09, 0.48); tone(494, 494, 'sine', 0.075, 0.48); tone(587, 587, 'sine', 0.065, 0.48); break;
      default: tone(980, 480, 'triangle', 0.08, 0.075);
    }
  }
  function sfxNode(node, kind, atMs) {
    if (!node) return node;
    node.setAttribute('data-rl-sfx', kind || 'click');
    if (typeof atMs === 'number') T(atMs, function () { if (node.isConnected) playSfx(kind || 'click'); });
    return node;
  }
  // Frame-accurate reel timeline: 60fps, 120 BPM, matching the live six-scene edit.
  var FPS = 60, BPM = 120;
  function beatsToFrames(beats) { return Math.round(beats * FPS * 60 / BPM); }
  var REEL_SCENE_MS = [3800, 3600, 3600, 3800, 4600, 4800];
  var offsetCursor = 0;
  REEL_SCENE_MS.forEach(function (ms) { offsetCursor += ms; SCENE_OFFSETS.push(offsetCursor / 1000); });
  var REEL_SCENE_FRAMES = REEL_SCENE_MS.map(function (ms) { return Math.round(ms * FPS / 1000); });
  var SCENES = {}, frameCursor = 0;
  ['hook', 'problem', 'proof', 'turn', 'close', 'roadmap'].forEach(function (name, i) {
    SCENES[name] = { start: frameCursor, end: frameCursor + REEL_SCENE_FRAMES[i] };
    frameCursor += REEL_SCENE_FRAMES[i];
  });
  var TOTAL_REEL_FRAMES = frameCursor; // 1452 frames / 24.2 seconds
  function cueAtBeat(id, kind, src, sceneStart, beatOffset, options) {
    options = options || {};
    return { id: id, kind: kind, src: src,
      frame: sceneStart + beatsToFrames(beatOffset) + (options.extraFrames || 0),
      volume: options.volume == null ? 0.8 : options.volume,
      playbackRate: options.playbackRate || 1 };
  }
  function buildCounterTicks(spec) {
    var cues = [], lastFrame = -Infinity, lastValue = Math.round(spec.fromValue);
    var gap = spec.minFrameGap == null ? 6 : spec.minFrameGap;
    for (var f = spec.startFrame; f <= spec.endFrame; f++) {
      var p = (f - spec.startFrame) / Math.max(1, spec.endFrame - spec.startFrame);
      var eased = 1 - Math.pow(1 - p, 3);
      var value = Math.round(spec.fromValue + (spec.toValue - spec.fromValue) * eased);
      if (value !== lastValue && f - lastFrame >= gap) {
        cues.push({ id: spec.id + '_' + f, kind: 'counter_tick', src: spec.src,
          frame: f, volume: spec.volume == null ? 0.24 : spec.volume,
          playbackRate: 0.94 + p * 0.16 });
        lastValue = value; lastFrame = f;
      }
    }
    return cues;
  }
  function getAllSfxCues() {
    var cues = [
      cueAtBeat('hook_drop','bass_drop','generated://bass_drop',SCENES.hook.start,0,{volume:0.9}),
      cueAtBeat('hook_hit_a','key_impact','generated://key_impact',SCENES.hook.start,0.5,{volume:0.72}),
      cueAtBeat('hook_hit_b','key_impact','generated://key_impact',SCENES.hook.start,1.5,{volume:0.78}),
      cueAtBeat('hook_stamp','stamp_thud','generated://stamp_thud',SCENES.hook.start,2.5,{volume:0.95}),
      cueAtBeat('problem_sweep','whoosh','generated://whoosh',SCENES.problem.start,0,{volume:0.65}),
      cueAtBeat('problem_pop_a','ui_pop','generated://ui_pop',SCENES.problem.start,2,{volume:0.62}),
      cueAtBeat('problem_pop_b','ui_pop','generated://ui_pop',SCENES.problem.start,2.75,{volume:0.68}),
      cueAtBeat('problem_pop_c','ui_pop','generated://ui_pop',SCENES.problem.start,3.5,{volume:0.72}),
      cueAtBeat('proof_sweep','whoosh','generated://whoosh',SCENES.proof.start,0,{volume:0.7}),
      cueAtBeat('turn_flip','card_flip','generated://card_flip',SCENES.turn.start,2,{volume:0.82}),
      cueAtBeat('turn_resolve','chord_resolve','generated://chord_resolve',SCENES.turn.start,2.5,{volume:0.75}),
      cueAtBeat('close_sweep','whoosh','generated://whoosh',SCENES.close.start,0,{volume:0.72}),
      cueAtBeat('close_stamp','stamp_thud','generated://stamp_thud',SCENES.close.start,7,{volume:0.92}),
      cueAtBeat('roadmap_trace','whoosh','generated://whoosh',SCENES.roadmap.start,0,{volume:0.62}),
      cueAtBeat('roadmap_mark_1','counter_tick','generated://counter_tick',SCENES.roadmap.start,1,{volume:0.34}),
      cueAtBeat('roadmap_mark_2','counter_tick','generated://counter_tick',SCENES.roadmap.start,1.75,{volume:0.34}),
      cueAtBeat('roadmap_mark_3','counter_tick','generated://counter_tick',SCENES.roadmap.start,2.5,{volume:0.34}),
      cueAtBeat('roadmap_mark_4','counter_tick','generated://counter_tick',SCENES.roadmap.start,3.25,{volume:0.34}),
      cueAtBeat('roadmap_cta','key_impact','generated://key_impact',SCENES.roadmap.start,5,{volume:0.75})
    ];
    // Supply count-up in Scene 04: 300ms lead-in, 1900ms duration.
    var start = SCENES.turn.start + Math.round(300 * FPS / 1000);
    return cues.concat(buildCounterTicks({id:'supply_count',startFrame:start,
      endFrame:start + Math.round(1900 * FPS / 1000),fromValue:0,toValue:1000000000,
      src:'generated://counter_tick',volume:0.22,minFrameGap:6}))
      .filter(function (cue) { return cue.frame >= 0 && cue.frame < TOTAL_REEL_FRAMES; })
      .sort(function (a,b) { return a.frame - b.frame; });
  }
  function frameToTimecode(frame, fps) {
    fps = fps || FPS; var sec = frame / fps;
    return String(Math.floor(sec / 60)).padStart(2,'0') + ':' +
      String(Math.floor(sec % 60)).padStart(2,'0') + ':' +
      String(frame % fps).padStart(2,'0');
  }
  var ALL_SFX_CUES = getAllSfxCues(), cueTimers = [];
  function clearCueTimers() { cueTimers.forEach(clearTimeout); cueTimers = []; }
  function scheduleSceneCues(index, sceneNode) {
    clearCueTimers();
    var names = ['hook','problem','proof','turn','close','roadmap'], scene = SCENES[names[index]];
    if (!scene) return;
    ALL_SFX_CUES.forEach(function (cue) {
      if (cue.frame < scene.start || cue.frame >= scene.end) return;
      var delay = (cue.frame - scene.start) * 1000 / FPS;
      cueTimers.push(setTimeout(function () {
        if (sceneNode && sceneNode.isConnected) playSfx(cue.kind, cue.volume, cue.playbackRate);
      }, delay));
    });
  }
  function beat(atMs, kind, node) {
    var frame = Math.round(atMs * FPS / 1000);
    T(frame * 1000 / FPS, function () { if (!node || node.isConnected) playSfx(kind, 0.72, 1); });
  }
  function typeText(node, text, speed, done) {
    var i = 0;
    (function step() {
      var character = text.charAt(i);
      node.textContent = text.slice(0, i);
      if (character && !/\s/.test(character)) playSfx('type_tick', 0.28, 0.92 + Math.random() * 0.16);
      if (i++ < text.length) T(speed + Math.random() * 22, step);
      else if (done) done();
    })();
  }
  function count(node, from, to, ms) {
    var t0 = 0;
    requestAnimationFrame(function f(ts) {
      if (!t0) t0 = ts;
      var p = Math.min((ts - t0) / ms, 1);
      var e = p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
      node.textContent = Math.round(from + (to - from) * e).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(f);
    });
  }

  // Scene-specific cinematic overlays; all are decorative and pointer-safe.
  function addSceneFX(scene, index) {
    var layerFX = mk('rl-fx-layer', null, scene);
    mk('rl-fx-grid', null, layerFX);
    mk('rl-fx-glint', null, layerFX);
    mk('rl-fx-bloom', null, layerFX,
      'left:' + (index % 2 ? '58%' : '-12%') + ';top:' + (index % 2 ? '-12%' : '52%') +
      ';background:' + (index === 4 ? 'radial-gradient(circle,#ffbd45,transparent 68%)' :
      index === 1 ? 'radial-gradient(circle,#ff2fa6,transparent 68%)' :
      'radial-gradient(circle,#00c2ff,transparent 68%)'));
    if (index === 0 || index === 3 || index === 5)
      mk('rl-fx-ring', null, layerFX, 'left:50%;top:50%;transform:translate(-50%,-50%)');
    if (index === 0 || index === 2 || index === 5) mk('rl-fx-scan', null, layerFX);
    var colors = index === 4 ? ['#ffd166','#ffb703','#fff1b8'] :
      index === 1 ? ['#ff2fa6','#00c2ff','#ffffff'] : ['#ffffff','#00c2ff','#ff2fa6'];
    var total = index === 4 ? 24 : 15;
    for (var i = 0; i < total; i++) {
      mk('rl-fx-particle', null, layerFX,
        'left:' + (4 + Math.random()*92).toFixed(1) + '%;top:' + (8 + Math.random()*84).toFixed(1) +
        '%;--p:' + (2 + Math.random()*(index===4?6:4)).toFixed(1) + 'px;--c:' + colors[i%colors.length] +
        ';--d:' + (3.2 + Math.random()*4).toFixed(1) + 's;--delay:-' + (Math.random()*6).toFixed(1) + 's');
    }
    if (index === 1 || index === 3 || index === 5) {
      for (var j=0;j<4;j++) mk('rl-fx-streak',null,layerFX,
        'top:'+(18+j*19)+'%;left:'+(j%2?'58%':'-8%')+';--r:'+(j%2?'-18deg':'14deg')+'deg;--c:'+colors[j%colors.length]);
    }
    if (index === 1) for (var k=0;k<3;k++)
      mk('rl-fx-scan',null,layerFX,'top:'+(28+k*20)+'%;opacity:.35;animation-delay:'+(k*.7)+'s');
  }

  var band = document.createElement('div');
  band.className = 'band band-lav';
  host.parentNode.insertBefore(band, host);
  var head = '<section id="reel"><div class="section-head"><div class="eyebrow c-p">The Vibe</div><h2>See $VIBEZ in motion</h2><p>A short tour of the project. Tilt or drag to look around, tap a bar to jump.</p></div>';

  if (reduced) {
    band.innerHTML = head + '<div class="rl-sp s-purple"><div class="rl-grid">' +
      '<div class="rl-card"><i class="fa-solid fa-coins"></i><span class="rl-lab">Total supply</span><b class="rl-val">1,000,000,000</b></div>' +
      '<div class="rl-card"><i class="fa-solid fa-percent"></i><span class="rl-lab">Buy / sell tax</span><b class="rl-val">0% / 0%</b></div>' +
      '<div class="rl-card"><i class="fa-solid fa-fire"></i><span class="rl-lab">Liquidity</span><b class="rl-val">Burned</b></div>' +
      '<div class="rl-card"><i class="fa-solid fa-shield-cat"></i><span class="rl-lab">Mint authority</span><b class="rl-val">Revoked</b></div>' +
      '</div></div></section>';
    return;
  }

  band.innerHTML = head + '<div class="rl-wrap" role="region" aria-label="$VIBEZ animated tour"><div class="rl-world" aria-hidden="true"></div><div class="rl-hud"><div class="rl-top"><span>$VIBEZ · REEL</span><span class="rl-ctl"><span><b class="rl-n">01</b> / 06</span><button type="button" class="rl-sound" aria-label="Enable soundtrack and sound effects" aria-pressed="false">SOUND OFF</button><button type="button" class="rl-pause" aria-label="Pause tour">❚❚</button></span></div><div class="rl-bar"></div></div></div></section>';
  var wrap = band.querySelector('.rl-wrap');
  var world = band.querySelector('.rl-world');
  var barEl = band.querySelector('.rl-bar');
  var numEl = band.querySelector('.rl-n');
  var pauseBtn = band.querySelector('.rl-pause');
  var soundBtn = band.querySelector('.rl-sound');
  soundBtn.addEventListener('click', function () {
    sfxEnabled = !sfxEnabled;
    if (sfxEnabled) { initAudio(); if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }
    soundBtn.textContent = sfxEnabled ? 'SOUND ON' : 'SOUND OFF';
    soundBtn.setAttribute('aria-pressed', String(sfxEnabled));
    soundBtn.setAttribute('aria-label', sfxEnabled ? 'Disable soundtrack and sound effects' : 'Enable soundtrack and sound effects');
    if (sfxEnabled) syncMixAudio();
    else pauseMixAudio();
  });
  wrap.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('[data-rl-sfx]') : null;
    if (target && wrap.contains(target)) playSfx(target.getAttribute('data-rl-sfx'));
  });

  function addBrandDetails(scene, index) {
    mk('rl-brand-hud', null, scene);
    mk('rl-hud-label', 'VIBEZ NETWORK  /  SOLANA  /  0% TAX', scene);
    if (index === 0 || index === 3 || index === 5) {
      var coin = mk('rl-coin', 'V', scene,
        'right:' + (index === 0 ? '8%' : '10%') + ';top:' + (index === 0 ? '16%' : '12%') +
        ';position:absolute;animation:rlCoinFloat 5s ease-in-out infinite');
      coin.style.setProperty('transform', 'rotateY(-22deg) rotateX(12deg)');
      coin.animate([{transform:'translateY(0) rotateY(-22deg) rotateX(12deg)'},{transform:'translateY(-12px) rotateY(338deg) rotateX(12deg)'},{transform:'translateY(0) rotateY(698deg) rotateX(12deg)'}],
        {duration:6200,iterations:Infinity,easing:'ease-in-out'});
    }
  }
  function impact(scene, x, y, delay) {
    T(delay || 0, function () {
      if (!scene.isConnected) return;
      mk('rl-shock', null, scene, 'left:' + x + ';top:' + y);
      playSfx('whoosh', 0.22);
    });
  }

  function scene1(s) {
    s.classList.add('s-dark'); addSceneFX(s, 0); addBrandDetails(s, 0);
    var chips = [['0xVIBE…', '8%', '16%', 140], ['$SOL', '74%', '12%', -160], ['LP 🔥', '9%', '74%', -120], ['0% tax', '70%', '78%', 170], ['mint: revoked', '38%', '5%', -260]];
    chips.forEach(function (c, i) {
      var a = layer(s, c[3], 'position:absolute;left:' + c[1] + ';top:' + c[2]);
      var chip = mk('rl-chip', String(c[0]), a);
      fx(chip, [{ transform: 'translate3d(0,40px,0) rotateX(70deg)', opacity: 0 }, { transform: 'none', opacity: 0.9 }], 1200, EO, 300 + i * 120);
    });
    var col = layer(s, 0);
    var term = sfxNode(mk('rl-term', '<div class="rl-dots"><i></i><i></i><i></i></div><div class="rl-l1 rl-caret"></div><div class="rl-l2"></div>', col), 'click');
    fx(term, [{ transform: 'translateZ(-300px) rotateX(40deg) translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1100, EO);
    var l1 = term.querySelector('.rl-l1');
    var l2 = term.querySelector('.rl-l2');
    beat(380, 'tick', l1);
    T(380, function () {
      typeText(l1, '>>> vibez.init(chain="solana")', 26, function () {
        l1.classList.remove('rl-caret'); l2.classList.add('rl-caret');
        typeText(l2, 'loading memes… fun… utility…', 20, function () { l2.classList.remove('rl-caret'); });
      });
    });
    var big = layer(s, 110);
    var title = sfxNode(mk('rl-big', '<span class="rl-gl-t">VIBEZ INITIATED</span>', big), 'click');
    fx(title, [{ opacity: 0, transform: 'scale(1.8) translateZ(60px)' }, { opacity: 1, transform: 'none' }], 900, EO, 2300);
    beat(2300, 'whoosh', title);
    T(2300, function () { title.firstChild.classList.add('rl-gl'); });
  }

  function scene2(s) {
    s.classList.add('s-orange'); addSceneFX(s, 1); addBrandDetails(s, 1); impact(s, '50%', '50%', 620);
    var a = layer(s, 0), ext = sfxNode(mk('rl-ext', null, a), 'click');
    for (var i = 10; i >= 1; i--) mk('rl-lay', 'VIBEZ', ext, 'transform:translateZ(' + (-i * 4) + 'px);color:' + (i % 2 ? '#2b0a8a' : '#3a10b8'));
    mk('rl-lay rl-front', 'VIBEZ', ext);
    fx(ext, [{ transform: 'rotateY(-85deg) rotateX(28deg) scale(.45)', opacity: 0 }, { transform: 'rotateY(-12deg) rotateX(6deg) scale(1)', opacity: 1 }], 1500, EO);
    fx(ext, [{ transform: 'rotateY(-12deg) rotateX(6deg) scale(1)' }, { transform: 'rotateY(11deg) rotateX(-3deg) scale(1)' }], 2800, 'ease-in-out', 1500, { fill: 'forwards', iterations: Infinity, direction: 'alternate' });
    var pill = sfxNode(mk('rl-pill', 'No promises, just vibez.', layer(s, 90)), 'click');
    beat(900, 'click', pill);
    fx(pill, [{ transform: 'translateY(-70px) rotateX(75deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1100, EP, 900);
    for (var n = 0; n < 18; n++) {
      var ang = Math.random() * Math.PI * 2, r = 130 + Math.random() * 230;
      var x = Math.cos(ang) * r * 1.35, y = Math.sin(ang) * r * 0.8, z = -260 + Math.random() * 520;
      var zz = mk('rl-z', null, s, 'position:absolute;left:50%;top:50%;--z:' + z + 'px');
      var burst = mk('rl-a', null, zz), idle = mk('rl-a', null, burst);
      if (n === 0) beat(200, 'whoosh', burst);
      mk('rl-sh k' + (n % 4), null, idle, '--s:' + (10 + Math.random() * 16).toFixed(0) + 'px');
      fx(burst, [{ transform: 'translate3d(0,0,0) scale(0) rotate(0deg)' }, { transform: 'translate3d(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px,0) scale(1) rotate(' + (Math.random() * 360).toFixed(0) + 'deg)' }], 1300, EO, 200 + n * 25);
      fx(idle, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-14px,0) rotate(18deg)' }], 2200 + Math.random() * 1500, 'ease-in-out', 0, { iterations: Infinity, direction: 'alternate' });
    }
  }

  function scene3(s) {
    s.classList.add('s-white'); addSceneFX(s, 2); addBrandDetails(s, 2);
    var W = [['Memes.', 'g1', 'translate3d(-460px,0,-240px) rotateY(70deg)', 0, 0], ['Fun.', 'g2', 'translate3d(460px,0,-240px) rotateY(-70deg)', 240, 60], ['Utility.', 'g3', 'translate3d(0,160px,-300px) rotateX(-80deg)', 480, 120]];
    W.forEach(function (w) {
      var a = layer(s, Number(w[4])), d = sfxNode(mk('rl-word ' + w[1], String(w[0]), a), 'click');
      if (Number(w[3]) > 0) beat(Number(w[3]), 'whoosh', d);
      fx(d, [{ transform: String(w[2]), opacity: 0 }, { transform: 'none', opacity: 1 }], 1200, EO, Number(w[3]));
    });
    var u = layer(s, 90, 'margin-top:-14px');
    u.innerHTML = '<svg width="min(70vw,340px)" viewBox="0 0 320 20" style="display:block;width:min(70vw,340px);overflow:visible"><path d="M4 12 C70 2 150 20 316 6" fill="none" stroke="#ff2fa6" stroke-width="7" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/></svg>';
    beat(1400, 'whoosh', u);
    fx(u.querySelector('path'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 900, EO, 1400);
    var cap = mk('rl-cap', '', layer(s, 40));
    T(1900, function () { typeText(cap, '// zero tax. zero promises. all vibes.', 24); });
  }

  function scene4(s) {
    s.classList.add('s-purple'); addSceneFX(s, 3); addBrandDetails(s, 3); impact(s, '50%', '48%', 480);
    var g = mk('rl-grid', null, layer(s, 0));
    var C = [['fa-coins', 'Total supply'], ['fa-percent', 'Buy / sell tax'], ['fa-fire', 'Liquidity'], ['fa-shield-cat', 'Mint authority']];
    C.forEach(function (c, i) {
      var z = mk('rl-z', null, g, '--z:' + (30 + i * 22) + 'px');
      var card = sfxNode(mk('rl-card', '<i class="fa-solid ' + c[0] + '"></i><span class="rl-lab">' + c[1] + '</span><b class="rl-val"></b>', z), 'click');
      if (i > 0) beat(i * 140, 'ui_pop', card);
      var v = card.querySelector('.rl-val');
      fx(card, [{ transform: 'rotateX(-100deg) translateY(70px) translateZ(-200px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1100, EO, i * 140);
      if (i === 0) { v.textContent = '0'; T(300, function () { count(v, 0, 1000000000, 1900); }); }
      else v.textContent = ['', '0% / 0%', 'Burned', 'Revoked'][i];
    });
  }

  function scene5(s) {
    s.classList.add('s-white'); addSceneFX(s, 4); addBrandDetails(s, 4); s.style.flexDirection = 'row';
    var row = mk('rl-row', null, layer(s, 0));
    var side = mk('rl-side', '<b>the airdrop<br>is simple.</b><span>6 tasks · 1 wallet · 0 promises</span>', row);
    fx(side, [{ transform: 'translateX(-70px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1200, EO, 200);
    var phone = sfxNode(mk('rl-phone', '<div class="rl-ph-h"><i></i>$VIBEZ · online</div>', row), 'click');
    fx(phone, [{ transform: 'rotateY(85deg) rotateX(10deg) translateY(80px)', opacity: 0 }, { transform: 'rotateY(-16deg) rotateX(5deg)', opacity: 1 }], 1500, EO);
    fx(phone, [{ transform: 'rotateY(-16deg) rotateX(5deg)' }, { transform: 'rotateY(-4deg) rotateX(2deg)' }], 2600, 'ease-in-out', 1500, { fill: 'forwards', iterations: Infinity, direction: 'alternate' });
    var msgs = mk('rl-msgs', null, phone);
    [['gm 👋 wen airdrop?', '', 1100], ['Finish all tasks 🪂', ' me', 1800], ['and then?', '', 2400], ['wallet in. vibes on. ✅', ' me', 2900]].forEach(function (m) {
      var a = layer(msgs, 36, m[1] ? 'align-self:flex-end' : 'align-self:flex-start'), b = sfxNode(mk('rl-b' + m[1], String(m[0]), a), 'click');
      beat(Number(m[2]), 'imessage', b);
      fx(b, [{ transform: 'translateY(26px) scale(.55)', opacity: 0 }, { transform: 'none', opacity: 1 }], 800, EP, Number(m[2]));
    });
    var stamp = sfxNode(mk('rl-stamp', 'ELIGIBLE', layer(phone, 80, 'position:absolute;right:-22px;bottom:60px')), 'click');
    beat(3500, 'money_bag', stamp);
    fx(stamp, [{ transform: 'scale(2.8) rotate(-32deg)', opacity: 0 }, { transform: 'scale(1) rotate(-12deg)', opacity: 1 }], 700, EP, 3500);
  }

  function scene6(s) {
    s.classList.add('s-dark'); addSceneFX(s, 5); addBrandDetails(s, 5); impact(s, '50%', '52%', 2050);
    mk('rl-note', 'ROADMAP · PHASES 1–4 · NOT A PRICE CHART', layer(s, 20));
    var host6 = layer(s, 40);
    host6.innerHTML = '<svg class="rl-chart" viewBox="0 0 600 250" fill="none"><defs><linearGradient id="rlG" x1="0" x2="1"><stop offset="0" stop-color="#ff6a00"/><stop offset=".4" stop-color="#ff2fa6"/><stop offset=".75" stop-color="#7b2cff"/><stop offset="1" stop-color="#00c2ff"/></linearGradient></defs><path d="M0 50H600M0 110H600M0 170H600M0 230H600" stroke="rgba(255,255,255,.14)"/><path class="rl-line" d="M10 228 C90 222 120 196 190 188 S270 168 310 138 S410 122 450 84 S540 30 590 14" stroke="url(#rlG)" stroke-width="6" stroke-linecap="round"/></svg>';
    var svg = host6.querySelector('svg'), line = host6.querySelector('.rl-line'), len = line.getTotalLength();
    line.setAttribute('pathLength', '1'); line.style.strokeDasharray = '1';
    beat(250, 'whoosh', line);
    fx(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 1900, EO, 250);
    [0.14, 0.42, 0.7, 0.985].forEach(function (f, i) {
      var p = line.getPointAtLength(len * f), g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.style.transformBox = 'fill-box'; g.style.transformOrigin = 'center';
      g.innerHTML = '<circle cx="' + p.x + '" cy="' + p.y + '" r="9" fill="#fff" stroke="#ff2fa6" stroke-width="4"/><text x="' + p.x + '" y="' + (p.y + 32) + '" text-anchor="middle" font-size="15" font-weight="800" fill="#fff" font-family="Outfit,sans-serif">P' + (i + 1) + '</text>';
      svg.appendChild(g); beat(500 + i * 430, 'sparkle', g); fx(g, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 650, EP, 500 + i * 430);
    });
    var cta = layer(s, 90); cta.innerHTML = '<a class="rl-cta" href="#tasks" data-rl-sfx="click">Join the airdrop <i class="fa-solid fa-arrow-right"></i></a>';
    var outro = mk('div', 'VIBEZ <span style="color:#00c2ff">✦</span> STAY IN THE VIBE', layer(s, 100),
      'position:absolute;bottom:52px;left:50%;transform:translateX(-50%);font:800 clamp(.58rem,1.7vw,.78rem) ui-monospace,Menlo,monospace;letter-spacing:.2em;color:rgba(255,255,255,.78);white-space:nowrap;text-shadow:0 0 18px rgba(0,194,255,.55)');
    fx(outro, [{opacity:0,transform:'translate(-50%,14px) scale(.92)'},{opacity:1,transform:'translate(-50%,0) scale(1)'}], 850, EP, 4650);
    var link = cta.querySelector('.rl-cta');
    link.innerHTML = 'Join the airdrop <i class="fa-solid fa-arrow-right"></i><svg class="rl-cursor" viewBox="0 0 34 42" aria-hidden="true"><path d="M3 2 L3 32 L11 24 L17 39 L23 36 L17 21 L29 21 Z" fill="#fff" stroke="#101018" stroke-width="2.6" stroke-linejoin="round"/></svg>';
    fx(cta, [{ transform: 'translateY(46px) rotateX(60deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1000, EP, 2400);
    var cursor = link.querySelector('.rl-cursor');
    T(3300, function () {
      if (!cursor.isConnected) return;
      cursor.animate([
        { opacity: 0, transform: 'translate(310px,-190px) scale(1.12) rotate(-8deg)' },
        { opacity: 1, transform: 'translate(8px,8px) scale(1) rotate(0deg)', offset: 0.82 },
        { opacity: 1, transform: 'translate(8px,8px) scale(.84) rotate(0deg)' }
      ], { duration: 1050, easing: 'cubic-bezier(.18,.72,.24,1)', fill: 'forwards' });
    });
    beat(4380, 'pc_click', link);
  }

  var SC = [{ fn: scene1, ms: REEL_SCENE_MS[0] }, { fn: scene2, ms: REEL_SCENE_MS[1] }, { fn: scene3, ms: REEL_SCENE_MS[2] }, { fn: scene4, ms: REEL_SCENE_MS[3] }, { fn: scene5, ms: REEL_SCENE_MS[4] }, { fn: scene6, ms: REEL_SCENE_MS[5] }];
  var cur = null, idx = -1, paused = false, holding = false, visible = false, started = false;
  var segs = SC.map(function (x, i) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rl-seg'; b.setAttribute('aria-label', 'Go to scene ' + (i + 1)); b.innerHTML = '<span></span>';
    b.setAttribute('data-rl-sfx', 'click');
    b.addEventListener('click', function () { holding = false; go(i); }); barEl.appendChild(b); return b.firstChild;
  });
  function go(n) {
    clearT(); clearCueTimers();
    var i = (n + SC.length) % SC.length, s = mk('rl-scene', null, world);
    SC[i].fn(s); scheduleSceneCues(i, s);
    s.classList.add('rl-fold-in');
    fx(s, [
      { transform: 'perspective(1500px) rotateX(-76deg) rotateY(8deg) translateY(-5%) translateZ(-160px) scale(.94)', opacity: 0 },
      { transform: 'perspective(1500px) rotateX(7deg) rotateY(-2deg) translateY(1%) translateZ(10px) scale(1.012)', opacity: 1, offset: .8 },
      { transform: 'perspective(1500px) rotateX(0) rotateY(0) translateY(0) translateZ(0) scale(1)', opacity: 1 }
    ], reduced ? 1 : 1050, EO, 0, { transformOrigin: '50% 0%', composite: 'replace' });
    if (cur) {
      var old = cur; old.classList.add('rl-fold-out');
      var out = fx(old, [
        { transform: 'perspective(1500px) rotateX(0) rotateY(0) translateY(0) scale(1)', opacity: 1 },
        { transform: 'perspective(1500px) rotateX(55deg) rotateY(-7deg) translateY(7%) translateZ(-130px) scale(.96)', opacity: .72, offset: .72 },
        { transform: 'perspective(1500px) rotateX(80deg) rotateY(-10deg) translateY(13%) translateZ(-240px) scale(.9)', opacity: 0 }
      ], reduced ? 1 : 760, EI, 0, { transformOrigin: '50% 100%', composite: 'replace' });
      out.onfinish = function () { old.remove(); };
    }
    cur = s; idx = i; sceneStartedAt = Date.now(); numEl.textContent = '0' + (i + 1);
    if (sfxEnabled) syncMixAudio(SCENE_OFFSETS[i] || 0);
    segs.forEach(function (sp, j) {
      sp.getAnimations().forEach(function (a) { a.cancel(); }); sp.style.transform = 'scaleX(' + (j < i ? 1 : 0) + ')';
      if (j === i) fx(sp, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], SC[i].ms, 'linear');
    });
    T(SC[i].ms, function () { if (paused) holding = true; else go(i + 1); });
  }
  pauseBtn.addEventListener('click', function () {
    paused = !paused; pauseBtn.textContent = paused ? '▶' : '❚❚'; pauseBtn.setAttribute('aria-label', paused ? 'Play tour' : 'Pause tour');
    if (paused) pauseMixAudio();
    else { if (sfxEnabled) syncMixAudio(); if (holding) { holding = false; go(idx + 1); } }
  });
  var looping = false, hasPtr = false, tx = 0, ty = 0, cx = 0, cy = 0;
  wrap.addEventListener('pointermove', function (e) {
    var r = wrap.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5; hasPtr = true;
  });
  wrap.addEventListener('pointerleave', function () { hasPtr = false; });
  function loop() {
    if (looping) return; looping = true;
    requestAnimationFrame(function f(ts) {
      if (!visible) { looping = false; return; }
      var gx = hasPtr ? tx : Math.sin(ts / 2600) * 0.16, gy = hasPtr ? ty : Math.cos(ts / 3100) * 0.1;
      cx += (gx - cx) * 0.06; cy += (gy - cy) * 0.06;
      world.style.transform = 'rotateY(' + (cx * 16).toFixed(2) + 'deg) rotateX(' + (-cy * 12).toFixed(2) + 'deg)';
      requestAnimationFrame(f);
    });
  }
  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
    if (visible) { if (!started) { started = true; go(0); } else if (!paused) { holding = false; go(idx); } loop(); }
    else { clearT(); clearCueTimers(); stopAmbient(); pauseMixAudio(); }
  }, { threshold: 0.3 }).observe(wrap);
})();