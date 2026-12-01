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
            <a class="brand" href="index.html" aria-label="ABC Therapy home"><img src="assets/logo.png" alt="Align Balance Cultivate: A Therapy Practice"></a>
            <nav class="nav" aria-label="Main">
                ${PAGES.map(([h, n]) => `<a href="${h}"${cur(h)}>${n}</a>`).join('')}
                <a class="btn btn-primary" href="${bookHref}"${bookAttr}>Request appointment</a>
            </nav>
            <button class="burger" aria-label="Open menu" aria-expanded="false" aria-controls="menu"><i></i></button>
        </div>`;
        const menu = document.createElement('div');
        menu.className = 'menu'; menu.id = 'menu';
        menu.innerHTML = `
            ${PAGES.map(([h, n]) => `<a href="${h}"${cur(h)}>${n}</a>`).join('')}
            <a class="btn btn-primary" href="${bookHref}"${bookAttr}>Request appointment</a>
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
            <a class="f-logo" href="index.html" aria-label="ABC Therapy home"><img src="assets/logo.png" alt="Align Balance Cultivate: A Therapy Practice"></a>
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

    /* booking buttons placed in page content */
    document.querySelectorAll('[data-book]').forEach(a => {
        a.href = bookHref;
        if (PRACTICE.booking) { a.target = '_blank'; a.rel = 'noopener'; }
    });
    document.querySelectorAll('[data-tel]').forEach(a => { a.href = 'tel:' + PRACTICE.tel; if (!a.textContent.trim()) a.textContent = PRACTICE.phone; });
    document.querySelectorAll('[data-portal]').forEach(a => { a.href = PRACTICE.portal; a.target = '_blank'; a.rel = 'noopener'; });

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
        veil.innerHTML = '<div class="v-logo"><img src="assets/logo.png" alt=""></div>';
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
