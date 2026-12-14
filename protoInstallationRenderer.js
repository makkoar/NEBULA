const protoInstallationLimits = { collector: orbitObjectLimit, converter: orbitObjectLimit, receiver: 4 };
/** Период встречного вращения коллекторов в секундах. */
const protoInstallationOrbitPeriod = 144;
let protoInstallationIndex = 0;

/** Рисует секции установки, которая растёт по мере покупок на Прото-Звезде. */
class ProtoInstallationRenderer {
    /**
     * Создаёт отрисовщик постройки в слоях по обе стороны от диска.
     * @param {SVGElement} back Слой за диском.
     * @param {SVGElement} front Слой перед диском.
     * @param {number} [orbitPeriod] Период вращения кольца в секундах или ноль для неподвижной сцены.
     */
    constructor(back, front, orbitPeriod = protoInstallationOrbitPeriod) {
        /** Слой корпуса верхнего приёмника за диском. */
        this.back = back;
        /** Слой коллектора, преобразователей и нижнего приёмника. */
        this.front = front;
        /** Поворот установки в плоскость диска. */
        this.tilt = protoStarTilt * 180 / Math.PI;
        /** Последнее запрошенное число секций каждого типа. */
        this.counts = [0, 0, 0];
        /** Крепления в порядке вдоль кольца. */
        this.mounts = [];
        /** Приёмники по сторонам диска. */
        this.receivers = [];
        /** Уникальный префикс материалов этой сцены. */
        this.material = `proto-installation-${++protoInstallationIndex}`;
        this.back.innerHTML = `<g transform="rotate(${this.tilt})">${this.ringHalf(false)}</g>`;
        this.front.innerHTML = `${this.receiverMaterials()}<g transform="rotate(${this.tilt})">${this.ringHalf(true)}</g>`;
        /** Плоскости креплений на дальней и ближней дугах. */
        this.planes = [this.back.lastElementChild, this.front.lastElementChild];
        /** Части пунктирного кольца. */
        this.rings = this.planes.map(plane => plane.firstElementChild);
        /** Идентификатор следующего кадра. */
        this.frameId = null;
        /** Текущий угловой сдвиг кольца относительно диска. */
        this.phase = 0;
        /** Скорость кольца в радианах за миллисекунду. */
        this.angularSpeed = orbitPeriod > 0 ? -2 * Math.PI / (orbitPeriod * 1000) : 0;
        /** Настройка уменьшения движения. */
        this.motion = matchMedia('(prefers-reduced-motion: reduce)');
        /** Текущие размеры блоков и положение приёмников. */
        this.size = { collector: 1, converter: 1, receiver: 1, distance: 52 };
        this.back.setAttribute('hidden', '');
        this.front.setAttribute('hidden', '');
    }

    /**
     * Синхронизирует установку с количеством купленных частей.
     * @param {number} collectors Количество участков коллектора диска.
     * @param {number} converters Количество преобразователей.
     * @param {number} receivers Количество пар приёмников струй.
     * @param {boolean} [animate] Показать сборку купленных частей.
     * @returns {void}
     */
    setCounts(collectors, converters, receivers, animate = false) {
        const next = [collectors, converters, receivers];
        if (next.every((count, index) => count === this.counts[index])) return;
        const reset = next.some((count, index) => count < this.counts[index]);
        const moving = animate && !this.motion.matches && !reset;
        this.counts = next;
        this.stop();
        if (reset) {
            for (const { node } of [...this.mounts, ...this.receivers]) node.remove();
            this.mounts.length = 0;
            this.receivers.length = 0;
        }
        const firstRing = this.mounts.length === 0;
        const nodes = Math.min(protoInstallationLimits.collector, collectors || converters);
        const banks = nodes > 0 ? Math.min(3, Math.floor(converters / nodes)) : 0;
        const visible = nodes > 0 || receivers > 0;
        this.back.toggleAttribute('hidden', !visible);
        this.front.toggleAttribute('hidden', !visible);
        for (const ring of this.rings) {
            ring.style.display = nodes ? '' : 'none';
            if (nodes && firstRing && moving) ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 940, easing: 'ease-out' });
        }

        while (this.mounts.length < nodes) {
            const { index, offset } = findOrbitGap(this.mounts.map(mount => mount.offset));
            const node = document.createElementNS(this.front.namespaceURI, 'g');
            node.setAttribute('class', 'proto-installation-mount');
            node.innerHTML = `<path d="M-7 1V8M7 1V8" fill="none" stroke="#52707a" stroke-width="1.3" opacity="0"/>
                <path d="M-7 0H7" stroke="#637c88" stroke-width=".85"/>`;
            this.mounts.splice(index, 0, { node, offset, reach: moving ? 0 : 1, parts: {}, angle: null });
        }
        if (collectors) this.addParts('collector', nodes, moving);
        this.addParts('converter', Math.min(converters, nodes), moving);

        const extra = Math.max(0, Math.min(protoInstallationLimits.receiver, receivers) - 1);
        if (receivers && !this.receivers.length) {
            [-1, 1].forEach((side, index) => {
                const plane = this.planes[index];
                plane.insertAdjacentHTML('beforeend', this.receiver());
                const node = plane.lastElementChild;
                if (moving) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 850, easing: 'ease-in-out' });
                this.receivers.push({ side, node });
            });
        }
        for (const { node } of this.receivers) {
            const fins = node.firstElementChild;
            while (fins.children.length < extra) {
                const fin = 4 + fins.children.length * 3.2;
                fins.insertAdjacentHTML('beforeend', `<path d="M-21-2H-9V1H-21ZM21-2H9V1H21Z"
                    transform="translate(0 ${fin})" fill="#384958" stroke="#697c88" stroke-width=".7"/>`);
                if (moving) fins.lastElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 720 });
            }
        }

        const from = { ...this.size };
        if (!receivers) from.distance = 52;
        const target = {
            collector: 1 + .055 * getStructureUpgradeLevel(collectors, protoInstallationLimits.collector),
            converter: 1 + .07 * Math.max(0, banks - 1) + .035 * getStructureUpgradeLevel(converters, protoInstallationLimits.converter),
            receiver: 1 + .055 * getStructureUpgradeLevel(receivers, protoInstallationLimits.receiver),
            distance: receivers ? 88 + extra * 3 : 52
        };
        const mountPositions = this.mounts.map(({ offset, reach }, index) => ({ offset, reach, target: index * 2 * Math.PI / nodes }));
        const start = performance.now();
        const orbiting = nodes > 0 && this.angularSpeed !== 0;
        let lastDraw = start;
        let lastFraction = null;

        /**
         * Перестраивает установку и продвигает её вдоль орбиты.
         * @param {number} time Отметка кадра в миллисекундах.
         * @returns {void}
         */
        const frame = time => {
            this.frameId = null;
            if (!this.back.isConnected) return;
            const allowMotion = !this.motion.matches;
            const fraction = moving && allowMotion ? Math.min(1, Math.max(0, (time - start) / 1100)) : 1;
            const delta = Math.max(0, time - lastDraw);
            const layoutChanged = lastFraction !== fraction;
            if (layoutChanged || (orbiting && allowMotion && delta >= 1000 / 30)) {
                if (orbiting && allowMotion) {
                    this.phase = (this.phase + this.angularSpeed * Math.min(delta, 50)) % (2 * Math.PI);
                }
                if (layoutChanged) {
                    const progress = easeOrbitMotion(fraction);
                    for (const key of Object.keys(target)) this.size[key] = from[key] + (target[key] - from[key]) * progress;
                    this.mounts.forEach((mount, index) => {
                        const position = mountPositions[index];
                        mount.offset = position.offset + (position.target - position.offset) * progress;
                        mount.reach = position.reach + (1 - position.reach) * progress;
                    });
                    for (const { side, node } of this.receivers) {
                        node.setAttribute('transform', `translate(0 ${side * this.size.distance}) scale(${this.size.receiver} ${side * this.size.receiver})`);
                    }
                }
                this.mounts.forEach(mount => this.paintMount(mount, layoutChanged));
                lastFraction = fraction;
                lastDraw = time;
            } else if (!allowMotion) {
                lastDraw = time;
            }
            if (fraction < 1 || orbiting) this.frameId = requestAnimationFrame(frame);
        };
        frame(start);
    }

    /**
     * Останавливает отрисовку при уходе из сцены.
     * @returns {void}
     */
    stop() {
        if (this.frameId !== null) cancelAnimationFrame(this.frameId);
        this.frameId = null;
    }

    /**
     * Добавляет детали в свободные секции кольца, сохраняя прежние крепления.
     * @param {string} type Назначение детали.
     * @param {number} count Число видимых деталей этого типа.
     * @param {boolean} animate Показать стыковку новой детали.
     * @returns {void}
     */
    addParts(type, count, animate) {
        const occupied = this.mounts.flatMap((mount, index) => mount.parts[type] ? [index] : []);
        const slots = this.mounts.length;
        while (occupied.length < count) {
            let best = -1;
            let largestGap = -1;
            for (let index = 0; index < slots; index++) {
                const gap = Math.min(...occupied.map(slot => Math.min(Math.abs(index - slot), slots - Math.abs(index - slot))));
                if (gap <= largestGap || gap === 0) continue;
                largestGap = gap;
                best = index;
            }
            const mount = this.mounts[best];
            const converter = type === 'converter';
            mount.node.firstElementChild.insertAdjacentHTML('afterend',
                `<g><g class="proto-deck-${type}"></g></g>`);
            const wrapper = mount.node.children[1];
            const model = wrapper.firstElementChild;
            const paint = createOrbitCraft(model, type, 63 / 167);
            paint(mount.offset + .88 + this.phase);
            mount.parts[type] = { wrapper, model, paint };
            if (animate) dockOrbitPart(model, converter ? 12 : -13);
            if (mount.parts.collector && mount.parts.converter) {
                const braces = mount.node.firstElementChild;
                braces.setAttribute('opacity', '1');
                if (animate) braces.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 720, easing: 'ease-in' });
            }
            occupied.push(best);
        }
    }

    /**
     * Передвигает всю секцию вдоль кольца вместе с установленными деталями.
     * @param {object} mount Крепление и его текущая поза.
     * @param {boolean} layoutChanged Обновить размеры и прозрачность при перестройке.
     * @returns {void}
     */
    paintMount(mount, layoutChanged) {
        const { node, offset, reach, parts } = mount;
        const angle = offset + .88 + this.phase;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const distance = .66 + .34 * reach;
        const plane = this.planes[sin < 0 ? 0 : 1];
        if (node.parentNode !== plane) plane.append(node);
        node.setAttribute('transform', `translate(${167 * cos * distance} ${63 * sin * distance})`);
        if (mount.angle !== angle) {
            const rotation = Math.atan2(-63 * cos, 167 * sin) * 180 / Math.PI;
            node.lastElementChild.setAttribute('transform', `rotate(${rotation})`);
            Object.values(parts).forEach(({ paint }) => paint(angle));
            mount.angle = angle;
        }
        if (layoutChanged) {
            node.setAttribute('opacity', easeOrbitMotion(reach * 2));
            if (parts.collector) parts.collector.wrapper.setAttribute('transform', `scale(${this.size.collector})`);
            if (parts.converter) parts.converter.wrapper.setAttribute('transform', `translate(0 9.5) scale(${this.size.converter})`);
        }
    }

    /**
     * Готовит профиль освещения и мелкие швы обшивки.
     * @returns {string} Определения материалов SVG.
     */
    receiverMaterials() {
        return `<defs>
            <linearGradient id="${this.material}-steel" x1="0" y1="0" x2="0.34" y2="1">
                <stop stop-color="#a2a3a0"/><stop offset=".23" stop-color="#6c7d86"/>
                <stop offset=".51" stop-color="#475b66"/><stop offset="1" stop-color="#263443"/>
            </linearGradient>
            <pattern id="${this.material}-grain" width="6" height="4" patternUnits="userSpaceOnUse">
                <path d="M0 .6H4M2 2.1H6M.6 3.4H3.5" stroke="#101f2a" stroke-width=".38" opacity=".55"/>
                <path d="M.5 1.2H3.2M3.3 2.8H4.9" stroke="#d5d4c7" stroke-width=".33" opacity=".55"/>
            </pattern>
        </defs>`;
    }

    /**
     * Намечает положение стационарных креплений вокруг диска.
     * @param {boolean} near Принадлежит ли дуга переднему слою.
     * @returns {string} SVG дуги кольца.
     */
    ringHalf(near) {
        const sweep = near ? 1 : 0;
        const arc = `M167 0A167 63 0 0 ${sweep} -167 0`;
        const opacity = near ? .3 : .14;
        return `<g class="proto-installation-ring" fill="none">
            <path d="${arc}" stroke="#7c9cad" stroke-width=".74" stroke-dasharray="12 5" opacity="${opacity}"/>
        </g>`;
    }

    /**
     * Рисует корпус приёмника и слой для добавляемых секций.
     * @returns {string} SVG приёмника.
     */
    receiver() {
        return `<g class="proto-jet-receiver">
            <g></g>
            <path d="M-21-7-15-11H15L21-7 15 1 11 4 9 10H-9L-11 4-15 1Z" fill="url(#${this.material}-steel)" stroke="#192631" stroke-width=".95"/>
            <path d="M-21-7-15-11H15L21-7 15 1 11 4 9 10H-9L-11 4-15 1Z" fill="url(#${this.material}-grain)"/>
            <path d="M-17-7-12-9H12L17-7 9 0H-9Z" fill="#111e2a" stroke="#a5aca6" stroke-width=".72"/>
            <path d="M-12-7H12L8-2H-8Z" fill="#2d4d5b"/>
            <path class="proto-receiver-mouth" d="M-8-4H8" stroke="#a3e4eb" stroke-width="1.2"/>
            <path d="M-12-2-7 4h14l5-6M-7 6H7" fill="none" stroke="#ab865c" stroke-width="1.15"/>
            <path d="M-15 0-19 2l4 4m30-6 4 2-4 4" fill="none" stroke="#82949c" stroke-width="1.15"/>
            <circle cx="-6" cy="7.8" r=".65" fill="#c4b998"/><circle cx="6" cy="7.8" r=".65" fill="#c4b998"/>
        </g>`;
    }

    /**
     * Возвращает видимые модели постройки.
     * @param {string} type Назначение секции.
     * @returns {Element[]} Модели соответствующего типа.
     */
    getModels(type) {
        if (type === 'receiver') return this.receivers.map(({ node }) => node);
        return this.mounts.flatMap(({ parts }) => parts[type] ? [parts[type].model] : []);
    }

    /**
     * Показывает накопление резонанса в камерах преобразователей.
     * @param {number} progress Доля накопленного заряда от нуля до единицы.
     * @returns {void}
     */
    setCharge(progress) {
        for (const layer of [this.back, this.front]) {
            layer.style.setProperty('--proto-charge', progress);
        }
    }

    /**
     * Возвращает значок постройки для карточки магазина.
     * @param {string} type Назначение секции.
     * @returns {string} SVG-значок установки.
     */
    static icon(type) {
        const symbols = {
            collector: '<path d="M3 9c5 7 13 7 18 0M5 11v4l3 2h8l3-2v-4M7 12V8m5 7v-5m5 2V8"/>',
            converter: '<path d="M4 16h16l-3-7H7zm0 0v3h16v-3M8 13h8M9 9V6h6v3"/>',
            receiver: '<path d="M3 6h18l-3 3H6zm0 12h18l-3-3H6zm9-8v4M9 12h6"/>'
        };
        return `<svg class="proto-installation-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[type]}</svg>`;
    }
}
