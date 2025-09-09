/**
 * Simple ParticleSystem for CraftBrowser 2D
 * - lightweight, dependency-free
 * - supports emit, update, render
 */

class ParticleSystem {
    /**
     * @param {number} max maximum simultaneous particles (default 500)
     */
    constructor(max = 500) {
        // Pool of particle objects (fixed size) to avoid per-frame allocations
        this.max = max;
        this.pool = new Array(this.max); // holds particle objects
        this.active = 0; // number of active particles in pool[0..active-1]
    // Offscreen canvas for batched particle rendering. Created lazily.
    this.offscreen = null;
    this.offCtx = null;
    }

    /**
     * Emit generic particles at world coordinates (pixels)
     * options: {count, color, speed, size, gravity, life}
     */
    emit(x, y, options = {}) {
        const opts = Object.assign({
            count: 10,
            color: '#cccccc',
            speed: 1.8,
            size: 3,
            gravity: 0.14,
            life: 500
        }, options);
        for (let i = 0; i < opts.count; i++) {
            if (this.active >= this.max) break;

            const angle = (Math.random() * Math.PI * 2);
            // Speed variation per particle
            const speed = opts.speed * (0.6 + Math.random() * 1.0);
            const vx = Math.cos(angle) * speed;
            const vy = Math.sin(angle) * speed * 0.5 - (Math.random() * 1.2);

            // Slight color jitter helper
            const color = this._jitterColor(opts.color, 0.08);

            const p = this._allocParticle();
            if (!p) break;

            // initialize particle in-place (reuse object)
            p.x = x + (Math.random() - 0.5) * 10;
            p.y = y + (Math.random() - 0.5) * 10;
            p.vx = vx;
            p.vy = vy;
            p.size = Math.max(1, opts.size * (0.7 + Math.random() * 0.8));
            p.gravity = opts.gravity * (0.8 + Math.random() * 0.6);
            p.life = Math.floor(opts.life * (0.7 + Math.random() * 0.6));
            p.maxLife = opts.life;
            p.color = color;
            p.damping = 0.985 + Math.random() * 0.01;
        }
    }

    /**
     * Convenience for block break: takes block coords (integers) and blockType
     */
    emitBlockBreak(blockX, blockY, blockType, options = {}) {
        // Map block types to colors
        const colorMap = {
            stone: '#9e9e9e',
            dirt: '#8B5A2B',
            grass: '#3aa035',
            wood: '#8B4513',
            sand: '#f0d58c',
            water: '#4ea3ff',
            leaves: '#2fa44f',
            mud: '#6b4f2d',
            snow: '#ffffff',
            default: '#cccccc'
        };

        const color = colorMap[blockType] || colorMap.default;

        // Convert block coords to center pixel position
        const px = blockX * 32 + 16;
        const py = blockY * 32 + 16;

    this.emit(px, py, Object.assign({ color: color, count: 12, size: 3.5, gravity: 0.18, life: 600 }, options));
    }

    update() {
        // Basic per-frame update; assumes ~60fps
        // Iterate backwards and swap-pop dead particles to avoid splice allocations
        for (let i = this.active - 1; i >= 0; i--) {
            const p = this.pool[i];

            // Apply gravity and damping for more natural motion
            p.vy += p.gravity;
            p.vx *= p.damping;
            p.vy *= (p.damping * 0.999);

            p.x += p.vx;
            p.y += p.vy;

            // Decrement life based on delta approximation
            p.life -= 16 + Math.floor(Math.random() * 8);

            if (p.life <= 0) {
                // Swap with last active and reduce active count
                const last = this.active - 1;
                if (i !== last) {
                    const tmp = this.pool[last];
                    this.pool[last] = this.pool[i];
                    this.pool[i] = tmp;
                }
                this.active--;
            }
        }
    }

    render(ctx) {
        if (this.active === 0) return;

        // Ensure offscreen canvas exists and matches main canvas size
        try {
            const mainCanvas = ctx && ctx.canvas;
            if (!mainCanvas) return;

            if (!this.offscreen) {
                this.offscreen = document.createElement('canvas');
                this.offCtx = this.offscreen.getContext('2d');
            }

            const w = mainCanvas.width;
            const h = mainCanvas.height;
            if (this.offscreen.width !== w || this.offscreen.height !== h) {
                this.offscreen.width = w;
                this.offscreen.height = h;
            }

            // Clear offscreen canvas
            this.offCtx.clearRect(0, 0, this.offscreen.width, this.offscreen.height);

            // Render particles onto offscreen canvas. Map world coordinates into view-space
            // using the full transform matrix so scaling/rotation are handled correctly.
            let m = null;
            try {
                m = ctx.getTransform();
            } catch (e) {
                m = null;
            }

            // Precompute scale factors for particle sizing (use vector length of basis)
            let scaleX = 1, scaleY = 1;
            if (m) {
                // m = DOMMatrix with fields: a, b, c, d, e, f
                scaleX = Math.hypot(m.a, m.b) || 1;
                scaleY = Math.hypot(m.c, m.d) || 1;
            }

            for (let i = 0; i < this.active; i++) {
                const p = this.pool[i];
                const t = Math.max(0, p.life / p.maxLife);
                const alpha = Math.pow(t, 0.9);
                this.offCtx.globalAlpha = alpha;
                this.offCtx.fillStyle = p.color;

                let vx, vy, w, h;
                if (m) {
                    // Transform world (p.x,p.y) by matrix: [a c e; b d f; 0 0 1]
                    vx = Math.floor(p.x * m.a + p.y * m.c + m.e - (p.size * scaleX) / 2);
                    vy = Math.floor(p.x * m.b + p.y * m.d + m.f - (p.size * scaleY) / 2);
                    w = Math.max(1, Math.ceil(p.size * scaleX));
                    h = Math.max(1, Math.ceil(p.size * scaleY));
                } else {
                    // Fallback: translation-only mapping
                    vx = Math.floor(p.x - p.size / 2);
                    vy = Math.floor(p.y - p.size / 2);
                    w = Math.max(1, Math.ceil(p.size));
                    h = Math.max(1, Math.ceil(p.size));
                }

                this.offCtx.fillRect(vx, vy, w, h);
            }
            this.offCtx.globalAlpha = 1;

            // Composite offscreen into main ctx using identity transform so the offscreen's
            // view-space pixels align directly with the canvas.
            ctx.save();
            try {
                ctx.setTransform(1, 0, 0, 1, 0, 0);
            } catch (e) {
                // setTransform may not accept DOMMatrix in some contexts; ignore if unavailable
            }
            ctx.drawImage(this.offscreen, 0, 0);
            ctx.restore();
        } catch (e) {
            // Fallback: if offscreen fails for any reason, render directly to provided context
            for (let i = 0; i < this.active; i++) {
                const p = this.pool[i];
                const t = Math.max(0, p.life / p.maxLife);
                const alpha = Math.pow(t, 0.9);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;
                ctx.fillRect(Math.floor(p.x - p.size / 2), Math.floor(p.y - p.size / 2), Math.ceil(p.size), Math.ceil(p.size));
            }
            ctx.globalAlpha = 1;
        }
    }

    /**
     * Slightly randomize a hex color by variance (0..1)
     */
    _jitterColor(hex, variance = 0.08) {
        // Expect #rrggbb
        try {
            const h = hex.replace('#', '');
            const r = parseInt(h.substring(0, 2), 16);
            const g = parseInt(h.substring(2, 4), 16);
            const b = parseInt(h.substring(4, 6), 16);

            const jitter = (v) => {
                const change = Math.floor((Math.random() * 2 - 1) * 255 * variance);
                const nv = Math.max(0, Math.min(255, v + change));
                return nv;
            };

            const nr = jitter(r);
            const ng = jitter(g);
            const nb = jitter(b);

            const toHex = (v) => v.toString(16).padStart(2, '0');
            return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
        } catch (e) {
            return hex;
        }
    }

    /**
     * Allocate next particle object from the pool (returns reference or null when full)
     */
    _allocParticle() {
        if (this.active >= this.max) return null;
        if (!this.pool[this.active]) {
            this.pool[this.active] = {};
        }
        const p = this.pool[this.active];
        // zero/initialize fields to avoid stale values
        p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.size = 1; p.gravity = 0; p.life = 0; p.maxLife = 1; p.color = '#ffffff'; p.damping = 1;
        this.active++;
        return p;
    }
}

// Export globally
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ParticleSystem;
} else {
    window.ParticleSystem = ParticleSystem;
}
