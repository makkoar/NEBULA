class OrbitRenderer {
    constructor(container) {
        this.container = container;
    }

    clear() {
        if (this.container) {
            this.container.innerHTML = '';
        }
    }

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
            maxObjects = 8,
            ringClass = 'orbit-ring',
            ringStyle = {},
            createObject
        } = options;

        const ring = document.createElement('div');
        ring.className = ringClass;
        ring.style.width = `${radius * 2}px`;
        ring.style.height = `${radius * 2}px`;
        ring.style.transform = `translate(-50%, -50%) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
        Object.assign(ring.style, ringStyle);

        const satCont = document.createElement('div');
        satCont.className = 'satellite-container';
        satCont.style.animationDuration = `${speed}s`;

        const visualCount = Math.max(1, Math.min(objectCount, maxObjects));

        for (let i = 0; i < visualCount; i++) {
            const satWrapper = document.createElement('div');
            satWrapper.style.position = 'absolute';
            satWrapper.style.top = '0';
            satWrapper.style.left = '0';
            satWrapper.style.width = '100%';
            satWrapper.style.height = '100%';
            satWrapper.style.pointerEvents = 'none';
            satWrapper.style.transformStyle = 'preserve-3d';

            const angle = startAngle + (360 / visualCount) * i;
            satWrapper.style.transform = `rotate(${angle}deg)`;

            const pivot = document.createElement('div');
            pivot.style.position = 'absolute';
            pivot.style.top = '50%';
            pivot.style.left = '100%';
            pivot.style.width = '0';
            pivot.style.height = '0';
            pivot.style.transformStyle = 'preserve-3d';

            const needsTiltCompensation = shape === 'square' || shape === 'cube' || shape === 'pyramid';
            let pivotTransform = `translate(-50%, -50%) rotateZ(-${angle}deg)`;
            if (needsTiltCompensation) {
                if (tiltY) pivotTransform += ` rotateY(${-tiltY}deg)`;
                pivotTransform += ` rotateX(${-tiltX}deg)`;
            }
            pivot.style.transform = pivotTransform;

            const node = createObject
                ? createObject({ size: objectSize, color, speed, tiltX, tiltY })
                : this.createDefaultObject({ size: objectSize, color, speed, tiltX, tiltY, shape });

            if (node) pivot.appendChild(node);

            satWrapper.appendChild(pivot);
            satCont.appendChild(satWrapper);
        }

        ring.appendChild(satCont);
        this.container.appendChild(ring);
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
