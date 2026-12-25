  document.addEventListener('DOMContentLoaded', () => {
    const cards = Array.from(document.querySelectorAll('[data-pf-card]'));
    const navbar = document.querySelector('[data-pf-navbar]');
    const toggleBtn = document.querySelector('[data-pf-nav-toggle]');
    const navItems = Array.from(document.querySelectorAll('[data-pf-nav-item]'));
    const jumpButtons = Array.from(document.querySelectorAll('[data-pf-go]'));

    let currentIndex = 0;
    let isAnimating = false;
    let touchStartY = 0;
    let isExpanded = false;

    const setExpanded = (expanded) => {
        if (!expanded && currentIndex === 0 && window.innerWidth >= 768) expanded = true;
        isExpanded = expanded;
        if (!navbar) return;
        navbar.classList.toggle('is-expanded', expanded);
        navbar.classList.toggle('is-collapsed', !expanded);
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(expanded));
    };

    const syncActiveNavItem = (activeIdx) => {
        navItems.forEach((item) => {
            const itemIdx = Number(item.getAttribute('data-pf-nav-item'));
            item.classList.toggle('is-current', itemIdx === activeIdx);
        });
    };

    // Pull MAS branch cards into view and dynamically highlight trunk & cards bidirectionally on scroll
    const masCard = document.querySelector('[data-pf-card="5"]');
    const masTrunkStage = masCard ? masCard.querySelector('[data-pf-mas-tree-stage]') : null;
    const masTrunkProgress = masCard ? masCard.querySelector('[data-pf-mas-trunk-progress]') : null;
    const masRevealItems = masCard ? Array.from(masCard.querySelectorAll('[data-pf-mas-reveal]')) : [];

    const updateMasTimelineScrollHighlight = () => {
        if (!masCard || !masRevealItems.length) return;
        const cardRect = masCard.getBoundingClientRect();
        const revealThreshold = cardRect.bottom - 24;
        // Focal scanline at ~62% down the viewport so scrolling down highlights cards sequentially and scrolling up un-highlights bottom-to-top
        const highlightScanline = cardRect.top + cardRect.height * 0.62;

        masRevealItems.forEach((item) => {
            const itemRect = item.getBoundingClientRect();
            if (!item.classList.contains('is-pulled') && itemRect.top <= revealThreshold) {
                item.classList.add('is-pulled');
            }
            const nodeCenterY = itemRect.top + itemRect.height * 0.5;
            item.classList.toggle('is-highlighted', nodeCenterY <= highlightScanline);
        });

        let ratio = 0;
        if (masTrunkStage) {
            const stageRect = masTrunkStage.getBoundingClientRect();
            const firstNode = masRevealItems[0].querySelector('.pf-mas-branch-node');
            const lastNode = masRevealItems[masRevealItems.length - 1].querySelector('.pf-mas-branch-node');
            if (firstNode && lastNode) {
                const startY = firstNode.getBoundingClientRect().top + firstNode.offsetHeight * 0.5;
                const endY = lastNode.getBoundingClientRect().top + lastNode.offsetHeight * 0.5;
                const span = Math.max(1, endY - startY);
                ratio = Math.max(0, Math.min(1, (highlightScanline - startY) / span));
            } else {
                const stageSpan = Math.max(1, stageRect.height);
                ratio = Math.max(0, Math.min(1, (highlightScanline - stageRect.top) / stageSpan));
            }
            if (masTrunkProgress) {
                masTrunkProgress.style.setProperty('--mas-progress', ratio.toFixed(4));
            }
        }
    };

    if (masCard) {
        masCard.addEventListener('scroll', updateMasTimelineScrollHighlight, { passive: true });
    }
    window.addEventListener('resize', updateMasTimelineScrollHighlight, { passive: true });

    // Eased wheel scrolling: works with the pointer anywhere on the page
    const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let glideEl = null;
    let glidePos = 0;
    let glideTarget = 0;
    let glideFrame = 0;
    const stopGlide = () => {
        cancelAnimationFrame(glideFrame);
        glideEl = null;
    };
    const goToCard = (targetIdx, landAtBottom = false) => {
        const clamped = Math.max(0, Math.min(cards.length - 1, targetIdx));
        if (clamped === currentIndex || isAnimating) return;
        isAnimating = true;
        stopGlide();
        const nextIndex = clamped;
        const isForward = nextIndex > currentIndex;

        cards.forEach((card, idx) => {
            card.classList.remove('is-active', 'is-prev');
            if (idx === nextIndex) {
                card.classList.add('is-active');
                [card, ...card.querySelectorAll('*')].forEach((el) => {
                    if (el === card || isVerticalScroller(el)) {
                        el.scrollTop = landAtBottom ? el.scrollHeight : 0;
                    }
                });
            } else if (idx < nextIndex) {
                card.classList.add('is-prev');
            }
        });

        currentIndex = nextIndex;
        syncActiveNavItem(currentIndex);
        syncHeroNavbarExpansion();
        refreshFlyer();
        if (nextIndex === 5) {
            if (isForward) {
                masRevealItems.forEach((item) => item.classList.remove('is-pulled', 'is-highlighted'));
            }
            requestAnimationFrame(() => updateMasTimelineScrollHighlight());
        }
        window.setTimeout(() => { isAnimating = false; }, 900);
    };

    if (toggleBtn) toggleBtn.addEventListener('click', (e) => { e.stopPropagation(); setExpanded(!isExpanded); });
    document.addEventListener('click', (e) => {
        if (!isExpanded) return;
        if (navbar && !navbar.contains(e.target)) setExpanded(false);
    });

    const activeCard = () => cards[currentIndex];
    const isVerticalScroller = (el) =>
        el.scrollHeight > el.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowY);
    const getActiveScrollContainer = (card) => {
        if (!card) return card;
        const scrollers = [card, ...card.querySelectorAll('*')].filter(
            (el) => el.clientHeight > card.clientHeight * 0.6 && isVerticalScroller(el));
        return scrollers[0] || card;
    };
    const isAtBottom = (el) => {
        if (!el) return true;
        return Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight - 2;
    };
    const isAtTop = (el) => {
        if (!el) return true;
        return el.scrollTop <= 2;
    };
    const handleStepForward = () => goToCard(currentIndex + 1);
    const handleStepBackward = () => goToCard(currentIndex - 1, true);

    const glideStep = () => {
        if (!glideEl) return;
        glidePos += (glideTarget - glidePos) * (calmMotion ? 1 : 0.16);
        const done = Math.abs(glideTarget - glidePos) < 0.5;
        glideEl.scrollTop = done ? glideTarget : glidePos;
        if (done) glideEl = null;
        else glideFrame = requestAnimationFrame(glideStep);
    };
    const glideBy = (el, delta) => {
        const starting = glideEl !== el;
        if (starting) {
            stopGlide();
            glideEl = el;
            glidePos = glideTarget = el.scrollTop;
        }
        glideTarget = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, glideTarget + delta));
        if (starting) glideFrame = requestAnimationFrame(glideStep);
    };

    // Reaching an edge stops there; the next scroll (or keeping on scrolling) changes section
    let lastWheelTime = 0;
    let lastWheelSize = 0;
    let lastWheelDir = 0;
    let edgeSince = 0;
    let canStep = false;
    window.addEventListener('wheel', (e) => {
        if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? window.innerHeight : 1;
        const delta = e.deltaY * unit;
        const size = Math.abs(delta);
        const dir = Math.sign(delta);
        const now = performance.now();
        const isNewGesture = now - lastWheelTime > 160 || dir !== lastWheelDir
            || size > lastWheelSize * 1.8 + 20;
        lastWheelTime = now;
        lastWheelSize = size;
        lastWheelDir = dir;
        if (isAnimating) { canStep = false; edgeSince = 0; return; }

        const el = getActiveScrollContainer(activeCard());
        const atEdge = dir > 0 ? isAtBottom(el) : isAtTop(el);
        if (!atEdge) {
            canStep = false;
            edgeSince = 0;
            glideBy(el, delta);
            return;
        }
        if (isNewGesture) canStep = true;
        if (!edgeSince) edgeSince = now;
        const keptPushing = now - edgeSince > 650 && size > 30;
        if ((canStep || keptPushing) && size > 8) {
            canStep = false;
            edgeSince = 0;
            if (dir > 0) handleStepForward(); else handleStepBackward();
        }
    }, { passive: false });

    // Touch: the swipe must START at the top / bottom edge to change section
    let touchStartX = 0;
    let startedAtTop = false;
    let startedAtBottom = false;
    window.addEventListener('touchstart', (e) => {
        stopGlide();
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        const el = getActiveScrollContainer(activeCard());
        startedAtTop = !isAnimating && isAtTop(el);
        startedAtBottom = !isAnimating && isAtBottom(el);
    }, { passive: true });
    window.addEventListener('touchend', (e) => {
        if (isAnimating) return;
        const diffX = touchStartX - e.changedTouches[0].clientX;
        const diffY = touchStartY - e.changedTouches[0].clientY;
        if (Math.abs(diffX) > Math.abs(diffY)) return;
        if (diffY > 45 && startedAtBottom) handleStepForward();
        else if (diffY < -45 && startedAtTop) handleStepBackward();
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isExpanded) { setExpanded(false); return; }
        const dir = (e.key === 'ArrowDown' || e.key === 'PageDown') ? 1
            : (e.key === 'ArrowUp' || e.key === 'PageUp') ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        if (isAnimating) return;
        stopGlide();
        const el = getActiveScrollContainer(activeCard());
        if (!(dir > 0 ? isAtBottom(el) : isAtTop(el))) {
            const amount = e.key.startsWith('Page') ? el.clientHeight * 0.85 : 80;
            el.scrollBy({ top: dir * amount, behavior: 'smooth' });
        } else if (!e.repeat) {
            if (dir > 0) handleStepForward(); else handleStepBackward();
        }
    });

    jumpButtons.forEach((btn) => btn.addEventListener('click', (e) => {
        e.preventDefault();
        const targetIdx = Number(btn.getAttribute('data-pf-go'));
        if (isExpanded) setExpanded(false);
        if (!Number.isNaN(targetIdx)) goToCard(targetIdx);
    }));

    // ===== Shared portrait: hero -> Who Am I (glides to the left side) =====
    const flyer = document.querySelector('[data-pf-flyer]');
    const flyerTilt = flyer ? flyer.querySelector('.pf-flyer-tilt') : null;
    const heroCard = cards[0];
    const whoCard = document.querySelector('[data-pf-card="1"]');
    const heroPortrait = heroCard ? heroCard.querySelector('.pf-hero-editorial-portrait') : null;
    const whoSlot = whoCard ? whoCard.querySelector('[data-pf-portrait-slot]') : null;
    let flyerReady = false;

    const layoutPos = (el, root) => {
        let x = 0, y = 0, n = el;
        while (n && n !== root) {
            x += n.offsetLeft; y += n.offsetTop;
            const par = n.offsetParent;
            if (par && par !== root && par !== document.body) { x -= par.scrollLeft; y -= par.scrollTop; }
            n = par;
        }
        return { x, y };
    };

    function flyerTargets() {
        const hw = heroPortrait.offsetWidth, hh = heroPortrait.offsetHeight;
        const hp = layoutPos(heroPortrait, heroCard);
        const sw = whoSlot.offsetWidth, sh = whoSlot.offsetHeight;
        const sp = layoutPos(whoSlot, whoCard);
        const k = Math.min(sw / hw, sh / hh);
        const w = hw * k, h = hh * k;
        return {
            hero: { x: hp.x, y: hp.y, w: hw, h: hh },
            who: { x: sp.x + (sw - w) / 2, y: sp.y + sh - h - whoCard.scrollTop, w, h }
        };
    }

    function refreshFlyer(instantOffset) {
        if (!flyer || !flyerReady) return;
        const t = flyerTargets();
        const away = currentIndex > 1;
        const d = currentIndex === 0 ? t.hero : t.who;
        const y = d.y + (away ? -window.innerHeight * 0.22 : 0) + (instantOffset || 0);
        flyer.style.width = d.w + 'px';
        flyer.style.height = d.h + 'px';
        flyer.style.transform = 'translate3d(' + d.x + 'px,' + y + 'px,0)';
        flyer.classList.toggle('is-away', away);
    }

    if (flyer && flyerTilt && heroPortrait && whoSlot && whoCard) {
        const heroImg = heroPortrait.querySelector('img');
        if (heroImg) flyerTilt.appendChild(heroImg.cloneNode(true));
        document.body.classList.add('pf-flyer-on');
        const startFlyer = () => {
            if (flyerReady) { refreshFlyer(); return; }
            flyerReady = true;
            flyer.style.transition = 'none';
            refreshFlyer(36);
            void flyer.offsetWidth;
            flyer.style.transition = '';
            flyer.classList.add('is-ready');
            refreshFlyer();
        };
        requestAnimationFrame(startFlyer);
        window.addEventListener('load', () => refreshFlyer());
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => refreshFlyer());
        window.addEventListener('resize', () => refreshFlyer(), { passive: true });
        whoCard.addEventListener('scroll', () => { if (currentIndex === 1) refreshFlyer(); }, { passive: true });
    }

    // ===== Smooth staggered reveal for every page's content =====
    cards.forEach((card, idx) => {
        if (idx < 2) return;
        let n = 0;
        card.style.transition = 'none';
        card.classList.add('is-active');
        const walk = (el, depth) => {
            Array.from(el.children).forEach((ch) => {
                if (ch.matches('script, style, .pf-rv, [class*="pf-mas-tree"], [class*="pf-mas-scroll-item"], [class*="pf-mas-branch"]')) return;
                const cs = getComputedStyle(ch);
                if (cs.display === 'none') return;
                if (cs.animationName && cs.animationName !== 'none') return;
                if (depth < 3 && ch.children.length > 0) { walk(ch, depth + 1); }
                else { ch.classList.add('pf-rv'); ch.style.setProperty('--rv', String(Math.min(n++, 14))); }
            });
        };
        walk(card, 0);
        card.classList.remove('is-active');
        void card.offsetWidth;
        card.style.transition = '';
    });

    setExpanded(false);
    syncActiveNavItem(0);

    // Keep the pill navbar transparent on Hero; expanded on desktop (>= 768px) and collapsed on mobile
    const syncHeroNavbarExpansion = () => {
        const isHeroSection = currentIndex === 0;
        const isDesktop = window.innerWidth >= 768;
        if (navbar) {
            navbar.classList.toggle('is-hero-docked', isHeroSection);
        }
        if (isHeroSection) {
            setExpanded(isDesktop);
        } else {
            setExpanded(false);
        }
    };
    syncHeroNavbarExpansion();
    window.addEventListener('resize', syncHeroNavbarExpansion, { passive: true });

    // Mobile Single-Card Touch Slide for Education, AIA, MAS & Charity sliders
    document.querySelectorAll('[data-pf-edu-slider]').forEach((slider) => {
        const slides = Array.from(slider.querySelectorAll('[data-pf-edu-slide]'));
        let eduTouchStartX = 0;
        let eduTouchStartY = 0;
        const getCurrentEduIndex = () => Math.round(slider.scrollLeft / (slider.clientWidth || 1));
        const scrollToEduIndex = (targetIdx) => {
            if (!slides.length) return;
            const clamped = Math.max(0, Math.min(slides.length - 1, targetIdx));
            slider.scrollTo({ left: clamped * slider.clientWidth, behavior: 'smooth' });
        };
        slider.addEventListener('touchstart', (e) => {
            eduTouchStartX = e.touches[0].clientX;
            eduTouchStartY = e.touches[0].clientY;
        }, { passive: true });
        slider.addEventListener('touchend', (e) => {
            const diffX = eduTouchStartX - e.changedTouches[0].clientX;
            const diffY = eduTouchStartY - e.changedTouches[0].clientY;
            if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY)) {
                e.stopPropagation();
                const current = getCurrentEduIndex();
                scrollToEduIndex(diffX > 0 ? current + 1 : current - 1);
            }
        }, { passive: true });
    });

    // Smooth auto-slide between 2 images on AIA MDRT and Highest ANP cards
    const aiaImageTracks = Array.from(document.querySelectorAll('[data-pf-aia-img-track]'));
    if (aiaImageTracks.length) {
        let aiaSlideIdx = 0;
        window.setInterval(() => {
            aiaSlideIdx += 1;
            aiaImageTracks.forEach((track) => {
                track.style.transform = `translate3d(-${(aiaSlideIdx % (track.children.length || 1)) * 100}%, 0, 0)`;
            });
        }, 3200);
    }
});


(function () {
    var hero = document.querySelector('[data-pf-card="0"]');
    var whoCard3 = document.querySelector('[data-pf-card="1"]');
    var portrait = null;
    window.addEventListener('pointermove', function (e) {
        if (!portrait) portrait = document.querySelector('.pf-flyer-tilt');
        if (portrait && e.pointerType !== 'touch' && ((hero && hero.classList.contains('is-active')) || (whoCard3 && whoCard3.classList.contains('is-active')))) {
            var mx = e.clientX / innerWidth - 0.5, my = e.clientY / innerHeight - 0.5;
            portrait.style.transform = 'perspective(900px) rotateY(' + (mx * 8) + 'deg) rotateX(' + (-my * 6) + 'deg)';
        }
    }, { passive: true });
})();



(function () {
    var els = document.querySelectorAll('[data-count]');
    if (!els.length) return;
    var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function run(el) {
        var to = parseFloat(el.getAttribute('data-count')), from = parseFloat(el.getAttribute('data-from') || '0'), suf = el.getAttribute('data-suffix') || '';
        if (rm || isNaN(to)) { el.textContent = to + suf; return; }
        var d = 1600, t0 = null;
        cancelAnimationFrame(el._cf || 0);
        function step(ts) {
            if (t0 === null) t0 = ts;
            var k = Math.min(1, (ts - t0) / d), e = 1 - Math.pow(1 - k, 3);
            el.textContent = Math.round(from + (to - from) * e) + suf;
            if (k < 1) el._cf = requestAnimationFrame(step);
        }
        el.textContent = Math.round(from) + suf;
        el._cf = requestAnimationFrame(step);
    }
    var seen = new WeakMap();
    function sync(card) {
        var on = card.classList.contains('is-active');
        if (on && !seen.get(card)) { seen.set(card, true); setTimeout(function () { card.querySelectorAll('[data-count]').forEach(run); }, 450); }
        if (!on) seen.set(card, false);
    }
    var cards = new Set();
    els.forEach(function (el) { var c = el.closest('.pf-card'); if (c) cards.add(c); });
    cards.forEach(function (c) {
        new MutationObserver(function () { sync(c); }).observe(c, { attributes: true, attributeFilter: ['class'] });
        sync(c);
    });
})();


document.addEventListener('DOMContentLoaded', function () {
    var q = ['3', '4', '5', '7'].map(function (n) { var c = 'section[data-pf-card="' + n + '"] '; return c + '[data-pf-edu-slider],' + c + '[data-pf-edu-desktop-slider]'; }).join(',');
    document.querySelectorAll(q).forEach(function (sl) {
        var dots = document.createElement('div'); dots.className = 'pf-dots'; sl.after(dots);
        function step() { var a = sl.children[0], b = sl.children[1]; return b ? b.offsetLeft - a.offsetLeft : sl.clientWidth; }
        function mark() {
            var max = sl.scrollWidth - sl.clientWidth, n = dots.children.length, i = sl.scrollLeft >= max - 2 ? n - 1 : Math.round(sl.scrollLeft / (step() || 1));
            Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('is-on', k === i); });
        }
        function build() {
            dots.textContent = ''; if (!sl.clientWidth) return; var max = sl.scrollWidth - sl.clientWidth, n = max > 2 ? Math.ceil((max - 2) / step()) + 1 : 1;
            if (n < 2) return; for (let k = 0; k < n; k++) {
                var d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', 'Slide ' + (k + 1));
                d.onclick = function () { sl.scrollTo({ left: k * step(), behavior: 'smooth' }); }; dots.appendChild(d);
            } mark();
        }
        sl.addEventListener('scroll', mark, { passive: true }); new ResizeObserver(build).observe(sl);
    });
});

document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-pf-aia-img-track]').forEach(function (t) {
        function show() {
            var m = /(\d+(?:\.\d+)?)%/.exec(t.style.transform), i = m ? Math.round(m[1] / 100) : 0;
            Array.prototype.forEach.call(t.children, function (c, k) { c.classList.toggle('is-shown', k === i); });
        }
        new MutationObserver(show).observe(t, { attributes: true, attributeFilter: ['style'] }); show();
    });
});

document.addEventListener('DOMContentLoaded', function () {
    var sec = document.querySelector('section[data-pf-card="2"]'), v = sec && sec.querySelector('.pf-why-ins video');
    if (!v) return; var was = false;
    function sync() {
        var on = sec.classList.contains('is-active'); if (on === was) return; was = on;
        if (!on) { v.pause(); return; }
        var p = v.play(); if (p) p.catch(function (e) { if (e.name === 'NotAllowedError' && was) { v.muted = true; v.play().catch(function () { }); } });
    }
    new MutationObserver(sync).observe(sec, { attributes: true, attributeFilter: ['class'] }); sync();
});