/** Номер экземпляра для независимых градиентов комет. */
let cometArtworkIndex = 0;

/**
 * Собирает ядро и полотно для потоков пыли и газа.
 * @param {boolean} legacy Использовать вид из версии 1.0.3.
 * @param {boolean} warm Использовать тёплый цвет пыли.
 * @returns {string} SVG кометы.
 */
function createCometArtwork(legacy, warm = false) {
    const id = `comet-art-${++cometArtworkIndex}`;
    const dust = warm ? '#ffb655' : '#d2bd9b';
    const glow = legacy ? '#ffae00' : warm ? '#ffd07d' : '#72cfff';
    const trail = legacy ? '' : '<canvas class="comet-art comet-trail" width="204" height="72" aria-hidden="true"></canvas>';
    return `${trail}<svg class="comet-art comet-core" viewBox="-156 -36 204 72" width="204" height="72" aria-hidden="true">
        <defs>
            ${legacy ? `<linearGradient id="${id}-dust">
                <stop stop-color="${glow}" stop-opacity="0"/>
                <stop offset="1" stop-color="${glow}" stop-opacity=".88"/>
            </linearGradient>` : ''}
            <radialGradient id="${id}-halo">
                <stop stop-color="#effaff"/>
                <stop offset=".29" stop-color="${glow}" stop-opacity=".75"/>
                <stop offset="1" stop-color="${glow}" stop-opacity="0"/>
            </radialGradient>
        </defs>
        ${legacy ? `<path data-comet-tail d="M-70 0Q-43-4-5-7Q13 0-5 7Q-43 4-70 0Z" fill="url(#${id}-dust)"/>` : ''}
        <g data-comet-head>
            ${legacy ? `<circle r="25" fill="url(#${id}-halo)"/><circle r="12" fill="#fff"/>` : '<g data-comet-nucleus></g>'}
        </g>
        <g data-comet-burst opacity="0">
            <circle data-comet-flash r="23" fill="url(#${id}-halo)"/>
            <circle data-comet-wave r="6" fill="none" stroke="${glow}" stroke-width="1"/>
            ${Array.from({ length: 10 }, (_, index) =>
                `<circle data-comet-spark r="${index % 3 === 0 ? 1.65 : .85}" fill="${index % 2 ? dust : '#e1f6ff'}"/>`).join('')}
        </g>
    </svg>`;
}

/**
 * Готовит воспроизводимые вариации формы и частиц кометы.
 * @param {number} seed Начальное состояние генератора.
 * @returns {function(): number} Следующее число от нуля до единицы.
 */
function createCometRandom(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

/**
 * Строит неровное объёмное ядро и проецирует его грани на плоскость.
 * @param {SVGGElement} group Слой граней ядра.
 * @param {boolean} warm Использовать тёплый оттенок редкой кометы.
 * @param {number} [seed] Начальное состояние для сохранения формы между показами.
 * @returns {function(number): void} Отрисовка ядра для заданного времени.
 */
function createCometNucleus(group, warm, seed = Math.random() * 2 ** 32) {
    const random = createCometRandom(seed);
    const sides = 6;
    const vertices = [];
    for (const [x, radius, turn] of [[-5.8, 8.3, 0], [5.1, 7.1, .32]]) {
        for (let index = 0; index < sides; index++) {
            const angle = 2 * Math.PI * index / sides + turn;
            const shell = radius * (.86 + random() * .24);
            vertices.push([x + (random() - .5) * 2.8, Math.cos(angle) * shell, Math.sin(angle) * shell]);
        }
    }
    const back = vertices.push([-11.5, (random() - .5) * 3, 1.6]) - 1;
    const front = vertices.push([11.8, 1.5, (random() - .5) * 3]) - 1;
    const faces = [];

    /**
     * Создаёт SVG-грань с собственным оттенком породы.
     * @param {number[]} indices Индексы трёх вершин.
     * @returns {void}
     */
    function addFace(indices) {
        const node = document.createElementNS(group.namespaceURI, 'polygon');
        node.setAttribute('stroke-width', '.3');
        group.appendChild(node);
        faces.push({ indices, node, grain: .84 + random() * .26, ice: random() > .78 });
    }

    for (let index = 0; index < sides; index++) {
        const next = (index + 1) % sides;
        addFace([back, next, index]);
        addFace([index, next, index + sides]);
        addFace([index + sides, next, next + sides]);
        addFace([front, index + sides, next + sides]);
    }
    const initialAngle = random() * 2 * Math.PI;
    const angularSpeed = (random() < .5 ? -1 : 1) * 2 * Math.PI / (18 + random() * 10);
    const tilt = .13 + random() * .2;
    const cosTilt = Math.cos(tilt);
    const sinTilt = Math.sin(tilt);
    const rock = warm ? [158, 133, 112] : [118, 144, 158];
    const ice = warm ? [221, 193, 149] : [184, 209, 224];
    let order = [];

    /**
     * Вращает ядро вокруг продольной оси и освещает видимые грани.
     * @param {number} seconds Время с начала показа.
     * @returns {void}
     */
    function paintNucleus(seconds) {
        const angle = initialAngle + angularSpeed * seconds;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const projected = vertices.map(([x, y, z]) => {
            const depth = y * sin + z * cos;
            return [x * cosTilt + depth * sinTilt, y * cos - z * sin, depth * cosTilt - x * sinTilt];
        });
        const visible = [];
        for (const face of faces) {
            const [a, b, c] = face.indices.map(index => projected[index]);
            const u = b.map((coordinate, index) => coordinate - a[index]);
            const v = c.map((coordinate, index) => coordinate - a[index]);
            const nx = u[1] * v[2] - u[2] * v[1];
            const ny = u[2] * v[0] - u[0] * v[2];
            const nz = u[0] * v[1] - u[1] * v[0];
            face.node.style.display = nz > 0 ? '' : 'none';
            if (nz <= 0) continue;
            const diffuse = Math.max(0, (.48 * nx - .62 * ny + .62 * nz) / Math.hypot(nx, ny, nz));
            const light = (.4 + .67 * diffuse) * face.grain;
            const color = `rgb(${(face.ice ? ice : rock).map(channel => Math.round(channel * light)).join(',')})`;
            face.node.setAttribute('points', [a, b, c].map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '));
            face.node.setAttribute('fill', color);
            face.node.setAttribute('stroke', color);
            visible.push({ node: face.node, depth: a[2] + b[2] + c[2] });
        }
        visible.sort((a, b) => a.depth - b.depth);
        const next = visible.map(face => face.node);
        if (next.length !== order.length || next.some((node, index) => node !== order[index])) {
            group.append(...next);
            order = next;
        }
    }
    return paintNucleus;
}

/**
 * Подготавливает процедурные потоки пыли и ионов.
 * @param {HTMLCanvasElement} canvas Полотно хвоста.
 * @param {boolean} warm Использовать тёплую пыль редкой кометы.
 * @returns {?function(number, number=): void} Отрисовка для времени полёта и времени после поимки.
 */
function createCometTrail(canvas, warm) {
    const ctx = canvas?.getContext('2d');
    if (!ctx) return null;

    /**
     * Готовит мягкую частицу заданного цвета для повторной отрисовки.
     * @param {string} color Цвет частицы в компонентах RGB.
     * @returns {HTMLCanvasElement} Полотно частицы.
     */
    function createGrain(color) {
        const grain = document.createElement('canvas');
        grain.width = grain.height = 32;
        const brush = grain.getContext('2d');
        const gradient = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
        gradient.addColorStop(0, `rgba(${color},.95)`);
        gradient.addColorStop(.38, `rgba(${color},.33)`);
        gradient.addColorStop(1, `rgba(${color},0)`);
        brush.fillStyle = gradient;
        brush.fillRect(0, 0, 32, 32);
        return grain;
    }

    const random = createCometRandom(warm ? 234123 : 845383);
    const ion = warm ? '162,149,255' : '98,182,242';
    const dust = warm ? '240,165,83' : '193,179,156';
    const sprites = [createGrain(ion), createGrain(dust)];
    const vapor = createGrain(warm ? '226,170,108' : '145,181,203');
    const clouds = [
        { x: -9, y: 1.5, width: 43, height: 24, opacity: .20 },
        { x: -2, y: -3, width: 32, height: 23, opacity: .24 },
        { x: 5, y: 2, width: 24, height: 20, opacity: .17 }
    ];
    const particles = Array.from({ length: 154 }, (_, index) => ({
        ion: index < 61,
        phase: random(),
        drift: random() * 2 - 1,
        duration: 1.2 + random() * 1.5,
        radius: .9 + random() * 2.8,
        tone: random()
    }));
    ctx.setTransform(1, 0, 0, 1, 156, 36);
    ctx.globalCompositeOperation = 'lighter';

    /**
     * Протягивает зернистые потоки от ядра и рассеивает их с возрастом.
     * @param {number} seconds Время полёта в секундах.
     * @param {number} [released] Время без новых частиц после поимки.
     * @returns {void}
     */
    function paintTrail(seconds, released = 0) {
        ctx.clearRect(-156, -36, 204, 72);
        clouds.forEach(({ x, y, width, height, opacity }, index) => {
            const drift = Math.sin(seconds * .84 + index * 2);
            ctx.globalAlpha = opacity * (.9 + drift * .1) * Math.max(0, 1 - released * 2) ** 2;
            ctx.drawImage(vapor, x + drift * 1.5 - width / 2, y + drift - height / 2, width, height);
        });
        for (const particle of particles) {
            const lifetime = (seconds + particle.phase * particle.duration) % particle.duration;
            if (lifetime < released) continue;
            const progress = lifetime / particle.duration;
            const distance = 4 + (particle.ion ? 146 : 123) * progress;
            const wind = Math.sin(seconds * 2.8 - progress * 9 + particle.phase * 8) * (1 + 3 * progress);
            const center = particle.ion ? -4 * progress : 15 * progress ** 1.35;
            const exhaustWidth = 8.5 * (1 - progress) ** 2.6 + progress * (particle.ion ? 7 : 18);
            const spread = particle.drift * exhaustWidth;
            const y = center + spread + wind * progress;
            const radius = particle.radius * (.85 + progress * (particle.ion ? 1.75 : 3.8));
            const glow = Math.min(1, .32 + progress * 18) * (1 - progress) ** 1.4 * (1 - released) ** 2;
            ctx.globalAlpha = glow * (.16 + particle.tone * .4);
            ctx.drawImage(sprites[particle.ion ? 0 : 1], -distance - radius * 2.5, y - radius,
                radius * (particle.ion ? 6.6 : 5), radius * 2);
            if (!particle.ion && particle.tone > .67) {
                ctx.fillStyle = `rgb(${dust})`;
                ctx.globalAlpha = glow * (.2 + particle.tone * .55);
                ctx.fillRect(-distance - 2, y, 1 + particle.radius * .3, .7);
            }
        }
        ctx.globalAlpha = 1;
    }
    return paintTrail;
}

/**
 * Показывает комету на месте с видимым движением хвоста.
 * @param {HTMLElement} field Поле демонстрации.
 * @param {object} options Вид кометы, подпись и необязательное действие по нажатию.
 * @returns {function(): void} Остановка показа.
 */
function showCometSample(field, { legacy = false, warm = false, seed, label = 'Поймать комету', onActivate } = {}) {
    const sample = document.createElement(onActivate ? 'button' : 'span');
    let visibleTime = 0;
    sample.className = 'comet-sample';
    sample.innerHTML = createCometArtwork(legacy, warm);
    if (onActivate) {
        sample.classList.add('comet-target');
        sample.type = 'button';
        sample.setAttribute('aria-label', label);
        sample.addEventListener('click', () => onActivate(visibleTime));
    }
    field.replaceChildren(sample);
    const canvas = field.querySelector('.comet-trail');
    const trail = createCometTrail(canvas, warm);
    const nucleus = legacy ? null : createCometNucleus(field.querySelector('[data-comet-nucleus]'), warm, seed);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frameId = null;
    const started = performance.now();
    trail?.(1.7);
    nucleus?.(0);

    /**
     * Обновляет движение пыли, пока пример находится на экране.
     * @param {number} time Отметка кадра в миллисекундах.
     * @returns {void}
     */
    function frame(time) {
        if (!field.isConnected || motion.matches) {
            frameId = null;
            return;
        }
        visibleTime = Math.max(0, (time - started) / 1000);
        trail?.(1.7 + visibleTime);
        nucleus?.(visibleTime);
        frameId = requestAnimationFrame(frame);
    }

    const observer = (trail || nucleus) && new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && !motion.matches) {
            if (frameId === null) frameId = requestAnimationFrame(frame);
        } else if (frameId !== null) {
            cancelAnimationFrame(frameId);
            frameId = null;
        }
    });
    observer?.observe(field);
    return () => {
        observer?.disconnect();
        if (frameId !== null) cancelAnimationFrame(frameId);
    };
}

/**
 * Задаёт направление и пологую дугу поперёк игровой сцены.
 * @param {boolean} isFirst Первая ли это комета в забеге.
 * @returns {{direction: number, entry: number, exit: number, curve: number}} Относительные параметры траектории.
 */
function createCometCourse(isFirst) {
    const lower = isFirst || Math.random() < .72;
    const low = lower ? .67 : .32;
    const entry = low + Math.random() * .1;
    return {
        direction: isFirst || Math.random() < .5 ? 1 : -1,
        entry,
        exit: entry + (Math.random() - .5) * .06,
        curve: (Math.random() - .5) * .028
    };
}

/**
 * Находит положение кометы и направление её хвоста на дуге.
 * @param {object} course Относительные параметры траектории.
 * @param {number} progress Доля пройденного полёта.
 * @param {number} width Ширина сцены.
 * @param {number} height Высота сцены.
 * @returns {{x: number, y: number, angle: number}} Координаты ядра и угол касательной в градусах.
 */
function getCometFlightPose(course, progress, width, height) {
    const { direction, entry, exit, curve } = course;
    const edge = Math.min(24, width / 2);
    const span = width - 2 * edge;
    const fraction = direction === 1 ? progress : 1 - progress;
    const heightFraction = entry + (exit - entry) * progress + 4 * curve * progress * (1 - progress);
    return {
        x: edge + span * fraction,
        y: height * heightFraction,
        angle: Math.atan2(height * (exit - entry + 4 * curve * (1 - 2 * progress)), direction * span) * 180 / Math.PI
    };
}

/**
 * Готовит вспышку, разлетающиеся обломки и облако пыли для поимки кометы.
 * @param {SVGGElement} group Слой взрыва.
 * @param {boolean} warm Использовать тёплые оттенки редкой кометы.
 * @param {number} [seed] Начальное состояние для формы разлёта.
 * @returns {function(number): void} Отрисовка для доли прошедшей анимации.
 */
function createCometBurst(group, warm, seed = Math.random() * 2 ** 32) {
    const random = createCometRandom(seed);
    const id = `comet-burst-${++cometArtworkIndex}`;
    const fire = warm ? '#ffb775' : '#ffc28d';
    const gas = warm ? '#bb7259' : '#668db5';
    const clouds = Array.from({ length: 10 }, (_, index) => ({
        angle: index * 2 * Math.PI / 10 + (random() - .5) * .54,
        distance: 18 + random() * 38,
        radius: 11 + random() * 14,
        density: .25 + random() * .28,
        delay: random() * .16
    }));
    const pieces = Array.from({ length: 11 }, (_, index) => ({
        angle: index * 2 * Math.PI / 11 + (random() - .5) * .55,
        distance: 31 + random() * 45,
        size: .62 + random() * 1.05,
        spin: (random() - .5) * 650
    }));
    const sparks = Array.from({ length: 24 }, (_, index) => ({
        angle: index * 2 * Math.PI / 24 + (random() - .5) * .36,
        distance: 25 + random() * 63,
        trail: 3 + random() * 9,
        width: .45 + random() * .75
    }));
    group.innerHTML = `
        <defs>
            <radialGradient id="${id}-gas">
                <stop stop-color="${fire}" stop-opacity=".66"/>
                <stop offset=".48" stop-color="${gas}" stop-opacity=".45"/>
                <stop offset="1" stop-color="${gas}" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="${id}-hot">
                <stop stop-color="#fff5df"/>
                <stop offset=".38" stop-color="${fire}" stop-opacity=".9"/>
                <stop offset="1" stop-color="${fire}" stop-opacity="0"/>
            </radialGradient>
        </defs>
        <g data-clouds>${clouds.map(() => `<ellipse fill="url(#${id}-gas)"/>`).join('')}</g>
        <ellipse data-blast rx="25" ry="14" fill="url(#${id}-hot)"/>
        <path data-hot-core d="M-11 0-5-4-1-10 3-4 13-1 6 3 2 7-3 5-7 6Z" fill="#fff5dd"/>
        <g data-sparks>${sparks.map(spark =>
            `<line stroke="${fire}" stroke-width="${spark.width}" stroke-linecap="round"/>`).join('')}</g>
        <g data-pieces>${pieces.map((_, index) =>
            `<g><path d="M-4-1-1-3 4-2 2 2-1 3Z" fill="${index % 2 ? '#687482' : '#987359'}" stroke="#f1b689" stroke-width=".58"/>
            <path d="M-2-2 1-3 4-2 0 0Z" fill="#fff3d4"/></g>`).join('')}</g>`;
    const cloudNodes = group.querySelector('[data-clouds]').children;
    const pieceNodes = group.querySelector('[data-pieces]').children;
    const sparkNodes = group.querySelector('[data-sparks]').children;
    const blast = group.querySelector('[data-blast]');
    const hotCore = group.querySelector('[data-hot-core]');

    /**
     * Разводит обломки и пыль от ядра после короткой вспышки.
     * @param {number} progress Доля прошедшей анимации поимки.
     * @returns {void}
     */
    function paintBurst(progress) {
        const remaining = 1 - progress;
        const travel = 1 - remaining ** 2.4;
        const heat = Math.max(0, 1 - progress * 3.8);
        blast.setAttribute('transform', `rotate(-16) scale(${.55 + travel * 1.05})`);
        blast.setAttribute('opacity', heat ** 2);
        hotCore.setAttribute('transform', `rotate(12) scale(${.55 + travel})`);
        hotCore.setAttribute('opacity', Math.max(0, 1 - progress * 8));
        clouds.forEach(({ angle, distance, radius, density, delay }, index) => {
            const node = cloudNodes[index];
            const bloom = Math.max(0, Math.min(1, (progress - delay) * 7));
            const reach = distance * travel;
            node.setAttribute('cx', Math.cos(angle) * reach + 6 * travel);
            node.setAttribute('cy', Math.sin(angle) * reach * .75);
            node.setAttribute('rx', radius * (.45 + travel));
            node.setAttribute('ry', radius * (.33 + travel * .71));
            node.setAttribute('opacity', density * bloom * remaining ** 1.3);
        });
        pieces.forEach(({ angle, distance, size, spin }, index) => {
            const node = pieceNodes[index];
            const x = travel * (Math.cos(angle) * distance + 8);
            const y = travel * Math.sin(angle) * distance * .84;
            node.setAttribute('transform', `translate(${x} ${y}) rotate(${spin * progress}) scale(${size * (.92 - .36 * progress)})`);
            node.setAttribute('opacity', Math.min(1, remaining * 2.4));
            node.lastElementChild.setAttribute('opacity', Math.max(.18, remaining ** 3));
        });
        sparks.forEach(({ angle, distance, trail }, index) => {
            const node = sparkNodes[index];
            const vx = Math.cos(angle);
            const vy = .84 * Math.sin(angle);
            const reach = travel * distance;
            const end = Math.max(0, reach - trail * remaining);
            node.setAttribute('x1', vx * reach);
            node.setAttribute('y1', vy * reach);
            node.setAttribute('x2', vx * end);
            node.setAttribute('y2', vy * end);
            node.setAttribute('opacity', Math.min(1, progress * 9) * remaining ** 1.55);
        });
    }
    return paintBurst;
}

/**
 * Проигрывает полёт и поимку одной кометы в заданной сцене.
 * @param {HTMLElement} field Сцена, ограничивающая полёт.
 * @param {object} options Траектория, длительность в секундах, внешний вид и обработчики поимки и окончания.
 * @returns {function(): void} Прерывание полёта и удаление кометы.
 */
function launchComet(field, {
    seconds, course, legacy = false, warm = false, seed, previousImpact = false, label = 'Поймать комету',
    stationaryX = .5, appearanceTime = 0, catchImmediately = false, onCatch, onEnd
}) {
    const button = document.createElement('button');
    button.className = 'comet-target';
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.innerHTML = createCometArtwork(legacy, warm);
    field.appendChild(button);
    const art = button.querySelector('.comet-core');
    const trailCanvas = button.querySelector('.comet-trail');
    const trail = createCometTrail(trailCanvas, warm);
    const tail = art.querySelector('[data-comet-tail]');
    const head = art.querySelector('[data-comet-head]');
    const nucleus = legacy ? null : createCometNucleus(head.firstElementChild, warm, seed);
    const burst = art.querySelector('[data-comet-burst]');
    const flash = art.querySelector('[data-comet-flash]');
    const wave = art.querySelector('[data-comet-wave]');
    const sparks = [...art.querySelectorAll('[data-comet-spark]')];
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const started = performance.now();
    const duration = seconds * 1000;
    const useBurst = !legacy && !previousImpact;
    const fadeDuration = legacy ? 300 : useBurst ? 980 : 900;
    let paintBurst = null;
    let caughtAt = null;
    let nextFrame = null;
    let visiblePose;
    let visibleProgress = 0;
    let visibleOpacity = 1;
    let visibleTrailTime = 0;
    let tailVelocity = { x: 0, y: 0 };

    /**
     * Убирает текущую комету и отменяет запланированный кадр.
     * @returns {void}
     */
    function stop() {
        if (nextFrame !== null) cancelAnimationFrame(nextFrame);
        nextFrame = null;
        button.remove();
    }

    /**
     * Перемещает ядро и поворачивает хвост по касательной к траектории.
     * @param {number} now Отметка кадра в миллисекундах.
     * @returns {void}
     */
    function paintFlight(now) {
        const elapsed = Math.max(0, now - started);
        const progress = Math.min(1, elapsed / duration);
        const position = course
            ? getCometFlightPose(course, reducedMotion ? .5 : progress, field.clientWidth, field.clientHeight)
            : { x: field.clientWidth * stationaryX, y: field.clientHeight / 2, angle: 0 };
        button.style.transform = `translate(${position.x}px, ${position.y}px) translate(-50%, -50%)`;
        const rotation = `rotate(${reducedMotion ? 0 : position.angle}deg)`;
        art.style.transform = rotation;
        if (trailCanvas) trailCanvas.style.transform = rotation;
        visiblePose = position;
        visibleProgress = progress;
        visibleOpacity = reducedMotion || !course ? 1 : Math.min(1, .12 + elapsed / 650, (duration - elapsed) / 750);
        button.style.opacity = visibleOpacity;
        const time = reducedMotion ? 0 : appearanceTime + elapsed / 1000;
        visibleTrailTime = reducedMotion || !course ? 1.7 + time : time;
        trail?.(visibleTrailTime);
        nucleus?.(time);
    }

    /**
     * Гасит хвост и рассеивает свет и осколки вокруг пойманного ядра.
     * @param {number} progress Доля прошедшей анимации поимки.
     * @returns {void}
     */
    function paintCatch(progress) {
        const visible = 1 - progress;
        const reach = 1 - visible ** 2;
        const releasedMs = progress * fadeDuration;
        const releaseTime = releasedMs / 1000;
        const drift = 220 * (1 - Math.exp(-releasedMs / 220));
        if (trailCanvas) {
            trailCanvas.style.transform = `translate(${tailVelocity.x * drift}px,${tailVelocity.y * drift}px) rotate(${visiblePose.angle}deg)`;
        }
        tail?.setAttribute('transform', `translate(${Math.hypot(tailVelocity.x, tailVelocity.y) * drift} 0)`);
        tail?.setAttribute('opacity', visibleOpacity * visible ** 3);
        trail?.(visibleTrailTime + releaseTime, releaseTime);
        head.setAttribute('opacity', visibleOpacity * Math.max(0, 1 - (useBurst ? 9 : 4) * progress));
        burst.setAttribute('opacity', '1');
        if (useBurst) {
            paintBurst ??= createCometBurst(burst, warm, seed);
            paintBurst(progress);
            return;
        }
        flash.setAttribute('r', 23 + reach * 12);
        flash.setAttribute('opacity', visible ** 3);
        wave.setAttribute('r', 7 + reach * 27);
        wave.setAttribute('opacity', legacy ? 0 : visible * .8);
        sparks.forEach((spark, index) => {
            const angle = index * 2.4;
            const speed = 16 + (index * 17) % 29;
            spark.setAttribute('cx', reach * (Math.cos(angle) * speed + 13));
            spark.setAttribute('cy', reach * Math.sin(angle) * speed * .65);
            spark.setAttribute('opacity', legacy ? 0 : visible ** 2);
        });
    }

    /**
     * Продвигает полёт или затухание вспышки до завершения.
     * @param {number} now Отметка кадра в миллисекундах.
     * @returns {void}
     */
    function frame(now) {
        if (!button.isConnected) return;
        if (caughtAt === null && now - started < duration) {
            paintFlight(now);
        } else if (caughtAt !== null && now - caughtAt < fadeDuration && !reducedMotion) {
            paintCatch(Math.max(0, (now - caughtAt) / fadeDuration));
        } else {
            stop();
            onEnd?.(caughtAt !== null);
            return;
        }
        nextFrame = requestAnimationFrame(frame);
    }

    /**
     * Фиксирует поимку, блокирует повторное нажатие и сообщает положение ядра.
     * @returns {void}
     */
    function catchComet() {
        if (caughtAt !== null || performance.now() - started >= duration) return;
        caughtAt = performance.now();
        button.disabled = true;
        if (course && !reducedMotion) {
            const step = 24;
            const ahead = getCometFlightPose(course, visibleProgress + step / duration, field.clientWidth, field.clientHeight);
            tailVelocity = { x: (ahead.x - visiblePose.x) / step, y: (ahead.y - visiblePose.y) / step };
        }
        if (trailCanvas) trailCanvas.style.opacity = visibleOpacity;
        tail?.setAttribute('opacity', visibleOpacity);
        head.setAttribute('opacity', visibleOpacity);
        button.style.opacity = '1';
        const bounds = button.getBoundingClientRect();
        onCatch?.({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
    }

    button.addEventListener('click', catchComet);
    paintFlight(started);
    nextFrame = requestAnimationFrame(frame);
    if (catchImmediately) catchComet();
    return stop;
}
