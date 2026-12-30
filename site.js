/* Shared behaviour for every page: nav, theme switch and all the motion.
   Each part checks that its elements exist, so one file works on every page. */
(() => {
  const root = document.documentElement;
  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const motionOK = () => !reduceMQ.matches;

  /* ---------- basics ---------- */
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  const nav = document.getElementById('nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- tap pill glide ----------
     One pill sits behind a row of items and slides to whichever one is
     hovered, focused or tapped. It rests on the "active" item. */
  function glider(container, items, getActive, { follow = true } = {}) {
    const pill = document.createElement('span');
    pill.className = 'glide-pill';
    pill.setAttribute('aria-hidden', 'true');
    container.prepend(pill);
    container.classList.add('has-glide');
    let visible = false;

    const place = (el) => {
      if (!el || !el.offsetWidth) {
        pill.style.opacity = 0;
        visible = false;
        return;
      }
      // the first time it appears it fades in where it is, instead of sliding in from the corner
      if (!visible) pill.classList.add('no-anim');
      pill.style.width = el.offsetWidth + 'px';
      pill.style.height = el.offsetHeight + 'px';
      pill.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
      pill.style.opacity = 1;
      if (!visible) { pill.offsetWidth; pill.classList.remove('no-anim'); }
      visible = true;
    };
    const rest = () => place(getActive());

    items.forEach((el) => {
      if (follow) {
        el.addEventListener('mouseenter', () => place(el));
        el.addEventListener('focus', () => place(el));
      }
      el.addEventListener('pointerdown', () => { place(el); pill.classList.add('pressed'); });
    });
    const unpress = () => pill.classList.remove('pressed');
    addEventListener('pointerup', unpress);
    addEventListener('pointercancel', unpress);
    if (follow) {
      container.addEventListener('mouseleave', rest);
      container.addEventListener('focusout', (e) => { if (!container.contains(e.relatedTarget)) rest(); });
    }
    addEventListener('resize', () => { pill.classList.add('no-anim'); rest(); requestAnimationFrame(() => pill.classList.remove('no-anim')); });
    if (document.fonts) document.fonts.ready.then(() => { visible = false; rest(); });
    rest();
    return { place, rest };
  }

  const navLinks = document.querySelector('.nav-links');
  if (navLinks) {
    const links = [...navLinks.querySelectorAll('a')];
    // on the home page, highlight the in-page section you're reading
    const spy = links
      .map((a) => ({ a, sec: a.getAttribute('href').startsWith('#') && document.querySelector(a.getAttribute('href')) }))
      .filter((x) => x.sec);
    const g = glider(navLinks, links, () => navLinks.querySelector('a.active'));
    if (spy.length) {
      let ticking = false;
      const update = () => {
        ticking = false;
        const line = innerHeight * 0.4;
        let hit = null;
        spy.forEach(({ a, sec }) => {
          const r = sec.getBoundingClientRect();
          if (r.top <= line && r.bottom > line) hit = a;
        });
        spy.forEach(({ a }) => a.classList.toggle('active', a === hit));
        if (!navLinks.matches(':hover')) g.rest();
      };
      addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
      update();
    }
  }

  /* ---------- theme switch: toggle squash + icon crossfade + circular mask reveal ---------- */
  const toggle = document.querySelector('.theme-toggle');
  if (toggle) {
    const lightMQ = matchMedia('(prefers-color-scheme: light)');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    const current = () => root.dataset.theme || (lightMQ.matches ? 'light' : 'dark');
    const sun = toggle.querySelector('.tt-sun');
    const moon = toggle.querySelector('.tt-moon');
    const sync = () => {
      const dark = current() === 'dark';
      toggle.setAttribute('aria-checked', String(dark));
      moon.classList.toggle('off', !dark);
      sun.classList.toggle('off', dark);
      if (themeMeta) themeMeta.content = dark ? '#0d0f14' : '#fbfaf7';
    };
    sync();
    lightMQ.addEventListener('change', () => { if (!root.dataset.theme) sync(); });

    let flip = false;
    toggle.addEventListener('click', () => {
      const next = current() === 'dark' ? 'light' : 'dark';
      // restart the squash animation by swapping between two identical keyframe names
      flip = !flip;
      toggle.classList.remove('squash-a', 'squash-b');
      toggle.classList.add(flip ? 'squash-a' : 'squash-b');

      const apply = () => {
        root.dataset.theme = next;
        try { localStorage.setItem('theme', next); } catch (e) {}
        sync();
      };
      if (!document.startViewTransition || !motionOK()) { apply(); return; }
      const r = toggle.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const t = document.startViewTransition(apply);
      t.ready.then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(() => {});
    });
  }

  /* ---------- skeleton hand off ----------
     Images that haven't loaded yet shimmer, then sharpen into place. */
  document.querySelectorAll('.project-img > img, .scene-strip img, .phone > img').forEach((img) => {
    if (img.complete && img.naturalWidth) return;
    const box = img.parentElement;
    box.classList.add('skeleton');
    img.addEventListener('load', () => {
      box.classList.add('sk-done');
      setTimeout(() => box.classList.remove('skeleton', 'sk-done'), 950);
    }, { once: true });
    img.addEventListener('error', () => box.classList.remove('skeleton'), { once: true });
  });
  document.querySelectorAll('.model-frame').forEach((frame) => {
    const iframe = frame.querySelector('iframe');
    if (!iframe) return;
    frame.classList.add('skeleton');
    iframe.addEventListener('load', () => setTimeout(() => frame.classList.remove('skeleton'), 600), { once: true });
  });

  /* ---------- reveal with masks ---------- */
  if (motionOK() && 'IntersectionObserver' in window) {
    root.classList.add('motion');

    // headings slide up out of a mask; the text around them follows
    const heads = document.querySelectorAll('.section-head, .hero-copy, .page-hero .container, .contact-card, .app-title');
    heads.forEach((head) => {
      const h = head.querySelector(':scope > h1, :scope > h2, :scope > div > h2');
      if (!h || h.querySelector('.mask-line')) return;
      h.innerHTML = `<span class="mask-line"><span class="mask-inner">${h.innerHTML}</span></span>`;
      head.classList.add('mask-pending');
    });

    // cards wipe in, a little after each other when they share a row
    const cardSel = '.project, .service, .skill-group, .steps li, .topic, .scene, .model-embed, .cta-row, .about-text, .phones, .feature-groups, .built-with, .scene-strip, .strip-viewport, .contact-form, .side-card, .contact-main';
    const cards = [...document.querySelectorAll(cardSel)].filter((el) => !el.parentElement.closest(cardSel));
    cards.forEach((el) => {
      const sibs = [...el.parentElement.children].filter((c) => c.matches(cardSel));
      el.style.setProperty('--d', Math.min(sibs.indexOf(el), 4) * 0.08 + 's');
      el.classList.add('reveal');
    });

    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        const el = e.target;
        if (el.classList.contains('mask-pending')) {
          el.classList.add('mask-in');
          setTimeout(() => el.classList.remove('mask-pending', 'mask-in'), 1400);
        } else {
          el.classList.add('in');
          // hand the element back to its normal styles (hover lifts etc.) once it's in
          const delay = parseFloat(el.style.getPropertyValue('--d')) || 0;
          setTimeout(() => { el.classList.remove('reveal', 'in'); el.style.removeProperty('--d'); }, delay * 1000 + 1000);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    document.querySelectorAll('.mask-pending, .reveal').forEach((el) => io.observe(el));
  }

  /* ---------- home hero: device scene turns to face the mouse ----------
     The pointer position is eased towards, so the scene glides rather than
     snapping, and the loop stops once it has caught up. */
  const scene = document.querySelector('.hv-scene');
  if (scene && motionOK() && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const hero = scene.closest('.hero') || document.body;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const loop = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      scene.style.setProperty('--mx', x.toFixed(4));
      scene.style.setProperty('--my', y.toFixed(4));
      raf = Math.abs(tx - x) > 0.001 || Math.abs(ty - y) > 0.001 ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    hero.addEventListener('pointermove', (e) => {
      const r = scene.getBoundingClientRect();
      tx = clamp((e.clientX - (r.left + r.width / 2)) / (innerWidth / 2));
      ty = clamp((e.clientY - (r.top + r.height / 2)) / (innerHeight / 2));
      kick();
    });
    hero.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
  }

  /* ---------- rubberband carousel (home page 3D strip on phones) ---------- */
  document.querySelectorAll('.strip-viewport').forEach((viewport) => {
    const track = viewport.querySelector('.scene-strip');
    const items = [...track.children];
    const mq = matchMedia('(max-width: 700px)');
    const dots = document.createElement('div');
    dots.className = 'strip-dots';
    dots.setAttribute('aria-hidden', 'true');
    items.forEach(() => dots.appendChild(document.createElement('span')));
    viewport.after(dots);

    let x = 0, index = 0;
    // the viewport has 20px of padding on each side
    const pad = 20;
    const minX = () => Math.min(0, viewport.clientWidth - 2 * pad - track.scrollWidth);
    // centre card i, but never pull the first or last card away from the edge
    const posOf = (i) => {
      const rel = items[i].getBoundingClientRect().left - items[0].getBoundingClientRect().left;
      const centred = (viewport.clientWidth - items[i].offsetWidth) / 2 - pad - rel;
      return Math.max(minX(), Math.min(0, centred));
    };
    const set = (v, animate) => {
      x = v;
      track.style.transition = animate ? 'transform 0.6s cubic-bezier(0.22, 1.15, 0.36, 1)' : 'none';
      track.style.transform = `translate3d(${v}px, 0, 0)`;
    };
    const go = (i, animate = true) => {
      index = Math.max(0, Math.min(items.length - 1, i));
      set(posOf(index), animate && motionOK());
      [...dots.children].forEach((d, n) => d.classList.toggle('on', n === index));
    };
    // past either end the strip still moves, but less and less the further you pull
    const rubber = (over, dim) => (1 - 1 / ((over * 0.55) / dim + 1)) * dim;

    let startX = 0, startY = 0, base = 0, decided = false, dragging = false, moved = false;
    let lastX = 0, lastT = 0, vel = 0;

    viewport.addEventListener('pointerdown', (e) => {
      if (!mq.matches || e.button !== 0) return;
      dragging = true; decided = false; moved = false;
      startX = lastX = e.clientX; startY = e.clientY; base = x; lastT = performance.now(); vel = 0;
    });
    viewport.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (!decided) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { dragging = false; return; } // it's a page scroll
        if (Math.abs(dx) < 6) return;
        decided = true; moved = true;
        viewport.setPointerCapture(e.pointerId);
        viewport.classList.add('dragging');
      }
      const now = performance.now();
      vel = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX; lastT = now;
      let v = base + dx;
      const min = minX(), w = viewport.clientWidth;
      if (v > 0) v = rubber(v, w);
      else if (v < min) v = min - rubber(min - v, w);
      set(v, false);
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      viewport.classList.remove('dragging');
      if (!decided) return;
      // a quick flick moves one card even if the drag was short
      let next = index;
      const dx = x - posOf(index);
      if (dx < -50 || vel < -0.35) next = index + 1;
      else if (dx > 50 || vel > 0.35) next = index - 1;
      go(next);
    };
    viewport.addEventListener('pointerup', end);
    viewport.addEventListener('pointercancel', end);
    // a drag shouldn't count as a click on the link underneath
    viewport.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    viewport.addEventListener('dragstart', (e) => e.preventDefault());
    viewport.addEventListener('focusin', (e) => {
      if (!mq.matches) return;
      viewport.scrollLeft = 0;
      const i = items.indexOf(e.target.closest('.scene-strip > *'));
      if (i >= 0) go(i);
    });

    const setup = () => {
      if (mq.matches) { viewport.classList.add('js-drag'); viewport.scrollLeft = 0; go(index, false); }
      else { viewport.classList.remove('js-drag'); track.style.transform = ''; track.style.transition = ''; x = 0; }
    };
    mq.addEventListener('change', setup);
    addEventListener('resize', () => { if (mq.matches) go(index, false); });
    setup();
  });

  /* ---------- pulse to confirm: copy email ---------- */
  document.querySelectorAll('.copy-btn').forEach((btn) => {
    const label = btn.querySelector('.copy-label');
    const copyIcon = btn.querySelector('.i-copy');
    const checkIcon = btn.querySelector('.i-check');
    const status = btn.parentElement.querySelector('.copy-status');
    let timer;
    const copy = async (text) => {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
      // older browsers: copy from a hidden text box
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      return ok;
    };
    btn.addEventListener('click', async () => {
      const ok = await copy(btn.dataset.copy);
      label.textContent = ok ? 'Copied' : 'Press Ctrl+C';
      if (status) status.textContent = ok ? 'Email address copied' : '';
      if (ok) {
        btn.classList.add('copied');
        copyIcon.classList.add('off');
        checkIcon.classList.remove('off');
        btn.classList.remove('pulse'); btn.offsetWidth; btn.classList.add('pulse');
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        btn.classList.remove('copied', 'pulse');
        copyIcon.classList.remove('off');
        checkIcon.classList.add('off');
        label.textContent = 'Copy';
        if (status) status.textContent = '';
      }, 2000);
    });
  });

  /* ---------- contact form ---------- */
  const form = document.querySelector('.contact-form');
  if (form) {
    const params = new URLSearchParams(location.search);
    const sent = document.getElementById('formSent');
    if (sent && params.has('sent')) sent.hidden = false;

    // segmented topic picker with a gliding pill
    const seg = form.querySelector('.segmented');
    let segGlide;
    if (seg) {
      const labels = [...seg.querySelectorAll('label')];
      const topic = params.get('topic');
      if (topic) {
        const match = labels.find((l) => l.querySelector('input').value.toLowerCase().startsWith(topic.toLowerCase()));
        if (match) match.querySelector('input').checked = true;
      }
      const checked = () => seg.querySelector('input:checked')?.closest('label');
      segGlide = glider(seg, labels, checked, { follow: false });
      seg.addEventListener('change', () => segGlide.rest());
    }

    // button to progress: Send turns into a progress bar while the message goes
    const send = form.querySelector('.send-btn');
    const errorBox = document.getElementById('formError');
    const errorText = document.getElementById('formErrorText');
    const setSending = (on) => {
      send.classList.toggle('sending', on);
      send.querySelector('.send-text').textContent = on ? 'Sending…' : 'Send message';
    };
    let busy = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      const data = Object.fromEntries(new FormData(form));
      delete data.redirect;
      errorBox.hidden = true;
      sent.hidden = true;
      setSending(true);
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 20000);
      try {
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
          signal: abort.signal,
        });
        const reply = await res.json().catch(() => ({}));
        if (!res.ok || !reply.success) throw new Error(reply.message || `HTTP ${res.status}`);
        form.reset();
        if (segGlide) segGlide.rest();
        sent.hidden = false;
        sent.scrollIntoView({ block: 'center' });
      } catch (err) {
        console.warn('Contact form:', err);
        errorText.textContent = abort.signal.aborted
          ? "That took too long, so I can't tell if it was sent."
          : "Sorry, your message couldn't be sent.";
        errorBox.hidden = false;
      } finally {
        clearTimeout(timer);
        setSending(false);
        busy = false;
      }
    });

    // hold to confirm: clearing the form needs a deliberate press and hold
    const hold = form.querySelector('.hold-btn');
    if (hold) {
      const holdText = hold.querySelector('.hold-label');
      const DURATION = 900;
      let raf = 0, p = 0, last = 0, holding = false, locked = false;
      const draw = () => hold.style.setProperty('--p', p.toFixed(3));
      const tick = (now) => {
        const dt = now - last; last = now;
        p = holding ? Math.min(1, p + dt / DURATION) : Math.max(0, p - dt / 250);
        draw();
        if (holding && p >= 1) return confirm();
        if (holding || p > 0) raf = requestAnimationFrame(tick);
      };
      const start = () => {
        if (locked || holding) return;
        holding = true;
        hold.classList.add('holding');
        cancelAnimationFrame(raf);
        last = performance.now();
        raf = requestAnimationFrame(tick);
      };
      const release = () => {
        if (!holding) return;
        holding = false;
        hold.classList.remove('holding');
        cancelAnimationFrame(raf);
        last = performance.now();
        raf = requestAnimationFrame(tick);
      };
      const confirm = () => {
        holding = false; locked = true;
        hold.classList.remove('holding');
        form.reset();
        if (segGlide) segGlide.rest();
        if (sent) sent.hidden = true;
        errorBox.hidden = true;
        hold.classList.add('done', 'pulse');
        holdText.textContent = 'Cleared';
        setTimeout(() => {
          p = 0; draw();
          hold.classList.remove('done', 'pulse');
          holdText.textContent = 'Hold to clear';
          locked = false;
        }, 1400);
      };
      hold.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        try { hold.setPointerCapture(e.pointerId); } catch (err) {}
        start();
      });
      hold.addEventListener('pointerup', release);
      hold.addEventListener('pointercancel', release);
      hold.addEventListener('lostpointercapture', release);
      hold.addEventListener('keydown', (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); }
      });
      hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') release(); });
      hold.addEventListener('blur', release);
      hold.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
})();
