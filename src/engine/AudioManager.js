/**
 * AudioManager - Comprehensive audio system for CraftBrowser 2D
 * Handles sound effects, ambient audio, music, and spatial audio
 */

class AudioManager {
    constructor() {
        this.audioContext = null;
        this.sounds = new Map();
        this.musicTracks = new Map();
        this.ambientSounds = new Map();
        this.activeSounds = new Set();
        this.musicGainNode = null;
        this.sfxGainNode = null;
        this.ambientGainNode = null;
        
        // Volume settings
        this.masterVolume = 1.0;
        this.sfxVolume = 0.8;
        this.musicVolume = 0.6;
        this.ambientVolume = 0.4;
        
        // Audio state
        this.isInitialized = false;
        this.currentAmbient = null;
        this.currentMusic = null;
        
        // Initialize audio context when user interacts
        this.initializeOnUserGesture();
    }

    /**
     * Initialize audio context on first user interaction
     */
    initializeOnUserGesture() {
        const initAudio = () => {
            if (!this.isInitialized) {
                this.initializeAudioContext();
                document.removeEventListener('click', initAudio);
                document.removeEventListener('keydown', initAudio);
            }
        };
        
        document.addEventListener('click', initAudio);
        document.addEventListener('keydown', initAudio);
    }

    /**
     * Initialize the Web Audio API context and nodes
     */
    initializeAudioContext() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            
            // Create master gain nodes for different audio types
            this.masterGainNode = this.audioContext.createGain();
            this.sfxGainNode = this.audioContext.createGain();
            this.musicGainNode = this.audioContext.createGain();
            this.ambientGainNode = this.audioContext.createGain();
            
            // Connect gain nodes
            this.sfxGainNode.connect(this.masterGainNode);
            this.musicGainNode.connect(this.masterGainNode);
            this.ambientGainNode.connect(this.masterGainNode);
            this.masterGainNode.connect(this.audioContext.destination);
            
            // Set initial volumes
            this.updateVolumes();
            this.isInitialized = true;
            
            console.log('AudioManager: Audio context initialized successfully');
        } catch (error) {
            console.error('AudioManager: Failed to initialize audio context:', error);
        }
    }

    /**
     * Load a sound file and store it in the cache
     */
    async loadSound(name, url, type = 'sfx') {
        if (!this.isInitialized) {
            console.warn('AudioManager: Audio context not initialized yet');
            return false;
        }

        try {
            const response = await fetch(url);
            const arrayBuffer = await response.arrayBuffer();
            const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
            
            const soundData = {
                buffer: audioBuffer,
                type: type,
                name: name
            };
            
            if (type === 'music') {
                this.musicTracks.set(name, soundData);
            } else if (type === 'ambient') {
                this.ambientSounds.set(name, soundData);
            } else {
                this.sounds.set(name, soundData);
            }
            
            console.log(`AudioManager: Loaded ${type} sound: ${name}`);
            return true;
        } catch (error) {
            console.error(`AudioManager: Failed to load sound ${name}:`, error);
            return false;
        }
    }

    /**
     * Play a sound effect with optional parameters
     */
    playSound(name, options = {}) {
        if (!this.isInitialized || !this.sounds.has(name)) {
            return null;
        }

        const soundData = this.sounds.get(name);
        const source = this.audioContext.createBufferSource();
        const gainNode = this.audioContext.createGain();
        
        source.buffer = soundData.buffer;
        source.connect(gainNode);
        gainNode.connect(this.sfxGainNode);
        
        // Apply options
        const volume = (options.volume !== undefined) ? options.volume : 1.0;
        const pitch = (options.pitch !== undefined) ? options.pitch : 1.0;
        const delay = (options.delay !== undefined) ? options.delay : 0;
        
        gainNode.gain.value = volume;
        source.playbackRate.value = pitch;
        
        // Start playing
        const startTime = this.audioContext.currentTime + delay;
        source.start(startTime);
        
        // Track active sound
        this.activeSounds.add(source);
        source.onended = () => {
            this.activeSounds.delete(source);
        };
        
        return source;
    }

    /**
     * Play ambient sound with looping
     */
    playAmbient(name, fadeInTime = 2.0) {
        if (!this.isInitialized || !this.ambientSounds.has(name)) {
            return null;
        }

        // Stop current ambient if playing
        if (this.currentAmbient) {
            this.stopAmbient(fadeInTime);
        }

        const soundData = this.ambientSounds.get(name);
        const source = this.audioContext.createBufferSource();
        const gainNode = this.audioContext.createGain();
        
        source.buffer = soundData.buffer;
        source.loop = true;
        source.connect(gainNode);
        gainNode.connect(this.ambientGainNode);
        
        // Fade in
        gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
        gainNode.gain.linearRampToValueAtTime(1, this.audioContext.currentTime + fadeInTime);
        
        source.start();
        
        this.currentAmbient = {
            source: source,
            gainNode: gainNode,
            name: name
        };
        
        return source;
    }

    /**
     * Stop current ambient sound
     */
    stopAmbient(fadeOutTime = 2.0) {
        if (!this.currentAmbient) return;
        
        const { source, gainNode } = this.currentAmbient;
        
        gainNode.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + fadeOutTime);
        
        setTimeout(() => {
            try {
                source.stop();
            } catch (e) {
                // Source may already be stopped
            }
        }, fadeOutTime * 1000);
        
        this.currentAmbient = null;
    }

    /**
     * Play background music with looping
     */
    playMusic(name, fadeInTime = 3.0) {
        if (!this.isInitialized || !this.musicTracks.has(name)) {
            return null;
        }

        // Stop current music if playing
        if (this.currentMusic) {
            this.stopMusic(fadeInTime);
        }

        const soundData = this.musicTracks.get(name);
        const source = this.audioContext.createBufferSource();
        const gainNode = this.audioContext.createGain();
        
        source.buffer = soundData.buffer;
        source.loop = true;
        source.connect(gainNode);
        gainNode.connect(this.musicGainNode);
        
        // Fade in
        gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
        gainNode.gain.linearRampToValueAtTime(1, this.audioContext.currentTime + fadeInTime);
        
        source.start();
        
        this.currentMusic = {
            source: source,
            gainNode: gainNode,
            name: name
        };
        
        return source;
    }

    /**
     * Stop current music
     */
    stopMusic(fadeOutTime = 3.0) {
        if (!this.currentMusic) return;
        
        const { source, gainNode } = this.currentMusic;
        
        gainNode.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + fadeOutTime);
        
        setTimeout(() => {
            try {
                source.stop();
            } catch (e) {
                // Source may already be stopped
            }
        }, fadeOutTime * 1000);
        
        this.currentMusic = null;
    }

    /**
     * Play a positioned sound (for spatial audio)
     */
    playPositionalSound(name, x, y, listenerX, listenerY, maxDistance = 20, options = {}) {
        const distance = Math.sqrt(Math.pow(x - listenerX, 2) + Math.pow(y - listenerY, 2));
        
        if (distance > maxDistance) {
            return null; // Too far to hear
        }
        
        // Calculate volume based on distance
        const volume = Math.max(0, 1 - (distance / maxDistance));
        const soundOptions = {
            ...options,
            volume: (options.volume || 1.0) * volume
        };
        
        return this.playSound(name, soundOptions);
    }

    /**
     * Update all volume settings
     */
    updateVolumes() {
        if (!this.isInitialized) return;
        
        this.masterGainNode.gain.value = this.masterVolume;
        this.sfxGainNode.gain.value = this.sfxVolume;
        this.musicGainNode.gain.value = this.musicVolume;
        this.ambientGainNode.gain.value = this.ambientVolume;
    }

    /**
     * Set master volume (0.0 to 1.0)
     */
    setMasterVolume(volume) {
        this.masterVolume = Math.max(0, Math.min(1, volume));
        this.updateVolumes();
    }

    /**
     * Set sound effects volume (0.0 to 1.0)
     */
    setSFXVolume(volume) {
        this.sfxVolume = Math.max(0, Math.min(1, volume));
        this.updateVolumes();
    }

    /**
     * Set music volume (0.0 to 1.0)
     */
    setMusicVolume(volume) {
        this.musicVolume = Math.max(0, Math.min(1, volume));
        this.updateVolumes();
    }

    /**
     * Set ambient volume (0.0 to 1.0)
     */
    setAmbientVolume(volume) {
        this.ambientVolume = Math.max(0, Math.min(1, volume));
        this.updateVolumes();
    }

    /**
     * Stop all currently playing sounds
     */
    stopAllSounds() {
        // Stop all active sound effects
        this.activeSounds.forEach(source => {
            try {
                source.stop();
            } catch (e) {
                // Source may already be stopped
            }
        });
        this.activeSounds.clear();
        
        // Stop ambient and music
        this.stopAmbient(0.5);
        this.stopMusic(0.5);
    }

    /**
     * Get audio context for advanced audio operations
     */
    getAudioContext() {
        return this.audioContext;
    }

    /**
     * Check if audio is initialized and ready
     */
    isReady() {
        return this.isInitialized && this.audioContext && this.audioContext.state === 'running';
    }

    /**
     * Resume audio context if suspended (some browsers suspend it)
     */
    async resumeContext() {
        if (this.audioContext && this.audioContext.state === 'suspended') {
            try {
                await this.audioContext.resume();
                console.log('AudioManager: Audio context resumed');
            } catch (error) {
                console.error('AudioManager: Failed to resume audio context:', error);
            }
        }
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AudioManager;
} else {
    window.AudioManager = AudioManager;
}
