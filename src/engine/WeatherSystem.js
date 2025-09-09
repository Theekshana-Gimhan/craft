// Simple WeatherSystem: emits rain particles using the shared ParticleSystem
// - Spawns raindrops across the visible camera area (based on player + canvas)
// - Maps biome to precipitation intensity
// - Lightweight; relies on ParticleSystem.emit for pooling

class WeatherSystem {
    constructor(particleSystem, canvas, player) {
        this.particleSystem = particleSystem;
        this.canvas = canvas;
        this.player = player;
        this.enabled = true;
        this.precipType = 'rain';
        this.intensity = 0.0; // 0..1

        // Simple biome -> intensity mapping
        this.biomeMap = {
            ocean: 0.9,
            swamp: 0.8,
            forest: 0.5,
            plains: 0.4,
            mountains: 0.3,
            desert: 0.05,
            default: 0.2
        };

        // Tuning: how many raindrops per 100 pixels width per update at intensity=1
        this.baseDensity = 0.12; // per px
    }

    setEnabled(v) {
        this.enabled = !!v;
    }

    setBiome(biome) {
        this.intensity = this.biomeMap[biome] !== undefined ? this.biomeMap[biome] : this.biomeMap.default;
    }

    update() {
        if (!this.enabled || !this.particleSystem || !this.player || !this.canvas) return;

        // Compute world-space viewport rectangle (pixels)
        const canvasW = this.canvas.width;
        const canvasH = this.canvas.height;

        const playerPxX = this.player.position.x * 32;
        const playerPxY = this.player.position.y * 32;

        const viewLeft = playerPxX - canvasW / 2;
        const viewTop = playerPxY - canvasH / 2;

        // Number of raindrops to spawn this update (scaled by intensity and width)
        const approxDrops = Math.max(0, Math.floor(this.intensity * this.baseDensity * canvasW));

        for (let i = 0; i < approxDrops; i++) {
            // spawn at random x across the viewport
            const wx = viewLeft + Math.random() * canvasW;
            // spawn slightly above the top of the view to allow falling into view
            const wy = viewTop - Math.random() * 40 - 10;

            // raindrop visual tuning
            const opts = {
                count: 1,
                color: '#8fbced',
                speed: 6 + Math.random() * 2,
                size: 1 + Math.random() * 1,
                gravity: 0.18 + Math.random() * 0.06,
                life: 1400 + Math.floor(Math.random() * 800)
            };

            this.particleSystem.emit(wx, wy, opts);
        }
    }
}

// Export globally
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WeatherSystem;
} else {
    window.WeatherSystem = WeatherSystem;
}
