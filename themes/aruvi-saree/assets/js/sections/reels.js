/**
 * ARUVI — Section 8: Silk, in Motion ("The Muse Reels", Pseudocode 15)
 * Drifting upright film cards with center focus + Full-Screen Story Player Modal.
 */
(function (global) {
  'use strict';

  function init() {
    const section = document.getElementById('reels');
    const stageEl = document.getElementById('reels-stage');
    const prevBtn = document.getElementById('reels-prev');
    const pauseBtn = document.getElementById('reels-pause');
    const nextBtn = document.getElementById('reels-next');
    const modal = document.getElementById('story-modal');
    const storyFrame = document.getElementById('story-frame');
    const storyBars = document.getElementById('story-bars');
    const storyTitle = document.getElementById('story-title');
    const storyMeta = document.getElementById('story-meta');
    const storyModel = document.getElementById('story-model-img');
    const storyBg = document.getElementById('story-bg-canvas');
    const storyLeft = document.getElementById('story-tap-left');
    const storyRight = document.getElementById('story-tap-right');
    const storyClose = document.getElementById('story-close');
    const storySound = document.getElementById('story-sound');
    const storyAddBtn = document.getElementById('story-add-btn');
    const storyPriceEl = document.getElementById('story-price');
    if (!section || !stageEl) return;

    const reels = global.ARUVI_DATA.reels;
    if (!reels || !reels.length) return;
    // Duplicate smoothly across 7 slots so wide desktop screens never show empty margins
    const slotCount = 7;
    let driftPos = Math.min(1.0, Math.max(0, reels.length - 1));
    let targetDrift = driftPos;
    let isPaused = false;
    let modalOpen = false;
    let modalReelIdx = 0;
    let modalProgress = 0;
    let modalPaused = false;
    let soundOn = false;

    // Web Audio gentle tanpura/silk shimmer chord when unmuted
    let audioCtx = null;
    let droneOsc = null;
    function toggleSound() {
      soundOn = !soundOn;
      storySound.textContent = soundOn ? '🔊' : '🔇';
      if (soundOn) {
        try {
          if (!audioCtx) audioCtx = new (global.AudioContext || global.webkitAudioContext)();
          if (audioCtx.state === 'suspended') audioCtx.resume();
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 146.83; // D3 warm drone
          gain.gain.value = 0.035;
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start();
          droneOsc = { osc, gain };
        } catch (e) {}
      } else if (droneOsc) {
        try {
          droneOsc.osc.stop();
        } catch (e) {}
        droneOsc = null;
      }
    }

    stageEl.innerHTML = Array.from({ length: slotCount }, (_, slotIdx) => {
      const r = reels[slotIdx % reels.length];
      return `
        <div class="reel-card" data-slot-idx="${slotIdx}">
          <div class="reel-card-bg" style="background:${r.bg}"></div>
          <img class="reel-card-img" src="${r.modelImg}" alt="${r.name}" loading="lazy">
          <div class="reel-card-shade"></div>
          <div class="reel-card-top">
            <span class="reel-pill-code">${r.code}</span>
            <span>${r.duration}</span>
          </div>
          <div class="reel-play-center">▶</div>
          <div class="reel-card-bottom">
            <div class="reel-card-kind">${r.kind}</div>
            <div class="reel-card-title">${r.name}</div>
            <div class="reel-card-place">${r.place}</div>
            <div class="reel-mini-progress"><i></i></div>
          </div>
        </div>`;
    }).join('');

    const cards = Array.from(stageEl.querySelectorAll('.reel-card'));

    prevBtn.addEventListener('click', () => {
      targetDrift -= 1;
    });
    nextBtn.addEventListener('click', () => {
      targetDrift += 1;
    });
    pauseBtn.addEventListener('click', () => {
      isPaused = !isPaused;
      pauseBtn.textContent = isPaused ? '▶' : '||';
    });

    cards.forEach((c) => {
      c.addEventListener('click', () => {
        const slotIdx = Number(c.dataset.slotIdx);
        const half = slotCount * 0.5;
        const d = (((slotIdx - driftPos) % slotCount) + slotCount + half) % slotCount - half;
        if (Math.abs(d) < 0.45) {
          openStory(slotIdx % reels.length);
        } else {
          targetDrift += d;
        }
      });
    });

    function openStory(idx) {
      modalReelIdx = ((idx % reels.length) + reels.length) % reels.length;
      modalProgress = 0;
      modalPaused = false;
      modalOpen = true;
      modal.classList.add('is-open');
      modal.classList.remove('is-paused');
      syncStoryUI();
    }

    function closeStory() {
      modalOpen = false;
      modal.classList.remove('is-open');
      if (droneOsc) {
        try { droneOsc.osc.stop(); } catch (e) {}
        droneOsc = null;
        soundOn = false;
        storySound.textContent = '🔇';
      }
    }

    function syncStoryUI() {
      const r = reels[modalReelIdx];
      storyTitle.textContent = r.name;
      storyMeta.textContent = `${r.kind} · ${r.place}`;
      storyModel.src = r.modelImg;
      storyPriceEl.textContent = global.ARUVIStore.formatINR(r.price);
      storyBars.innerHTML = reels
        .map(
          (_, i) =>
            `<div class="story-bar"><div class="story-bar-fill" style="width:${i < modalReelIdx ? 100 : 0}%"></div></div>`
        )
        .join('');
    }

    storyLeft.addEventListener('click', () => {
      if (holdTriggered) return;
      modalReelIdx = (modalReelIdx - 1 + reels.length) % reels.length;
      modalProgress = 0;
      syncStoryUI();
    });

    storyRight.addEventListener('click', () => {
      if (holdTriggered) return;
      modalReelIdx = (modalReelIdx + 1) % reels.length;
      modalProgress = 0;
      syncStoryUI();
    });

    // Hold to pause, pull down to close (Prompt 12)
    let holdTimer = null;
    let holdTriggered = false;
    let pullStartY = 0;
    storyFrame.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      pullStartY = e.clientY;
      holdTriggered = false;
      holdTimer = setTimeout(() => {
        holdTriggered = true;
        modalPaused = true;
        modal.classList.add('is-paused');
      }, 170);
    });
    storyFrame.addEventListener('pointermove', (e) => {
      if (!pullStartY) return;
      const dy = Math.max(0, e.clientY - pullStartY);
      if (dy > 14) {
        storyFrame.style.transform = `translateY(${dy}px) scale(${1 - dy * 0.0008})`;
      }
    });
    storyFrame.addEventListener('pointerup', (e) => {
      clearTimeout(holdTimer);
      const dy = pullStartY ? e.clientY - pullStartY : 0;
      pullStartY = 0;
      storyFrame.style.transform = '';
      if (dy > 90) {
        closeStory();
        return;
      }
      if (modalPaused) {
        modalPaused = false;
        modal.classList.remove('is-paused');
      }
    });

    storyClose.addEventListener('click', closeStory);
    storySound.addEventListener('click', toggleSound);
    storyAddBtn.addEventListener('click', () => {
      const r = reels[modalReelIdx];
      global.ARUVIStore.addToBag(
        { id: r.id, name: r.name, price: r.price, meta: r.kind, img: r.modelImg },
        storyAddBtn
      );
    });

    document.addEventListener('keydown', (e) => {
      if (!modalOpen) return;
      if (e.key === 'Escape') closeStory();
      if (e.key === 'ArrowRight') {
        modalReelIdx = (modalReelIdx + 1) % reels.length;
        modalProgress = 0;
        syncStoryUI();
      }
      if (e.key === 'ArrowLeft') {
        modalReelIdx = (modalReelIdx - 1 + reels.length) % reels.length;
        modalProgress = 0;
        syncStoryUI();
      }
    });

    // Mobile gentle pause timer per slide
    let mobileRestTimer = 0;

    function layoutReels(timeSec) {
      const isPhone = global.innerWidth < 768;
      const vw = stageEl.clientWidth || (isPhone ? global.innerWidth : 1200);
      const cardW = cards[0] ? cards[0].offsetWidth : (isPhone ? Math.round(vw * 0.64) : 240);
      const spacing = isPhone ? cardW * 1.12 : cardW * 1.07;
      const half = slotCount * 0.5;

      cards.forEach((card, i) => {
        const d = (((i - driftPos) % slotCount) + slotCount + half) % slotCount - half;
        const absD = Math.abs(d);
        const x = d * spacing;
        const scale = Math.max(0.74, 1.08 - absD * 0.13);
        const rotY = -d * 5.2;
        const shade = Math.max(0.55, 1 - absD * 0.15);
        const isCenter = absD < 0.45;
        const nearCenter = absD < 1.35;

        card.classList.toggle('is-center', isCenter);
        card.classList.toggle('is-playing', nearCenter && !isPaused);
        card.style.zIndex = String(Math.round(20 - absD * 4));
        card.style.transform = `translate3d(${x.toFixed(1)}px, ${(absD * 6).toFixed(1)}px, 0) rotateY(${rotY.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        card.style.filter = `brightness(${shade.toFixed(2)})`;

        const progBar = card.querySelector('.reel-mini-progress > i');
        if (progBar) {
          progBar.style.width = isCenter ? `${(((timeSec || 0) * 18) % 100).toFixed(0)}%` : '0%';
        }
      });
    }

    layoutReels(0);

    global.ARUVIStage.register('reels', section, {
      init: () => layoutReels(0),
      resize: () => layoutReels(0),
      render: (frame) => {
        const dt = Math.min(0.04, frame.dt || 0.016);

        if (modalOpen) {
          // Story modal playback (strip rests behind it per Pseudocode 15)
          if (!modalPaused) {
            modalProgress += dt / 6.5;
            if (modalProgress >= 1) {
              modalProgress = 0;
              modalReelIdx = (modalReelIdx + 1) % reels.length;
              syncStoryUI();
            }
          }
          const fills = storyBars.querySelectorAll('.story-bar-fill');
          if (fills[modalReelIdx]) {
            fills[modalReelIdx].style.width = `${(modalProgress * 100).toFixed(1)}%`;
          }
          // Subtle ambient shimmer behind story
          const sctx = storyBg.getContext('2d');
          storyBg.width = 180;
          storyBg.height = 320;
          const r = reels[modalReelIdx];
          const g = sctx.createLinearGradient(0, 0, 180, 320);
          g.addColorStop(0, '#44111a');
          g.addColorStop(1, '#120709');
          sctx.fillStyle = g;
          sctx.fillRect(0, 0, 180, 320);
          return;
        }

        const isPhone = global.innerWidth < 768;
        if (!isPaused && !global.ARUVIStage.reducedMotion) {
          if (isPhone) {
            mobileRestTimer += dt;
            if (mobileRestTimer > 3.6) {
              mobileRestTimer = 0;
              targetDrift += 1;
            }
            driftPos += (targetDrift - driftPos) * Math.min(1, dt * 6);
          } else {
            // Smooth gentle drift with arrow snapping
            targetDrift += dt * 0.14;
            driftPos += (targetDrift - driftPos) * Math.min(1, dt * 6);
          }
        } else {
          driftPos += (targetDrift - driftPos) * Math.min(1, dt * 7);
        }

        layoutReels(frame.time);
      }
    });
  }

  global.ARUVIReels = { init: init };
})(window);
