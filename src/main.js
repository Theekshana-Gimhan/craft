// Entry point for the Minecraft browser game

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let world;
let player;
let audioManager;
let soundLibrary;
let particleSystem;
// Camera scale (zoom)
let cameraScale = 1.0;
window.cameraScale = cameraScale;
let isMenuOpen = false;

// Default key bindings (action -> key string)
window.keyBindings = window.keyBindings || {
    moveUp: 'w',
    moveDown: 's',
    moveLeft: 'a',
    moveRight: 'd',
    sprint: 'control',
    sneak: 'shift',
    craft: 'c',
    inventory1: '1'
};

// Load saved bindings if present
try {
    const saved = localStorage.getItem('mbg_keyBindings');
    if (saved) {
        const parsed = JSON.parse(saved);
        Object.assign(window.keyBindings, parsed);
    }
} catch (e) {
    console.warn('Could not load saved key bindings', e);
}

function toggleMenu(open) {
    isMenuOpen = typeof open === 'boolean' ? open : !isMenuOpen;
    const overlay = document.getElementById('menuOverlay');
    const btn = document.getElementById('menuToggle');
    if (overlay) overlay.style.display = isMenuOpen ? 'flex' : 'none';
    if (btn) btn.textContent = isMenuOpen ? '✕' : '☰';
}

async function init() {
    // Initialize audio system
    console.log('Initializing audio system...');
    audioManager = new AudioManager();
    soundLibrary = new SoundLibrary(audioManager);
    
    // Wait a moment for audio context to potentially initialize
    setTimeout(async () => {
        await soundLibrary.loadAllSounds();
        console.log('Audio system ready!');
    }, 100);
    
    // Initialize game systems
    console.log('Creating World...');
    world = new World();
    console.log('World created:', world);
    
    console.log('Creating Player...');
    player = new Player();
    console.log('Player created:', player);

    // Create particle system
    particleSystem = new ParticleSystem();
    window.particleSystem = particleSystem;
    
    // Make game objects globally accessible
    window.world = world;
    window.player = player;
    
    // Pass audio system to game objects
    if (world.setAudioSystem) {
        world.setAudioSystem(audioManager, soundLibrary);
    }
    if (player.setAudioSystem) {
        player.setAudioSystem(audioManager, soundLibrary);
    }

    
    // Make audio system globally available for debugging
    window.audioManager = audioManager;
    window.soundLibrary = soundLibrary;
    
    console.log('Game initialized successfully!');
    console.log('Controls: WASD to move, Ctrl to sprint, Shift to sneak');
    console.log('Mouse: Left click to break blocks, Right click to place');
    console.log('Numbers 1-8: Select inventory slots, C: Open crafting');
    
    requestAnimationFrame(gameLoop);

    // Zoom controls: keyboard + / - and Ctrl+wheel
    window.addEventListener('keydown', (e) => {
        if (e.key === '+' || e.key === '=') {
            setCameraScale(cameraScale + 0.1);
        } else if (e.key === '-') {
            setCameraScale(cameraScale - 0.1);
        }
    });

    window.addEventListener('wheel', (e) => {
        // Use Ctrl+wheel for zoom to avoid interfering with scrolling
        if (e.ctrlKey) {
            const delta = -Math.sign(e.deltaY) * 0.05;
            setCameraScale(cameraScale + delta);
            e.preventDefault();
        }
    }, { passive: false });

    // Sync slider if present
    const zoomSlider = document.getElementById('zoomSlider');
    if (zoomSlider) {
        zoomSlider.value = cameraScale;
        zoomSlider.addEventListener('input', (ev) => {
            setCameraScale(parseFloat(ev.target.value));
        });
    }

    // Menu UI hookup
    const menuToggle = document.getElementById('menuToggle');
    if (menuToggle) menuToggle.addEventListener('click', () => toggleMenu());

    const menuResume = document.getElementById('menuResume');
    if (menuResume) menuResume.addEventListener('click', () => toggleMenu(false));

    const menuQuit = document.getElementById('menuQuit');
    if (menuQuit) menuQuit.addEventListener('click', () => location.reload());

    const menuSettings = document.getElementById('menuSettings');
    if (menuSettings) menuSettings.addEventListener('click', showSettingsPanel);

    const menuControls = document.getElementById('menuControls');
    if (menuControls) menuControls.addEventListener('click', showControlsPanel);

    // Esc key toggles menu
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') toggleMenu();
    });

    // Settings panel logic
    function showSettingsPanel() {
        document.getElementById('mainMenuButtons').style.display = 'none';
        document.getElementById('controlsPanel').style.display = 'none';
        const s = document.getElementById('settingsPanel');
        s.style.display = 'block';

        // sync slider values from audioManager if available
        const master = document.getElementById('settingsMaster');
        const sfx = document.getElementById('settingsSFX');
        const ambient = document.getElementById('settingsAmbient');
        if (window.audioManager) {
            master.value = Math.round((window.audioManager._masterGain.gain.value || 1) * 100);
            sfx.value = Math.round((window.audioManager._sfxGain.gain.value || 0.8) * 100);
            ambient.value = Math.round((window.audioManager._ambientGain.gain.value || 0.4) * 100);
        }

        function onMaster() { window.audioManager && window.audioManager.setMasterVolume(master.value/100); }
        function onSfx() { window.audioManager && window.audioManager.setSFXVolume(sfx.value/100); }
        function onAmbient() { window.audioManager && window.audioManager.setAmbientVolume(ambient.value/100); }

        master.oninput = onMaster;
        sfx.oninput = onSfx;
        ambient.oninput = onAmbient;

        document.getElementById('settingsBack').onclick = () => {
            s.style.display = 'none';
            document.getElementById('mainMenuButtons').style.display = 'block';
        };
    }

    // Controls panel logic
    function showControlsPanel() {
        document.getElementById('mainMenuButtons').style.display = 'none';
        document.getElementById('settingsPanel').style.display = 'none';
        const c = document.getElementById('controlsPanel');
        c.style.display = 'block';

        const list = document.getElementById('bindingsList');
        list.innerHTML = '';

        // Render each binding row
        Object.keys(window.keyBindings).forEach(action => {
            const row = document.createElement('div');
            row.className = 'binding-row';
            row.style.display = 'flex';
            row.style.justifyContent = 'space-between';
            row.style.padding = '6px 4px';
            row.style.borderBottom = '1px solid rgba(255,255,255,0.03)';

            const label = document.createElement('div');
            label.textContent = action;
            label.style.color = '#ddd';

            const btn = document.createElement('button');
            btn.textContent = window.keyBindings[action];
            btn.dataset.action = action;
            btn.style.minWidth = '100px';

            btn.onclick = () => startListeningForKey(btn);

            row.appendChild(label);
            row.appendChild(btn);
            list.appendChild(row);
        });

        document.getElementById('controlsBack').onclick = () => {
            c.style.display = 'none';
            document.getElementById('mainMenuButtons').style.display = 'block';
        };
    }

    let _listeningButton = null;
    function startListeningForKey(button) {
        if (_listeningButton) return; // already listening
        _listeningButton = button;
        const action = button.dataset.action;
        button.textContent = 'Press any key...';

        function onKey(e) {
            // prefer code where available (KeyA, ArrowLeft, Space)
            const code = e.code || (`Key${e.key.toUpperCase()}`);
            window.keyBindings[action] = code;
            button.textContent = code;
            // persist
            try { localStorage.setItem('mbg_keyBindings', JSON.stringify(window.keyBindings)); } catch (err) {}
            window.removeEventListener('keydown', onKey);
            _listeningButton = null;
        }

        window.addEventListener('keydown', onKey);
    }
}

function setCameraScale(v) {
    cameraScale = Math.max(0.4, Math.min(3.0, Math.round(v * 10) / 10));
    window.cameraScale = cameraScale;
    const zoomSlider = document.getElementById('zoomSlider');
    if (zoomSlider) zoomSlider.value = cameraScale;
}

function gameLoop() {
    if (!isMenuOpen) {
        update();
    }
    render();
    
    // Update break progress UI
    if (player && player.isBreaking) {
        const breakProgress = document.getElementById('breakProgress');
        const breakProgressFill = document.getElementById('breakProgressFill');
        
        breakProgress.classList.add('active');
        breakProgressFill.style.width = (player.breakingProgress * 100) + '%';
    } else {
        const breakProgress = document.getElementById('breakProgress');
        breakProgress.classList.remove('active');
    }
    
    requestAnimationFrame(gameLoop);
}

function update() {
    if (player) player.update();
    if (world) world.update();
    if (particleSystem) particleSystem.update();

}

function render() {
    // Set canvas size to match window
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    // Clear with sky color
    ctx.fillStyle = '#87CEEB';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Center camera on player with scaling
    if (player) {
        ctx.save();
        // Translate to canvas center
        ctx.translate(canvas.width / 2, canvas.height / 2);
        // Apply camera scale
        ctx.scale(cameraScale, cameraScale);
        // Translate so player is centered (in world pixels)
        ctx.translate(-player.position.x * 32, -player.position.y * 32);
            // Debug markers: draw world origin and player position markers to verify camera mapping
            // World origin (0,0)
            ctx.fillStyle = 'rgba(255,0,255,0.9)';
            ctx.fillRect(0, 0, 8, 8);
            // Player position marker (should be centered roughly)
            ctx.fillStyle = 'rgba(0,255,255,0.9)';
            ctx.fillRect(player.position.x * 32 - 4, player.position.y * 32 - 4, 8, 8);

        // Render world
        if (world) {
            world.render(ctx);
        }
        
        // Render player
        player.render(ctx);

        // Debug: render mouse-target block outline
        if (player && player.mousePos) {
            const bx = player.mousePos.x;
            const by = player.mousePos.y;
            ctx.strokeStyle = 'rgba(255,255,0,0.9)';
            ctx.lineWidth = 2 / Math.max(0.0001, cameraScale);
            ctx.strokeRect(bx * 32 + 1, by * 32 + 1, 32 - 2, 32 - 2);
            ctx.fillStyle = 'rgba(255,255,0,0.08)';
            ctx.fillRect(bx * 32 + 1, by * 32 + 1, 32 - 2, 32 - 2);
        }

        // Render particles (world-space)
        if (particleSystem) particleSystem.render(ctx);
        
        ctx.restore();
    } else {
        // Debug: Show that player is not initialized
        ctx.fillStyle = '#ff0000';
        ctx.fillText('Player not initialized', 50, 50);
    }
}

window.addEventListener('keydown', (event) => {
    if (player) {
        player.handleInput(event);
    }
});

// Handle window resize
window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
});

// Prevent context menu on right click
canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
});

window.onload = init;