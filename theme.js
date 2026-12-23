// Sketchbook theme: doodle faces, folding sections and small puzzles. Shared by every page.
(function () {
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

    // ---------- Doodles ----------
    const eye = (x, y) => '<circle class="pupil" cx="' + x + '" cy="' + y + '" r="2.8" fill="#1f1f24" stroke="none"/>';
    const eyes = eye(23, 31) + eye(39, 31);
    const smile = '<path d="M22 41q9 8 18 0"/>';
    const blush = '<g fill="#ff8f8f" stroke="none" opacity=".55"><circle cx="18" cy="38" r="3.4"/><circle cx="44" cy="38" r="3.4"/></g>';
    const cast = {
        mia: '<path d="M12 33C3 18 17 3 31 6c15-3 28 11 19 27z" fill="#3a2140"/><circle cx="31" cy="6" r="5.5" fill="#3a2140"/><path d="M14 26c1-9 9-13 17-12 9-1 16 4 17 12 1 15-7 27-17 27S13 41 14 26z" fill="#d99a6c"/><path d="M14 26c1-9 9-13 17-12 9-1 16 4 17 12-7-1-13-5-16-11-3 6-9 10-18 11z" fill="#3a2140"/>' + blush + eyes + smile,
        sam: '<path d="M14 28c0-10 8-16 17-16s17 6 17 16c0 14-7 25-17 25S14 42 14 28z" fill="#ffd9b5"/><path d="M12 27l1-13 7 4 3-11 8 7 7-8 3 11 8-4 1 14c-6-1-7-6-9-8-7 3-17 3-22 0-2 3-3 7-7 8z" fill="#e2572b"/><circle cx="23" cy="31" r="7" fill="#fff"/><circle cx="39" cy="31" r="7" fill="#fff"/><path d="M30 31h2"/>' + eyes + '<path d="M25 44q6 4 12 0"/>',
        cat: '<path d="M12 30L10 9l13 8c5-2 11-2 16 0l13-8-2 21c1 14-8 23-19 23S11 44 12 30z" fill="#ff9d3c"/><path d="M14 15l6 4-5 5zM48 15l-6 4 5 5z" fill="#ffc9b0" stroke="none"/><path d="M28 18v6M34 18v6M31 17v8" stroke="#b85c10"/><ellipse cx="31" cy="42" rx="10" ry="7" fill="#fff" stroke="none"/><circle cx="23" cy="31" r="5" fill="#e6f58c"/><circle cx="39" cy="31" r="5" fill="#e6f58c"/>' + eyes + '<path d="M28 38l3 3 3-3z" fill="#e2572b"/><path d="M31 41v3M31 44c-3 4-7 3-8 1M31 44c3 4 7 3 8 1M3 34l12 2M3 42l12-2M59 34l-12 2M59 42l-12-2"/>',
        bot: '<path d="M31 13V5"/><circle cx="31" cy="4" r="3" fill="#e2572b"/><path d="M7 27v10M55 27v10" stroke-width="4"/><rect x="11" y="14" width="40" height="36" rx="5" fill="#8fdce8"/><rect x="16" y="23" width="13" height="13" fill="#fff"/><rect x="33" y="23" width="13" height="13" fill="#fff"/>' + eye(23, 30) + eye(39, 30) + '<path d="M20 42h22M25 39v6M31 39v6M37 39v6"/>'
    };
    // Things that talk (Heap, HashMap, final...) get a colourful blob each.
    const blobs = [
        '<path d="M9 32C7 14 21 8 32 9s24 9 21 26-14 19-25 18S10 47 9 32z" fill="#ff9ecb"/>',
        '<path d="M11 13l39-3 3 38-41 4z" fill="#7cc8ff"/>',
        '<path d="M31 6c5 9 25 32 22 41-2 7-40 8-44 1C6 39 26 15 31 6z" fill="#b6e04a"/>'
    ];
    const whites = '<circle cx="23" cy="31" r="6" fill="#fff"/><circle cx="39" cy="31" r="6" fill="#fff"/>';

    // One picture per topic, 120 x 90. Used on the home cards and in every page's opening.
    const t = (x, y, s, text, more) => '<text x="' + x + '" y="' + y + '" font-size="' + s + '" text-anchor="middle" fill="#1f1f24" stroke="none" font-weight="700" ' + (more || '') + '>' + text + '</text>';
    const tile = (x, y, r, fill, ch) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')"><rect x="-12" y="-13" width="24" height="26" rx="3" fill="' + fill + '"/>' + t(0, 7, 19, ch) + '</g>';
    const pics = {
        home: '<path d="M14 72l74-3 1 13-74 3z" fill="#ff6b5e"/><path d="M20 58l66 0 0 12-66 1z" fill="#7cc8ff"/><path d="M12 45l70 2 0 11-70-1z" fill="#b6e04a"/><path d="M22 51h36M30 64h40M26 78h44"/><path d="M92 52h20v24c0 5-3 8-8 8h-4c-5 0-8-3-8-8z" fill="#fff"/><path d="M112 58c9-1 9 13 0 13M97 45c-4-5 4-7 0-13M106 45c-4-5 4-7 0-13"/>',
        oop: '<path d="M60 34v14M28 62V48h64v14"/><rect x="34" y="6" width="52" height="29" rx="4" fill="#fff"/>' + t(60, 26, 14, 'Parent') + '<rect x="4" y="58" width="48" height="27" rx="4" fill="#ffe45c"/>' + t(28, 76, 11, 'Child 1') + '<rect x="68" y="58" width="48" height="27" rx="4" fill="#7cc8ff"/>' + t(92, 76, 11, 'Child 2'),
        exc: '<path d="M4 70q16-8 26-20M6 82q22-6 34-20M2 56q12-6 18-14"/><path d="M72 4l7 14 15-7-3 16 17 3-12 12 12 11-17 3 4 16-15-6-8 14-8-14-15 6 4-16-17-3 12-11-12-12 17-3-3-16 15 7z" fill="#ffe45c"/>' + t(72, 57, 44, '!'),
        arr: '<rect x="4" y="38" width="28" height="30" fill="#fff"/><rect x="32" y="38" width="28" height="30" fill="#7cc8ff"/><rect x="60" y="38" width="28" height="30" fill="none" stroke-dasharray="4 4"/><rect x="88" y="38" width="28" height="30" fill="#ff9ecb"/><g transform="rotate(10 74 18)"><rect x="60" y="3" width="28" height="29" fill="#ff6b5e"/>' + t(74, 25, 19, '9') + '</g>' + t(18, 60, 19, '7') + t(46, 60, 19, '2') + t(102, 60, 19, '4') + t(18, 84, 11, '0') + t(46, 84, 11, '1') + t(74, 84, 11, '2') + t(102, 84, 11, '3'),
        str: '<path d="M2 24Q60 74 118 20"/>' + tile(20, 42, -10, '#ff9ecb', 'J') + tile(47, 55, -3, '#ffe45c', 'A') + tile(75, 54, 5, '#7cc8ff', 'V') + tile(101, 40, 12, '#fff', 'A'),
        col: '<path d="M6 48h50v36H6z" fill="#ffe45c"/><path d="M6 48l7-9h50l-7 9M56 84l7-8V39"/>' + t(31, 72, 15, 'List') + '<path d="M66 48h46v36H66z" fill="#ff9ecb"/>' + t(89, 72, 15, 'Set') + '<path d="M36 6h50v32H36z" fill="#fff"/>' + t(61, 28, 15, 'Map') + '<path d="M66 48l6-6h46l-6 6M112 84l6-7V42"/>',
        pat: '<path d="M8 28h18c-6-14 18-14 12 0h20v18c14-6 14 18 0 12v24H8V58c14 6 14-18 0-12z" fill="#ffe45c"/><path d="M70 14h16c-5-13 17-13 12 0h16v52H70V46c-13 5-13-17 0-12z" fill="#7cc8ff" transform="rotate(12 92 40)"/>',
        cmp: '<path d="M6 8h48v34H28l-10 12v-12H6z" fill="#fff"/>' + t(30, 33, 22, '==') + '<path d="M52 46h64v30h-12v11L92 76H52z" fill="#ffe45c"/>' + t(84, 67, 15, 'equals()') + '<path d="M78 4L66 24h10l-6 16 20-22H79l8-14z" fill="#ff6b5e"/>',
        lin: '<rect x="6" y="8" width="108" height="74" rx="6" fill="#1f1f24"/><path d="M6 24h108" stroke="#fff"/><g stroke="none"><circle cx="16" cy="16" r="3.4" fill="#ff6b5e"/><circle cx="27" cy="16" r="3.4" fill="#ffe45c"/><circle cx="38" cy="16" r="3.4" fill="#b6e04a"/><g font-family="Menlo, Consolas, monospace" font-size="12"><text x="14" y="42" fill="#b6e04a">$ whoami</text><text x="14" y="57" fill="#fff">your boss</text><text x="14" y="73" fill="#b6e04a">$</text></g><rect class="blink" x="26" y="63" width="8" height="12" fill="#ffe45c"/></g>',
        api: '<path d="M24 60a36 36 0 0 1 72 0z" fill="#fff"/><circle cx="60" cy="18" r="6" fill="#ffe45c"/><path d="M10 60h100l-9 10H19z" fill="#ffe45c"/><path d="M34 52a27 27 0 0 1 9-15"/><path d="M60 70v14M44 85h32"/>' + t(63, 53, 20, '{ }'),
        sel: '<rect x="8" y="12" width="92" height="66" rx="7" fill="#fff"/><path d="M8 28h92"/><circle cx="17" cy="20" r="2.5" fill="#ff7a66"/><circle cx="26" cy="20" r="2.5" fill="#ffe45c"/><path d="M20 40h44M20 50h30"/><rect x="42" y="57" width="44" height="15" rx="4" fill="#ffe45c"/><path d="M78 62l5 25 6-8 9 8 5-5-9-8 9-5z" fill="#fff"/>',
        sql: '<path d="M8 20v50c0 8 14 13 30 13s30-5 30-13V20" fill="#fff"/><path d="M8 37c0 8 14 13 30 13s30-5 30-13M8 54c0 8 14 13 30 13s30-5 30-13"/><ellipse cx="38" cy="20" rx="30" ry="12" fill="#ffe45c"/><g transform="rotate(-8 88 48)"><circle cx="88" cy="42" r="19" fill="#d8f1ff"/><path d="M101 56l13 17" stroke-width="7"/>' + t(88, 50, 23, '?') + '</g>',
        git: '<path d="M12 66h96M32 66c14 0 8-40 24-40h22c16 0 8 40 24 40" stroke-width="5"/><circle cx="14" cy="66" r="9" fill="#fff"/><circle cx="50" cy="66" r="9" fill="#fff"/><circle cx="104" cy="66" r="10" fill="#ffe45c"/><circle cx="56" cy="26" r="9" fill="#ff6b5e"/><circle cx="80" cy="26" r="9" fill="#7cc8ff"/>' + t(24, 86, 11, 'main') + t(68, 10, 11, 'feature')
    };
    const svg = (box, inner, w) => '<svg viewBox="' + box + '" aria-hidden="true" fill="none" stroke="#1f1f24" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" font-family="Chalkboard SE, Segoe Print, Bradley Hand, Comic Sans MS, cursive">' + inner + '</svg>';
    const openings = {
        home: ['cat', 'Read less.', 'Play more.'], oop: ['mia', 'So who runs', 'first?'], exc: ['sam', 'Somebody', 'catch it!'], arr: ['cat', 'One box', 'escaped.'],
        str: ['mia', 'Spell it', 'backwards!'], col: ['sam', 'Which box', 'was it?'], pat: ['bot', 'I have seen', 'this before.'], cmp: ['cat', 'They are at', 'it again.'],
        lin: ['bot', 'Say it in', 'commands.'], git: ['sam', 'Who pushed', 'to main?!'], sql: ['mia', 'Where are', 'my rows?'], sel: ['bot', 'I click.', 'You relax.'], api: ['cat', 'One 200 OK,', 'with milk.']
    };
    const shirts = { mia: '#ff6b5e', sam: '#4f7df3', cat: '#ff9d3c', bot: '#8fdce8' };
    $$('[data-art]').forEach(a => { a.innerHTML = svg('0 0 120 92', pics[a.dataset.art], 2.4); });
    $$('[data-hero]').forEach(h => {
        const [who, one, two] = openings[h.dataset.hero];
        h.innerHTML = svg('0 0 460 330',
            '<g class="bob" stroke-width="2"><g transform="translate(192 40) scale(2.15)">' + pics[h.dataset.hero] + '</g></g>' +
            '<path d="M10 330c0-52 34-76 80-76s80 24 80 76z" fill="' + shirts[who] + '" stroke-width="4"/>' +
            '<g transform="translate(8 108) scale(2.65)" stroke-width="1.6">' + cast[who] + '</g>' +
            '<path d="M22 10h132c14 0 16 6 16 18v32c0 13-5 17-18 17h-44l-14 24-6-24H24C10 77 6 72 6 60V28c0-13 4-18 16-18z" fill="#fff" stroke-width="3.5"/>' +
            t(88, 38, 21, one) + t(88, 64, 21, two), 3);
    });
    // Eyes follow the pointer.
    if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
        let busy = false;
        addEventListener('pointermove', e => {
            if (busy) return;
            busy = true;
            requestAnimationFrame(() => {
                busy = false;
                $$('.face svg, .hero-art svg').forEach(s => {
                    const r = s.getBoundingClientRect();
                    if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
                    const hero = r.width > 150, dx = e.clientX - (r.left + r.width * (hero ? 0.2 : 0.5)), dy = e.clientY - (r.top + r.height * (hero ? 0.57 : 0.5)), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 120) * 2.4;
                    $$('.pupil', s).forEach(p => p.setAttribute('transform', 'translate(' + (dx / d * k).toFixed(2) + ' ' + (dy / d * k).toFixed(2) + ')'));
                });
            });
        }, { passive: true });
    }
    // Paper stars for a right answer.
    window.paperStars = party;
    function party(at) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = at.getBoundingClientRect(), box = el('div', 'party');
        box.style.left = r.left + Math.min(r.width / 2, 220) + 'px';
        box.style.top = r.top + r.height / 2 + 'px';
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2, far = 70 + (i * 37) % 80, s = el('i');
            s.style.cssText = '--x:' + Math.cos(a) * far * 1.5 + 'px;--y:' + (Math.sin(a) * far - 30) + 'px;background:' + ['#ffe45c', '#ff6b5e', '#7cc8ff', '#b6e04a', '#ff9ecb'][i % 5];
            box.append(s);
        }
        document.body.append(box);
        setTimeout(() => box.remove(), 1000);
    }
    const moods = [smile, '<path d="M23 43c4-4 12-4 16 0"/>', '<path d="M24 42h14"/>'];
    function drawFaces(root) {
        $$('.face:not([data-drawn])', root).forEach(f => {
            const who = f.dataset.who, n = +f.dataset.n || 0;
            const art = cast[who] || blobs[n % 3] + whites + eyes + moods[n % 3];
            f.dataset.drawn = '1';
            f.insertAdjacentHTML('afterbegin', svg('0 0 62 58', art, 2));
        });
    }
    const names = { mia: 'Mia', sam: 'Sam', cat: 'Semi', bot: 'JVM' };
    function say(who, text, right) {
        const d = el('div', 'say' + (right ? ' r' : ''));
        const f = el('div', 'face', names[who] || who);
        f.dataset.who = who;
        d.append(f, el('p', '', text));
        return d;
    }

    // Bubbles pop in, one after the other, when they scroll into view.
    const seen = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches && new IntersectionObserver(list => {
        list.filter(e => e.isIntersecting).forEach((e, i) => { e.target.style.animationDelay = i * 0.12 + 's'; e.target.classList.add('pop'); seen.unobserve(e.target); });
    });
    const arrive = root => { if (seen) $$('.say, .sticky', root).forEach(x => seen.observe(x)); };

    // ---------- Reveal and mystery guest ----------
    function wire(root) {
        drawFaces(root);
        arrive(root);
        $$('.pencil:not(.guest):not([data-on])', root).forEach(p => {
            p.dataset.on = '1';
            const a = p.querySelector('.ans'), b = el('button', 'btn', 'Check my answer');
            if (!a) return;
            a.hidden = true;
            a.before(b);
            b.onclick = () => { a.hidden = false; b.remove(); };
        });
        $$('.guest:not([data-on])', root).forEach(g => {
            g.dataset.on = '1';
            const list = JSON.parse(g.querySelector('script').textContent), all = [...new Set(list.map(x => x[1]))];
            let at = 0;
            const box = el('div');
            box.setAttribute('aria-live', 'polite');
            g.append(box);
            const draw = () => {
                box.replaceChildren();
                if (at === list.length) {
                    const again = el('button', 'btn', 'Play again');
                    again.onclick = () => { at = 0; draw(); };
                    box.append(say('cat', 'You unmasked all ' + list.length + '. Purrfect.'), again);
                    drawFaces(box);
                    return;
                }
                const [clue, right] = list[at];
                box.append(el('p', '', 'Guest ' + (at + 1) + ' of ' + list.length + ': “' + clue + '”'));
                const opts = el('div', 'opts');
                const others = all.filter(x => x !== right);
                const pick = [right, ...[0, 1, 2].map(i => others[(at * 2 + i) % others.length])].filter((x, i, a) => x && a.indexOf(x) === i);
                pick.sort((a, b) => a.localeCompare(b)).forEach(o => {
                    const b = el('button', 'btn', o);
                    b.onclick = () => {
                        if (o !== right) { b.classList.add('bad'); b.disabled = true; return; }
                        $$('button', opts).forEach(x => x.disabled = true);
                        b.classList.add('good');
                        party(b);
                        const next = el('button', 'btn', at + 1 === list.length ? 'Finish' : 'Next guest');
                        next.onclick = () => { at++; draw(); };
                        box.append(next);
                        next.focus({ preventScroll: true });
                    };
                    opts.append(b);
                });
                box.append(opts);
            };
            draw();
        });
    }

    // ---------- Long guides: sections fold, long code is cut ----------
    $$('.content-section').forEach((s, i) => {
        const h = s.querySelector('.section-header h3'), body = s.querySelector('.section-body');
        if (!h || !body) return;
        const b = el('button');
        b.append(...h.childNodes);
        h.append(b);
        const open = on => { body.hidden = !on; b.setAttribute('aria-expanded', on); };
        b.onclick = () => open(body.hidden);
        open(i === 0);
    });
    $$('.code-block-java, .section-body .code-block, .section-body .code-block-text').forEach(c => {
        if (c.textContent.split('\n').length < 24) return;
        c.classList.add('long');
        const b = el('button', 'btn more', 'Show the rest of the code');
        b.onclick = () => { c.classList.remove('long'); b.remove(); };
        c.after(b);
    });

    // ---------- Quiz pages: comments from the cast, and coffee breaks ----------
    if (window.BREAKS && typeof displayQuestion === 'function') {
        const cheers = ['Yes! Even the compiler is smiling.', 'Correct. Say why out loud, that is what the interviewer wants.', 'Got it. Semi the cat blinks slowly in approval.', 'Right! Could you explain it to a new teammate?'];
        const oops = ['Not that one. Read the code again, slowly, line by line.', 'A popular wrong answer! That is why interviewers love this one.', 'Hmm, no. What type is the real object, not the variable?', 'Close, but the JVM disagrees. Have another go.'];
        const box = document.getElementById('questionContainer');
        const talk = (who, text) => { $$('.react', box).forEach(x => x.remove()); const s = say(who, text); s.classList.add('react'); s.setAttribute('role', 'status'); box.querySelector('.options').after(s); drawFaces(s); };
        const oldShow = displayQuestion, oldPick = selectOption;
        displayQuestion = function (i) {
            oldShow(i);
            const html = window.BREAKS[i];
            if (html) { box.querySelector('.question-container').insertAdjacentHTML('afterbegin', html); wire(box); }
        };
        selectOption = function (i) {
            oldPick(i);
            const ok = questionsData[currentQuestion].correct_index === i;
            if (ok) party($$('.option', box)[i]);
            talk(ok ? 'mia' : currentQuestion % 2 ? 'sam' : 'bot', (ok ? cheers : oops)[(currentQuestion + i) % 4]);
        };
        // The page may already have drawn the first question without its scene.
        if (box.querySelector('.options')) displayQuestion(currentQuestion);
    }

    // ---------- Program pages: a story, a puzzle, then the code ----------
    if (window.STORIES && typeof showProgram === 'function') {
        const oldShow = showProgram;
        const firstMethod = code => {
            const lines = code.split('\n').filter(l => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).map(l => l.replace(/\s+\/\/.*$/, ''));
            const out = [];
            let depth = 0, on = false;
            for (const l of lines) {
                if (!on && !/\{\s*$/.test(l)) continue;
                on = true;
                out.push(l);
                depth += (l.match(/\{/g) || []).length - (l.match(/\}/g) || []).length;
                if (!depth) break;
            }
            return !depth && out.length >= 5 && out.length <= 22 ? out : null;
        };
        const puzzle = lines => {
            const box = el('div', 'scene pencil');
            box.dataset.on = '1';
            box.append(el('h4', '', 'Scrambled code'), el('p', '', 'The cat walked over the keyboard. Click the lines in the right order.'));
            const done = el('ol', 'scramble done'), left = el('ol', 'scramble'), msg = el('p');
            msg.setAttribute('role', 'status');
            let at = 0;
            const order = lines.map((l, i) => [l, (i * 7 + 3) % 23 + i / 100]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
            order.forEach(text => {
                const li = el('li'), b = el('button', '', text.trim());
                b.onclick = () => {
                    if (text.trim() !== lines[at].trim()) { b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 500); msg.textContent = 'Not next in our version. (Sometimes another order works too.)'; return; }
                    done.append(el('li', '', lines[at]));
                    li.remove();
                    at++;
                    if (at === lines.length) party(done);
                    msg.textContent = at === lines.length ? 'You rebuilt it! Now say how it works, without looking.' : lines.length - at + ' lines left.';
                    const next = left.querySelector('button');
                    if (next) next.focus({ preventScroll: true });
                };
                li.append(b);
                left.append(li);
            });
            const help = el('button', 'btn', 'Give me the next line');
            help.onclick = () => { const b = $$('button', left).find(x => x.textContent === lines[at].trim()); if (b) b.click(); };
            box.append(done, left, help, msg);
            return box;
        };
        showProgram = function (n) {
            oldShow(n);
            const wrap = document.getElementById('programContentWrapper') || document.getElementById('programContent');
            const [who, hook, q, a] = window.STORIES[n - 1];
            const code = wrap.querySelector('.code-container'), approach = wrap.querySelector('.approach'), key = wrap.querySelector('.key-points');
            wrap.querySelector('.problem-statement').after(say(who, hook));
            const think = el('div', 'scene pencil');
            think.append(el('h4', '', 'Your turn'), el('p', '', q), el('p', 'ans', a));
            approach.after(think);
            const text = wrap.querySelector('.code').textContent;
            const lines = firstMethod(text);
            if (lines) think.after(puzzle(lines));
            const show = el('button', 'btn', 'I had a go. Show me the full code');
            code.before(show);
            code.hidden = key.hidden = true;
            show.onclick = () => { code.hidden = key.hidden = false; show.remove(); };
            wire(wrap);
        };
        window.showProgram = showProgram;
    }
    wire(document);
})();
