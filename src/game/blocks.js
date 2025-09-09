class Block {
    constructor(type, texture, hardness) {
        this.type = type;
        this.texture = texture;
        this.hardness = hardness;
    }

    getType() {
        return this.type;
    }

    getTexture() {
        return this.texture;
    }

    getHardness() {
        return this.hardness;
    }
}

class Blocks {
    constructor() {
        this.blocks = {
            grass: new Block('grass', 'textures/grass.png', 1),
            dirt: new Block('dirt', 'textures/dirt.png', 1),
            stone: new Block('stone', 'textures/stone.png', 2),
            wood: new Block('wood', 'textures/wood.png', 2),
            water: new Block('water', 'textures/water.png', 0),
        };
    }

    getBlock(type) {
        return this.blocks[type] || null;
    }

    getAllBlocks() {
        return this.blocks;
    }
}

// Make Blocks available globally
window.Blocks = Blocks;