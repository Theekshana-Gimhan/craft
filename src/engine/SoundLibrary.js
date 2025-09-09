/**
 * SoundLibrary - Manages loading and organization of all game sounds
 * Works with AudioManager to provide easy access to game audio
 */

class SoundLibrary {
    constructor(audioManager) {
        this.audioManager = audioManager;
        this.loadingPromises = new Map();
        this.isLoaded = false;
        
        // Define all game sounds
        this.soundDefinitions = {
            // Block breaking sounds
            blocks: {
                'break_stone': { url: 'assets/sounds/blocks/break_stone.ogg', type: 'sfx' },
                'break_wood': { url: 'assets/sounds/blocks/break_wood.ogg', type: 'sfx' },
                'break_dirt': { url: 'assets/sounds/blocks/break_dirt.ogg', type: 'sfx' },
                'break_grass': { url: 'assets/sounds/blocks/break_grass.ogg', type: 'sfx' },
                'break_sand': { url: 'assets/sounds/blocks/break_sand.ogg', type: 'sfx' },
                'break_snow': { url: 'assets/sounds/blocks/break_snow.ogg', type: 'sfx' },
                'break_leaves': { url: 'assets/sounds/blocks/break_leaves.ogg', type: 'sfx' },
                'break_ore': { url: 'assets/sounds/blocks/break_ore.ogg', type: 'sfx' },
                'place_block': { url: 'assets/sounds/blocks/place_block.ogg', type: 'sfx' },
                'splash_water': { url: 'assets/sounds/blocks/splash_water.ogg', type: 'sfx' }
            },
            
            // Tool usage sounds
            tools: {
                'pickaxe_hit': { url: 'assets/sounds/tools/pickaxe_hit.ogg', type: 'sfx' },
                'axe_chop': { url: 'assets/sounds/tools/axe_chop.ogg', type: 'sfx' },
                'shovel_dig': { url: 'assets/sounds/tools/shovel_dig.ogg', type: 'sfx' },
                'sword_swing': { url: 'assets/sounds/tools/sword_swing.ogg', type: 'sfx' },
                'hoe_till': { url: 'assets/sounds/tools/hoe_till.ogg', type: 'sfx' },
                'tool_break': { url: 'assets/sounds/tools/tool_break.ogg', type: 'sfx' }
            },
            
            // Interface sounds
            interface: {
                'inventory_open': { url: 'assets/sounds/interface/inventory_open.ogg', type: 'sfx' },
                'inventory_close': { url: 'assets/sounds/interface/inventory_close.ogg', type: 'sfx' },
                'item_select': { url: 'assets/sounds/interface/item_select.ogg', type: 'sfx' },
                'item_pickup': { url: 'assets/sounds/interface/item_pickup.ogg', type: 'sfx' },
                'craft_success': { url: 'assets/sounds/interface/craft_success.ogg', type: 'sfx' },
                'craft_fail': { url: 'assets/sounds/interface/craft_fail.ogg', type: 'sfx' },
                'button_click': { url: 'assets/sounds/interface/button_click.ogg', type: 'sfx' },
                'notification': { url: 'assets/sounds/interface/notification.ogg', type: 'sfx' }
            },
            
            // Ambient sounds for biomes
            ambient: {
                'ocean_waves': { url: 'assets/sounds/ambient/ocean_waves.ogg', type: 'ambient' },
                'forest_birds': { url: 'assets/sounds/ambient/forest_birds.ogg', type: 'ambient' },
                'desert_wind': { url: 'assets/sounds/ambient/desert_wind.ogg', type: 'ambient' },
                'mountain_wind': { url: 'assets/sounds/ambient/mountain_wind.ogg', type: 'ambient' },
                'jungle_ambience': { url: 'assets/sounds/ambient/jungle_ambience.ogg', type: 'ambient' },
                'swamp_ambience': { url: 'assets/sounds/ambient/swamp_ambience.ogg', type: 'ambient' },
                'tundra_wind': { url: 'assets/sounds/ambient/tundra_wind.ogg', type: 'ambient' },
                'cave_drips': { url: 'assets/sounds/ambient/cave_drips.ogg', type: 'ambient' }
            },
            
            // Background music (future expansion)
            music: {
                'main_theme': { url: 'assets/sounds/music/main_theme.ogg', type: 'music' },
                'mining_music': { url: 'assets/sounds/music/mining_music.ogg', type: 'music' },
                'peaceful_day': { url: 'assets/sounds/music/peaceful_day.ogg', type: 'music' }
            }
        };
    }

    /**
     * Load all game sounds
     */
    async loadAllSounds() {
        if (this.isLoaded) {
            return true;
        }

        console.log('SoundLibrary: Loading all game sounds...');
        const loadPromises = [];

        // Load all sound categories
        for (const [category, sounds] of Object.entries(this.soundDefinitions)) {
            for (const [soundName, soundConfig] of Object.entries(sounds)) {
                const fullName = `${category}_${soundName}`;
                const promise = this.loadSoundWithFallback(fullName, soundConfig);
                loadPromises.push(promise);
            }
        }

        try {
            await Promise.allSettled(loadPromises);
            this.isLoaded = true;
            console.log('SoundLibrary: All sounds loaded successfully');
            return true;
        } catch (error) {
            console.error('SoundLibrary: Error loading sounds:', error);
            return false;
        }
    }

    /**
     * Load a single sound with fallback to generated audio
     */
    async loadSoundWithFallback(name, config) {
        try {
            // Try to load the actual audio file
            const success = await this.audioManager.loadSound(name, config.url, config.type);
            if (success) {
                return true;
            }
        } catch (error) {
            console.warn(`SoundLibrary: Could not load ${name}, generating fallback sound`);
        }

        // Generate fallback audio if file doesn't exist
        return this.generateFallbackSound(name, config.type);
    }

    /**
     * Generate procedural fallback sounds for development
     */
    generateFallbackSound(name, type) {
        if (!this.audioManager.isReady()) {
            return false;
        }

        try {
            const audioContext = this.audioManager.getAudioContext();
            const sampleRate = audioContext.sampleRate;
            
            let duration, audioBuffer;
            
            // Generate different sounds based on name and type
            if (name.includes('break_stone') || name.includes('pickaxe')) {
                audioBuffer = this.generateStoneBreakSound(audioContext, sampleRate);
            } else if (name.includes('break_wood') || name.includes('axe')) {
                audioBuffer = this.generateWoodBreakSound(audioContext, sampleRate);
            } else if (name.includes('break_dirt') || name.includes('shovel')) {
                audioBuffer = this.generateDirtBreakSound(audioContext, sampleRate);
            } else if (name.includes('interface') || name.includes('button')) {
                audioBuffer = this.generateInterfaceSound(audioContext, sampleRate);
            } else if (type === 'ambient') {
                audioBuffer = this.generateAmbientSound(audioContext, sampleRate, name);
            } else {
                audioBuffer = this.generateGenericSound(audioContext, sampleRate);
            }

            // Store the generated sound
            const soundData = {
                buffer: audioBuffer,
                type: type,
                name: name
            };

            if (type === 'music') {
                this.audioManager.musicTracks.set(name, soundData);
            } else if (type === 'ambient') {
                this.audioManager.ambientSounds.set(name, soundData);
            } else {
                this.audioManager.sounds.set(name, soundData);
            }

            console.log(`SoundLibrary: Generated fallback sound for ${name}`);
            return true;
        } catch (error) {
            console.error(`SoundLibrary: Failed to generate fallback sound for ${name}:`, error);
            return false;
        }
    }

    /**
     * Generate stone breaking sound
     */
    generateStoneBreakSound(audioContext, sampleRate) {
        const duration = 0.3;
        const bufferSize = sampleRate * duration;
        const buffer = audioContext.createBuffer(1, bufferSize, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / sampleRate;
            const decay = Math.exp(-t * 8);
            
            // Mix of frequencies for stone-like sound
            const noise = (Math.random() * 2 - 1) * 0.3;
            const tone1 = Math.sin(2 * Math.PI * 150 * t) * 0.2;
            const tone2 = Math.sin(2 * Math.PI * 300 * t) * 0.1;
            
            data[i] = (noise + tone1 + tone2) * decay * 0.5;
        }

        return buffer;
    }

    /**
     * Generate wood breaking sound
     */
    generateWoodBreakSound(audioContext, sampleRate) {
        const duration = 0.4;
        const bufferSize = sampleRate * duration;
        const buffer = audioContext.createBuffer(1, bufferSize, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / sampleRate;
            const decay = Math.exp(-t * 5);
            
            // Wood has lower frequencies and softer attack
            const noise = (Math.random() * 2 - 1) * 0.2;
            const tone1 = Math.sin(2 * Math.PI * 80 * t) * 0.3;
            const crack = Math.sin(2 * Math.PI * 200 * t) * 0.1 * Math.exp(-t * 15);
            
            data[i] = (noise + tone1 + crack) * decay * 0.4;
        }

        return buffer;
    }

    /**
     * Generate dirt digging sound
     */
    generateDirtBreakSound(audioContext, sampleRate) {
        const duration = 0.25;
        const bufferSize = sampleRate * duration;
        const buffer = audioContext.createBuffer(1, bufferSize, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / sampleRate;
            const decay = Math.exp(-t * 6);
            
            // Dirt is mostly noise with some low frequency
            const noise = (Math.random() * 2 - 1) * 0.4;
            const lowFreq = Math.sin(2 * Math.PI * 60 * t) * 0.2;
            
            data[i] = (noise + lowFreq) * decay * 0.3;
        }

        return buffer;
    }

    /**
     * Generate interface/UI sound
     */
    generateInterfaceSound(audioContext, sampleRate) {
        const duration = 0.15;
        const bufferSize = sampleRate * duration;
        const buffer = audioContext.createBuffer(1, bufferSize, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / sampleRate;
            const decay = Math.exp(-t * 10);
            
            // Clean, pleasant interface sound
            const tone = Math.sin(2 * Math.PI * 800 * t) * 0.3;
            const harmonics = Math.sin(2 * Math.PI * 1200 * t) * 0.1;
            
            data[i] = (tone + harmonics) * decay * 0.6;
        }

        return buffer;
    }

    /**
     * Generate ambient sound
     */
    generateAmbientSound(audioContext, sampleRate, name) {
        const duration = 10; // Longer duration for ambient
        const bufferSize = sampleRate * duration;
        const buffer = audioContext.createBuffer(1, bufferSize, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / sampleRate;
            
            let sample = 0;
            
            if (name.includes('ocean')) {
                // Ocean waves - low frequency noise with rhythm
                const wave = Math.sin(2 * Math.PI * 0.1 * t) * 0.3;
                const noise = (Math.random() * 2 - 1) * 0.1;
                sample = wave + noise;
            } else if (name.includes('forest')) {
                // Forest - higher frequency noise for birds/leaves
                const chirp = Math.sin(2 * Math.PI * (800 + Math.random() * 400) * t) * 0.1 * (Math.random() > 0.95 ? 1 : 0);
                const leaves = (Math.random() * 2 - 1) * 0.05;
                sample = chirp + leaves;
            } else if (name.includes('wind')) {
                // Wind - filtered noise
                const wind = (Math.random() * 2 - 1) * 0.2 * Math.sin(2 * Math.PI * 0.05 * t);
                sample = wind;
            } else {
                // Generic ambient
                sample = (Math.random() * 2 - 1) * 0.1;
            }
            
            data[i] = sample * 0.3;
        }

        return buffer;
    }

    /**
     * Generate generic fallback sound
     */
    generateGenericSound(audioContext, sampleRate) {
        const duration = 0.2;
        const bufferSize = sampleRate * duration;
        const buffer = audioContext.createBuffer(1, bufferSize, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / sampleRate;
            const decay = Math.exp(-t * 5);
            const tone = Math.sin(2 * Math.PI * 440 * t);
            
            data[i] = tone * decay * 0.3;
        }

        return buffer;
    }

    /**
     * Play a sound by category and name
     */
    playSound(category, name, options = {}) {
        const fullName = `${category}_${name}`;
        return this.audioManager.playSound(fullName, options);
    }

    /**
     * Play block breaking sound based on block type
     */
    playBlockBreakSound(blockType, options = {}) {
        let soundName = 'break_stone'; // default
        
        switch (blockType) {
            case 'wood':
            case 'log':
                soundName = 'break_wood';
                break;
            case 'dirt':
                soundName = 'break_dirt';
                break;
            case 'grass':
                soundName = 'break_grass';
                break;
            case 'sand':
                soundName = 'break_sand';
                break;
            case 'snow':
                soundName = 'break_snow';
                break;
            case 'leaves':
                soundName = 'break_leaves';
                break;
            case 'stone':
            case 'ore':
                soundName = 'break_ore';
                break;
        }
        
        return this.playSound('blocks', soundName, options);
    }

    /**
     * Play tool usage sound
     */
    playToolSound(toolType, options = {}) {
        let soundName = 'pickaxe_hit'; // default
        
        switch (toolType) {
            case 'pickaxe':
                soundName = 'pickaxe_hit';
                break;
            case 'axe':
                soundName = 'axe_chop';
                break;
            case 'shovel':
                soundName = 'shovel_dig';
                break;
            case 'sword':
                soundName = 'sword_swing';
                break;
            case 'hoe':
                soundName = 'hoe_till';
                break;
        }
        
        return this.playSound('tools', soundName, options);
    }

    /**
     * Play ambient sound for biome
     */
    playBiomeAmbient(biomeType) {
        let soundName = null;
        
        switch (biomeType) {
            case 'ocean':
                soundName = 'ocean_waves';
                break;
            case 'forest':
                soundName = 'forest_birds';
                break;
            case 'desert':
                soundName = 'desert_wind';
                break;
            case 'mountains':
                soundName = 'mountain_wind';
                break;
            case 'jungle':
                soundName = 'jungle_ambience';
                break;
            case 'swamp':
                soundName = 'swamp_ambience';
                break;
            case 'tundra':
                soundName = 'tundra_wind';
                break;
        }
        
        if (soundName) {
            const fullName = `ambient_${soundName}`;
            return this.audioManager.playAmbient(fullName);
        }
        
        return null;
    }

    /**
     * Check if all sounds are loaded
     */
    isReady() {
        return this.isLoaded && this.audioManager.isReady();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SoundLibrary;
} else {
    window.SoundLibrary = SoundLibrary;
}
