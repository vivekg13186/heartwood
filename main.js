const WIDTH = 960;
const HEIGHT = 540;

const SCALE = 0.45; // world scale for platform pieces
const SLAB_H = 253; // ground slab height inside each piece (source px)

// Platform sequence. slabL = where the ground slab starts inside the trimmed
// image, slabW = slab width — used to butt the slabs together seamlessly
// while letting decorations overhang.
const PIECES = [
  { key: 'StartGrass', slabL: 47, slabW: 1186 },
  { key: 'BlackSmitHouse', slabL: 23, slabW: 1116 },
  { key: 'BaseGrass1', slabL: 14, slabW: 1116 },
  { key: 'GardenerHouse', slabL: 192, slabW: 1116 },
  { key: 'BaseGrass3', slabL: 0, slabW: 1116 },
  { key: 'Medicine', slabL: 0, slabW: 1116 },
  { key: 'BaseGrass2', slabL: 35, slabW: 1116 },
  { key: 'HotelHouse', slabL: 28, slabW: 1116 },
  { key: 'EndGrass', slabL: 0, slabW: 1192 },
];

// Emoji icons for crafted rewards (ingredients use sprite art from nasset/collectables)
const ITEM_ICONS = {
  relic: '🏆',
  charm: '🍀',
  crown: '👑',
  totem: '🗿',
};
// Collectable ingredients (sprite filenames in nasset/collectables)
const COLLECTABLES = [
  'ale_mug', 'ancient_coins', 'daisy', 'diamond', 'emerald_ring', 'gold_coins',
  'healing_herb', 'jade_stones', 'mandrake_root', 'royal_goblet', 'slime_gel',
  'treasure_chest', 'white_lotus', 'wild_tulips', 'witch_cauldron',
];

class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  preload() {
    this.load.image('bg0', 'nasset/bg_0.png');
    this.load.image('bg1', 'nasset/bg_1.png');
    PIECES.forEach((p) => {
      this.load.image(p.key, `nasset/trimmed/${p.key}.png`);
    });
    this.load.spritesheet('boyIdle', 'nasset/Boy_idle_centered.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    this.load.spritesheet('boyWalk', 'nasset/Boy_walk_centered.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    // NPC idle sheets (4 frames of 48x48 each)
    this.load.spritesheet('smithIdle', 'nasset/black_smith_idle_centered.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    this.load.spritesheet('gardenerIdle', 'nasset/Gardener_Girl_idle_centered.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    this.load.spritesheet('hotelManIdle', 'nasset/Hotel_man_idle_centered.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    this.load.spritesheet('medicineIdle', 'nasset/Medicine_woman_idle_centered.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    this.load.image('invSlot', 'nasset/inventory.png');
    this.load.image('levelBoxBg', 'nasset/HUD/level_box.png');
    this.load.image('questBoxBg', 'nasset/HUD/quest_box.png');
    COLLECTABLES.forEach((c) => this.load.image(`c_${c}`, `nasset/collectables/${c}.png`));
  }

  create() {
    // --- Parallax backgrounds (fixed to camera, scrolled via tilePosition) ---
    this.bgScale = HEIGHT / this.textures.get('bg0').getSourceImage().height;
    this.bg0 = this.add
      .tileSprite(0, 0, WIDTH, HEIGHT, 'bg0')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setTileScale(this.bgScale, this.bgScale);
    this.bg1 = this.add
      .tileSprite(0, 0, WIDTH, HEIGHT, 'bg1')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setTileScale(this.bgScale, this.bgScale);

    // --- Platform sequence ---
    let cursor = 0;
    const slabCenters = {}; // slab center x per piece key
    PIECES.forEach((p) => {
      const x = cursor - p.slabL * SCALE;
      this.add.image(x, HEIGHT, p.key).setOrigin(0, 1).setScale(SCALE);
      slabCenters[p.key] = cursor + (p.slabW / 2) * SCALE;
      cursor += p.slabW * SCALE;
    });
    const worldWidth = cursor;

    // --- Ground collision: one static slab across the whole level ---
    const slabH = SLAB_H * SCALE;
    const ground = this.add
      .rectangle(worldWidth / 2, HEIGHT - slabH / 2, worldWidth, slabH)
      .setVisible(false);
    this.physics.add.existing(ground, true);

    // --- Hero ---
    ['boyIdle', 'boyWalk', 'smithIdle', 'gardenerIdle', 'hotelManIdle', 'medicineIdle'].forEach(
      (key) => this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    );
    this.hero = this.physics.add
      .sprite(150, HEIGHT - slabH, 'boyIdle')
      .setOrigin(0.5, 1)
      .setScale(4)
      .setTint(0xc8c8c8); // tone the sprite down slightly
    // Tight body around the character inside the 48x48 cell
    this.hero.setDepth(10); // render in front of the NPCs
    this.hero.body.setSize(20, 26).setOffset(14, 22);
    this.hero.body.setCollideWorldBounds(true);
    this.physics.add.collider(this.hero, ground);

    this.anims.create({
      key: 'walk',
      frames: this.anims.generateFrameNumbers('boyWalk', { start: 0, end: 5 }),
      frameRate: 10,
      repeat: -1,
    });
    this.anims.create({
      key: 'idle',
      frames: this.anims.generateFrameNumbers('boyIdle', { start: 0, end: 3 }),
      frameRate: 5,
      repeat: -1,
    });

    // --- NPCs, each idling in front of their house ---
    const NPCS = [
      { tex: 'smithIdle', piece: 'BlackSmitHouse', name: 'Bram' },
      { tex: 'gardenerIdle', piece: 'GardenerHouse', name: 'Fern' },
      { tex: 'hotelManIdle', piece: 'HotelHouse', name: 'Pop Hollis' },
      { tex: 'medicineIdle', piece: 'Medicine', name: 'Maeve' },
    ];
    this.npcs = NPCS.map((n) => {
      this.anims.create({
        key: `${n.tex}-anim`,
        frames: this.anims.generateFrameNumbers(n.tex, { start: 0, end: 3 }),
        frameRate: 5,
        repeat: -1,
      });
      const npc = this.add
        .sprite(slabCenters[n.piece], HEIGHT - slabH, n.tex)
        .setOrigin(0.5, 1)
        .setScale(4)
        .setDepth(5)
        .setTint(0xc8c8c8);
      npc.anims.play(`${n.tex}-anim`);
      npc.npcName = n.name;
      npc.greeting = `Hi, I'm ${n.name}!`;
      npc.bubble = this.makeSpeechBubble(npc.x, npc.y - 125, npc.greeting);
      return npc;
    });

    // --- World & camera bounds ---
    this.physics.world.setBounds(0, 0, worldWidth, HEIGHT);
    this.cameras.main.setBounds(0, 0, worldWidth, HEIGHT);
    this.cameras.main.startFollow(this.hero, true, 0.1, 0.1);

    // --- Craft spot on the grass between gardener and medicine (no visual) ---
    this.craftX = slabCenters['BaseGrass3'];

    // --- Inventory state & UI ---
    this.inventory = {};
    this.invOpen = false;
    this.craftOpen = false;
    this.buildInventoryUI();

    // Items are earned only by answering villagers' riddles (no scattered pickups).

    // --- Rain (screen-space particle emitter) ---
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xaaccee, 0.85);
    g.fillRect(0, 0, 2, 12);
    g.generateTexture('raindrop', 2, 12);
    g.destroy();
    this.add
      .particles(0, 0, 'raindrop', {
        x: { min: -50, max: WIDTH + 300 },
        y: -20,
        quantity: 4,
        frequency: 30,
        lifespan: 1600,
        speedY: { min: 380, max: 520 },
        speedX: { min: -220, max: -160 }, // strong slant
        alpha: { start: 0.7, end: 0.25 },
        scaleY: { min: 0.8, max: 1.3 },
        rotate: 23,
      })
      .setScrollFactor(0)
      .setDepth(15);

    // --- Lightning: occasional full-screen flash ---
    this.lightningOverlay = this.add
      .rectangle(0, 0, WIDTH, HEIGHT, 0xffffff)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(40)
      .setAlpha(0);
    this.scheduleLightning();

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keyE = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.keyI = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.I);
    this.craftKeys = [
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SIX),
    ];

    // Help hint shown when near an NPC
    this.helpText = this.add
      .text(WIDTH / 2, HEIGHT - 36, 'Press E to talk', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(30)
      .setVisible(false);

    // HUD boxes (inside the canvas): level_box (top-left) + quest_box (top-right)
    this.activeNpc = null;
    this.quest = null;

    const LV_W = 200;
    const lvImg = this.add.image(0, 0, 'levelBoxBg').setOrigin(0, 0);
    lvImg.setDisplaySize(LV_W, LV_W * (lvImg.height / lvImg.width));
    this.levelBox = this.add.text(LV_W / 2, lvImg.displayHeight / 2, '', {
      fontFamily: 'monospace', fontSize: '15px', color: '#fff8e0', align: 'center',
    }).setOrigin(0.5);
    this.levelHud = this.add.container(14, 14, [lvImg, this.levelBox])
      .setScrollFactor(0).setDepth(40);

    const QB_W = 260;
    const qbImg = this.add.image(0, 0, 'questBoxBg').setOrigin(0, 0);
    qbImg.setDisplaySize(QB_W, QB_W * (qbImg.height / qbImg.width));
    this.questBox = this.add.text(QB_W / 2, qbImg.displayHeight / 2, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#fff8e0', align: 'center',
      wordWrap: { width: QB_W - 60 },
    }).setOrigin(0.5);
    this.questHud = this.add.container(WIDTH - 14 - QB_W, 14, [qbImg, this.questBox])
      .setScrollFactor(0).setDepth(40);

    this.startQuest();

    // --- Chat input (DOM overlay), opened with E near an NPC ---
    this.heroBubble = null;
    this.chatInput = document.createElement('input');
    this.chatInput.placeholder = 'Ask about a treasure / quest, or say something to win them over...';
    Object.assign(this.chatInput.style, {
      position: 'fixed',
      left: '50%',
      bottom: '12%',
      transform: 'translateX(-50%)',
      width: '320px',
      padding: '10px 14px',
      fontSize: '16px',
      fontFamily: 'monospace',
      border: '2px solid #222',
      borderRadius: '8px',
      outline: 'none',
      display: 'none',
      zIndex: 10,
    });
    document.body.appendChild(this.chatInput);

    // Riddle box (DOM) shown above the chat input when talking to an NPC
    this.riddleBox = document.createElement('div');
    Object.assign(this.riddleBox.style, {
      position: 'fixed',
      left: '50%',
      bottom: '20%',
      transform: 'translateX(-50%)',
      maxWidth: '480px',
      padding: '12px 16px',
      fontSize: '15px',
      lineHeight: '1.4',
      fontFamily: 'monospace',
      color: '#fff8e0',
      background: 'rgba(20,16,10,0.92)',
      border: '2px solid #c9a24b',
      borderRadius: '10px',
      textAlign: 'center',
      display: 'none',
      zIndex: 10,
    });
    document.body.appendChild(this.riddleBox);

    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const msg = this.chatInput.value.trim();
        this.closeChat();
        if (msg && this.activeNpc) {
          this.showHeroBubble(msg);
          this.handleNpcMessage(this.activeNpc.key, msg);
        }
      } else if (e.key === 'Escape') {
        this.closeChat();
      }
    });
  }

  // ---------- AI quest / riddles ----------

  async startQuest(level) {
    this.level = level || 1;
    this.npcChallenges = {};
    this.inventory = {};      // each level starts with an empty bag
    this.craftedIds = {};
    try {
      const r = await fetch('quest?level=' + this.level);
      this.quest = await r.json();
    } catch (err) {
      this.quest = null;
    }
    this.elapsed = 0;
    if (!this.clockEvent) {
      this.clockEvent = this.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => { this.elapsed += 1; this.updateBanner(); },
      });
    }
    this.refreshUI();
    this.updateBanner();
  }

  updateBanner() {
    if (!this.levelBox || !this.questBox) return;
    if (!this.quest) {
      this.levelBox.setText('');
      this.questBox.setText('');
      return;
    }
    const mm = Math.floor((this.elapsed || 0) / 60);
    const ss = String((this.elapsed || 0) % 60).padStart(2, '0');
    this.levelBox.setText(`LEVEL ${this.level}\n⏱ ${mm}:${ss}`);

    const goals = this.quest.crafts
      .map((c) => `${this.craftedIds[c.id] ? '✓' : '•'} ${c.icon} ${c.name}`)
      .join('\n');
    this.questBox.setText(
      `QUEST — craft:\n${goals}\n\nAsk the villagers what each needs and who holds it.`
    );
  }

  // All items still needed (not yet in the bag)
  neededItems() {
    if (!this.quest) return [];
    return Object.keys(this.quest.guardians).filter((it) => !(this.inventory[it] > 0));
  }

  itemsGuardedBy(key) {
    if (!this.quest) return [];
    return Object.entries(this.quest.guardians)
      .filter(([it, k]) => k === key && !(this.inventory[it] > 0))
      .map(([it]) => it);
  }

  matchTreasure(lower) {
    if (!this.quest) return null;
    for (const it of Object.keys(this.quest.guardians)) {
      const label = this.itemLabel(it).toLowerCase();
      if (lower.includes(label) || lower.includes(it.replace(/_/g, ' '))) return it;
    }
    return null;
  }

  matchReward(lower) {
    if (!this.quest) return null;
    return this.quest.crafts.find((c) => lower.includes(c.name.toLowerCase())) || null;
  }

  async poseChallenge(key, item, say) {
    let ch = this.npcChallenges[key];
    if (!ch || ch.item !== item) {
      ch = await (await fetch('challenge?npc=' + encodeURIComponent(key))).json();
      ch.item = item;
      this.npcChallenges[key] = ch;
    }
    say(`The ${this.itemLabel(item)}? ${ch.line}`);
    this.riddleBox.innerText = `${ch.line}\n(win them over — type what you'd say)`;
    this.riddleBox.style.display = 'block';
  }

  async talkToNpc(key) {
    this.activeNpc = { key };
    const ch = this.npcChallenges[key];
    if (ch) {
      this.riddleBox.innerText = `${ch.line}\n(win them over — type what you'd say)`;
      this.riddleBox.style.display = 'block';
    } else {
      this.riddleBox.style.display = 'none';
    }
    this.openChat();
  }

  async handleNpcMessage(key, text) {
    const npc = this.npcs.find((n) => n.texture.key === key);
    const say = (t) => { if (npc) this.npcSay(npc, t); };
    this.riddleBox.style.display = 'none';
    const active = this.npcChallenges[key];
    try {
      // 1) Trying to win over a villager whose challenge is open
      if (active) {
        const r = await (
          await fetch(
            'judge?npc=' + encodeURIComponent(key) +
              '&mood=' + encodeURIComponent(active.mood) +
              '&text=' + encodeURIComponent(text)
          )
        ).json();
        if (r.correct) {
          this.addItem(active.item);
          delete this.npcChallenges[key];
          this.floatText(`Earned ${this.itemLabel(active.item)}!`);
          this.updateBanner();
        }
        say(r.line);
        this.activeNpc = null;
        return;
      }

      // 2) Discovery: the player asks about treasures / recipes / who holds what
      const lower = text.toLowerCase();
      const item = this.matchTreasure(lower);
      const reward = this.matchReward(lower);
      if (item) {
        const g = this.quest.guardians[item];
        if (this.inventory[item] > 0) {
          say(`You've already won the ${this.itemLabel(item)}.`);
        } else if (g === key) {
          await this.poseChallenge(key, item, say);
        } else {
          say(`The ${this.itemLabel(item)}? You'll have to win that from ${this.quest.npc_names[item]} — go see them.`);
        }
      } else if (reward) {
        const parts = reward.items
          .map((it) => `${this.itemLabel(it)} (from ${this.quest.npc_names[it]})`)
          .join(' and ');
        say(`The ${reward.name} needs ${parts}.`);
      } else if (/quest|craft|make|need|help|what|who|where|give|item|treasure|want/.test(lower)) {
        const mine = this.itemsGuardedBy(key);
        if (mine.length) {
          await this.poseChallenge(key, mine[0], say);
        } else {
          const need = this.neededItems();
          if (need.length) {
            say(`I've nothing to give, friend. Seek ${this.quest.npc_names[need[0]]} for the ${this.itemLabel(need[0])}.`);
          } else {
            say(`You've gathered everything — off to the craft table with you!`);
          }
        }
      } else {
        // 3) Free conversation
        const r = await (
          await fetch('chat?npc=' + encodeURIComponent(key) + '&text=' + encodeURIComponent(text))
        ).json();
        say(r.line);
      }
    } catch (err) {
      /* network hiccup — ignore */
    }
    this.activeNpc = null;
  }

  npcSay(npc, text) {
    if (npc.bubble) npc.bubble.destroy();
    npc.bubble = this.makeSpeechBubble(npc.x, npc.y - 125, text);
    npc.bubble.setVisible(true);
    this.time.delayedCall(4000, () => {
      if (npc.bubble) npc.bubble.destroy();
      npc.bubble = this.makeSpeechBubble(npc.x, npc.y - 125, npc.greeting);
    });
  }

  // ---------- Inventory & crafting ----------

  buildInventoryUI() {
    // Hotbar: 5 slots, always visible bottom-left
    this.hotbar = this.add.container(16, HEIGHT - 78).setScrollFactor(0).setDepth(50);
    // Inventory panel (toggled with I)
    this.invPanel = this.add.container(WIDTH / 2, HEIGHT / 2 - 40).setScrollFactor(0).setDepth(55).setVisible(false);
    // Craft panel (opened at the craft table)
    this.craftPanel = this.add.container(WIDTH / 2, HEIGHT / 2 - 40).setScrollFactor(0).setDepth(55).setVisible(false);
    this.refreshUI();
  }

  addItem(item, n = 1) {
    this.inventory[item] = (this.inventory[item] || 0) + n;
    this.refreshUI();
  }

  canCraft(craftObj) {
    return craftObj && !this.craftedIds[craftObj.id] &&
      craftObj.items.every((item) => (this.inventory[item] || 0) > 0);
  }

  craft(craftObj) {
    if (!this.canCraft(craftObj)) return;
    craftObj.items.forEach((item) => {
      this.inventory[item] -= 1;
      if (this.inventory[item] <= 0) delete this.inventory[item];
    });
    this.craftedIds[craftObj.id] = true;
    this.addItem(craftObj.result);
    this.floatText(`Crafted ${craftObj.icon || ''} ${craftObj.name}!`);
    this.refreshUI();
    this.updateBanner();
    const allDone = this.quest.crafts.every((c) => this.craftedIds[c.id]);
    if (allDone) {
      const lvl = this.level;
      this.time.delayedCall(700, () =>
        this.showOverlay(
          `🌳 Level ${lvl} complete!`,
          `You crafted everything, Finn.\nLevel ${lvl + 1}: ${lvl + 1} item(s) to craft.`,
          'Next Level',
          () => this.startQuest(lvl + 1)
        )
      );
    }
  }

  showOverlay(title, message, btnLabel, onClick) {
    this.input.keyboard.enabled = false;
    this.closeChat();
    if (this.craftOpen) {
      this.craftOpen = false;
      this.craftPanel.setVisible(false);
    }
    if (!this.overlay) {
      this.overlay = document.createElement('div');
      Object.assign(this.overlay.style, {
        position: 'fixed',
        inset: '0',
        display: 'none',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '18px',
        background: 'rgba(12,10,6,0.82)',
        color: '#fff8e0',
        fontFamily: 'monospace',
        textAlign: 'center',
        zIndex: 30,
      });
      this.overlayTitle = document.createElement('div');
      this.overlayTitle.style.fontSize = '32px';
      this.overlayMsg = document.createElement('div');
      Object.assign(this.overlayMsg.style, { fontSize: '18px', lineHeight: '1.5', whiteSpace: 'pre-line' });
      this.overlayBtn = document.createElement('button');
      Object.assign(this.overlayBtn.style, {
        marginTop: '6px',
        padding: '12px 28px',
        fontSize: '18px',
        fontFamily: 'monospace',
        color: '#1a140a',
        background: '#c9a24b',
        border: 'none',
        borderRadius: '10px',
        cursor: 'pointer',
      });
      this.overlay.append(this.overlayTitle, this.overlayMsg, this.overlayBtn);
      document.body.appendChild(this.overlay);
    }
    this.overlayTitle.innerText = title;
    this.overlayMsg.innerText = message;
    this.overlayBtn.innerText = btnLabel;
    this.overlayBtn.onclick = () => {
      this.overlay.style.display = 'none';
      this.input.keyboard.enabled = true;
      this.input.keyboard.resetKeys();
      onClick();
    };
    this.overlay.style.display = 'flex';
  }

  // Floating pickup text above the boy
  floatText(message) {
    const t = this.add
      .text(this.hero.x, this.hero.y - 130, message, {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffffaa',
        stroke: '#222222',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(50);
    this.tweens.add({
      targets: t,
      y: t.y - 50,
      alpha: 0,
      duration: 1400,
      ease: 'Quad.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  // Icon helper: emoji for crafted rewards, sprite art for collectable ingredients
  makeIcon(x, y, item, size) {
    if (ITEM_ICONS[item]) {
      return this.add.text(x, y, ITEM_ICONS[item], { fontSize: `${size}px` }).setOrigin(0.5);
    }
    if (this.textures.exists(`c_${item}`)) {
      const img = this.add.image(x, y, `c_${item}`);
      this.textures.get(`c_${item}`).setFilter(Phaser.Textures.FilterMode.NEAREST);
      img.setScale(size / Math.max(img.width, img.height));
      return img;
    }
    return this.add.text(x, y, item, { fontSize: `${Math.round(size * 0.5)}px` }).setOrigin(0.5);
  }

  itemLabel(item) {
    if (this.quest && this.quest.labels && this.quest.labels[item]) return this.quest.labels[item];
    return item.replace(/_/g, ' ');
  }

  refreshUI() {
    const entries = Object.entries(this.inventory);

    // Hotbar
    this.hotbar.removeAll(true);
    const SLOT = 62;
    const PAD = 6;
    for (let i = 0; i < 5; i++) {
      this.hotbar.add(this.add.image(i * (SLOT + PAD), 0, 'invSlot').setOrigin(0).setDisplaySize(SLOT, SLOT));
    }
    entries.slice(0, 5).forEach(([item, count], i) => {
      const cx = i * (SLOT + PAD) + SLOT / 2;
      this.hotbar.add(this.makeIcon(cx, SLOT / 2, item, SLOT - 16));
      this.hotbar.add(
        this.add.text(cx + SLOT / 2 - 6, SLOT - 8, `${count}`, {
          fontFamily: 'monospace', fontSize: '16px', color: '#fff', stroke: '#000', strokeThickness: 3,
        }).setOrigin(1)
      );
    });

    // Inventory panel
    this.invPanel.removeAll(true);
    const ig = this.add.graphics();
    ig.fillStyle(0x222233, 0.92);
    ig.lineStyle(2, 0xffffff, 0.8);
    ig.fillRoundedRect(-200, -110, 400, 220, 12);
    ig.strokeRoundedRect(-200, -110, 400, 220, 12);
    this.invPanel.add(ig);
    for (let i = 0; i < 10; i++) {
      this.invPanel.add(
        this.add
          .image(-180 + (i % 5) * 74, -60 + Math.floor(i / 5) * 74, 'invSlot')
          .setOrigin(0)
          .setDisplaySize(64, 64)
      );
    }
    this.invPanel.add(
      this.add.text(0, -85, 'Inventory', { fontFamily: 'monospace', fontSize: '18px', color: '#fff' }).setOrigin(0.5)
    );
    entries.slice(0, 10).forEach(([item, count], i) => {
      const sx = -180 + (i % 5) * 74 + 32;
      const sy = -60 + Math.floor(i / 5) * 74 + 32;
      this.invPanel.add(this.makeIcon(sx, sy, item, 34));
      this.invPanel.add(
        this.add.text(sx + 26, sy + 26, `${count}`, {
          fontFamily: 'monospace', fontSize: '14px', color: '#fff', stroke: '#000', strokeThickness: 3,
        }).setOrigin(1)
      );
    });

    // Craft panel — one row per craftable item this level
    this.craftPanel.removeAll(true);
    const crafts = (this.quest && this.quest.crafts) || [];
    const ICON = 52;            // big ingredient icons
    const rowH = 76;
    const panelH = Math.max(140, 78 + crafts.length * rowH);
    const top = -panelH / 2;
    const cg = this.add.graphics();
    cg.fillStyle(0x332822, 0.94);
    cg.lineStyle(2, 0xffffff, 0.8);
    cg.fillRoundedRect(-270, top, 540, panelH, 12);
    cg.strokeRoundedRect(-270, top, 540, panelH, 12);
    this.craftPanel.add(cg);
    this.craftPanel.add(
      this.add.text(0, top + 20, 'Craft Table — press the number to craft', {
        fontFamily: 'monospace', fontSize: '16px', color: '#fff',
      }).setOrigin(0.5)
    );
    crafts.forEach((c, i) => {
      const cy = top + 60 + i * rowH;
      const done = this.craftedIds[c.id];
      const ok = this.canCraft(c);
      const color = done ? '#7fb37f' : ok ? '#aaffaa' : '#dddddd';

      this.craftPanel.add(
        this.add.text(-256, cy, done ? '✓' : `${i + 1})`, {
          fontFamily: 'monospace', fontSize: '20px', color,
        }).setOrigin(0, 0.5)
      );
      // ingredient icons (big) with ✓/✗
      c.items.forEach((it, j) => {
        const x = -190 + j * 80;
        const have = (this.inventory[it] || 0) > 0;
        const ic = this.makeIcon(x, cy, it, ICON);
        if (!have) ic.setAlpha(0.4);
        this.craftPanel.add(ic);
        this.craftPanel.add(
          this.add.text(x + ICON / 2 - 4, cy + ICON / 2 - 6, have ? '✓' : '✗', {
            fontFamily: 'monospace', fontSize: '16px', color: have ? '#7CFC00' : '#ff7777',
            stroke: '#000', strokeThickness: 3,
          }).setOrigin(0.5)
        );
        if (j < c.items.length - 1) {
          this.craftPanel.add(this.add.text(x + 40, cy, '+', { fontFamily: 'monospace', fontSize: '24px', color: '#fff' }).setOrigin(0.5));
        }
      });
      // arrow + reward
      this.craftPanel.add(this.add.text(-10, cy, '→', { fontFamily: 'monospace', fontSize: '24px', color: '#fff' }).setOrigin(0.5));
      this.craftPanel.add(this.add.text(40, cy, c.icon, { fontSize: `${ICON}px` }).setOrigin(0.5));
      this.craftPanel.add(
        this.add.text(90, cy, c.name, { fontFamily: 'monospace', fontSize: '16px', color }).setOrigin(0, 0.5)
      );
    });
  }

  // Flash 1-2 times, then wait 10-25s before the next strike
  scheduleLightning() {
    this.time.delayedCall(Phaser.Math.Between(10000, 25000), () => {
      const flash = (alpha, duration, onDone) => {
        this.lightningOverlay.setAlpha(alpha);
        this.tweens.add({
          targets: this.lightningOverlay,
          alpha: 0,
          duration,
          ease: 'Quad.easeOut',
          onComplete: onDone,
        });
      };
      flash(0.85, 140, () => {
        if (Math.random() < 0.6) {
          // quick second flicker
          this.time.delayedCall(90, () => flash(0.55, 200, () => this.scheduleLightning()));
        } else {
          this.scheduleLightning();
        }
      });
    });
  }

  openChat() {
    this.input.keyboard.enabled = false;
    this.hero.setVelocityX(0);
    this.chatInput.style.display = 'block';
    this.chatInput.value = '';
    this.chatInput.focus();
  }

  closeChat() {
    this.chatInput.style.display = 'none';
    if (this.riddleBox) this.riddleBox.style.display = 'none';
    this.chatInput.blur();
    this.input.keyboard.enabled = true;
    this.input.keyboard.resetKeys();
  }

  // Show the boy's message in a bubble for a few seconds
  showHeroBubble(message) {
    if (this.heroBubble) this.heroBubble.destroy();
    this.heroBubble = this.makeSpeechBubble(this.hero.x, this.hero.y - 115, message);
    this.heroBubble.setVisible(true);
    this.time.delayedCall(4000, () => {
      if (this.heroBubble) {
        this.heroBubble.destroy();
        this.heroBubble = null;
      }
    });
  }

  // Small speech bubble (hidden by default), anchored above a character
  makeSpeechBubble(x, y, message) {
    const MAX_W = 300;
    const text = this.add.text(0, -10, message, {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#222',
      align: 'center',
      wordWrap: { width: MAX_W, useAdvancedWrap: true },
    }).setOrigin(0.5, 1);

    const w = Math.min(text.width, MAX_W) + 24;
    const h = text.height + 16;
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 0.95);
    g.lineStyle(2, 0x222222, 1);
    g.fillRoundedRect(-w / 2, -h - 4, w, h, 8);
    g.strokeRoundedRect(-w / 2, -h - 4, w, h, 8);
    // tail
    g.fillTriangle(-6, -6, 6, -6, 0, 6);
    g.lineBetween(-6, -6, 0, 6);
    g.lineBetween(6, -6, 0, 6);

    const bubble = this.add.container(x, y, [g, text]);
    bubble.setDepth(20).setVisible(false);
    return bubble;
  }

  update() {
    const SPEED = 160;
    if (this.cursors.left.isDown) {
      this.hero.setVelocityX(-SPEED);
      this.hero.setFlipX(true);
      this.hero.anims.play('walk', true);
    } else if (this.cursors.right.isDown) {
      this.hero.setVelocityX(SPEED);
      this.hero.setFlipX(false);
      this.hero.anims.play('walk', true);
    } else {
      this.hero.setVelocityX(0);
      this.hero.anims.play('idle', true);
    }

    // NPCs face the boy when he's near; greet him when he's close
    let nearNpc = false;
    this.npcs.forEach((npc) => {
      const dist = Math.abs(this.hero.x - npc.x);
      if (dist < 350) {
        npc.setFlipX(this.hero.x < npc.x);
      }
      npc.bubble.setVisible(dist < 160);
      if (dist < 160) nearNpc = true;
    });

    const nearTable = Math.abs(this.hero.x - this.craftX) < 140;
    const chatClosed = this.chatInput.style.display === 'none';

    // Help hint (hidden while the chat input or craft panel is open)
    this.helpText.setText(nearTable ? 'Press E to craft' : 'Press E to talk');
    this.helpText.setVisible((nearNpc || nearTable) && chatClosed && !this.craftOpen);

    // E: open crafting at the table, otherwise chat with a nearby NPC
    if (Phaser.Input.Keyboard.JustDown(this.keyE)) {
      if (this.craftOpen) {
        this.craftOpen = false;
        this.craftPanel.setVisible(false);
      } else if (nearTable) {
        this.craftOpen = true;
        this.refreshUI();
        this.craftPanel.setVisible(true);
      } else if (nearNpc) {
        const npc = this.npcs.find((n) => Math.abs(this.hero.x - n.x) < 160);
        if (npc) this.talkToNpc(npc.texture.key);
      }
    }
    // Auto-close craft panel when walking away
    if (this.craftOpen && !nearTable) {
      this.craftOpen = false;
      this.craftPanel.setVisible(false);
    }
    // Craft a quest item with its number key while the panel is open
    if (this.craftOpen && this.quest) {
      this.quest.crafts.forEach((c, i) => {
        if (this.craftKeys[i] && Phaser.Input.Keyboard.JustDown(this.craftKeys[i])) this.craft(c);
      });
    }
    // I toggles the inventory panel
    if (Phaser.Input.Keyboard.JustDown(this.keyI)) {
      this.invOpen = !this.invOpen;
      this.invPanel.setVisible(this.invOpen);
    }
    if (this.heroBubble) {
      this.heroBubble.setPosition(this.hero.x, this.hero.y - 115);
    }

    // Background parallax driven by the camera
    const scrollX = this.cameras.main.scrollX;
    this.bg0.tilePositionX = (scrollX * 0.25) / this.bgScale;
    this.bg1.tilePositionX = (scrollX * 0.5) / this.bgScale;
  }
}

const config = {
  type: Phaser.AUTO,
  width: WIDTH,
  height: HEIGHT,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 600 },
      debug: false,
    },
  },
  scene: [GameScene],
};

new Phaser.Game(config);
