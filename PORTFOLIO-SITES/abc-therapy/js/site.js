/* ABC Therapy: shared header, footer, gentle motion and page transitions */
(function () {
    'use strict';

    /* ---- practice settings: change these in one place ---- */
    const PRACTICE = {
        phone: '646.235.6133',
        tel: '+16462356133',
        email: '',                                  // e.g. hello@abcwellnessny.com (none listed yet)
        // SimplePractice "Request appointment" link. Until we have it, booking buttons lead to the Contact page.
        booking: '',
        portal: 'https://www.abcwellnessny.com/sign-in',
        privacy: 'https://d2lbv8vw960tc5.cloudfront.net/uploads/website_uploads/practice_1187509/upload_460985/ABC_Notice_of_Privacy_Practices.pdf'
    };

    // the logo lives inside this file, so it shows even if the assets folder is missing on the server
    const LOGO = 'data:image/png;base64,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';

    const PAGES = [
        ['index.html', 'Home'],
        ['about.html', 'About'],
        ['services.html', 'Services'],
        ['fees.html', 'Fees & FAQ'],
        ['contact.html', 'Contact']
    ];
    const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const cur = href => (href === here ? ' aria-current="page"' : '');
    const bookHref = PRACTICE.booking || 'contact.html#book';
    const bookAttr = PRACTICE.booking ? ' target="_blank" rel="noopener"' : '';
    const I = {
        pin: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
        phone: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
        lock: '<svg class="ico" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
        heart: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-4 5 5 0 0 1 9 4c-2 4.5-9 9-9 9z"/></svg>'
    };

    /* ---- header (centred) ---- */
    const head = document.querySelector('[data-site-head]');
    if (head) {
        head.className = 'site-head';
        head.innerHTML = `
        <div class="util">
            <span>${I.pin}New York City · Telehealth available</span>
            <span>${I.phone}<a href="tel:${PRACTICE.tel}">${PRACTICE.phone}</a></span>
            <span>${I.lock}<a href="${PRACTICE.portal}" target="_blank" rel="noopener">Client Portal</a></span>
        </div>
        <div class="head-in">
            <a class="brand" href="index.html" aria-label="ABC Therapy home"><img src="${LOGO}" alt="Align Balance Cultivate: A Therapy Practice"></a>
            <nav class="nav" aria-label="Main">
                ${PAGES.map(([h, n]) => `<a href="${h}"${cur(h)}>${n}</a>`).join('')}
                <a class="btn btn-primary" data-book href="${bookHref}"${bookAttr}>Request appointment</a>
            </nav>
            <button class="burger" aria-label="Open menu" aria-expanded="false" aria-controls="menu"><i></i></button>
        </div>`;
        const menu = document.createElement('div');
        menu.className = 'menu'; menu.id = 'menu';
        menu.innerHTML = `
            ${PAGES.map(([h, n]) => `<a href="${h}"${cur(h)}>${n}</a>`).join('')}
            <a class="btn btn-primary" data-book href="${bookHref}"${bookAttr}>Request appointment</a>
            <div class="m-meta">New York City · Telehealth available<br><a href="tel:${PRACTICE.tel}">${PRACTICE.phone}</a> · <a href="${PRACTICE.portal}" target="_blank" rel="noopener">Client Portal</a></div>`;
        head.after(menu);
        const burger = head.querySelector('.burger');
        const setMenu = open => {
            document.body.classList.toggle('menu-open', open);
            burger.setAttribute('aria-expanded', open);
            burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        };
        burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
        addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
        menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
        const onScroll = () => head.classList.toggle('scrolled', scrollY > 30);
        addEventListener('scroll', onScroll, { passive: true }); onScroll();
    }

    /* ---- footer (centred) ---- */
    const foot = document.querySelector('[data-site-foot]');
    if (foot) {
        foot.className = 'site-foot';
        foot.innerHTML = `
        <div class="wrap">
            <a class="f-logo" href="index.html" aria-label="ABC Therapy home"><img src="${LOGO}" alt="Align Balance Cultivate: A Therapy Practice"></a>
            <p class="f-tag">A space to talk, recharge, and find balance.</p>
            <nav class="f-nav" aria-label="Footer">${PAGES.map(([h, n]) => `<a href="${h}">${n}</a>`).join('')}</nav>
            <div class="f-contact">
                <span>New York City · Telehealth available</span>
                <a href="tel:${PRACTICE.tel}">${PRACTICE.phone}</a>
                ${PRACTICE.email ? `<a href="mailto:${PRACTICE.email}">${PRACTICE.email}</a>` : ''}
                <a href="${PRACTICE.portal}" target="_blank" rel="noopener">Client Portal</a>
            </div>
            <div class="f-crisis">${I.heart}<div><b>In crisis or need to talk now?</b> Call or text <b>988</b>, the Suicide &amp; Crisis Lifeline, any time. If you or someone else is in immediate danger, call <b>911</b>.</div></div>
            <div class="f-legal">
                <a href="${PRACTICE.privacy}" target="_blank" rel="noopener">Notice of Privacy Practices</a>
                <a href="fees.html#good-faith">Good Faith Estimate</a>
                <a href="https://www.cms.gov/nosurprises" target="_blank" rel="noopener">No Surprises Act</a>
            </div>
            <p class="f-note">You have the right to receive a Good Faith Estimate of what your services may cost. The client portal is not for emergencies.<br>© ${new Date().getFullYear()} Align Balance Cultivate LCSW PLLC</p>
        </div>`;
    }

    document.querySelectorAll('img[data-logo]').forEach(i => { i.src = LOGO; });

    /* booking buttons placed in page content */
    document.querySelectorAll('[data-book]').forEach(a => {
        a.href = bookHref;
        if (PRACTICE.booking) { a.target = '_blank'; a.rel = 'noopener'; }
    });
    document.querySelectorAll('[data-tel]').forEach(a => { a.href = 'tel:' + PRACTICE.tel; if (!a.textContent.trim()) a.textContent = PRACTICE.phone; });
    document.querySelectorAll('[data-portal]').forEach(a => { a.href = PRACTICE.portal; a.target = '_blank'; a.rel = 'noopener'; });

    /* ---- the appointment request form (demo: nothing is sent anywhere yet) ----
       Only the Contact page's own Request appointment button opens it; the other buttons lead to that page.
       Once PRACTICE.booking holds a real booking link, every button goes there instead. */
    const DEMO_FORM = !PRACTICE.booking;
    let modal = null, lastFocus = null;
    function buildModal() {
        const chip = (name, val, type = 'radio', checked = false) =>
            `<label class="opt"><input type="${type}" name="${name}" value="${val}"${checked ? ' checked' : ''}><span>${val}</span></label>`;
        modal = document.createElement('div');
        modal.className = 'rq';
        modal.innerHTML = `
        <div class="rq-back" data-close></div>
        <div class="rq-panel" role="dialog" aria-modal="true" aria-labelledby="rq-title">
            <button class="rq-x" type="button" aria-label="Close" data-close>×</button>
            <form class="rq-form" novalidate>
                <p class="eyebrow">Request an appointment</p>
                <h2 id="rq-title">Let's find a time <em>for you.</em></h2>
                <p class="rq-intro">It takes about a minute. We'll reach out within one business day to confirm.</p>

                <fieldset>
                    <legend>About you</legend>
                    <div class="rq-grid">
                        <label class="fld"><span>First name *</span><input name="first" autocomplete="given-name" required></label>
                        <label class="fld"><span>Last name *</span><input name="last" autocomplete="family-name" required></label>
                        <label class="fld"><span>Email *</span><input name="email" type="email" autocomplete="email" required></label>
                        <label class="fld"><span>Phone *</span><input name="phone" type="tel" autocomplete="tel" required></label>
                    </div>
                    <div class="rq-row"><span class="rq-lab">Best way to reach you</span><div class="opts">${chip('contact', 'Phone call', 'radio', true)}${chip('contact', 'Text')}${chip('contact', 'Email')}</div></div>
                </fieldset>

                <fieldset>
                    <legend>Your appointment</legend>
                    <div class="rq-row"><span class="rq-lab">Type of therapy</span><div class="opts">${chip('type', 'Individual', 'radio', true)}${chip('type', 'Couples')}${chip('type', 'Family')}${chip('type', 'Not sure yet')}</div></div>
                    <div class="rq-row"><span class="rq-lab">Session format</span><div class="opts">${chip('format', 'Telehealth', 'radio', true)}${chip('format', 'In person')}${chip('format', 'No preference')}</div></div>
                    <div class="rq-row"><span class="rq-lab">Therapist</span><div class="opts">${chip('therapist', 'No preference', 'radio', true)}${chip('therapist', 'Charles Barrios')}${chip('therapist', 'Angelica M. Barrios')}</div></div>
                    <div class="rq-row"><span class="rq-lab">Preferred times <small>(choose any)</small></span><div class="opts">${chip('times', 'Weekday mornings', 'checkbox')}${chip('times', 'Weekday afternoons', 'checkbox')}${chip('times', 'Evenings', 'checkbox')}</div></div>
                    <div class="rq-grid">
                        <label class="fld"><span>Payment</span><select name="pay"><option>Insurance</option><option>Self-pay</option><option>Not sure</option></select></label>
                        <label class="fld"><span>Insurance plan <small>(optional)</small></span><input name="plan" placeholder="e.g. Aetna, Cigna"></label>
                    </div>
                    <label class="fld"><span>Anything that would help us schedule? <small>(optional)</small></span><textarea name="note" rows="3" placeholder="Days that work best, questions about fees…"></textarea></label>
                    <p class="rq-privacy">For your privacy, please don't include health details here. We'll talk about what brings you in during a private conversation.</p>
                </fieldset>

                <label class="rq-consent"><input type="checkbox" name="consent" required><span>I understand this form is not for emergencies. If I'm in crisis I'll call or text <b>988</b>, or call <b>911</b>.</span></label>
                <p class="rq-error" role="alert" hidden>Please fill in the highlighted fields.</p>
                <button class="btn btn-primary rq-send" type="submit">Send request</button>
                <p class="rq-demo">Demo preview: this form doesn't send anything yet.</p>
            </form>
            <div class="rq-done" hidden>
                <div class="rq-check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
                <h2 tabindex="-1">Thank you, <span class="rq-name"></span>.</h2>
                <p>Your request is in. We'll reach out within one business day by <b class="rq-how"></b> to find a time that works for you.</p>
                <p class="rq-small">Reaching out is the hardest step, and you've taken it.</p>
                <button class="btn btn-ghost" type="button" data-close>Close</button>
                <p class="rq-demo">Demo preview: nothing was sent.</p>
            </div>
        </div>`;
        document.body.appendChild(modal);
        const form = modal.querySelector('form'), done = modal.querySelector('.rq-done'), err = modal.querySelector('.rq-error');
        modal.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
        form.addEventListener('input', e => e.target.closest('.fld, .rq-consent')?.classList.remove('bad'));
        form.addEventListener('submit', e => {
            e.preventDefault();
            let firstBad = null;
            form.querySelectorAll('[required]').forEach(el => {
                const ok = el.type === 'checkbox' ? el.checked : el.value.trim() && el.checkValidity();
                el.closest('.fld, .rq-consent').classList.toggle('bad', !ok);
                if (!ok && !firstBad) firstBad = el;
            });
            err.hidden = !firstBad;
            if (firstBad) { firstBad.focus(); return; }
            const f = new FormData(form);
            const how = { 'Phone call': 'phone', 'Text': 'text', 'Email': 'email' }[f.get('contact')] || 'phone';
            done.querySelector('.rq-name').textContent = f.get('first').trim();
            done.querySelector('.rq-how').textContent = how;
            form.hidden = true; done.hidden = false;
            modal.querySelector('.rq-panel').scrollTop = 0;
            done.querySelector('h2').focus();
        });
        // keep keyboard focus inside the window
        modal.addEventListener('keydown', e => {
            if (e.key === 'Escape') { closeModal(); return; }
            if (e.key !== 'Tab') return;
            const f = [...modal.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter(el => el.offsetParent);
            if (!f.length) return;
            if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
            else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
        });
    }
    function openModal() {
        if (!modal) buildModal();
        const form = modal.querySelector('form');
        form.reset(); form.hidden = false;
        form.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));
        modal.querySelector('.rq-error').hidden = true;
        modal.querySelector('.rq-done').hidden = true;
        lastFocus = document.activeElement;
        document.body.classList.remove('menu-open');
        document.body.classList.add('rq-open');
        requestAnimationFrame(() => { modal.classList.add('on'); setTimeout(() => modal.querySelector('input[name="first"]').focus({ preventScroll: true }), 350); });
    }
    function closeModal() {
        if (!modal) return;
        modal.classList.remove('on');
        document.body.classList.remove('rq-open');
        if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }
    if (DEMO_FORM) {
        document.addEventListener('click', e => {
            const a = e.target.closest('#book [data-book]');   // only the button in the Contact page's Call Us card
            if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            openModal();
        }, true);
    }

    /* ---- the draft note ---- */
    const dn = document.querySelector('.draft-note button');
    if (dn) dn.addEventListener('click', () => dn.parentElement.remove());

    /* ---- gentle reveals ---- */
    const els = document.querySelectorAll('.rv');
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(es => es.forEach(e => {
            if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
        }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        els.forEach(el => io.observe(el));
    } else els.forEach(el => el.classList.add('in'));

    /* ---- page transitions: a cream veil rises, the logo breathes, the next page settles in ---- */
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let veil = document.querySelector('.veil');   // written at the top of each page so it covers from the first paint
    if (!veil) {
        veil = document.createElement('div');
        veil.className = 'veil'; veil.setAttribute('aria-hidden', 'true');
        veil.innerHTML = '<div class="v-logo"><img src="${LOGO}" alt=""></div>';
        document.body.prepend(veil);
    }
    // when we arrived through the veil, lift it (the class was set in <head> before the first paint)
    if (document.documentElement.classList.contains('arrive')) {
        veil.addEventListener('animationend', () => document.documentElement.classList.remove('arrive'), { once: true });
        setTimeout(() => document.documentElement.classList.remove('arrive'), 1600);
    }
    document.addEventListener('click', e => {
        if (calm || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest('a');
        if (!a || a.target || a.hasAttribute('download')) return;
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname)) return;
        if (url.pathname === location.pathname) return;   // same page (e.g. #anchors)
        e.preventDefault();
        try { sessionStorage.setItem('abc-veil', '1'); } catch (err) {}
        document.body.classList.remove('menu-open');
        veil.classList.add('cover');
        setTimeout(() => { location.href = a.href; }, 680);
    });
    // coming back with the browser's back button: never leave the veil down
    addEventListener('pageshow', e => { if (e.persisted) { veil.classList.remove('cover'); document.documentElement.classList.remove('arrive'); } });
})();
