// Small tool sprite (SVG) used for the hand/tool rendering
const TOOL_SPRITE = new Image();
(function() {
    const svg = `<?xml version='1.0' encoding='utf-8'?><svg xmlns='http://www.w3.org/2000/svg' width='24' height='48' viewBox='0 0 24 48'><g fill='none' stroke='none'><rect width='24' height='48' fill='none'/><g transform='translate(4,2)'><rect x='6' y='22' width='4' height='18' rx='1' fill='%238b5a2b'/><path d='M2 6 L10 14 L6 18 L-2 10 Z' fill='%23c9a070' transform='translate(6,6) rotate(-35)'/></g></g></svg>`;
    TOOL_SPRITE.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
})();

// Draw a simple cuboid (front, top, side) to fake 3D depth on a rectangle
function drawCuboid(ctx, x, y, w, h, depth, color) {
    const topColor = shadeColor(color, 16);
    const sideColor = shadeColor(color, -20);

    // Top polygon (slanted up-left)
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + depth, y - depth);
    ctx.lineTo(x + depth + w, y - depth);
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fill();

    // Side polygon (slanted right)
    ctx.fillStyle = sideColor;
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + depth + w, y - depth);
    ctx.lineTo(x + depth + w, y - depth + h);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();

    // Front face
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
}

class Player {
    constructor(name = 'Player', x = 50, y = 30) {
        this.name = name;
        this.position = { x: x, y: y };
        this.inventory = [];
        this.selectedSlot = 0;
        this.maxInventorySlots = 8;
        
        // Movement properties
        this.velocity = { x: 0, y: 0 };
        this.speed = 0.2;
        this.sprintSpeed = 0.35;
        this.sneakSpeed = 0.1;
        this.isGrounded = false;
        this.isSprinting = false;
        this.isSneaking = false;
        
        // Physics properties
        this.gravity = 0.8;
        this.jumpPower = 15;
        this.maxFallSpeed = 20;
        this.friction = 0.8;
        this.airResistance = 0.95;
        
        // Tool and interaction properties
        this.currentTool = null;
        this.isBreaking = false;
        this.breakingProgress = 0;
        this.breakingTarget = null;
        this.breakingStartTime = 0;
        
        // Audio system references
        this.audioManager = null;
        this.soundLibrary = null;
        
        // Input state
        this.keys = {};
        this.mousePos = { x: 0, y: 0 };
        this.isMouseDown = false;

    // Visual / animation state
    this.facing = 'right'; // 'left' or 'right'
    this.bobPhase = 0; // animation phase for walking bob
    this.bobAmount = 0; // bob amplitude (decays when idle)
    this._lastPos = { x: x, y: y };
    // Swing (tool use) animation
    this.swinging = false;
    this.swingProgress = 0; // 0..1
    this.swingSpeed = 0.12;
    this.swingMaxAngle = 1.0; // radians
        
        // Initialize input handlers
        this.initializeControls();
        
        // Initialize inventory with basic items
        this.initializeInventory();
    }

    /**
     * Set audio system references
     */
    setAudioSystem(audioManager, soundLibrary) {
        this.audioManager = audioManager;
        this.soundLibrary = soundLibrary;
        console.log('Player: Audio system connected');
    }

    /**
     * Initialize starting inventory
     */
    initializeInventory() {
        // Give player some basic tools to start
        this.inventory = [
            { type: 'wooden_pickaxe', count: 1, durability: 100 },
            { type: 'wooden_axe', count: 1, durability: 100 },
            { type: 'wooden_shovel', count: 1, durability: 100 },
            null, null, null, null, null // Empty slots
        ];
    }

    /**
     * Initialize input controls
     */
    initializeControls() {
        // Keyboard controls
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
        
        // Mouse controls
        document.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        document.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        document.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        
        // Inventory selection
        document.addEventListener('keydown', (e) => {
            if (e.key >= '1' && e.key <= '8') {
                this.selectInventorySlot(parseInt(e.key) - 1);
            }
        });
    }

    /**
     * Handle key press events
     */
    handleKeyDown(event) {
        this.keys[event.key.toLowerCase()] = true;
        
        // Handle special keys
        switch (event.key.toLowerCase()) {
            case 'control':
                this.isSprinting = true;
                break;
            case 'shift':
                this.isSneaking = true;
                break;
            case ' ': // Spacebar for jump
                if (this.isGrounded) {
                    this.jump();
                }
                event.preventDefault(); // Prevent page scroll
                break;
            case 'c':
                this.toggleCrafting();
                break;
        }
    }

    /**
     * Handle key release events
     */
    handleKeyUp(event) {
        this.keys[event.key.toLowerCase()] = false;
        
        switch (event.key.toLowerCase()) {
            case 'control':
                this.isSprinting = false;
                break;
            case 'shift':
                this.isSneaking = false;
                break;
        }
    }

    /**
     * Handle mouse down events
     */
    handleMouseDown(event) {
        this.isMouseDown = true;
        this.updateMousePosition(event);
        
        if (event.button === 0) { // Left click - break block
            this.startBreakingBlock();
        } else if (event.button === 2) { // Right click - place block
            this.placeBlock();
        }
    }

    /**
     * Handle mouse up events
     */
    handleMouseUp(event) {
        this.isMouseDown = false;
        
        if (event.button === 0) {
            this.stopBreakingBlock();
        }
    }

    /**
     * Handle mouse move events
     */
    handleMouseMove(event) {
        this.updateMousePosition(event);
    }

    /**
     * Update mouse position relative to game world
     */
    updateMousePosition(event) {
    const canvas = document.getElementById('gameCanvas');
    const rect = canvas.getBoundingClientRect();

    // Screen coordinates inside canvas
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;

    // Camera transform used in render():
    // ctx.translate(canvas.width/2, canvas.height/2);
    // ctx.scale(cameraScale, cameraScale);
    // ctx.translate(-player.position.x*32, -player.position.y*32);
    // To invert: world = inverseScale * (screen - center) + player*32
    const scale = window.cameraScale || 1.0;
    const centeredX = screenX - (canvas.width / 2);
    const centeredY = screenY - (canvas.height / 2);
    const worldX = (centeredX / scale) + (this.position.x * 32);
    const worldY = (centeredY / scale) + (this.position.y * 32);

    // Convert to block coordinates (32 px per block)
    this.mousePos.x = Math.floor(worldX / 32);
    this.mousePos.y = Math.floor(worldY / 32);
    }

    /**
     * Update player state
     */
    update() {
        // Movement and animation
        const lastX = this.position.x;
        const lastY = this.position.y;
        this.handleMovement();

        // Facing based on mouse position if available
        if (this.mousePos && typeof this.mousePos.x === 'number') {
            this.facing = (this.mousePos.x >= this.position.x) ? 'right' : 'left';
        }

        const moved = (this.position.x !== lastX) || (this.position.y !== lastY);
        if (moved) {
            this.bobPhase += 0.25;
            this.bobAmount = Math.min(1.2, this.bobAmount + 0.12);
        } else {
            // decay bob smoothly
            this.bobAmount *= 0.85;
            this.bobPhase *= 0.98;
        }

        // Advance swing animation
        if (this.swinging) {
            this.swingProgress += this.swingSpeed;
            if (this.swingProgress >= 1) {
                this.swingProgress = 0;
                this.swinging = false;
            }
        }

        this.updateBlockBreaking();
    }

    /**
     * Handle player movement with physics
     */
    handleMovement() {
        let moveSpeed = this.speed;
        
        if (this.isSprinting && !this.isSneaking) {
            moveSpeed = this.sprintSpeed;
        } else if (this.isSneaking) {
            moveSpeed = this.sneakSpeed;
        }
        
        // Horizontal movement
        let horizontalInput = 0;
        if (this.keys['a'] || this.keys['arrowleft']) horizontalInput -= 1;
        if (this.keys['d'] || this.keys['arrowright']) horizontalInput += 1;
        
        // Apply horizontal movement
        if (horizontalInput !== 0) {
            this.velocity.x += horizontalInput * moveSpeed;
        }
        
        // Apply friction when grounded, air resistance when airborne
        if (this.isGrounded) {
            this.velocity.x *= this.friction;
        } else {
            this.velocity.x *= this.airResistance;
        }
        
        // Apply gravity
        if (!this.isGrounded) {
            this.velocity.y += this.gravity;
            // Cap fall speed
            if (this.velocity.y > this.maxFallSpeed) {
                this.velocity.y = this.maxFallSpeed;
            }
        }
        
        // Apply physics movement
        this.applyPhysics();
    }

    /**
     * Apply physics movement and collision detection
     */
    applyPhysics() {
        // Store old position
        const oldX = this.position.x;
        const oldY = this.position.y;
        
        // Apply horizontal movement
        this.position.x += this.velocity.x;
        
        // Check horizontal collision (basic bounds)
        if (this.position.x < 0) {
            this.position.x = 0;
            this.velocity.x = 0;
        } else if (this.position.x > 99) {
            this.position.x = 99;
            this.velocity.x = 0;
        }
        
        // Apply vertical movement
        this.position.y += this.velocity.y;
        
        // Ground collision detection
        this.checkGroundCollision();
        
        // Keep player in world bounds
        if (this.position.y < 0) {
            this.position.y = 0;
            this.velocity.y = 0;
        }
    }

    /**
     * Check collision with ground/terrain
     */
    checkGroundCollision() {
        if (!window.world) return;
        
        const playerX = Math.floor(this.position.x);
        const playerY = Math.floor(this.position.y);
        
        // Check the block below the player
        const blockBelow = window.world.getBlockAt(playerX, playerY + 1);
        
        // If there's a solid block below and player is falling/on ground level
        if (blockBelow && blockBelow !== 'air' && this.velocity.y >= 0) {
            // Snap to ground level
            this.position.y = Math.floor(this.position.y);
            this.velocity.y = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
        
        // Check if player is inside a block (push them up)
        const blockAtPlayer = window.world.getBlockAt(playerX, playerY);
        if (blockAtPlayer && blockAtPlayer !== 'air') {
            this.position.y = playerY - 1;
            this.velocity.y = Math.max(0, this.velocity.y);
        }
    }

    /**
     * Make player jump
     */
    jump() {
        if (this.isGrounded) {
            this.velocity.y = -this.jumpPower;
            this.isGrounded = false;
            
            // Play jump sound if available
            if (this.soundLibrary) {
                this.soundLibrary.playToolSound('jump');
            }
        }
    }

    /**
     * Move player by delta amount (legacy method, now using physics)
     */
    move(dx, dy) {
        // For backwards compatibility, convert to velocity
        this.velocity.x += dx * 5; // Scale up for physics system
        // Vertical movement is now handled by jump/gravity
    }

    /**
     * Start breaking a block
     */
    startBreakingBlock() {
        if (this.isBreaking) return;
        
        const targetX = this.mousePos.x;
        const targetY = this.mousePos.y;
        
        // Check if there's a block to break
        if (window.world && window.world.getBlockAt && window.world.getBlockAt(targetX, targetY)) {
            this.isBreaking = true;
            this.breakingTarget = { x: targetX, y: targetY };
            this.breakingStartTime = Date.now();
            this.breakingProgress = 0;
            
            // Play tool sound if we have a tool
            const currentItem = this.getCurrentItem();
            if (currentItem && this.soundLibrary) {
                const toolType = this.getToolType(currentItem.type);
                if (toolType) {
                    this.soundLibrary.playToolSound(toolType, { volume: 0.6, pitch: 0.9 + Math.random() * 0.2 });
                }
            }
            // Start a swing animation when breaking starts
            this.triggerSwing();
        }
    }

    /**
     * Stop breaking a block
     */
    stopBreakingBlock() {
        this.isBreaking = false;
        this.breakingTarget = null;
        this.breakingProgress = 0;
    }

    /**
     * Update block breaking progress
     */
    updateBlockBreaking() {
        if (!this.isBreaking || !this.breakingTarget) return;
        
        const elapsed = Date.now() - this.breakingStartTime;
        const breakTime = this.getBlockBreakTime();
        
        this.breakingProgress = Math.min(elapsed / breakTime, 1.0);
        
        if (this.breakingProgress >= 1.0) {
            this.completeBlockBreak();
        }
    }

    /**
     * Complete breaking a block
     */
    completeBlockBreak() {
        if (!this.breakingTarget || !window.world) return;
        
        const { x, y } = this.breakingTarget;
        const blockType = window.world.getBlockAt ? window.world.getBlockAt(x, y) : 'stone';
        
        // Remove block from world
        if (window.world.removeBlock) {
            window.world.removeBlock(x, y);
        }

        // Emit particle burst for visual feedback (if particleSystem is available)
        try {
            if (window.particleSystem) {
                window.particleSystem.emitBlockBreak(x, y, blockType);
            }
        } catch (e) {
            // ignore if particles not present
        }

        // If we broke water, emit additional splash particles and play splash sound
        if (blockType === 'water') {
            try {
                if (window.particleSystem) {
                    // emit a cluster of splash particles at the surface
                    const px = x * 32 + 16;
                    const py = y * 32 + 16;
                    window.particleSystem.emit(px, py, { count: 8, color: '#7fd0ff', size: 2, gravity: 0.3, life: 600 });
                }
            } catch (e) {}

            if (this.soundLibrary) {
                this.soundLibrary.playSound('blocks', 'splash_water', { volume: 0.8 });
            }
        }
        
        // Play break sound
        if (this.soundLibrary) {
            this.soundLibrary.playBlockBreakSound(blockType, { 
                volume: 0.8, 
                pitch: 0.8 + Math.random() * 0.4 
            });
        }
        
        // Add block to inventory
        this.addToInventory({ type: blockType, count: 1 });
        
        // Damage tool
        this.damageTool();
        
        // Reset breaking state
        this.stopBreakingBlock();
    }

    /**
     * Calculate block break time based on tool and block type
     */
    getBlockBreakTime() {
        const baseTime = 1000; // 1 second default
        const currentItem = this.getCurrentItem();
        
        if (!currentItem) return baseTime * 2; // Slower with hands
        
        const toolType = this.getToolType(currentItem.type);
        const toolMaterial = this.getToolMaterial(currentItem.type);
        
        // Tool efficiency multipliers
        const materialMultipliers = {
            wooden: 1.0,
            stone: 0.7,
            iron: 0.5,
            diamond: 0.3
        };
        
        const multiplier = materialMultipliers[toolMaterial] || 1.0;
        return baseTime * multiplier;
    }

    /**
     * Place a block at current mouse position
     */
    placeBlock() {
        const currentItem = this.getCurrentItem();
        if (!currentItem || !this.isPlaceableBlock(currentItem.type)) return;
        
        const targetX = this.mousePos.x;
        const targetY = this.mousePos.y;
        
        // Check if position is valid for placement
        if (window.world && window.world.placeBlock) {
            const success = window.world.placeBlock(targetX, targetY, currentItem.type);
            
            if (success) {
                // Play place sound
                if (this.soundLibrary) {
                    this.soundLibrary.playSound('blocks', 'place_block', { volume: 0.6 });
                }
                
                // Remove item from inventory
                this.removeFromInventory(currentItem.type, 1);
                // Swing animation on place
                this.triggerSwing();
            }
        }
    }

    // Trigger a single swing animation
    triggerSwing() {
        this.swinging = true;
        this.swingProgress = 0;
    }

    /**
     * Select inventory slot
     */
    selectInventorySlot(slot) {
        if (slot >= 0 && slot < this.maxInventorySlots) {
            this.selectedSlot = slot;
            
            // Play UI sound
            if (this.soundLibrary) {
                this.soundLibrary.playSound('interface', 'item_select', { volume: 0.4 });
            }
        }
    }

    /**
     * Get currently selected item
     */
    getCurrentItem() {
        return this.inventory[this.selectedSlot] || null;
    }

    /**
     * Add item to inventory
     */
    addToInventory(item) {
        const existingSlot = this.inventory.findIndex(slot => 
            slot && slot.type === item.type && slot.count < 64
        );
        
        if (existingSlot !== -1) {
            this.inventory[existingSlot].count += item.count;
        } else {
            const emptySlot = this.inventory.findIndex(slot => slot === null);
            if (emptySlot !== -1) {
                this.inventory[emptySlot] = { ...item };
                
                // Play pickup sound
                if (this.soundLibrary) {
                    this.soundLibrary.playSound('interface', 'item_pickup', { volume: 0.5 });
                }
            }
        }
    }

    /**
     * Remove item from inventory
     */
    removeFromInventory(itemType, count = 1) {
        const slot = this.inventory.findIndex(item => 
            item && item.type === itemType
        );
        
        if (slot !== -1) {
            this.inventory[slot].count -= count;
            if (this.inventory[slot].count <= 0) {
                this.inventory[slot] = null;
            }
            return true;
        }
        return false;
    }

    /**
     * Damage current tool
     */
    damageTool() {
        const currentItem = this.getCurrentItem();
        if (!currentItem || !currentItem.durability) return;
        
        currentItem.durability--;
        
        if (currentItem.durability <= 0) {
            // Tool broke
            this.inventory[this.selectedSlot] = null;
            
            // Play tool break sound
            if (this.soundLibrary) {
                this.soundLibrary.playSound('tools', 'tool_break', { volume: 0.7 });
            }
        }
    }

    /**
     * Get tool type from item type
     */
    getToolType(itemType) {
        if (itemType.includes('pickaxe')) return 'pickaxe';
        if (itemType.includes('axe')) return 'axe';
        if (itemType.includes('shovel')) return 'shovel';
        if (itemType.includes('sword')) return 'sword';
        if (itemType.includes('hoe')) return 'hoe';
        return null;
    }

    /**
     * Get tool material from item type
     */
    getToolMaterial(itemType) {
        if (itemType.includes('wooden')) return 'wooden';
        if (itemType.includes('stone')) return 'stone';
        if (itemType.includes('iron')) return 'iron';
        if (itemType.includes('diamond')) return 'diamond';
        return 'wooden';
    }

    /**
     * Check if item type can be placed as a block
     */
    isPlaceableBlock(itemType) {
        const placeableBlocks = ['stone', 'dirt', 'wood', 'grass', 'sand', 'gravel'];
        return placeableBlocks.includes(itemType);
    }

    /**
     * Toggle crafting interface
     */
    toggleCrafting() {
        console.log('Opening crafting interface...');
        // This would connect to the crafting system
        
        if (this.soundLibrary) {
            this.soundLibrary.playSound('interface', 'inventory_open', { volume: 0.6 });
        }
    }

    /**
     * Render player
     */
    render(ctx) {
        const px = this.position.x * 32;
        const py = this.position.y * 32;

        // Compute bob offset in pixels
        const bobOffset = Math.sin(this.bobPhase) * this.bobAmount * 3;

        // Draw shadow (ellipse) beneath the player
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(px + 16, py + 30, 14, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Player drawing: 32x32 area, keep a slight padding
        const w = 24; const h = 28;
        const ox = px + 4; // offset from block left
        const oy = py + (32 - h) + -bobOffset; // raise by bob

        // Body color depends on sneak state
        const bodyColor = this.isSneaking ? '#3a7bb0' : '#58b55a';
        const shadowColor = '#3a3a3a';

    // Draw legs (darker, small cuboid-ish)
    ctx.fillStyle = shadeColor(bodyColor, -18);
    ctx.fillRect(ox + 4, oy + h - 10, 6, 10);
    ctx.fillRect(ox + w - 10, oy + h - 10, 6, 10);

    // Draw torso as a small cuboid to give a 3D impression
    drawCuboid(ctx, ox + 2, oy + 6, w - 4, h - 12, 4, bodyColor);

    // Draw head as cuboid
    drawCuboid(ctx, ox + 6, oy - 6, 12, 12, 3, '#f1d6b4');

        // Eyes
        ctx.fillStyle = '#222';
        const eyeY = oy - 2;
        if (this.facing === 'right') {
            ctx.fillRect(ox + 8, eyeY, 3, 3);
            ctx.fillRect(ox + 13, eyeY, 3, 3);
        } else {
            ctx.fillRect(ox + 8, eyeY, 3, 3);
            ctx.fillRect(ox + 13, eyeY, 3, 3);
        }

        // Draw tool/item in hand
        const currentItem = this.getCurrentItem();
        if (currentItem) {
            // compute swing angle (ease out/in)
            let angle = 0;
            if (this.swinging) {
                // progress 0..1 -> swing from 0 to -max then back
                const p = this.swingProgress;
                // use sinusoidal curve for smooth motion
                angle = Math.sin(p * Math.PI) * -this.swingMaxAngle;
            }

            // Hand origin (shoulder-ish) relative to player
            const shoulderX = ox + (this.facing === 'right' ? (w - 6) : 6);
            const shoulderY = oy + 8;

            ctx.save();
            ctx.translate(shoulderX + 3, shoulderY + 6); // move to pivot
            if (this.facing === 'left') angle = -angle; // mirror swing on left-facing
            ctx.rotate(angle);

            // draw the tool sprite image. we draw with the pivot at top-left of sprite area
            const spriteW = 12;
            const spriteH = 28;
            // position sprite so it appears as a hand-held tool
            ctx.drawImage(TOOL_SPRITE, -4, -2, spriteW, spriteH);

            ctx.restore();
        }

        // Outline
        ctx.strokeStyle = shadowColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + 2, oy + 6, w - 4, h - 12);
        ctx.strokeRect(ox + 6, oy - 6, 12, 12);
        
        // Draw breaking progress if breaking a block
        if (this.isBreaking && this.breakingTarget) {
            const targetScreenX = this.breakingTarget.x * 32;
            const targetScreenY = this.breakingTarget.y * 32;
            
            // Draw breaking overlay
            ctx.fillStyle = `rgba(255, 255, 255, ${this.breakingProgress * 0.5})`;
            ctx.fillRect(targetScreenX, targetScreenY, 32, 32);
            
            // Draw breaking progress border
            ctx.strokeStyle = '#ff0000';
            ctx.lineWidth = 2;
            ctx.strokeRect(targetScreenX, targetScreenY, 32, 32);
        }
    }

    /**
     * Handle legacy input method
     */
    handleInput(event) {
        // Legacy method for compatibility
        this.handleKeyDown(event);
    }
}

// Make Player available globally
window.Player = Player;

// Utility: shade a hex color by percent (-100..100)
function shadeColor(hex, percent) {
    // strip #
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