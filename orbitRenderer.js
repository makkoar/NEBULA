const orbitObjectLimit = 8;

/**
 * Находит самый свободный промежуток между аппаратами на орбите.
 * @param {number[]} offsets Углы от первого аппарата в порядке вдоль орбиты.
 * @returns {{index: number, offset: number}} Место вставки и угол середины промежутка.
 */
function findOrbitGap(offsets) {
    let index = 0;
    let offset = 0;
    let largestGap = 0;
    offsets.forEach((start, slot) => {
        const end = offsets[slot + 1] ?? 2 * Math.PI;
        if (end - start <= largestGap) return;
        largestGap = end - start;
        offset = (start + end) / 2;
        index = slot + 1;
    });
    return { index, offset };
}

/**
 * Плавно разгоняет и останавливает перестроение орбиты.
 * @param {number} progress Доля прошедшего времени.
 * @returns {number} Доля пройденного пути.
 */
function easeOrbitMotion(progress) {
    const time = Math.max(0, Math.min(1, progress));
    return time ** 2 * (3 - 2 * time);
}

/**
 * Проявляет новую деталь в месте стыковки.
 * @param {SVGElement} node Слой новой детали.
 * @param {number} distance Начальный отступ от крепления.
 * @returns {void}
 */
function dockOrbitPart(node, distance) {
    node.animate(
        [{ opacity: 0, transform: `translateY(${distance}px)` }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 720, easing: 'cubic-bezier(.25,.55,.3,1)' }
    );
}

/**
 * Рассчитывает визуальную ступень усиления после заполнения группы.
 * @param {number} count Число купленных построек одного типа.
 * @param {number} limit Число построек, видимых отдельно.
 * @returns {number} Ступень усиления от нуля до трёх.
 */
function getStructureUpgradeLevel(count, limit) {
    return count <= limit ? 0 : Math.min(3, 1 + Math.floor(Math.log2(count / limit)));
}

/**
 * Подсвечивает усиленную постройку после покупки.
 * @param {Element} node Видимая модель постройки.
 * @returns {void}
 */
function flashStructureUpgrade(node) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    node.animate([
        { filter: 'brightness(1)', offset: 0 },
        { filter: 'brightness(1.65)', offset: .32 },
        { filter: 'brightness(1)', offset: 1 }
    ], { duration: 720, easing: 'ease-in-out' });
}

class OrbitRenderer {
    constructor(container) {
        this.container = container;
        /** Орбиты построек текущей системы. */
        this.orbits = new Map();
    }

    clear() {
        this.orbits.clear();
        if (this.container) {
            this.container.innerHTML = '';
        }
    }

    /**
     * Рисует орбиту или обновляет уже показанную группу построек.
     * @param {object} options Геометрия, движение и внешний вид орбиты.
     * @returns {?HTMLElement} Контейнер орбиты.
     */
    addOrbit(options) {
        if (!this.container) return null;

        const {
            radius,
            tiltX = 75,
            tiltY = 0,
            speed = 10,
            objectCount = 1,
            objectSize = 12,
            color = '#fff',
            shape = 'circle',
            startAngle = 0,
            maxObjects = orbitObjectLimit,
            ringClass = 'orbit-ring',
            ringStyle = {},
            createObject,
            key,
            animate = false
        } = options;
        const visualCount = Math.max(1, Math.min(objectCount, maxObjects));
        const previous = this.orbits.get(key);
        if (previous?.crafts.length === visualCount && previous.size === objectSize) return previous.ring;
        const moving = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;

        const ring = previous?.ring ?? document.createElement('div');
        const satCont = previous?.ring.firstElementChild ?? document.createElement('div');
        const crafts = previous?.crafts ?? [];
        if (!previous) {
            ring.className = ringClass;
            ring.style.width = `${radius * 2}px`;
            ring.style.height = `${radius * 2}px`;
            ring.style.transform = `translate(-50%, -50%) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
            Object.assign(ring.style, ringStyle);
            satCont.className = 'satellite-container';
            satCont.style.animationDuration = `${speed}s`;
            ring.appendChild(satCont);
            this.container.appendChild(ring);
            if (moving) ring.animate([{ opacity: 0 }, {}], { duration: 920, easing: 'ease-out' });
        }
        while (crafts.length > visualCount) crafts.pop().wrapper.remove();
        const offsets = crafts.map(({ wrapper }) => (parseFloat(getComputedStyle(wrapper).rotate) || 0) * Math.PI / 180);
        while (crafts.length < visualCount) {
            const satWrapper = document.createElement('div');
            satWrapper.style.position = 'absolute';
            satWrapper.style.top = '0';
            satWrapper.style.left = '0';
            satWrapper.style.width = '100%';
            satWrapper.style.height = '100%';
            satWrapper.style.pointerEvents = 'none';
            satWrapper.style.transformStyle = 'preserve-3d';

            const pivot = document.createElement('div');
            pivot.style.position = 'absolute';
            pivot.style.top = '50%';
            pivot.style.left = '100%';
            pivot.style.width = '0';
            pivot.style.height = '0';
            pivot.style.transformStyle = 'preserve-3d';

            const needsTiltCompensation = shape === 'square' || shape === 'cube' || shape === 'pyramid';
            let pivotTransform = 'translate(-50%, -50%)';
            if (needsTiltCompensation) {
                if (tiltY) pivotTransform += ` rotateY(${-tiltY}deg)`;
                pivotTransform += ` rotateX(${-tiltX}deg)`;
            }
            pivot.style.transform = pivotTransform;

            const node = createObject
                ? createObject({ size: objectSize, color, speed, tiltX, tiltY })
                : this.createDefaultObject({ size: objectSize, color, speed, tiltX, tiltY, shape });

            if (node) {
                node.classList.add('orbit-object');
                pivot.appendChild(node);
                if (moving) node.animate([{ opacity: 0, scale: '.55' }, { opacity: 1, scale: '1' }], { duration: 760, easing: 'ease-out' });
            }

            satWrapper.appendChild(pivot);
            satCont.appendChild(satWrapper);
            const { index, offset } = findOrbitGap(offsets);
            offsets.splice(index, 0, offset);
            crafts.splice(index, 0, { wrapper: satWrapper, pivot, node });
        }
        crafts.forEach((craft, index) => {
            const { wrapper, pivot, node } = craft;
            const from = offsets[index] * 180 / Math.PI;
            const to = startAngle + 360 * index / visualCount;
            craft.turn?.cancel();
            craft.counterTurn?.cancel();
            wrapper.style.rotate = `${to}deg`;
            pivot.style.rotate = `${-to}deg`;
            if (moving && Math.abs(from - to) > .01) {
                const options = { duration: 950, easing: 'ease-in-out' };
                craft.turn = wrapper.animate([{ rotate: `${from}deg` }, { rotate: `${to}deg` }], options);
                craft.counterTurn = pivot.animate([{ rotate: `${-from}deg` }, { rotate: `${-to}deg` }], options);
            }
            if (!node || !previous || previous.size === objectSize) return;
            const displayedSize = parseFloat(getComputedStyle(node).width);
            node.style.width = `${objectSize}px`;
            node.style.height = `${objectSize}px`;
            node.style.setProperty('--z-dist', `${objectSize / 2}px`);
            node.style.setProperty('--size', `${objectSize}px`);
            if (moving && displayedSize > 0) {
                craft.growth?.cancel();
                craft.growth = node.animate(
                    [{ width: `${displayedSize}px`, height: `${displayedSize}px` }, { width: `${objectSize}px`, height: `${objectSize}px` }],
                    { duration: 720, easing: 'ease-in-out' }
                );
            }
        });
        if (key !== undefined) this.orbits.set(key, { ring, crafts, size: objectSize });
        return ring;
    }

    createDefaultObject({ size, color, speed, tiltX, tiltY, shape }) {
        if (shape === 'square' || shape === 'cube') {
            const cube = document.createElement('div');
            cube.className = 'cube-wrap';
            cube.style.width = `${size}px`;
            cube.style.height = `${size}px`;
            cube.style.setProperty('--z-dist', `${size / 2}px`);
            cube.style.setProperty('--color', color);

            ['front', 'back', 'right', 'left', 'top', 'bottom'].forEach(faceName => {
                const face = document.createElement('div');
                face.className = `cube-face face-${faceName}`;
                cube.appendChild(face);
            });
            return cube;
        }

        if (shape === 'pyramid') {
            const pyramid = document.createElement('div');
            pyramid.className = 'pyramid-wrap';
            pyramid.style.width = `${size}px`;
            pyramid.style.height = `${size}px`;
            pyramid.style.setProperty('--size', `${size}px`);
            pyramid.style.setProperty('--color', color);
            pyramid.style.setProperty('--anim-duration', `${speed}s`);

            [0, 90, 180, 270].forEach(yRot => {
                const face = document.createElement('div');
                face.className = 'pyramid-face';
                face.style.setProperty('--y-rot', `${yRot}deg`);
                pyramid.appendChild(face);
            });

            const base = document.createElement('div');
            base.className = 'pyramid-base';
            pyramid.appendChild(base);

            return pyramid;
        }

        const sat = document.createElement('div');
        sat.className = `satellite shape-${shape || 'circle'}`;
        sat.style.width = `${size}px`;
        sat.style.height = `${size}px`;
        sat.style.setProperty('--color', color);

        sat.classList.add('face-camera', 'sphere-animation');
        sat.style.setProperty('--anim-duration', `${speed}s`);
        sat.style.setProperty('--tilt-x', `${-tiltX}deg`);
        sat.style.setProperty('--tilt-y', `${-tiltY}deg`);

        return sat;
    }
}

window.OrbitRenderer = OrbitRenderer;

const createOrbitCraft = (() => {
    const namespace = 'http://www.w3.org/2000/svg';
    const octagon = Array.from({ length: 8 }, (_, index) => {
        const angle = (index + 0.5) * Math.PI / 4;
        return [Math.cos(angle), Math.sin(angle)];
    });
    const rectangle = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const alloy = [[58, 76, 91], [116, 88, 59]];
    const darkMetal = [[39, 55, 67], [80, 65, 47]];
    const heatShield = [[76, 68, 61], [120, 85, 50]];
    const collector = [[35, 57, 78], [67, 55, 37]];
    const seam = [[50, 77, 95], [86, 62, 33]];
    const chargeGlass = [[108, 76, 43], [123, 100, 54]];

    /**
     * Строит корпус из поперечных сечений вдоль продольной оси аппарата.
     * @param {Array} stations Координаты, размеры и смещения сечений.
     * @param {Array} material Цвет металла в тени и вклад света звезды.
     * @param {Array} profile Пары координат контура сечения.
     * @returns {Array} Грани детали с освещением.
     */
    function buildHull(stations, material, profile = octagon) {
        const sections = stations.map(([x, width, height, centerY = 0, centerZ = 0]) => (
            profile.map(([y, z]) => [x, centerY + y * width, centerZ + z * height])
        ));
        const faces = [[...sections[0]].reverse(), sections.at(-1)];
        for (let index = 1; index < sections.length; index++) {
            const previous = sections[index - 1];
            const next = sections[index];
            for (let edge = 0; edge < profile.length; edge++) {
                const end = (edge + 1) % profile.length;
                faces.push([previous[edge], previous[end], next[end], next[edge]]);
            }
        }

        return faces.map(vertices => {
            const [a, b, c] = vertices;
            const ab = b.map((coordinate, axis) => coordinate - a[axis]);
            const ac = c.map((coordinate, axis) => coordinate - a[axis]);
            const nx = ab[1] * ac[2] - ab[2] * ac[1];
            const ny = ab[2] * ac[0] - ab[0] * ac[2];
            const nz = ab[0] * ac[1] - ab[1] * ac[0];
            const illumination = Math.max(0, (0.08 * nx + 0.94 * ny + 0.33 * nz) / Math.hypot(nx, ny, nz));
            const color = material[0].map((channel, index) => Math.round(channel + illumination * material[1][index]));
            return { vertices, color: `rgb(${color.join(' ')})`, charge: material === chargeGlass };
        });
    }

    /**
     * Строит тонкую прямоугольную деталь корпуса.
     * @param {number} start Начало детали вдоль курса.
     * @param {number} end Конец детали вдоль курса.
     * @param {number} y Боковое смещение.
     * @param {number} z Высота детали.
     * @param {number} width Полуширина детали.
     * @param {number} height Полутолщина детали.
     * @param {Array} material Цвет детали в тени и вклад света звезды.
     * @returns {Array} Грани детали.
     */
    function buildPanel(start, end, y, z, width, height, material) {
        return buildHull([[start, width, height, y, z], [end, width, height, y, z]], material, rectangle);
    }

    const models = {
        probe: [
            ...buildHull([[-8, 2.7, 2.5], [-5, 3.8, 3.4], [4, 3.3, 3.2], [8, 2, 1.8]], alloy),
            ...buildHull([[6, 2.4, 2.2], [8.6, 2.45, 2.3], [9.6, 1.55, 1.5]], heatShield),
            ...buildHull([[9.45, 1.15, 1.05], [10, 1.05, 0.95]], darkMetal),
            ...buildPanel(-5.3, -2.5, -4.8, 0.4, 2.2, 0.67, darkMetal),
            ...buildHull([[-7.3, 1.8, 0.24, -8.1, 0.4], [-5.3, 3.4, 0.35, -8.4, 0.4], [1.8, 3.1, 0.35, -8.4, 0.4], [3.6, 1.9, 0.24, -8.1, 0.4]], collector, rectangle),
            ...buildPanel(-4, 0.6, -8.4, 0.8, 0.28, 0.065, seam)
        ],
        module: [
            ...buildHull([[-13, 2.6, 2.4], [-9, 5, 4], [7, 5, 4], [11, 3.4, 2.8], [13.5, 2.85, 2.35]], darkMetal),
            ...buildHull([[-8.3, 4.9, 4.2], [-7.3, 5.4, 4.55], [-4.7, 5.4, 4.55], [-3.9, 4.9, 4.2]], alloy),
            ...buildHull([[4.05, 5.05, 4.15], [5, 5.6, 4.65], [6.8, 5.6, 4.65], [7.6, 5.05, 4.15]], alloy),
            ...buildHull([[11.2, 2.89, 2.65], [13.2, 3.25, 2.8], [14, 2.95, 2.5]], heatShield),
            ...buildPanel(-3.7, 3.55, -5.45, 0.5, 2.8, 0.62, collector),
            ...buildPanel(-3.7, 3.55, 5.45, 0.5, 2.8, 0.62, collector)
        ],
        collector: [
            ...buildHull([[-17, 3, 1.7, 0, -1.7], [-12, 6.6, 2.1, 0, -1.7], [12, 6.6, 2.1, 0, -1.7], [17, 3, 1.7, 0, -1.7]], darkMetal),
            ...buildHull([[-16, 2.5, 1.6, -4.5, 1.3], [-12, 3.1, 3.1, -4.5, 2.1], [12, 3.1, 3.1, -4.5, 2.1], [16, 2.5, 1.6, -4.5, 1.3]], alloy),
            ...buildPanel(-13, 13, 3.6, -.15, 4.5, .47, collector),
            ...buildPanel(-12.75, 12.75, 8, .18, .7, .94, alloy),
            ...[-11, -5.5, 0, 5.5, 11].flatMap(x => buildHull([
                [x - .48, 4.2, 1.08, 3.85, .68], [x + .48, 4.2, 1.08, 3.85, .68]
            ], seam)),
            ...buildPanel(-15.9, -13.6, 3.8, -.1, 2.6, 1.15, heatShield),
            ...buildPanel(13.6, 15.9, 3.8, -.1, 2.6, 1.15, heatShield)
        ],
        converter: [
            ...buildPanel(-8.5, 8.5, -2.6, -2, 3.9, 1.35, darkMetal),
            ...buildHull([[-9.2, 2.2, 2.4], [-6, 4.9, 4.1], [6, 4.9, 4.1], [9.2, 2.2, 2.4]], heatShield),
            ...buildPanel(-3.9, 3.9, 3.9, .3, 1.42, 2.1, darkMetal),
            ...[-2.1, 0, 2.1].flatMap((x, index) => buildHull([
                [x - .77, .75, .85, 5.15, .3], [x + .77, .75, .85, 5.15, .3]
            ], chargeGlass).map(face => ({ ...face, chargePhase: index / 3 }))),
            ...[-10.6, -8.7, 8.7, 10.6].flatMap(x => buildPanel(x - .5, x + .5, 1, -.4, 3, 2.25, seam))
        ]
    };

    /**
     * Подготавливает SVG-грани модели для проекции относительно плоскости орбиты.
     * @param {SVGGElement} group Слой отдельного аппарата.
     * @param {string} type Модель аппарата.
     * @param {number} inclination Отношение малой полуоси орбиты к большой.
     * @returns {function(number): void} Отрисовка для угла аппарата на орбите.
     */
    return function createOrbitCraft(group, type, inclination) {
        const side = Math.sqrt(1 - inclination ** 2);
        const bank = type === 'collector' || type === 'converter' ? 0 : .24;
        const bankCos = Math.cos(bank);
        const bankSin = Math.sin(bank);
        const faces = models[type].map(({ vertices, color, charge, chargePhase }) => {
            const polygon = document.createElementNS(namespace, 'polygon');
            polygon.setAttribute('fill', color);
            polygon.setAttribute('stroke', color);
            polygon.setAttribute('stroke-width', '0.2');
            if (charge) {
                polygon.classList.add('proto-charge-cell');
                polygon.style.setProperty('--charge-phase', chargePhase);
            }
            const banked = vertices.map(([x, y, z]) => [x, bankCos * y - bankSin * z, bankSin * y + bankCos * z]);
            return { vertices: banked, polygon };
        });
        let visible = [];
        group.replaceChildren();
        group.dataset.model = type;

        /**
         * Поворачивает корпус носом по ходу движения и выводит видимые грани.
         * @param {number} angle Угол аппарата на орбите в радианах.
         * @returns {void}
         */
        function paintCraft(angle) {
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const projected = [];
            for (const { vertices, polygon } of faces) {
                const points = vertices.map(([forward, inward, normal]) => {
                    const along = cos * forward - sin * inward;
                    return [-sin * forward - cos * inward, inclination * along - side * normal, side * along + inclination * normal];
                });
                const [a, b, c] = points;
                const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
                if (area <= 0.003) continue;

                polygon.setAttribute('points', points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '));
                const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length;
                projected.push({ polygon, depth });
            }
            projected.sort((a, b) => a.depth - b.depth);
            const ordered = projected.map(({ polygon }) => polygon);
            if (ordered.length !== visible.length || ordered.some((polygon, index) => polygon !== visible[index])) {
                group.replaceChildren(...ordered);
                visible = ordered;
            }
        }

        return paintCraft;
    };
})();

/** Рисует построенные спутники на ближней и дальней дугах Прото-Звезды. */
class ProtoSatelliteOrbit {
    /**
     * Создаёт орбиту в двух слоях вокруг диска.
     * @param {SVGElement} back Слой за диском.
     * @param {SVGElement} front Слой перед диском.
     */
    constructor(back, front) {
        /** Слой за диском. */
        this.back = back;
        /** Слой перед диском. */
        this.front = front;
        /** Большая полуось орбиты. */
        this.radius = 144;
        /** Малая полуось орбиты. */
        this.height = 46;
        /** Поворот плоскости диска относительно экрана. */
        this.tilt = protoStarTilt * 180 / Math.PI;
        /** Максимум аппаратов, показываемых на одной орбите. */
        this.maxCrafts = orbitObjectLimit;
        /** Текущий, исходный и целевой масштаб усиления спутников. */
        this.reinforcementScale = { current: 1, from: 1, to: 1, start: 0 };
        /** Модель отображаемого аппарата. */
        this.model = 'probe';
        /** Список построенных аппаратов на орбите. */
        this.crafts = [];
        /** Время движения орбиты в секундах. */
        this.elapsed = 0;
        /** Время предыдущего кадра в миллисекундах. */
        this.previousFrame = null;
        /** Идентификатор следующего кадра. */
        this.frameId = null;
        /** Настройка уменьшения движения. */
        this.motion = matchMedia('(prefers-reduced-motion: reduce)');
        /** Обработчик следующего кадра. */
        this.onFrame = timestamp => this.frame(timestamp);

        const halfOrbit = `M ${this.radius} 0 A ${this.radius} ${this.height} 0 0`;
        /** Половины пунктирной орбиты в порядке от дальней к ближней. */
        this.tracks = [[back, 0, .14], [front, 1, .35]].map(([layer, sweep, opacity]) => {
            const path = document.createElementNS(layer.namespaceURI, 'path');
            path.classList.add('proto-orbit-track');
            path.setAttribute('d', `${halfOrbit} ${sweep} ${-this.radius} 0`);
            path.setAttribute('transform', `rotate(${this.tilt})`);
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', '#b7d4e4');
            path.setAttribute('stroke-width', '0.8');
            path.setAttribute('stroke-dasharray', '2 4.5');
            path.setAttribute('stroke-linecap', 'round');
            path.setAttribute('opacity', opacity);
            layer.append(path);
            return path;
        });
    }

    /**
     * Синхронизирует видимые спутники с количеством построек.
     * @param {number} count Количество построенных спутников.
     * @param {boolean} animate Показывать ли выход новых аппаратов на орбиту.
     * @returns {void}
     */
    setCount(count, animate) {
        const visible = Math.min(count, this.maxCrafts);
        const showEntry = animate && !this.motion.matches;
        const scale = this.reinforcementScale;
        const targetScale = 1 + .055 * getStructureUpgradeLevel(count, this.maxCrafts);
        if (targetScale !== scale.to || !showEntry) {
            scale.from = showEntry ? scale.current : targetScale;
            scale.to = targetScale;
            scale.start = this.elapsed;
        }
        if (visible === this.crafts.length) return;
        if (showEntry && !this.crafts.length && visible) {
            this.tracks.forEach(track => track.animate([{ opacity: 0 }, {}], { duration: 1000, easing: 'ease-out' }));
        }
        for (const craft of this.crafts) craft.offset = this.angleOffset(craft);
        while (this.crafts.length > visible) this.crafts.pop().node.remove();
        const initialCount = this.crafts.length;
        while (this.crafts.length < visible) {
            const node = document.createElementNS(this.front.namespaceURI, 'g');
            node.classList.add('orbit-craft');
            const paint = createOrbitCraft(node, this.model, this.height / this.radius);
            const { index, offset } = findOrbitGap(this.crafts.map(craft => craft.offset));
            const launch = showEntry ? this.elapsed + (this.crafts.length - initialCount) * .07 : null;
            this.crafts.splice(index, 0, { node, paint, offset, target: offset, movedAt: this.elapsed, launch });
        }
        this.crafts.forEach((craft, index) => {
            craft.target = index * 2 * Math.PI / visible;
            if (!showEntry) craft.offset = craft.target;
            craft.movedAt = this.elapsed;
        });
        this.back.toggleAttribute('hidden', visible === 0);
        this.front.toggleAttribute('hidden', visible === 0);
        if (visible > 0) {
            this.paint();
            this.start();
        } else {
            this.stop();
        }
    }

    /**
     * Возвращает текущий угловой интервал от первого аппарата.
     * @param {Object} craft Аппарат с исходным и целевым смещением.
     * @returns {number} Смещение в радианах.
     */
    angleOffset(craft) {
        if (this.motion.matches) return craft.target;
        const ease = easeOrbitMotion((this.elapsed - craft.movedAt) / .95);
        return craft.offset + (craft.target - craft.offset) * ease;
    }

    /**
     * Меняет внешний вид аппаратов на текущих позициях.
     * @param {string} model Модель аппарата.
     * @returns {void}
     */
    setModel(model) {
        this.model = model;
        for (const craft of this.crafts) craft.paint = createOrbitCraft(craft.node, model, this.height / this.radius);
        this.paint();
    }

    /**
     * Запускает движение орбиты с текущего положения.
     * @returns {void}
     */
    start() {
        if (this.frameId !== null || !this.crafts.length) return;
        this.previousFrame = null;
        this.frameId = requestAnimationFrame(this.onFrame);
    }

    /**
     * Останавливает движение орбиты на текущем кадре.
     * @returns {void}
     */
    stop() {
        if (this.frameId === null) return;
        cancelAnimationFrame(this.frameId);
        this.frameId = null;
    }

    /**
     * Продвигает орбитальное время на один кадр.
     * @param {number} timestamp Время браузерного кадра в миллисекундах.
     * @returns {void}
     */
    frame(timestamp) {
        if (!this.motion.matches && this.previousFrame !== null) {
            this.elapsed += Math.min(timestamp - this.previousFrame, 50) / 1000;
        }
        this.previousFrame = timestamp;
        this.paint();
        this.frameId = requestAnimationFrame(this.onFrame);
    }

    /**
     * Выводит аппараты на их текущие позиции и применяет проекцию модели.
     * @returns {void}
     */
    paint() {
        const reinforcement = this.reinforcementScale;
        const growth = this.motion.matches ? 1 : easeOrbitMotion((this.elapsed - reinforcement.start) / .72);
        reinforcement.current = reinforcement.from + (reinforcement.to - reinforcement.from) * growth;
        this.crafts.forEach(craft => {
            const { node, paint, launch } = craft;
            const angle = this.elapsed * (2 * Math.PI / 24) + .83 + this.angleOffset(craft);
            const depth = Math.sin(angle);
            const progress = launch === null || this.motion.matches ? 1 : Math.max(0, Math.min(1, (this.elapsed - launch) / 1.15));
            const reach = 1 - 0.38 * (1 - progress) ** 2;
            const x = this.radius * Math.cos(angle) * reach;
            const y = this.height * depth * reach;
            const scale = (0.96 + 0.13 * depth) * reinforcement.current;
            const layer = depth < 0 ? this.back : this.front;
            if (node.parentNode !== layer) layer.append(node);
            node.setAttribute('transform', `rotate(${this.tilt}) translate(${x} ${y}) scale(${scale})`);
            node.setAttribute('opacity', (0.87 + 0.12 * depth) * easeOrbitMotion(progress * 2));
            paint(angle);
        });
    }
}
