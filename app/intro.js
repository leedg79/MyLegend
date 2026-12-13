// 새 커리어 인트로 (V35): 사용자가 준 영상(app/intro.mp4, 약 10초)을 재생한 뒤 홈으로.
// - '시작하기'를 누른 그 순간에 재생을 시작하므로 아이폰에서도 소리와 함께 재생된다.
//   소리 재생이 막히면 음소거로 재생하고 '소리 켜기' 버튼을 보여 준다.
// - 건너뛰기, 영상 끝, 재생 오류 중 먼저 오는 것으로 종료한다.
'use strict';
window.legendIntro = (function () {
  const SRC = 'app/intro.mp4';
  let preloaded = false;

  function preload() {
    if (preloaded) return Promise.resolve();
    preloaded = true;
    const link = document.createElement('link');
    link.rel = 'preload'; link.as = 'video'; link.href = SRC;
    document.head.appendChild(link);
    return Promise.resolve();
  }

  function play(onDone) {
    const wrap = document.createElement('div');
    wrap.className = 'intro intro-video';
    wrap.innerHTML = `<video playsinline webkit-playsinline preload="auto" poster="app/intro-poster.jpg" src="${SRC}"></video>
      <button class="intro-sound" hidden>소리 켜기</button><button class="intro-skip">건너뛰기</button>`;
    document.body.appendChild(wrap);
    const v = wrap.querySelector('video'), sound = wrap.querySelector('.intro-sound');
    let finished = false;
    function finish() {
      if (finished) return; finished = true;
      try { v.pause(); } catch {}
      wrap.classList.add('out');
      setTimeout(() => { v.removeAttribute('src'); v.load(); wrap.remove(); }, 500);
      onDone && onDone();
    }
    wrap.querySelector('.intro-skip').onclick = finish;
    sound.onclick = () => { v.muted = false; sound.hidden = true; v.play().catch(() => {}); };
    v.addEventListener('ended', finish);
    v.addEventListener('error', finish);
    // 영상이 멈춘 채 오래 있으면(네트워크 등) 15초 뒤 넘어간다.
    const guard = setTimeout(() => { if (!finished && (v.paused || v.readyState < 2)) finish(); }, 15000);
    v.addEventListener('playing', () => clearTimeout(guard), { once: true });
    const p = v.play();
    if (p && p.catch) p.catch(() => {
      v.muted = true;
      sound.hidden = false;
      v.play().catch(() => finish());
    });
  }

  return { play, preload };
})();
