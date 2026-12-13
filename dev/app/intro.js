// 새 커리어 인트로: 우주 → 지구 → 가속 접근 → 바르셀로나 훈련장으로 수직 낙하 → 암전 → 문구 → 홈
// 위성사진 대신 공개 해안선 데이터(Natural Earth, world-atlas)로 그린 일러스트풍 장면.
'use strict';
window.legendIntro = (function () {
  const TARGET = { lon: 2.04, lat: 41.36 };      // 바르셀로나 근교 훈련장 부근
  const LINE = '이번에는 최고가 되겠어';
  const T = { spin: 2.6, dive: 5.4, fall: 7.0, black: 7.5, textIn: 8.1, textOut: 10.0, end: 10.7 };
  let land = null;

  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const rad = d => d * Math.PI / 180;

  async function loadLand() {
    if (!land) land = await (await fetch('app/land.json')).json();
    return land;
  }

  // 직교 투영. 지평선 너머 점은 가장자리 원 위로 붙인다.
  function project(lon, lat, c, R) {
    const l = rad(lon - c.lon), p = rad(lat), p0 = rad(c.lat);
    const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
    let x = R * Math.cos(p) * Math.sin(l);
    let y = -R * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l));
    if (cosc < 0) { const k = R / Math.hypot(x, y || 1e-9); x *= k; y *= k; }
    return [x, y, cosc];
  }
  function drawRings(ctx, rings, c, R, cx, cy) {
    ctx.beginPath();
    for (const r of rings) {
      let any = false, first = true;
      const pts = [];
      for (let i = 0; i < r.length; i += 2) {
        const [x, y, v] = project(r[i], r[i + 1], c, R);
        if (v > 0) any = true;
        pts.push(cx + x, cy + y);
      }
      if (!any) continue;
      for (let i = 0; i < pts.length; i += 2) {
        first ? ctx.moveTo(pts[i], pts[i + 1]) : ctx.lineTo(pts[i], pts[i + 1]);
        first = false;
      }
      ctx.closePath();
    }
  }

  // 훈련장 일러스트(위에서 내려다본 모습). 한 번만 그린다.
  function trainingGround(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), u = size / 100;
    g.fillStyle = '#3d4a33'; g.fillRect(0, 0, size, size);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${40 + rnd() * 30},${55 + rnd() * 30},${30 + rnd() * 20},.5)`; g.fillRect(rnd() * size, rnd() * size, u * (1 + rnd() * 3), u * (1 + rnd() * 3)); }
    g.fillStyle = '#5b5f62';
    g.fillRect(0, 47 * u, size, 2.2 * u); g.fillRect(64 * u, 0, 2 * u, size);
    function pitch(x, y, w, h, main) {
      for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#3f8a3c' : '#47963f'; g.fillRect(x + i * w / 10, y, w / 10 + 1, h); }
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1, u * .25);
      g.strokeRect(x + u, y + u, w - 2 * u, h - 2 * u);
      g.beginPath(); g.moveTo(x + w / 2, y + u); g.lineTo(x + w / 2, y + h - u); g.stroke();
      g.beginPath(); g.arc(x + w / 2, y + h / 2, h * .13, 0, Math.PI * 2); g.stroke();
      g.strokeRect(x + u, y + h * .25, w * .14, h * .5); g.strokeRect(x + w - u - w * .14, y + h * .25, w * .14, h * .5);
      if (main) { g.fillStyle = '#7e8790'; g.fillRect(x - 2 * u, y - 4 * u, w + 4 * u, 3 * u); }
    }
    pitch(14 * u, 18 * u, 32 * u, 22 * u, true);
    pitch(14 * u, 52 * u, 30 * u, 20 * u);
    pitch(70 * u, 10 * u, 26 * u, 18 * u);
    pitch(70 * u, 52 * u, 26 * u, 18 * u);
    pitch(48 * u, 76 * u, 24 * u, 16 * u);
    g.fillStyle = '#9aa1a8'; g.fillRect(50 * u, 18 * u, 11 * u, 22 * u);
    g.fillStyle = '#c9cdd1'; g.fillRect(51 * u, 19 * u, 9 * u, 20 * u);
    g.fillStyle = '#6d757c'; g.fillRect(70 * u, 32 * u, 26 * u, 10 * u);
    for (let i = 0; i < 120; i++) {
      const x = rnd() * size, y = rnd() * size;
      if (g.getImageData(x, y, 1, 1).data[1] > 120) continue;
      g.fillStyle = `rgba(${28 + rnd() * 15},${55 + rnd() * 20},${28 + rnd() * 10},.95)`;
      g.beginPath(); g.arc(x, y, u * (.8 + rnd() * 1.4), 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  function stars(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#02040a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) { const a = Math.random(); g.fillStyle = `rgba(255,255,255,${a * .8})`; g.fillRect(Math.random() * w, Math.random() * h, a > .9 ? 2 : 1, a > .9 ? 2 : 1); }
    return c;
  }

  async function play(onDone) {
    const L = await loadLand().catch(() => ({ world: [], iberia: [] }));
    const wrap = document.createElement('div');
    wrap.className = 'intro';
    wrap.innerHTML = '<canvas></canvas><div class="intro-line"></div><button class="intro-skip">건너뛰기</button>';
    document.body.appendChild(wrap);
    const cv = wrap.querySelector('canvas'), ctx = cv.getContext('2d'), line = wrap.querySelector('.intro-line');
    line.textContent = LINE;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W, H;
    function size() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); addEventListener('resize', size);
    const sky = stars(1200, 700), ground = trainingGround(1600);
    let finished = false, start = null;
    function finish() {
      if (finished) return; finished = true;
      removeEventListener('resize', size);
      wrap.classList.add('out');
      setTimeout(() => wrap.remove(), 500);
      onDone && onDone();
    }
    wrap.querySelector('.intro-skip').onclick = finish;

    function frame(now) {
      if (finished) return;
      start ??= now;
      const t = (now - start) / 1000;
      const view = Math.min(W, H);
      ctx.globalAlpha = 1;
      if (t < T.fall) {
        // 지구: 천천히 돌다가(spin) 바르셀로나를 향해 급가속 접근(dive)
        const s = clamp(t / T.spin), d = clamp((t - T.spin) / (T.dive - T.spin));
        const c = { lon: -70 + 72.04 * ease(s), lat: 10 + 31.36 * ease(s) };
        const R = view * .33 * Math.pow(1.04, t * 3) * Math.pow(220, ease(d) * ease(d));
        ctx.drawImage(sky, 0, 0, W, H);
        const cx = W / 2, cy = H / 2;
        const glow = ctx.createRadialGradient(cx, cy, R * .95, cx, cy, R * 1.12);
        glow.addColorStop(0, 'rgba(90,150,255,.45)'); glow.addColorStop(1, 'rgba(90,150,255,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2); ctx.fill();
        const sea = ctx.createRadialGradient(cx - R * .3, cy - R * .3, R * .1, cx, cy, R);
        sea.addColorStop(0, '#2b5f9e'); sea.addColorStop(1, '#0b2547');
        ctx.fillStyle = sea; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = '#5c7a4a';
        drawRings(ctx, R > view * 6 ? L.iberia : L.world, c, R, cx, cy);
        ctx.fill('evenodd');
        const shade = ctx.createRadialGradient(cx - R * .4, cy - R * .4, R * .2, cx, cy, R * 1.05);
        shade.addColorStop(0, 'rgba(255,255,255,.06)'); shade.addColorStop(1, 'rgba(0,0,10,.55)');
        ctx.fillStyle = shade; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
        ctx.restore();
        // 구름층을 뚫고 내려가는 느낌으로 훈련장 장면에 겹친다
        const f = clamp((t - (T.dive - .5)) / (T.fall - T.dive + .5));
        if (f > 0) {
          const zoom = 0.6 + 3.2 * Math.pow(f, 2.2);
          const sz = Math.max(W, H) * zoom;
          ctx.globalAlpha = clamp((f - .18) * 3);
          ctx.drawImage(ground, W / 2 - sz * .30, H / 2 - sz * .29, sz, sz);
          clouds(ctx, W, H, f);
          ctx.globalAlpha = 1;
        }
        if (d > .2) speedLines(ctx, W, H, clamp((d - .2) * 1.3) * (1 - clamp((t - T.fall + .3) / .3)));
      } else if (t < T.black) {
        // 마지막 순간 화면을 꽉 채우며 암전
        const k = clamp((t - T.fall) / (T.black - T.fall));
        const sz = Math.max(W, H) * (3.8 + 6 * k);
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1 - k;
        ctx.drawImage(ground, W / 2 - sz * .30, H / 2 - sz * .29, sz, sz);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      }
      const ti = clamp((t - T.textIn) / .9), to = clamp((t - T.textOut + .7) / .7);
      line.style.opacity = String(ti * (1 - to));
      line.style.transform = `translateX(${(1 - ti) * 30 - to * 30}px)`;
      if (t >= T.end) return finish();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // 구름층 통과: 흰 구름이 화면을 덮었다가 걷히며 지상 장면으로 바뀐다
  function clouds(ctx, W, H, f) {
    const k = clamp(1 - Math.abs(f - .22) / .22);
    if (k <= 0) return;
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = (60 + (i * 53 % 160)) * (1 + f * 5);
      const x = W / 2 + Math.cos(a) * r * 1.6, y = H / 2 + Math.sin(a) * r;
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * .45);
      g.addColorStop(0, `rgba(245,248,252,${.55 * k})`); g.addColorStop(1, 'rgba(245,248,252,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = `rgba(240,244,250,${.55 * k})`; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function speedLines(ctx, W, H, k) {
    if (k <= 0) return;
    ctx.save(); ctx.translate(W / 2, H / 2);
    ctx.strokeStyle = `rgba(255,255,255,${.35 * k})`; ctx.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) {
      const a = (i * 137.5) * Math.PI / 180, r0 = 60 + (i * 37 % 200), r1 = r0 + 80 + k * 260;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
    }
    ctx.restore();
  }

  return { play, preload: loadLand };
})();
