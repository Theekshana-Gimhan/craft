// Utility: shade a hex color by percent (-100..100)
function shadeColor(hex, percent) {
    const h = hex.replace('#','');
    const num = parseInt(h,16);
    let r = (num >> 16) + Math.round(2.55 * percent);
    let g = ((num >> 8) & 0x00FF) + Math.round(2.55 * percent);
    let b = (num & 0x0000FF) + Math.round(2.55 * percent);
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    return '#' + ( (1 << 24) + (r << 16) + (g << 8) + b ).toString(16).slice(1);
}

// Integer hash -> [0,1) float for deterministic noise (SplitMix32-inspired)
function hash32(x) {
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    x = (x ^ (x >>> 16)) >>> 0;
    return x;
}
function randFloatFromInt(x) {
    return hash32(x) / 0x100000000; // 0..1
}

// Value-noise 1D using seeded random per integer lattice point
function valueNoise1D(x, seed = 1337) {
    const x0 = Math.floor(x);
    const t = x - x0;
    const rand0 = randFloatFromInt(x0 + seed);
    const rand1 = randFloatFromInt(x0 + 1 + seed);
    // smoothstep interpolation
    const ft = t * t * (3 - 2 * t);
    return rand0 * (1 - ft) + rand1 * ft;
}

function fractalNoise1D(x, octaves = 4, lacunarity = 2.0, gain = 0.5, seed = 1337) {
    let freq = 1;
    let amp = 1;
    let sum = 0;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
        sum += valueNoise1D(x * freq, seed + i * 1000) * amp;
        max += amp;
        freq *= lacunarity;
        amp *= gain;
    }
    return sum / max; // roughly 0..1
}

class World {
    constructor() {
        this.terrain = [];
        this.blocks = [];
        this.width = 100;
        this.height = 50;
        
        // Audio system references
        this.audioManager = null;
        this.soundLibrary = null;
        
        // Current biome for ambient sound
        this.currentBiome = 'forest';
        this.lastBiomeCheck = 0;
        
        this.generateTerrain();
        this.initializeBiomeAudio();
    }

    /**
     * Set audio system references
     */
    setAudioSystem(audioManager, soundLibrary) {
        this.audioManager = audioManager;
        this.soundLibrary = soundLibrary;
        console.log('World: Audio system connected');
        
        // Start ambient sounds
        this.updateBiomeAudio();
    }

    /**
     * Initialize biome audio system
     */
    initializeBiomeAudio() {
        // Set up biome check interval
        setInterval(() => {
            if (this.soundLibrary && window.player) {
                this.updateBiomeAudio();
            }
        }, 5000); // Check every 5 seconds
    }

    /**
     * Update biome ambient audio based on player position
     */
    updateBiomeAudio() {
        if (!this.soundLibrary || !window.player) return;
        
        const playerPos = window.player.position;
        const newBiome = this.getBiomeAt(playerPos.x, playerPos.y);
        
        if (newBiome !== this.currentBiome) {
            console.log(`World: Changing biome from ${this.currentBiome} to ${newBiome}`);
            this.currentBiome = newBiome;
            this.soundLibrary.playBiomeAmbient(newBiome);
        }
    }

    /**
     * Get biome type at specific coordinates
     */
    getBiomeAt(x, y) {
        // Simple biome determination based on position
        // This could be enhanced with noise-based biome generation
        
        if (y < 10) return 'mountains';      // High areas are mountains
        if (y > 40) return 'ocean';          // Low areas are ocean
        
        const biomeNoise = Math.sin(x * 0.1) + Math.cos(y * 0.15);
        
        if (biomeNoise > 0.5) return 'forest';
        if (biomeNoise > 0) return 'plains';
        if (biomeNoise > -0.5) return 'desert';
        return 'swamp';
    }

    generateTerrain() {
        // 2D DEM-based terrain with full flow accumulation
        console.log('Generating terrain (2D flow accumulation)...');

        // Noise / fractal parameters
        const baseHeight = Math.floor(this.height * 0.6); // baseline ground level
        const amplitude = Math.floor(this.height * 0.3); // increased amplitude for more variation
    const scale = 0.08; // more variation across 100 columns
        const octaves = 6;
        const lacunarity = 2.0;
        const gain = 0.5;

        // Create 2D Digital Elevation Model (DEM)
        const demWidth = this.width;
        const demHeight = 50; // depth for flow calculation
        const dem = new Array(demWidth);
        for (let x = 0; x < demWidth; x++) {
            dem[x] = new Array(demHeight);
            for (let z = 0; z < demHeight; z++) {
                // Generate 2D fractal noise - use different seeds for X and Z
                const nx = fractalNoise1D(x * scale, octaves, lacunarity, gain, 1337);
                const nz = fractalNoise1D(z * scale, octaves, lacunarity, gain, 7331);
                // Instead of averaging, use a more varied combination
                const combined = nx * 0.7 + nz * 0.3; // Weight X direction more for side-scrolling
                dem[x][z] = Math.floor(baseHeight + (combined - 0.5) * amplitude * 2);
            }
        }

        // Debug: Check if noise is working
        console.log('Sample noise values:', 
            fractalNoise1D(0, octaves, lacunarity, gain, 1337),
            fractalNoise1D(1, octaves, lacunarity, gain, 1337),
            fractalNoise1D(2, octaves, lacunarity, gain, 1337)
        );
        console.log('Sample DEM values for first column:', dem[0].slice(0, 5));

        // Extract 1D heightmap from DEM center line for terrain generation
        const heightmap = new Array(this.width);
        const centerZ = Math.floor(demHeight / 2);
        
        // Alternative: Use direct 1D noise for more variation in side-scrolling
        for (let x = 0; x < this.width; x++) {
            // Use 1D noise directly for better variation
            const n = fractalNoise1D(x * scale, octaves, lacunarity, gain, 1337);
            heightmap[x] = Math.floor(baseHeight + (n - 0.5) * amplitude * 2);
        }

        // Debug: Log some heightmap values
        console.log('Sample heightmap values:', heightmap.slice(0, 10));
        console.log('Height range:', Math.min(...heightmap), 'to', Math.max(...heightmap));
        console.log('Base height:', baseHeight, 'Amplitude:', amplitude);

        // Smooth DEM to remove noise artifacts
        for (let x = 1; x < demWidth - 1; x++) {
            for (let z = 1; z < demHeight - 1; z++) {
                const neighbors = [
                    dem[x-1][z-1], dem[x][z-1], dem[x+1][z-1],
                    dem[x-1][z], dem[x][z], dem[x+1][z],
                    dem[x-1][z+1], dem[x][z+1], dem[x+1][z+1]
                ];
                dem[x][z] = Math.round(neighbors.reduce((a,b) => a+b) / neighbors.length);
            }
        }

        // D8 flow direction calculation
        const flowDir = new Array(demWidth);
        const flowAcc = new Array(demWidth);
        
        // D8 direction vectors: [dx, dz] for 8 neighbors
        const d8Dirs = [
            [-1, -1], [0, -1], [1, -1],
            [-1,  0],          [1,  0],
            [-1,  1], [0,  1], [1,  1]
        ];

        for (let x = 0; x < demWidth; x++) {
            flowDir[x] = new Array(demHeight);
            flowAcc[x] = new Array(demHeight).fill(1); // start with unit rainfall
            
            for (let z = 0; z < demHeight; z++) {
                let steepestDir = -1;
                let steepestSlope = 0;
                
                // Find steepest downhill neighbor
                for (let i = 0; i < d8Dirs.length; i++) {
                    const nx = x + d8Dirs[i][0];
                    const nz = z + d8Dirs[i][1];
                    
                    if (nx >= 0 && nx < demWidth && nz >= 0 && nz < demHeight) {
                        const slope = dem[x][z] - dem[nx][nz];
                        if (slope > steepestSlope) {
                            steepestSlope = slope;
                            steepestDir = i;
                        }
                    }
                }
                
                flowDir[x][z] = steepestDir; // -1 if sink
            }
        }

        // Calculate flow accumulation using iterative approach
        let changed = true;
        let iterations = 0;
        const maxIterations = demWidth * demHeight; // prevent infinite loops
        
        while (changed && iterations < maxIterations) {
            changed = false;
            iterations++;
            
            for (let x = 0; x < demWidth; x++) {
                for (let z = 0; z < demHeight; z++) {
                    const dir = flowDir[x][z];
                    if (dir === -1) continue; // sink
                    
                    const dx = d8Dirs[dir][0];
                    const dz = d8Dirs[dir][1];
                    const nx = x + dx;
                    const nz = z + dz;
                    
                    if (nx >= 0 && nx < demWidth && nz >= 0 && nz < demHeight) {
                        const oldAcc = flowAcc[nx][nz];
                        flowAcc[nx][nz] += flowAcc[x][z];
                        if (flowAcc[nx][nz] !== oldAcc) changed = true;
                    }
                }
            }
        }

        // Project 2D river network back to 1D heightmap
        const waterLevel = Math.floor(this.height * 0.75);
        
        // Find high accumulation areas in 2D and mark corresponding X positions as rivers
        const riverMask1D = new Array(this.width).fill(false);
        const riverStrength = new Array(this.width).fill(0);
        
        // Calculate accumulation threshold from 2D data
        const allAccValues = [];
        for (let x = 0; x < demWidth; x++) {
            for (let z = 0; z < demHeight; z++) {
                allAccValues.push(flowAcc[x][z]);
            }
        }
        allAccValues.sort((a, b) => b - a);
        const riverThreshold = allAccValues[Math.floor(allAccValues.length * 0.01)] || 20; // top 1%
        
        // Project 2D rivers to 1D
        for (let x = 0; x < demWidth; x++) {
            let maxAccForX = 0;
            let hasRiver = false;
            
            for (let z = 0; z < demHeight; z++) {
                if (flowAcc[x][z] > riverThreshold) {
                    hasRiver = true;
                    maxAccForX = Math.max(maxAccForX, flowAcc[x][z]);
                }
            }
            
            if (hasRiver) {
                riverMask1D[x] = true;
                riverStrength[x] = maxAccForX;
            }
        }

        // Carve rivers into 1D heightmap based on 2D accumulation
        for (let x = 0; x < this.width; x++) {
            if (!riverMask1D[x]) continue;
            
            const strength = riverStrength[x];
            const depth = Math.min(8, Math.max(2, Math.floor(Math.log2(strength / 10))));
            const radius = Math.min(4, depth);
            
            // Carve valley
            for (let dx = -radius; dx <= radius; dx++) {
                const xi = x + dx;
                if (xi < 0 || xi >= this.width) continue;
                
                const falloff = 1 - Math.abs(dx) / (radius + 1);
                const carve = Math.round(depth * falloff);
                heightmap[xi] = Math.min(heightmap[xi], waterLevel - carve);
            }
        }

        // Basin detection using 2D DEM
        const basinMask = new Array(demWidth);
        const spillLevels = new Array(demWidth);
        
        for (let x = 0; x < demWidth; x++) {
            basinMask[x] = new Array(demHeight).fill(false);
            spillLevels[x] = new Array(demHeight).fill(0);
        }

        // Find closed basins (sinks with no outflow)
        for (let x = 1; x < demWidth - 1; x++) {
            for (let z = 1; z < demHeight - 1; z++) {
                if (flowDir[x][z] === -1) { // sink
                    // Find spill level by checking all neighbors
                    let spillLevel = dem[x][z];
                    for (let i = 0; i < d8Dirs.length; i++) {
                        const nx = x + d8Dirs[i][0];
                        const nz = z + d8Dirs[i][1];
                        if (nx >= 0 && nx < demWidth && nz >= 0 && nz < demHeight) {
                            spillLevel = Math.max(spillLevel, dem[nx][nz]);
                        }
                    }
                    
                    // Mark basin cells that would be flooded
                    if (spillLevel > dem[x][z]) {
                        basinMask[x][z] = true;
                        spillLevels[x][z] = spillLevel;
                    }
                }
            }
        }

        // Project 2D basin data to 1D lakes
        const lakeMask = new Array(this.width).fill(false);
        const lakeLevel = new Array(this.width).fill(0);
        
        for (let x = 0; x < this.width; x++) {
            let maxSpillForX = heightmap[x];
            let hasBasin = false;
            
            for (let z = 0; z < demHeight; z++) {
                if (basinMask[x][z] && spillLevels[x][z] <= waterLevel) {
                    hasBasin = true;
                    maxSpillForX = Math.max(maxSpillForX, spillLevels[x][z]);
                }
            }
            
            if (hasBasin && maxSpillForX > heightmap[x]) {
                lakeMask[x] = true;
                lakeLevel[x] = maxSpillForX;
            }
        }

        // Clamp heights to valid ranges
        for (let x = 0; x < this.width; x++) {
            heightmap[x] = Math.max(1, Math.min(this.height - 2, Math.round(heightmap[x])));
        }

        // Fill terrain columns from top to bottom using the heightmap
        for (let x = 0; x < this.width; x++) {
            const colH = Math.floor(heightmap[x]);
            this.terrain[x] = [];
            
            // Debug: Log some terrain generation info
            if (x < 5) {
                console.log(`Column ${x}: height=${colH}, waterLevel=${waterLevel}`);
            }
            
            for (let y = 0; y < this.height; y++) {
                // Note: In our coordinate system, y=0 is TOP, higher y is LOWER
                // So colH should be where terrain STARTS from the top
                if (y < colH) {
                    this.terrain[x][y] = 'air';
                } else if (y === colH) {
                    // surface block (biome selection)
                    const biome = this.getBiomeAt(x, y);
                    if (biome === 'ocean' || colH <= waterLevel) this.terrain[x][y] = 'water';
                    else if (biome === 'desert') this.terrain[x][y] = 'sand';
                    else if (biome === 'mountains') this.terrain[x][y] = 'stone';
                    else if (biome === 'swamp') this.terrain[x][y] = 'mud';
                    else this.terrain[x][y] = 'grass';
                } else if (y < colH + 4) {
                    this.terrain[x][y] = 'dirt';
                } else {
                    this.terrain[x][y] = 'stone';
                }
            }
        }

        // Create blocks from heightmap, respecting lakes and softer shorelines
        this.blocks = [];
        for (let x = 0; x < this.width; x++) {
            this.blocks[x] = [];
            const h = Math.floor(heightmap[x]);
            // if cell is marked as lake, fill up to lakeLevel
            const isLake = lakeMask[x];
            const fillTo = isLake ? Math.floor(lakeLevel[x]) : h;
            for (let y = 0; y < this.height; y++) {
                if (y < h) {
                    this.blocks[x][y] = { id: 'dirt' };
                } else if (y === h) {
                    // shoreline: if lake nearby, use sand transition more often
                    const leftLake = x > 0 && lakeMask[x-1];
                    const rightLake = x < this.width-1 && lakeMask[x+1];
                    if (leftLake || rightLake) this.blocks[x][y] = { id: 'sand' };
                    else this.blocks[x][y] = { id: 'grass' };
                } else if (y <= waterLevel || (isLake && y <= fillTo)) {
                    this.blocks[x][y] = { id: 'water' };
                } else {
                    this.blocks[x][y] = null;
                }
            }
        }

        console.log('Terrain generated with heightmap:', this.width, 'columns');
    }

    getBlockType(x, y) {
        // Enhanced block type determination with noise
        // Make terrain height around 35-40 so it's visible with player starting at 25
        const baseHeight = 35;
        const height = Math.floor(baseHeight + Math.sin(x * 0.1) * 5);
        const biome = this.getBiomeAt(x, y);
        
        if (y > height) {
            return 'air';
        } else if (y > height - 3) {
            // Surface blocks vary by biome
            switch (biome) {
                case 'desert': return 'sand';
                case 'ocean': return 'water';
                case 'mountains': return 'stone';
                case 'swamp': return 'mud';
                default: return 'grass';
            }
        } else if (y > height - 8) {
            return 'dirt';
        } else {
            return 'stone';
        }
    }

    /**
     * Get block at specific coordinates
     */
    getBlockAt(x, y) {
        if (!this.isInBounds(x, y)) return null;
        return this.terrain[x][y];
    }

    /**
     * Remove block at coordinates
     */
    removeBlock(x, y) {
        if (!this.isInBounds(x, y)) return false;
        
        const blockType = this.terrain[x][y];
        if (blockType === 'air') return false;
        
        this.terrain[x][y] = 'air';
        return true;
    }

    placeBlock(x, y, blockType) {
        if (!this.isInBounds(x, y)) return false;
        
        // Can only place blocks in air spaces
        if (this.terrain[x][y] !== 'air') return false;
        
        this.terrain[x][y] = blockType;
        
        // Update blocks array for compatibility
        this.blocks.push({ x, y, type: blockType });
        
        return true;
    }

    /**
     * Update world state
     */
    update() {
        // Update world systems
        this.updatePhysics();
        this.updateEnvironment();
    }

    /**
     * Update basic physics (future expansion)
     */
    updatePhysics() {
        // Placeholder for physics updates
        // Could include falling blocks, water flow, etc.
    }

    /**
     * Update environmental systems
     */
    updateEnvironment() {
        // Update environmental effects
        // Could include weather, day/night cycle, etc.
    }

    /**
     * Render the world
     */
    render(ctx) {
        const blockSize = 32;
        
        // Simple rendering - render all blocks for debugging
        // Render terrain
        for (let x = 0; x < this.width; x++) {
            for (let y = 0; y < this.height; y++) {
                if (this.terrain[x] && this.terrain[x][y] && this.terrain[x][y] !== 'air') {
                    this.renderBlock(ctx, x, y, this.terrain[x][y]);
                }
            }
        }
    }

    /**
     * Render a single block
     */
    renderBlock(ctx, x, y, blockType) {
        const screenX = x * 32;
        const screenY = y * 32;
        
        // Set color based on block type
        const blockColors = {
            'stone': '#888888',
            'dirt': '#8B4513',
            'grass': '#228B22',
            'sand': '#F4A460',
            'water': '#4169E1',
            'wood': '#8B4513',
            'leaves': '#32CD32',
            'mud': '#654321',
            'air': 'transparent'
        };
        
        const color = blockColors[blockType] || '#CCCCCC';
        
        if (color !== 'transparent') {
            // Water stays flat for now
            if (blockType === 'water') {
                ctx.fillStyle = color;
                ctx.fillRect(screenX, screenY, 32, 32);
                ctx.strokeStyle = '#000000';
                ctx.lineWidth = 1;
                ctx.strokeRect(screenX, screenY, 32, 32);
            } else {
                // Draw a simple cuboid block to give a 3D impression
                this.drawBlockCuboid(ctx, screenX, screenY, 32, 6, color);
            }
        }
    }

    // Draw a pseudo-3D cuboid for a block at screen coords
    drawBlockCuboid(ctx, x, y, size, depth, color) {
        // top face (slanted up-left)
        const topColor = shadeColor(color, 14);
        const sideColor = shadeColor(color, -18);

        // Top polygon
        ctx.fillStyle = topColor;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + depth, y - depth);
        ctx.lineTo(x + depth + size, y - depth);
        ctx.lineTo(x + size, y);
        ctx.closePath();
        ctx.fill();

        // Side polygon (right)
        ctx.fillStyle = sideColor;
        ctx.beginPath();
        ctx.moveTo(x + size, y);
        ctx.lineTo(x + depth + size, y - depth);
        ctx.lineTo(x + depth + size, y - depth + size);
        ctx.lineTo(x + size, y + size);
        ctx.closePath();
        ctx.fill();

        // Front face
        ctx.fillStyle = color;
        ctx.fillRect(x, y, size, size);

        // Outline
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, size, size);
    }

    isInBounds(x, y) {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    getTerrain() {
        return this.terrain;
    }

    getBlocks() {
        return this.blocks;
    }
}

// Make World available globally
window.World = World;