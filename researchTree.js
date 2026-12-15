/** Подписи и символы состояний исследования. */
const researchStatus = {
    done: ['Изучено', ''],
    ready: ['Награда готова', '✦'],
    progress: ['В процессе', ''],
    blocked: ['Заблокировано', '']
};

/** Размеры видимых контуров узлов в координатах карты. */
const researchNodeGeometry = { radius: 25, originRadius: 37.5, diamondScale: .8 };

/**
 * Размещает системы и исследования на общей карте. Длина ветки зависит от числа уровней и узлов.
 * @returns {object} Положения узлов, связи и границы схемы.
 */
function layoutResearchMap() {
    const nodes = new Map(CONFIG.research.map(item => [item.id, item]));
    const populated = new Set(CONFIG.research.map(getResearchScope));
    const groups = [{ id: 'scope:all', system: null, name: 'Общие исследования' }, ...CONFIG.systems.map(system => ({
        id: `scope:${system.id}`, system: system.id, name: system.name, color: system.color
    }))].filter(group => populated.has(group.system));
    const positions = new Map([['origin', { x: 0, y: 0 }]]);
    const links = [];
    const zones = [];
    const step = 2 * Math.PI / Math.max(1, groups.length);
    const hubRadius = Math.max(142, 156 / step);
    /**
     * Записывает положение элемента на заданном луче.
     * @param {string} id Элемент схемы.
     * @param {number} radius Расстояние от центра.
     * @param {number} angle Угол луча в радианах.
     * @returns {void}
     */
    function place(id, radius, angle) {
        positions.set(id, { x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
    }

    for (const [index, group] of groups.entries()) {
        const angle = -Math.PI * .94 + index * step;
        place(group.id, hubRadius, angle);
        links.push({ from: 'origin', to: group.id, zone: group.id });
        const levels = [];
        const members = [];
        let rootCount = 0;
        for (const item of nodes.values()) {
            if (getResearchScope(item) !== group.system) continue;
            let level = 0;
            let parent = nodes.get(item.req.research);
            while (parent && getResearchScope(parent) === group.system && level < nodes.size) {
                level++;
                parent = nodes.get(parent.req.research);
            }
            (levels[level] ??= []).push(item);
            const prerequisite = nodes.has(item.req.research);
            if (!prerequisite) rootCount++;
            links.push({ from: prerequisite ? item.req.research : group.id, to: item.id, prerequisite, zone: group.id });
        }
        let radius = hubRadius;
        for (const row of levels) {
            radius = Math.max(radius + 154, 150 * (row.length - 1) / (step * .8));
            for (const [index, item] of row.entries()) {
                const lateral = (index - (row.length - 1) / 2) * 150;
                place(item.id, radius, angle + lateral / radius);
                members.push(item.id);
            }
        }
        const color = group.color ? group.color.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16)) : null;
        const palette = group.system === null ? [[37, 77, 155], [129, 83, 181]]
            : group.system === 0 ? [[40, 100, 140], [170, 104, 57]]
                : [[42, 57, 91], color.map(channel => Math.round(channel * .64 + 36))];
        zones.push({ id: group.id, members, rootCount, seed: 136 + (group.system ?? -1) * 103, palette });
    }
    return { groups, zones, nodes, positions, links, bounds: getResearchBounds(positions.values()) };
}

/**
 * Рассчитывает границы карты с учётом подписей вокруг узлов.
 * @param {Iterable<object>} positions Координаты узлов и точек ветвления.
 * @returns {object} Прямоугольник карты.
 */
function getResearchBounds(positions) {
    const points = [...positions];
    const left = Math.min(...points.map(point => point.x)) - 100;
    const top = Math.min(...points.map(point => point.y)) - 65;
    return {
        left, top, width: Math.max(...points.map(point => point.x)) + 100 - left,
        height: Math.max(...points.map(point => point.y)) + 95 - top
    };
}

/**
 * Готовит фазы изгиба для связи и проходящего по ней блика.
 * @param {SVGPathElement} line Связь между узлами.
 * @param {object} curve Контрольные точки кривой и касательные, закреплённые у развилки.
 * @returns {void}
 */
function setResearchLinkSway(line, { a, b, first, second, lockStart, lockEnd }) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    const amplitude = Math.min(9, distance * .065) / (distance || 1);
    const normalX = -dy * amplitude;
    const normalY = dx * amplitude;
    const hub = lockStart ? a : lockEnd ? b : null;
    const hubLength = hub ? Math.hypot(hub.x, hub.y) || 1 : 1;
    const stops = [['rest', 0, 0, 0], ['crest', 1, .48, 1], ['passing', .1, 1, .24], ['trough', -.94, -.7, -1]];
    for (const [phase, head, tail, shift] of stops) {
        const start = lockStart ? 0 : head;
        const end = lockEnd ? 0 : tail;
        const hubX = -(hub?.y ?? 0) * 4.5 / hubLength * shift;
        const hubY = (hub?.x ?? 0) * 4.5 / hubLength * shift;
        const startX = lockStart ? hubX : 0;
        const startY = lockStart ? hubY : 0;
        const endX = lockEnd ? hubX : 0;
        const endY = lockEnd ? hubY : 0;
        const elbowA = `${first.x + normalX * start + startX} ${first.y + normalY * start + startY}`;
        const elbowB = `${second.x + normalX * end + endX} ${second.y + normalY * end + endY}`;
        const path = `M ${a.x + startX} ${a.y + startY} C ${elbowA} ${elbowB} ${b.x + endX} ${b.y + endY}`;
        line.style.setProperty(`--research-sway-${phase}`, `path("${path}")`);
    }
}

class ResearchTree {
    /**
     * Создаёт интерактивную схему исследований и панель выбранного узла.
     * @param {HTMLElement} root Контейнер схемы.
     * @param {object} [view] Сохранённое положение схемы и выбранные узлы.
     * @param {function(object): void} [onChange] Обработчик изменений представления.
     * @param {function(string): boolean} [onClaim] Получение награды выбранного исследования.
     */
    constructor(root, view = {}, onChange, onClaim) {
        const layout = layoutResearchMap();
        const layoutKey = [...layout.positions.keys()].join('|');
        this.view = { selected: view.selected, tracked: view.tracked, layoutKey,
            camera: view.layoutKey === layoutKey ? view.camera : undefined };
        this.onChange = onChange;
        this.nodes = layout.nodes;
        this.positions = layout.positions;
        this.bounds = layout.bounds;
        this.zones = layout.zones;
        const { left, top, width, height } = this.bounds;
        root.style.setProperty('--research-discovery-travel', `${RESEARCH_DISCOVERY_TRAVEL_MS}ms`);
        root.style.setProperty('--research-node-radius', `${researchNodeGeometry.radius}px`);
        root.style.setProperty('--research-origin-diameter', `${researchNodeGeometry.originRadius * 2}px`);
        root.style.setProperty('--research-diamond-scale', researchNodeGeometry.diamondScale);
        root.innerHTML = `
            <div class="research-layout">
                <div class="research-viewport" tabindex="0" role="region" aria-label="Единая карта исследований" aria-describedby="${root.id}-controls">
                    <canvas class="research-nebula" aria-hidden="true"></canvas>
                    <div class="research-chart">
                        <svg class="research-connections" aria-hidden="true">
                            <defs>
                                <marker id="${root.id}-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 1 1 L 7 4 L 1 7" /></marker>
                                <mask id="${root.id}-node-clearance" maskUnits="userSpaceOnUse" x="${left}" y="${top}" width="${width}" height="${height}">
                                    <rect x="${left}" y="${top}" width="${width}" height="${height}" fill="white" />
                                    <circle cx="0" cy="0" r="${researchNodeGeometry.originRadius}" fill="black" />
                                </mask>
                            </defs>
                            <g class="research-link-layer" mask="url(#${root.id}-node-clearance)"></g>
                        </svg>
                        <span class="research-origin" aria-hidden="true"></span>
                    </div>
                </div>
                <section class="research-detail" aria-label="Выбранное исследование">
                    <p class="research-detail-status"></p>
                    <h3></h3>
                    <div class="research-detail-tags"></div>
                    <p class="research-detail-effect"></p>
                    <ul class="research-requirements" aria-label="Условия исследования"></ul>
                    <button type="button" class="research-track" aria-pressed="false">Отметить цель</button>
                </section>
            </div>
            <footer class="research-map-footer">
                <ul class="research-legend" aria-label="Обозначения">
                    <li><span class="research-legend-shape research-mark-global" aria-hidden="true"></span> Все системы</li>
                    <li><span class="research-legend-shape research-mark-local" aria-hidden="true"></span> Одна система</li>
                    <li><span class="research-legend-shape research-mark-local is-learned" aria-hidden="true"></span> Изучено</li>
                    <li><span class="research-legend-shape research-mark-local is-learned research-mark-permanent" aria-hidden="true"></span> Изучено · постоянное</li>
                    <li><span class="research-legend-arrow" aria-hidden="true">⟶</span> Условие изучения</li>
                </ul>
                <p id="${root.id}-controls">Перетаскивание — обзор · колёсико — масштаб</p>
            </footer>`;
        this.viewport = root.querySelector('.research-viewport');
        this.chart = root.querySelector('.research-chart');
        this.connections = root.querySelector('.research-connections');
        this.linkLayer = this.connections.querySelector('.research-link-layer');
        this.linkMask = this.connections.querySelector('mask');
        this.detail = root.querySelector('.research-detail');
        this.trackButton = root.querySelector('.research-track');
        this.onClaim = onClaim;
        /** Процедурный фон веток на общей карте. */
        this.nebula = new ResearchNebula(root.querySelector('.research-nebula'));
        this.cards = new Map();
        this.cutouts = new Map();
        this.edges = new Map();
        this.zoneLabels = new Map();
        Object.assign(this.connections.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
        this.connections.setAttribute('viewBox', `${left} ${top} ${width} ${height}`);
        const layers = new Map();
        for (const zone of layout.zones) {
            const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            layer.setAttribute('class', 'research-route-layer');
            this.linkLayer.append(layer);
            layers.set(zone.id, { ...zone, layer, phase: layers.size });
        }
        for (const [index, link] of layout.links.entries()) {
            this.addLink(link, `${root.id}-arrow`, layers.get(link.zone), index);
        }
        for (const group of layout.groups) this.addZoneLabel(group);
        for (const research of this.nodes.values()) this.addNode(research);
        this.trackButton.addEventListener('click', () => {
            this.changeView({ tracked: this.view.selected === this.view.tracked ? null : this.view.selected });
        });
        this.viewport.addEventListener('wheel', event => this.zoomAt(event), { passive: false });
        this.viewport.addEventListener('pointerdown', event => this.startPan(event));
        this.viewport.addEventListener('pointermove', event => this.pan(event));
        this.viewport.addEventListener('lostpointercapture', () => {
            if (this.drag) this.changeView({ camera: this.camera });
            this.drag = null;
        });
        this.viewport.addEventListener('keydown', event => this.navigate(event));
        this.viewport.addEventListener('focusin', event => this.revealFocused(event.target));
        this.chart.addEventListener('animationend', event => {
            if (['research-node-reveal', 'research-link-reveal', 'research-link-fade'].includes(event.animationName)) {
                event.target.classList.remove('is-revealing');
            }
            if (event.animationName === 'research-reward-wave') event.target.closest('.research-node').classList.remove('is-claimed');
        });
        /** Наблюдатель размера видимой части карты. */
        this.resizeObserver = new ResizeObserver(() => this.applyCamera(this.camera ?? this.view.camera ?? this.overviewCamera()));
        this.resizeObserver.observe(this.viewport);
    }

    /**
     * Находит расстояние от центра узла до точки входа связи на контуре.
     * @param {string} id Идентификатор узла или развилки.
     * @param {number} dx Горизонтальная составляющая единичного направления.
     * @param {number} dy Вертикальная составляющая единичного направления.
     * @returns {number} Расстояние до контура в координатах карты.
     */
    linkRadius(id, dx, dy) {
        if (id === 'origin') return researchNodeGeometry.originRadius;
        const node = this.nodes.get(id);
        if (!node) return 0;
        const { radius, diamondScale } = researchNodeGeometry;
        if (getResearchScope(node) !== null) return radius;
        return radius * diamondScale * Math.SQRT2 / (Math.abs(dx) + Math.abs(dy) || 1);
    }

    /**
     * Добавляет связь на карте. Стрелка обозначает условие изучения.
     * @param {object} link Соединяемые узлы и тип связи.
     * @param {string} arrow Идентификатор наконечника стрелки.
     * @param {object} zone Настройки и SVG-слой ветки назначения.
     * @param {number} index Номер связи для сдвига фазы анимации.
     * @returns {void}
     */
    addLink({ from, to, prerequisite }, arrow, zone, index) {
        const centerA = this.positions.get(from);
        const centerB = this.positions.get(to);
        const distance = Math.hypot(centerB.x - centerA.x, centerB.y - centerA.y) || 1;
        const ux = (centerB.x - centerA.x) / distance;
        const uy = (centerB.y - centerA.y) / distance;
        const startInset = this.linkRadius(from, ux, uy);
        const endInset = this.linkRadius(to, ux, uy) + (prerequisite ? .65 : 0);
        const a = { x: centerA.x + ux * startInset, y: centerA.y + uy * startInset };
        const b = { x: centerB.x - ux * endInset, y: centerB.y - uy * endInset };
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const hubDistance = Math.hypot(a.x, a.y);
        const startsAtHub = from.startsWith('scope:');
        const divergence = zone.rootCount > 1 ? .67 : 0;
        const radialReach = startsAtHub ? Math.hypot(dx, dy) * (1 - divergence) / hubDistance : 0;
        const first = startsAtHub
            ? { x: a.x + (a.x * radialReach + dx * divergence) * .36, y: a.y + (a.y * radialReach + dy * divergence) * .36 }
            : { x: a.x + dx / 3 - dy * .11, y: a.y + dy / 3 + dx * .11 };
        const bend = prerequisite ? .10 : 0;
        const second = { x: b.x - dx / 3 - dy * bend, y: b.y - dy / 3 + dx * bend };
        this.nebula.addPath({ from, to, a: centerA, b: centerB, seed: zone.seed, palette: zone.palette });
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', `M ${a.x} ${a.y} C ${first.x} ${first.y} ${second.x} ${second.y} ${b.x} ${b.y}`);
        line.setAttribute('class', prerequisite ? 'research-prerequisite' : 'research-route');
        line.setAttribute('pathLength', '100');
        line.setAttribute('vector-effect', 'non-scaling-stroke');
        const tint = zone.palette[1].map(channel => Math.round(channel * .62 + 79));
        line.style.setProperty('--research-route-tint', `rgb(${tint.join(' ')})`);
        const phase = prerequisite ? index : zone.phase;
        line.style.setProperty('--research-sway-delay', `${-(phase * 1.73 % 8.5)}s`);
        setResearchLinkSway(line, { a, b, first, second, lockStart: startsAtHub, lockEnd: to.startsWith('scope:') });
        const glint = line.cloneNode();
        glint.setAttribute('class', 'research-link-glint');
        glint.style.setProperty('--research-link-phase', `${-((index * 2 + 1) * 1.31 % 7.5)}s`);
        line.dataset.from = from;
        line.dataset.to = to;
        if (prerequisite) {
            line.setAttribute('marker-end', `url(#${arrow})`);
            this.edges.set(to, line);
        }
        (prerequisite ? this.linkLayer : zone.layer).append(line, glint);
    }

    /**
     * Подписывает область общих или местных исследований.
     * @param {object} group Описание сектора.
     * @returns {void}
     */
    addZoneLabel(group) {
        const label = document.createElement('span');
        label.className = 'research-zone-label';
        const position = this.positions.get(group.id);
        label.style.left = `${position.x}px`;
        label.style.top = `${position.y - 44}px`;
        label.dataset.scope = group.system ?? 'all';
        label.textContent = group.name;
        this.chart.append(label);
        this.zoneLabels.set(group.id, label);
    }

    /**
     * Добавляет кнопку исследования.
     * @param {object} research Описание исследования.
     * @returns {void}
     */
    addNode(research) {
        const { x, y } = this.positions.get(research.id);
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'research-node';
        node.dataset.node = research.id;
        node.style.left = `${x}px`;
        node.style.top = `${y}px`;
        const global = getResearchScope(research) === null;
        const shape = global ? 'research-mark-global' : 'research-mark-local';
        const contour = research.permanent ? ' research-mark-permanent' : '';
        node.innerHTML = `
            <span class="research-node-glyph ${shape}${contour}" aria-hidden="true">
                <span class="research-node-frame"></span>
                <i></i><svg class="research-node-lock" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3">
                    <rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>
                </svg>
            </span>
            <strong>${research.name}</strong>`;
        node.addEventListener('click', () => {
            this.select(research.id);
            if (node.dataset.status === 'ready' && this.onClaim?.(research.id)) node.classList.add('is-claimed');
        });
        this.chart.append(node);
        this.cards.set(research.id, node);
        const cutout = document.createElementNS('http://www.w3.org/2000/svg', global ? 'rect' : 'circle');
        const { radius, diamondScale } = researchNodeGeometry;
        if (global) {
            const halfSide = radius * diamondScale;
            cutout.setAttribute('x', x - halfSide);
            cutout.setAttribute('y', y - halfSide);
            cutout.setAttribute('width', halfSide * 2);
            cutout.setAttribute('height', halfSide * 2);
            cutout.setAttribute('transform', `rotate(45 ${x} ${y})`);
        } else {
            cutout.setAttribute('cx', x);
            cutout.setAttribute('cy', y);
            cutout.setAttribute('r', radius);
        }
        cutout.setAttribute('fill', 'black');
        this.linkMask.append(cutout);
        this.cutouts.set(research.id, cutout);
    }

    /**
     * Сохраняет выбранный узел, фокус или положение схемы.
     * @param {object} changes Изменения представления.
     * @param {boolean} [redraw] Обновлять ли содержимое схемы.
     * @returns {void}
     */
    changeView(changes, redraw = true) {
        if (Object.entries(changes).every(([key, value]) => this.view[key] === value)) return;
        Object.assign(this.view, changes);
        this.onChange?.({ ...this.view });
        if (redraw && this.state) this.draw();
    }

    /**
     * Выбирает узел для просмотра.
     * @param {string} id Идентификатор исследования.
     * @returns {void}
     */
    select(id) {
        if (this.visibleIds?.has(id)) this.changeView({ selected: id });
    }

    /**
     * Перемещает камеру к выбранной системе в общей схеме.
     * @param {number} id Идентификатор системы.
     * @returns {void}
     */
    visitSystem(id) {
        const local = [...this.nodes.values()].filter(item => this.visibleIds.has(item.id) && getResearchScope(item) === id);
        const first = local.find(item => !this.state.achievements.includes(item.id)
            && (!item.req.research || this.state.achievements.includes(item.req.research))) ?? local[0];
        if (first) this.visitNode(first.id);
    }

    /**
     * Открывает сведения об узле и центрирует на нём карту.
     * @param {string} id Идентификатор исследования.
     * @returns {void}
     */
    visitNode(id) {
        const point = this.positions.get(id);
        if (!this.visibleIds?.has(id)) return;
        this.applyCamera({ ...point, scale: Math.max(.85, this.camera.scale) });
        this.changeView({ selected: id, camera: this.camera });
    }

    /**
     * Предлагает доступную цель без незакрытой зависимости.
     * @param {number} system Система для фокуса.
     * @returns {?string} Идентификатор ближайшей цели, если древо содержит исследования.
     */
    suggestNode(system) {
        const { achievements } = this.state;
        const visible = [...this.nodes.values()].filter(item => this.visibleIds.has(item.id));
        const ready = visible.find(item => isResearchRewardReady(item, this.state));
        if (ready) return ready.id;
        const candidates = visible.filter(item => !achievements.includes(item.id)
            && (!item.req.research || achievements.includes(item.req.research)));
        return candidates.find(item => getResearchScope(item) === system)?.id
            ?? candidates.find(item => getResearchScope(item) === null)?.id
            ?? visible.find(item => getResearchScope(item) === system)?.id
            ?? visible[0]?.id;
    }

    /**
     * Передаёт состояние забега и обновляет видимые счётчики.
     * @param {object} state Игровое состояние.
     * @param {number} duration Длительность нагрева в миллисекундах.
     * @param {boolean} [visible] Видна ли схема.
     * @returns {void}
     */
    update(state, duration, visible = true) {
        this.state = state;
        this.duration = duration;
        this.discovered = getVisibleResearchIds(state);
        if (!this.visibleIds || visible) this.updateDiscoveredNodes(this.discovered, visible);
        this.setVisible(visible);
        if (!visible) return;
        if (!this.visibleIds.has(this.view.selected)) {
            this.view.selected = this.suggestNode(state.currentSystem);
        }
        this.draw();
    }

    /**
     * Раскрывает новые узлы и расширяет их цветовую область на карте.
     * @param {Set<string>} discovered Исследования, известные игроку сейчас.
     * @param {boolean} visible Видна ли карта.
     * @returns {void}
     */
    updateDiscoveredNodes(discovered, visible) {
        const previous = this.visibleIds;
        if (previous && discovered.size === previous.size && [...discovered].every(id => previous.has(id))) return;
        this.visibleIds = discovered;
        const shown = new Set(['origin', ...discovered]);
        for (const zone of this.zones) {
            const active = zone.members.some(id => discovered.has(id));
            this.zoneLabels.get(zone.id).hidden = !active;
            if (active) shown.add(zone.id);
        }
        for (const [id, node] of this.cards) {
            node.hidden = !discovered.has(id);
            this.cutouts.get(id).toggleAttribute('hidden', node.hidden);
            if (node.hidden) node.classList.remove('is-revealing');
            else if (previous && visible && !previous.has(id)) node.classList.add('is-revealing');
        }
        for (const line of this.connections.querySelectorAll('[data-from]')) {
            line.toggleAttribute('hidden', !shown.has(line.dataset.from) || !shown.has(line.dataset.to));
            if (line.hasAttribute('hidden')) line.classList.remove('is-revealing');
            else if (previous && visible && discovered.has(line.dataset.to) && !previous.has(line.dataset.to)) {
                line.classList.add('is-revealing');
            }
        }
        this.visibleBounds = getResearchBounds([...shown].map(id => this.positions.get(id)).filter(Boolean));
        const reveal = previous && visible && [...discovered].some(id => !previous.has(id));
        this.nebula.showDiscoveries(shown, Boolean(reveal));
    }

    /**
     * Восстанавливает позицию в открытом окне.
     * @returns {void}
     */
    restorePosition() {
        this.applyCamera(this.view.camera ?? this.openCamera ?? this.overviewCamera());
        this.openCamera = this.camera;
    }

    /**
     * Приостанавливает движение туманностей, пока карта закрыта.
     * @param {boolean} visible Видна ли карта.
     * @returns {void}
     */
    setVisible(visible) {
        if (!visible && this.nebula.visible) {
            this.chart.querySelectorAll('.is-revealing, .is-claimed')
                .forEach(element => element.classList.remove('is-revealing', 'is-claimed'));
        }
        this.nebula.setVisible(visible);
    }

    /**
     * Возвращает отмеченное исследование и его ближайшее условие.
     * @returns {?object} Информация для индикатора цели.
     */
    getTracked() {
        const research = this.nodes.get(this.view.tracked);
        if (!research || !this.discovered?.has(research.id)) return null;
        const done = this.state.achievements.includes(research.id);
        return {
            ...research,
            done,
            condition: done ? null : getResearchRequirements(research, this.state).find(item => item.value < item.max)
        };
    }

    /**
     * Останавливает наблюдение за размером карты при её удалении.
     * @returns {void}
     */
    destroy() {
        this.resizeObserver.disconnect();
        this.nebula.destroy();
        clearTimeout(this.zoomSave);
    }

    /**
     * Отображает состояния узлов и выбранную цель.
     * @returns {void}
     */
    draw() {
        const { state, view } = this;
        const suggested = this.suggestNode(state.currentSystem);
        const statuses = [...this.nodes.values()].filter(item => this.visibleIds.has(item.id)).map(item => {
            const conditions = getResearchRequirements(item, state);
            const done = state.achievements.includes(item.id);
            const status = done ? 'done' : isResearchRewardReady(item, state, conditions) ? 'ready'
                : conditions.some(condition => condition.prerequisite && condition.value === 0) ? 'blocked' : 'progress';
            return { item, status, conditions };
        });
        const fingerprint = JSON.stringify([view.selected, view.tracked, state.currentSystem, suggested,
            this.duration, statuses.map(({ status, conditions }) => [status, ...conditions.map(item => item.value)])]);
        if (fingerprint === this.fingerprint) return;
        this.fingerprint = fingerprint;
        for (const { item, status } of statuses) {
            const node = this.cards.get(item.id);
            const system = getResearchScope(item);
            const [label, symbol] = researchStatus[status];
            const descriptor = status === 'ready' || status === 'done' ? label : item.id === view.tracked ? 'Цель отмечена'
                : item.id === suggested ? 'Следующая цель' : label;
            const scopeLabel = system === null ? 'Все системы' : CONFIG.systems[system].name;
            const lifetime = item.permanent ? 'Постоянное' : 'На забег';
            node.dataset.status = status;
            if (status !== 'done') node.classList.remove('is-claimed');
            node.setAttribute('aria-pressed', String(item.id === view.selected));
            const action = status === 'ready' && this.onClaim ? ', забрать награду' : '';
            node.setAttribute('aria-label', `${item.name}, ${lifetime}, ${scopeLabel}, ${label}${descriptor === label ? '' : `, ${descriptor}`}${action}`);
            node.querySelector('i').textContent = symbol;
            const edge = this.edges.get(item.id);
            if (edge) edge.classList.toggle('is-open', status !== 'blocked');
        }

        const chosen = statuses.find(({ item }) => item.id === view.selected);
        this.drawDetail(chosen);
    }

    /**
     * Показывает эффект, срок и прогресс выбранного узла.
     * @param {?object} chosen Узел и его состояние, если выбран узел.
     * @returns {void}
     */
    drawDetail(chosen) {
        const detail = this.detail;
        const title = detail.querySelector('h3');
        const label = detail.querySelector('.research-detail-status');
        const tags = detail.querySelector('.research-detail-tags');
        const effect = detail.querySelector('.research-detail-effect');
        const requirements = detail.querySelector('.research-requirements');
        if (!chosen) {
            title.textContent = 'Древо исследований';
            label.textContent = '';
            tags.replaceChildren();
            requirements.replaceChildren();
            effect.textContent = 'Выберите исследование на карте.';
            this.trackButton.hidden = true;
            return;
        }
        const { item, status, conditions } = chosen;
        title.textContent = item.name;
        label.textContent = status === 'ready' && this.onClaim ? 'Награда готова · нажмите на узел' : researchStatus[status][0];
        const system = getResearchScope(item);
        const lifetime = item.permanent ? 'Постоянное' : 'На забег';
        const scope = system === null ? 'Все системы' : CONFIG.systems[system].name;
        tags.innerHTML = `<span>${lifetime}</span><span>${scope}</span>`;
        const cycle = item.id === CONFIG.protoResonance.researchId
            ? ` Текущий нагрев — ${format(this.duration / 1000)} с.` : '';
        effect.textContent = item.reward + cycle;
        requirements.innerHTML = conditions.map(condition => {
            const complete = status === 'done' || condition.value >= condition.max;
            const value = complete ? condition.max : condition.value;
            return `<li><span>${condition.label}</span><strong>${condition.prerequisite ? (complete ? '✓' : '—') : `${format(value)} / ${format(condition.max)}`}</strong></li>`;
        }).join('');
        const tracked = this.view.tracked === item.id;
        this.trackButton.hidden = status === 'done' && !tracked;
        this.trackButton.setAttribute('aria-pressed', String(tracked));
        this.trackButton.textContent = tracked ? 'Снять цель' : 'Отметить цель';
    }

    /**
     * Рассчитывает положение камеры, при котором видна вся схема.
     * @returns {object} Координаты центра и масштаб.
     */
    overviewCamera() {
        const { left, top, width, height } = this.visibleBounds ?? this.bounds;
        const scale = Math.min(.9, this.viewport.clientWidth / width, this.viewport.clientHeight / height);
        return { x: left + width / 2, y: top + height / 2, scale };
    }

    /**
     * Устанавливает видимую область карты.
     * @param {object} target Координаты центра и масштаб.
     * @returns {void}
     */
    applyCamera(target) {
        const { left, top, width, height } = this.bounds;
        const overview = this.overviewCamera();
        const x = Math.max(left, Math.min(left + width, Number(target.x) || 0));
        const y = Math.max(top, Math.min(top + height, Number(target.y) || 0));
        const minimum = Math.max(.05, overview.scale * .65);
        const scale = Math.max(minimum, Math.min(1.85, Number(target.scale) || overview.scale));
        this.camera = { x, y, scale };
        const dx = this.viewport.clientWidth / 2 - x * scale;
        const dy = this.viewport.clientHeight / 2 - y * scale;
        this.chart.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
        this.nebula.setCamera(this.camera);
    }

    /**
     * Масштабирует карту вокруг точки под указателем.
     * @param {WheelEvent} event Событие колеса мыши.
     * @returns {void}
     */
    zoomAt(event) {
        event.preventDefault();
        const { x, y, scale } = this.camera;
        const rect = this.viewport.getBoundingClientRect();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
        const minimum = Math.max(.05, this.overviewCamera().scale * .65);
        const delta = Math.max(-160, Math.min(160, event.deltaY * unit));
        const next = Math.max(minimum, Math.min(1.85, scale * Math.exp(-delta * .0016)));
        const offsetX = event.clientX - rect.left - rect.width / 2;
        const offsetY = event.clientY - rect.top - rect.height / 2;
        this.applyCamera({ x: x + offsetX * (1 / scale - 1 / next), y: y + offsetY * (1 / scale - 1 / next), scale: next });
        clearTimeout(this.zoomSave);
        this.zoomSave = setTimeout(() => this.changeView({ camera: this.camera }, false), 140);
    }

    /**
     * Перемещает карту с клавиатуры и возвращает общий вид по Home.
     * @param {KeyboardEvent} event Событие клавиатуры.
     * @returns {void}
     */
    navigate(event) {
        if (event.target !== this.viewport) return;
        const movement = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -70], ArrowDown: [0, 70] }[event.key];
        if (!movement && event.key !== 'Home') return;
        event.preventDefault();
        const { x, y, scale } = this.camera;
        this.applyCamera(movement ? { x: x + movement[0] / scale, y: y + movement[1] / scale, scale } : this.overviewCamera());
        this.changeView({ camera: this.camera }, false);
    }

    /**
     * Подводит камеру к узлу, который получил фокус вне экрана.
     * @param {HTMLElement} target Элемент с фокусом.
     * @returns {void}
     */
    revealFocused(target) {
        const point = this.positions.get(target.dataset.node);
        if (!point || !this.camera) return;
        const { x, y, scale } = this.camera;
        if (Math.abs(point.x - x) * scale > this.viewport.clientWidth / 2 - 60
            || Math.abs(point.y - y) * scale > this.viewport.clientHeight / 2 - 56) {
            this.applyCamera({ ...point, scale });
        }
    }

    /**
     * Запоминает точку захвата при перетаскивании фона.
     * @param {PointerEvent} event Событие указателя.
     * @returns {void}
     */
    startPan(event) {
        if (event.button !== 0 || event.target.closest('button')) return;
        this.drag = { x: event.clientX, y: event.clientY, camera: this.camera };
        this.viewport.setPointerCapture(event.pointerId);
    }

    /**
     * Сдвигает поле за указателем.
     * @param {PointerEvent} event Событие указателя.
     * @returns {void}
     */
    pan(event) {
        if (!this.drag) return;
        const { x, y, scale } = this.drag.camera;
        this.applyCamera({ x: x + (this.drag.x - event.clientX) / scale, y: y + (this.drag.y - event.clientY) / scale, scale });
    }
}
