// FC Mobile 3D Arcade - Core Game File
// Handles Three.js rendering, 11v11 multiplayer coordination, AI bots, and Telegram WebApp integration

// Teams configuration
const TEAMS = {
    uzb: { name: "Uzbekistan", abbrev: "UZB", flag: "🇺🇿", primary: "#ffffff", secondary: "#0051ba", pattern: "stripes" },
    bra: { name: "Braziliya", abbrev: "BRA", flag: "🇧🇷", primary: "#ffdf00", secondary: "#009c3b", pattern: "collar" },
    arg: { name: "Argentina", abbrev: "ARG", flag: "🇦🇷", primary: "#74acdf", secondary: "#ffffff", pattern: "stripes" },
    fra: { name: "Fransiya", abbrev: "FRA", flag: "🇫🇷", primary: "#002395", secondary: "#ffffff", pattern: "sash" }
};

// Game Configuration Constants
const FIELD_LENGTH = 84;
const FIELD_WIDTH = 54;
const GOAL_WIDTH = 10;
const GOAL_HEIGHT = 4.2;

const Game = {
    // Three.js Core
    scene: null,
    camera: null,
    renderer: null,
    lights: {},
    goals: {},
    clock: null,

    // Entities
    pitch: null,
    ball: {
        mesh: null,
        radius: 0.45,
        pos: { x: 0, y: 0.45, z: 0 },
        vel: { x: 0, y: 0, z: 0 }
    },
    
    // Players (Captains)
    player: {
        mesh: null,
        radius: 0.8,
        height: 2.2,
        pos: { x: -12, y: 0, z: -4 },
        vel: { x: 0, y: 0, z: 0 },
        speed: 18,
        team: 'uzb',
        number: '10',
        name: 'Siz',
        facingDir: { x: 1, z: 0 }
    },
    opponent: {
        mesh: null,
        radius: 0.8,
        height: 2.2,
        pos: { x: 12, y: 0, z: 4 },
        vel: { x: 0, y: 0, z: 0 },
        speed: 18,
        team: 'bra',
        number: '7',
        name: 'Raqib',
        facingDir: { x: -1, z: 0 }
    },
    hostFriend: {
        mesh: null,
        radius: 0.8,
        height: 2.2,
        pos: { x: -14, y: 0, z: 8 },
        vel: { x: 0, y: 0, z: 0 },
        speed: 18,
        team: 'uzb',
        number: '11',
        name: 'Do\'st',
        facingDir: { x: 1, z: 0 }
    },
    guestFriend: {
        mesh: null,
        radius: 0.8,
        height: 2.2,
        pos: { x: 14, y: 0, z: -8 },
        vel: { x: 0, y: 0, z: 0 },
        speed: 18,
        team: 'bra',
        number: '9',
        name: 'Raqib do\'sti',
        facingDir: { x: -1, z: 0 }
    },

    // 2v2/11v11 Outfield Entities (9 bots per team in 2v2, 10 in standard 11v11)
    team1Bots: [], // Red/Host Team Bots
    team2Bots: [], // Blue/Guest Team Bots

    // Particle system
    particles: [],

    // Multiplayer WebSockets
    ws: null,
    isOnline: false,
    role: 'host', // 'host' (Player 1) or 'guest' (Player 2)
    roomId: null,
    opponentName: 'Raqib',
    syncTimer: 0,

    // Game state parameters
    gameState: 'MENU', // MENU, TEAM_SELECT, SETTINGS, MATCH_PLAYING, MATCH_GOAL, MATCH_END, PENALTY
    selectedPlayerTeam: 'uzb',
    selectedOpponentTeam: 'bra',
    difficulty: 'medium', // easy, medium, hard
    soundEnabled: true,
    crowdEnabled: true,
    matchDuration: 120, // seconds
    timer: 120,
    scores: { player: 0, opponent: 0 },
    stats: {
        possessionTicksPlayer: 0,
        possessionTicksOpponent: 0,
        shotsPlayer: 0,
        shotsOpponent: 0
    },

    // Input state
    keys: {},
    mouse: { worldPos: new THREE.Vector3() },
    aimGuideLine: null,
    penaltyReticle: null,

    // Penalty Shootout Variables
    penaltyTurn: 0,
    penaltyScores: { player: [], opponent: [] },
    penaltyState: 'AIMING', 
    penaltyKicker: 'player',
    penaltyAimPoint: new THREE.Vector3(),
    penaltyDiveDirection: '',
    penaltyShowTimer: 0,

    init() {
        this.clock = new THREE.Clock();

        // 1. Setup Three.js Renderer
        const container = document.getElementById('game-container');
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(this.renderer.domElement);

        // 2. Setup Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color('#030712');
        this.scene.fog = new THREE.FogExp2('#030712', 0.009);

        // 3. Setup Camera (Lower angle looking forward)
        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 1000);
        this.camera.position.set(0, 8, 26);
        this.camera.lookAt(0, 1.2, 0);

        // 4. Lights
        this.setupLights();

        // 5. Build Stadium Elements
        this.buildPitch();
        this.buildStadiumWalls();
        this.buildGoals(); 
        

        // 6. Build Entities
        this.buildBall();
        
        // 7. Bind Events & HTML UI Controls
        this.setupInputListeners();
        this.setupMenuHandlers();

        // 8. Telegram WebApp SDK Initialization
        this.initTelegramWebApp();

        // 9. Connect to WebSocket Matchmaking Server
        this.connectSocketServer();

        // 10. Start Rendering loop
        this.animate();

        // Adjust renderer on window resize
        window.addEventListener('resize', () => this.onWindowResize());
    },

    setupLights() {
        this.lights.ambient = new THREE.AmbientLight('#ffffff', 0.4);
        this.scene.add(this.lights.ambient);

        this.lights.dir = new THREE.DirectionalLight('#ffffff', 1.0);
        this.lights.dir.position.set(20, 40, 10);
        this.lights.dir.castShadow = true;
        this.lights.dir.shadow.mapSize.width = 1024;
        this.lights.dir.shadow.mapSize.height = 1024;
        this.lights.dir.shadow.camera.near = 0.5;
        this.lights.dir.shadow.camera.far = 150;
        
        const d = 50;
        this.lights.dir.shadow.camera.left = -d;
        this.lights.dir.shadow.camera.right = d;
        this.lights.dir.shadow.camera.top = d;
        this.lights.dir.shadow.camera.bottom = -d;

        this.scene.add(this.lights.dir);
    },

    buildPitch() {
        // Grass surface mesh
        const grassGeo = new THREE.PlaneGeometry(FIELD_LENGTH + 12, FIELD_WIDTH + 10);
        const pitchTexture = TextureGenerator.generatePitch(1024, 512);
        const grassMat = new THREE.MeshStandardMaterial({ 
            map: pitchTexture, 
            roughness: 0.9, 
            metalness: 0.1 
        });
        
        this.pitch = new THREE.Mesh(grassGeo, grassMat);
        this.pitch.rotation.x = -Math.PI / 2;
        this.pitch.receiveShadow = true;
        this.scene.add(this.pitch);
    },

    buildStadiumWalls() {
        // Glowing outline boundaries
        const outlineGeo = new THREE.BoxGeometry(FIELD_LENGTH, 0.1, FIELD_WIDTH);
        const edgeGeo = new THREE.EdgesGeometry(outlineGeo);
        const edgeMat = new THREE.LineBasicMaterial({ color: 0x00f3ff, linewidth: 2 });
        const wireframe = new THREE.LineSegments(edgeGeo, edgeMat);
        wireframe.position.y = 0.05;
        this.scene.add(wireframe);

        // Add electronic advertisement boards on back sides
        const boardW = FIELD_LENGTH + 8;
        const boardMat = new THREE.MeshStandardMaterial({ color: 0x0c101d, roughness: 0.5 });
        const boardGeo = new THREE.BoxGeometry(boardW, 1.2, 0.4);
        
        const backBoard = new THREE.Mesh(boardGeo, boardMat);
        backBoard.position.set(0, 0.6, -FIELD_WIDTH / 2 - 2);
        this.scene.add(backBoard);

        const frontBoard = new THREE.Mesh(boardGeo, boardMat);
        frontBoard.position.set(0, 0.6, FIELD_WIDTH / 2 + 2);
        this.scene.add(frontBoard);
    },

    buildGoals() {
        const createGoalMesh = (xPos, color) => {
            const goalGroup = new THREE.Group();
            const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
            const postRadius = 0.12;

            // Left Post
            const leftPostGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HEIGHT, 16);
            const leftPost = new THREE.Mesh(leftPostGeo, postMat);
            leftPost.position.set(0, GOAL_HEIGHT / 2, -GOAL_WIDTH / 2);
            leftPost.castShadow = true;
            goalGroup.add(leftPost);

            // Right Post
            const rightPost = leftPost.clone();
            rightPost.position.set(0, GOAL_HEIGHT / 2, GOAL_WIDTH / 2);
            goalGroup.add(rightPost);

            // Crossbar
            const crossbarGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_WIDTH, 16);
            const crossbar = new THREE.Mesh(crossbarGeo, postMat);
            crossbar.rotation.x = Math.PI / 2;
            crossbar.position.set(0, GOAL_HEIGHT, 0);
            crossbar.castShadow = true;
            goalGroup.add(crossbar);

            // Net (Transparent wireframe box)
            const netW = 3.0;
            const netGeo = new THREE.BoxGeometry(netW, GOAL_HEIGHT, GOAL_WIDTH);
            const netMat = new THREE.MeshBasicMaterial({ 
                color: 0xcccccc, 
                wireframe: true, 
                transparent: true, 
                opacity: 0.15 
            });
            const net = new THREE.Mesh(netGeo, netMat);
            const offset = (xPos > 0) ? netW / 2 : -netW / 2;
            net.position.set(offset, GOAL_HEIGHT / 2, 0);
            goalGroup.add(net);

            goalGroup.position.set(xPos, 0, 0);
            return goalGroup;
        };

        this.goals.left = createGoalMesh(-FIELD_LENGTH / 2, 0xffffff);
        this.goals.right = createGoalMesh(FIELD_LENGTH / 2, 0xffffff);
        this.scene.add(this.goals.left);
        this.scene.add(this.goals.right);
    },

    buildBall() {
        const ballGeo = new THREE.SphereGeometry(this.ball.radius, 32, 32);
        const ballTexture = TextureGenerator.generateBallTexture();
        const ballMat = new THREE.MeshStandardMaterial({
            map: ballTexture,
            roughness: 0.3,
            metalness: 0.1
        });
        this.ball.mesh = new THREE.Mesh(ballGeo, ballMat);
        this.ball.mesh.castShadow = true;
        this.scene.add(this.ball.mesh);
        this.resetBall();
    },

    // Dynamic 3D Human Player Model Builder
    createPlayerFigure(teamKey, numberText, isPlayer2 = false) {
        const team = TEAMS[teamKey] || TEAMS.uzb;
        const playerGroup = new THREE.Group();

        // 1. Torso (Jersey Box)
        const torsoGeo = new THREE.BoxGeometry(0.75, 1.0, 0.42);
        const bodyTexture = TextureGenerator.generateJerseyTexture(team.primary, team.secondary, team.pattern, numberText);
        const torsoMat = new THREE.MeshStandardMaterial({ map: bodyTexture, roughness: 0.5 });
        const torso = new THREE.Mesh(torsoGeo, torsoMat);
        torso.position.y = 0.95;
        torso.castShadow = true;
        torso.receiveShadow = true;
        playerGroup.add(torso);

        // 2. Head & Neck
        const neckGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.18, 16);
        const skinMat = new THREE.MeshStandardMaterial({ color: isPlayer2 ? 0xd2b48c : 0xffdbac, roughness: 0.6 }); // slight shade variance
        const neck = new THREE.Mesh(neckGeo, skinMat);
        neck.position.y = 1.55;
        playerGroup.add(neck);

        const headGeo = new THREE.SphereGeometry(0.34, 16, 16);
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.85;
        head.castShadow = true;
        playerGroup.add(head);

        // Face Details (Eyes & Nose)
        const eyeGeo = new THREE.SphereGeometry(0.04, 8, 8);
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        
        const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
        leftEye.position.set(-0.11, 1.9, 0.29);
        playerGroup.add(leftEye);

        const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
        rightEye.position.set(0.11, 1.9, 0.29);
        playerGroup.add(rightEye);

        const noseGeo = new THREE.BoxGeometry(0.05, 0.09, 0.08);
        const nose = new THREE.Mesh(noseGeo, skinMat);
        nose.position.set(0, 1.83, 0.32);
        playerGroup.add(nose);

        // Hair Box
        const hairGeo = new THREE.BoxGeometry(0.72, 0.2, 0.72);
        const hairColor = teamKey === 'uzb' ? 0x271912 : 0x0c0c0c;
        const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = 2.08;
        hair.castShadow = true;
        playerGroup.add(hair);

        // 3. Pivoted Arms (For swinging animations)
        const leftArmPivot = new THREE.Group();
        leftArmPivot.position.set(-0.48, 1.35, 0);
        
        const armGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.75, 16);
        const jerseySleeveMat = new THREE.MeshStandardMaterial({ color: team.primary, roughness: 0.5 });
        const armMesh = new THREE.Mesh(armGeo, jerseySleeveMat);
        armMesh.position.y = -0.32;
        armMesh.castShadow = true;
        leftArmPivot.add(armMesh);
        
        const handGeo = new THREE.SphereGeometry(0.085, 8, 8);
        const handMesh = new THREE.Mesh(handGeo, skinMat);
        handMesh.position.y = -0.72;
        leftArmPivot.add(handMesh);
        playerGroup.add(leftArmPivot);

        const rightArmPivot = new THREE.Group();
        rightArmPivot.position.set(0.48, 1.35, 0);
        
        const armMeshR = new THREE.Mesh(armGeo, jerseySleeveMat);
        armMeshR.position.y = -0.32;
        armMeshR.castShadow = true;
        rightArmPivot.add(armMeshR);

        const handMeshR = new THREE.Mesh(handGeo, skinMat);
        handMeshR.position.y = -0.72;
        rightArmPivot.add(handMeshR);
        playerGroup.add(rightArmPivot);

        // 4. Shorts
        const shortsGeo = new THREE.BoxGeometry(0.76, 0.32, 0.44);
        const shortsMat = new THREE.MeshStandardMaterial({ color: team.secondary, roughness: 0.6 });
        const shorts = new THREE.Mesh(shortsGeo, shortsMat);
        shorts.position.y = 0.35;
        playerGroup.add(shorts);

        // 5. Pivoted Legs (For running animations)
        const leftLegPivot = new THREE.Group();
        leftLegPivot.position.set(-0.22, 0.3, 0);
        
        const legGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.46, 16);
        const legMat = new THREE.MeshStandardMaterial({ color: team.secondary, roughness: 0.5 });
        const legMesh = new THREE.Mesh(legGeo, legMat);
        legMesh.position.y = -0.2;
        legMesh.castShadow = true;
        leftLegPivot.add(legMesh);

        // Socks
        const sockGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.28, 16);
        const sockMat = new THREE.MeshStandardMaterial({ color: team.primary, roughness: 0.6 });
        const sock = new THREE.Mesh(sockGeo, sockMat);
        sock.position.y = -0.52;
        leftLegPivot.add(sock);

        // Shoe
        const shoeGeo = new THREE.BoxGeometry(0.16, 0.13, 0.38);
        const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
        const shoe = new THREE.Mesh(shoeGeo, shoeMat);
        shoe.position.set(0, -0.66, 0.08);
        shoe.castShadow = true;
        leftLegPivot.add(shoe);
        playerGroup.add(leftLegPivot);

        const rightLegPivot = new THREE.Group();
        rightLegPivot.position.set(0.22, 0.3, 0);

        const legMeshR = new THREE.Mesh(legGeo, legMat);
        legMeshR.position.y = -0.2;
        legMeshR.castShadow = true;
        rightLegPivot.add(legMeshR);

        const sockR = new THREE.Mesh(sockGeo, sockMat);
        sockR.position.y = -0.52;
        rightLegPivot.add(sockR);

        const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
        shoeR.position.set(0, -0.66, 0.08);
        shoeR.castShadow = true;
        rightLegPivot.add(shoeR);
        playerGroup.add(rightLegPivot);

        // Save pivots inside user data
        playerGroup.userData = {
            leftArm: leftArmPivot,
            rightArm: rightArmPivot,
            leftLeg: leftLegPivot,
            rightLeg: rightLegPivot,
            animTimer: 0
        };

        return playerGroup;
    },

    // 11v11 Team Assembler
    buildPlayers() {
        // Clear old meshes
        if (this.player.mesh) this.scene.remove(this.player.mesh);
        if (this.opponent.mesh) this.scene.remove(this.opponent.mesh);
        if (this.hostFriend.mesh) this.scene.remove(this.hostFriend.mesh);
        if (this.guestFriend.mesh) this.scene.remove(this.guestFriend.mesh);
        
        this.team1Bots.forEach(bot => this.scene.remove(bot.mesh));
        this.team2Bots.forEach(bot => this.scene.remove(bot.mesh));
        
        this.team1Bots = [];
        this.team2Bots = [];

        // 1. Spawning Team 1 Captain (Player 1)
        this.player.mesh = this.createPlayerFigure(this.selectedPlayerTeam, '10', false);
        this.scene.add(this.player.mesh);

        // 2. Spawning Team 1 Friend (Player 2)
        this.hostFriend.mesh = this.createPlayerFigure(this.selectedPlayerTeam, '11', false);
        this.scene.add(this.hostFriend.mesh);

        // 3. Spawning Team 2 Captain (Player 3 / Guest)
        this.opponent.mesh = this.createPlayerFigure(this.selectedOpponentTeam, '7', true);
        this.scene.add(this.opponent.mesh);

        // 4. Spawning Team 2 Friend (Player 4 / Guest Friend)
        this.guestFriend.mesh = this.createPlayerFigure(this.selectedOpponentTeam, '9', true);
        this.scene.add(this.guestFriend.mesh);

        // Formations definitions: Goalkeeper, 4 Defenders, 3 Midfielders, 1 Forward (Total 9 bots per team in 2v2)
        const team1Setup = [
            { role: 'gk', num: '1',  base: { x: -FIELD_LENGTH/2 + 2.5, z: 0 } },
            { role: 'def', num: '2', base: { x: -FIELD_LENGTH/3, z: -15 } },
            { role: 'def', num: '3', base: { x: -FIELD_LENGTH/3, z: -5 } },
            { role: 'def', num: '4', base: { x: -FIELD_LENGTH/3, z: 5 } },
            { role: 'def', num: '5', base: { x: -FIELD_LENGTH/3, z: 15 } },
            { role: 'mid', num: '6', base: { x: -FIELD_LENGTH/6, z: -12 } },
            { role: 'mid', num: '8', base: { x: -FIELD_LENGTH/6, z: 12 } },
            { role: 'mid', num: '14', base: { x: -FIELD_LENGTH/7, z: 4 } },
            { role: 'fwd', num: '9',  base: { x: -FIELD_LENGTH/12, z: 6 } }
        ];

        const team2Setup = [
            { role: 'gk', num: '1',  base: { x: FIELD_LENGTH/2 - 2.5, z: 0 } },
            { role: 'def', num: '2', base: { x: FIELD_LENGTH/3, z: -15 } },
            { role: 'def', num: '3', base: { x: FIELD_LENGTH/3, z: -5 } },
            { role: 'def', num: '4', base: { x: FIELD_LENGTH/3, z: 5 } },
            { role: 'def', num: '5', base: { x: FIELD_LENGTH/3, z: 15 } },
            { role: 'mid', num: '6', base: { x: FIELD_LENGTH/6, z: -12 } },
            { role: 'mid', num: '8', base: { x: FIELD_LENGTH/6, z: 12 } },
            { role: 'mid', num: '11', base: { x: FIELD_LENGTH/7, z: -4 } },
            { role: 'mid', num: '14', base: { x: FIELD_LENGTH/7, z: 4 } }
        ];

        // 3. Assemble Team 1 Bots
        team1Setup.forEach(config => {
            const botMesh = this.createPlayerFigure(this.selectedPlayerTeam, config.num, false);
            this.scene.add(botMesh);
            
            this.team1Bots.push({
                mesh: botMesh,
                pos: { x: config.base.x, y: 0, z: config.base.z },
                vel: { x: 0, y: 0, z: 0 },
                basePos: config.base,
                role: config.role,
                number: config.num,
                facingDir: { x: 1, z: 0 }
            });
        });

        // 4. Assemble Team 2 Bots
        team2Setup.forEach(config => {
            const botMesh = this.createPlayerFigure(this.selectedOpponentTeam, config.num, true);
            this.scene.add(botMesh);

            this.team2Bots.push({
                mesh: botMesh,
                pos: { x: config.base.x, y: 0, z: config.base.z },
                vel: { x: 0, y: 0, z: 0 },
                basePos: config.base,
                role: config.role,
                number: config.num,
                facingDir: { x: -1, z: 0 }
            });
        });

        this.resetPlayers();
    },

    resetBall() {
        this.ball.pos = { x: 0, y: 0.45, z: 0 };
        this.ball.vel = { x: 0, y: 0, z: 0 };
        if (this.ball.mesh) {
            this.ball.mesh.position.set(0, 0.45, 0);
            this.ball.mesh.rotation.set(0, 0, 0);
        }
    },

    resetPlayers() {
        // Captain positions
        this.player.pos = { x: -12, y: 0, z: -4 };
        this.player.vel = { x: 0, y: 0, z: 0 };
        if (this.player.mesh) {
            this.player.mesh.position.set(this.player.pos.x, 0, this.player.pos.z);
            this.player.mesh.rotation.y = Math.PI / 2;
        }

        this.hostFriend.pos = { x: -14, y: 0, z: 8 };
        this.hostFriend.vel = { x: 0, y: 0, z: 0 };
        if (this.hostFriend.mesh) {
            this.hostFriend.mesh.position.set(this.hostFriend.pos.x, 0, this.hostFriend.pos.z);
            this.hostFriend.mesh.rotation.y = Math.PI / 2;
        }

        this.opponent.pos = { x: 12, y: 0, z: 4 };
        this.opponent.vel = { x: 0, y: 0, z: 0 };
        if (this.opponent.mesh) {
            this.opponent.mesh.position.set(this.opponent.pos.x, 0, this.opponent.pos.z);
            this.opponent.mesh.rotation.y = -Math.PI / 2;
        }

        this.guestFriend.pos = { x: 14, y: 0, z: -8 };
        this.guestFriend.vel = { x: 0, y: 0, z: 0 };
        if (this.guestFriend.mesh) {
            this.guestFriend.mesh.position.set(this.guestFriend.pos.x, 0, this.guestFriend.pos.z);
            this.guestFriend.mesh.rotation.y = -Math.PI / 2;
        }

        // Reset all AI bots to default base positions
        this.team1Bots.forEach(bot => {
            bot.pos.x = bot.basePos.x;
            bot.pos.z = bot.basePos.z;
            bot.vel = { x: 0, y: 0, z: 0 };
            bot.mesh.position.set(bot.pos.x, 0, bot.pos.z);
            bot.mesh.rotation.y = Math.PI / 2;
        });

        this.team2Bots.forEach(bot => {
            bot.pos.x = bot.basePos.x;
            bot.pos.z = bot.basePos.z;
            bot.vel = { x: 0, y: 0, z: 0 };
            bot.mesh.position.set(bot.pos.x, 0, bot.pos.z);
            bot.mesh.rotation.y = -Math.PI / 2;
        });
    },

    // Keyboard & Raycasting Listeners
    setupInputListeners() {
        window.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();
            this.keys[key] = true;

            if (this.gameState === 'MATCH_PLAYING') {
                if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(e.key)) {
                    e.preventDefault();
                }

                // Generalized kick trigger
                if (e.key === ' ' || key === 'y' || key === 'o' || e.key === 'Shift') {
                    let controlledPlayer = null;
                    if (this.role === 'host') controlledPlayer = this.player;
                    else if (this.role === 'host_friend') controlledPlayer = this.hostFriend;
                    else if (this.role === 'guest') controlledPlayer = this.opponent;
                    else if (this.role === 'guest_friend') controlledPlayer = this.guestFriend;

                    if (controlledPlayer) {
                        if (this.isOnline && this.role !== 'host') {
                            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                                this.ws.send(JSON.stringify({
                                    type: 'sync_input',
                                    playerPos: controlledPlayer.pos,
                                    playerRot: controlledPlayer.mesh ? controlledPlayer.mesh.rotation.y : 0,
                                    kickEvent: true
                                }));
                            }
                        } else {
                            this.performPlayerKick(controlledPlayer, controlledPlayer.team === 'uzb' ? 0x00f3ff : 0xff0055);
                        }
                    }
                }
            }

            // Goalie dive triggers in Penalty Shootout
            if (this.gameState === 'PENALTY' && this.penaltyKicker === 'opponent' && this.penaltyState === 'GOALIE_WAIT') {
                if (key === 'a' || e.key === 'ArrowLeft') this.triggerGoalieDive('left');
                else if (key === 's' || e.key === 'ArrowDown') this.triggerGoalieDive('center');
                else if (key === 'd' || e.key === 'ArrowRight') this.triggerGoalieDive('right');
            }
        });

        window.addEventListener('keyup', (e) => {
            const key = e.key.toLowerCase();
            this.keys[key] = false;
        });

        window.addEventListener('mousedown', (e) => {
            if (this.gameState !== 'PENALTY' || this.penaltyKicker !== 'player' || this.penaltyState !== 'AIMING') return;

            const normalizedX = (e.clientX / window.innerWidth) * 2 - 1;
            const goalZ = normalizedX * (GOAL_WIDTH / 2 - 0.8);
            const direction = new THREE.Vector3(-1, 0, 0);
            direction.z = goalZ - this.ball.pos.z;
            direction.normalize();

            const speed = 28;
            this.ball.vel.x = direction.x * speed;
            this.ball.vel.z = direction.z * speed;
            this.ball.vel.y = 2.2;
            this.ball.pos.y = this.ball.radius;
            this.penaltyState = 'SHOT_TAKEN';

            const diveDir = Math.abs(goalZ) < 2.0 ? 'center' : (goalZ < 0 ? 'left' : 'right');
            this.penaltyDiveDirection = diveDir;
            this.triggerGoalieDive(['left','center','right'][Math.floor(Math.random() * 3)], 'player');

            const prompt = document.getElementById('penalty-action-prompt');
            if (prompt) prompt.innerText = "Zarba berildi! Darvozabonga qarshi...";
        });
    },

    // Web Telegram SDK loader
    initTelegramWebApp() {
        const tg = window.Telegram?.WebApp;
        if (tg) {
            tg.ready();
            tg.expand();
            
            // Get user nickname automatically
            const user = tg.initDataUnsafe?.user;
            if (user) {
                const name = user.username || user.first_name || '';
                const nickField = document.getElementById('player-nickname');
                if (nickField) nickField.value = name;
            }
        }
    },

    // Establish WebSocket Connection
    connectSocketServer() {
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : window.location.protocol === 'http:' ? 'ws:' : null;
        if (!wsProto || !window.location.host) {
            console.warn("WebSocket server not available in this environment.");
            return;
        }

        // Connect to current hostname/port
        const wsUrl = `${wsProto}//${window.location.host}`;
        
        try {
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log("WebSocket serveriga ulanish muvaffaqiyatli!");
                document.getElementById('connection-status-text').innerText = "Tarmoqqa Ulandi";

                // Auto join from URL query parameters
                const params = new URLSearchParams(window.location.search);
                const lobbyParam = params.get('lobby') || params.get('startapp');
                const roleParam = params.get('role');
                const nameParam = params.get('name') || '';

                if (lobbyParam) {
                    const nick = nameParam || document.getElementById('player-nickname').value.trim() || 'Raqib';
                    if (nameParam) {
                        document.getElementById('player-nickname').value = nameParam;
                    }
                    setTimeout(() => {
                        this.ws.send(JSON.stringify({
                            type: 'join_lobby',
                            roomId: lobbyParam,
                            name: nick,
                            role: roleParam
                        }));
                    }, 500);
                }
            };

            this.ws.onmessage = (event) => {
                const data = JSON.parse(event.data);
                this.handleSocketMessage(data);
            };

            this.ws.onclose = () => {
                console.warn("WebSocket server uzildi...");
                document.getElementById('connection-status-text').innerText = "Oflayn Rejim";
                this.isOnline = false;
            };

            this.ws.onerror = (err) => {
                console.error("WebSocket xatoligi:", err);
            };
        } catch(e) {
            console.error("Socket ulanish xatoligi:", e);
        }
    },

    handleSocketMessage(data) {
        switch (data.type) {
            // Received active servers from backend WebSocket
            case 'lobby_list':
                this.renderActiveLobbies(data.lobbies);
                break;

            // Host receives confirm that room is created
            case 'lobby_created':
                this.roomId = data.roomId;
                this.role = 'host';
                this.isOnline = true;
                
                document.getElementById('display-lobby-code').innerText = data.roomId;
                document.getElementById('slot-host-name').innerText = `${data.hostName} (Host)`;
                document.getElementById('slot-host-name').className = 'slot-name';
                document.getElementById('slot-host-friend-name').innerText = "Do'sti kutilmoqda...";
                document.getElementById('slot-host-friend-name').className = 'slot-name waiting';
                document.getElementById('slot-guest-name').innerText = "Guest kutilmoqda...";
                document.getElementById('slot-guest-name').className = 'slot-name waiting';
                document.getElementById('slot-guest-friend-name').innerText = "Do'sti kutilmoqda...";
                document.getElementById('slot-guest-friend-name').className = 'slot-name waiting';

                // Automatically add simulated friend to lobby if name entered
                const friendName = document.getElementById('friend-nickname').value.trim();
                if (friendName) {
                    // Send join request for friend after a tiny delay
                    setTimeout(() => {
                        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                            this.ws.send(JSON.stringify({
                                type: 'join_lobby',
                                roomId: this.roomId,
                                name: friendName,
                                role: 'host_friend'
                            }));
                        }
                    }, 800);
                }

                this.showScreen('waiting-lobby');
                break;

            // Opponent/Friend joined wait room
            case 'player_joined':
                this.isOnline = true;
                
                const state = data.lobbyState;
                document.getElementById('slot-host-name').innerText = state.hostName ? `${state.hostName} (Host)` : 'Kutilmoqda...';
                
                const hostFriendEl = document.getElementById('slot-host-friend-name');
                if (state.hostFriendName) {
                    hostFriendEl.innerText = state.hostFriendName;
                    hostFriendEl.classList.remove('waiting');
                } else {
                    hostFriendEl.innerText = "Do'sti kutilmoqda...";
                    hostFriendEl.classList.add('waiting');
                }

                const guestEl = document.getElementById('slot-guest-name');
                if (state.guestName) {
                    guestEl.innerText = state.guestName;
                    guestEl.classList.remove('waiting');
                } else {
                    guestEl.innerText = "Guest kutilmoqda...";
                    guestEl.classList.add('waiting');
                }

                const guestFriendEl = document.getElementById('slot-guest-friend-name');
                if (state.guestFriendName) {
                    guestFriendEl.innerText = state.guestFriendName;
                    guestFriendEl.classList.remove('waiting');
                } else {
                    guestFriendEl.innerText = "Do'sti kutilmoqda...";
                    guestFriendEl.classList.add('waiting');
                }

                // If this client just joined, update role
                const myName = document.getElementById('player-nickname').value.trim();
                if (data.playerName === myName) {
                    this.role = data.assignedRole;
                    document.getElementById('connection-status-text').innerText = `Online (${this.role.toUpperCase()})`;
                }

                this.player.name = state.hostName || 'Host';
                this.hostFriend.name = state.hostFriendName || "Do'st";
                this.opponent.name = state.guestName || 'Raqib';
                this.guestFriend.name = state.guestFriendName || "Raqib do'sti";

                document.getElementById('hud-player-name').innerText = `${this.player.name.toUpperCase()} & ${this.hostFriend.name.toUpperCase()}`;
                document.getElementById('hud-opponent-name').innerText = `${this.opponent.name.toUpperCase()} & ${this.guestFriend.name.toUpperCase()}`;

                // If lobby is full, start the match!
                if (state.hostName && state.hostFriendName && state.guestName && state.guestFriendName) {
                    this.showToast("BARCHA O'YINCHILAR ULANDI! MATCH BOSHLANMOQDA...", 2000);
                    setTimeout(() => {
                        this.startMatchOnline();
                    }, 1500);
                }
                break;

            // Host receives input events from Guest / Friends
            case 'sync_input':
                if (this.role === 'host') {
                    let targetPlayer = null;
                    if (data.senderRole === 'guest') targetPlayer = this.opponent;
                    else if (data.senderRole === 'host_friend') targetPlayer = this.hostFriend;
                    else if (data.senderRole === 'guest_friend') targetPlayer = this.guestFriend;

                    if (targetPlayer) {
                        targetPlayer.pos.x = data.playerPos.x;
                        targetPlayer.pos.z = data.playerPos.z;
                        if (targetPlayer.mesh) {
                            targetPlayer.mesh.rotation.y = data.playerRot;
                        }
                        if (data.kickEvent) {
                            this.performPlayerKick(targetPlayer, data.senderRole === 'host_friend' ? 0x00f3ff : 0xff0055);
                        }
                    }
                }
                break;

            // Guest/Friends receive synchronized ball/bot coordinates from Host
            case 'sync_state':
                if (this.role !== 'host') {
                    // Sync Ball
                    this.ball.pos.x = data.ball.pos.x;
                    this.ball.pos.y = data.ball.pos.y;
                    this.ball.pos.z = data.ball.pos.z;
                    this.ball.vel = data.ball.vel;

                    // Sync Players
                    this.player.pos.x = data.hostPlayer.pos.x;
                    this.player.pos.z = data.hostPlayer.pos.z;
                    if (this.player.mesh) this.player.mesh.rotation.y = data.hostPlayer.rot;

                    this.hostFriend.pos.x = data.hostFriend.pos.x;
                    this.hostFriend.pos.z = data.hostFriend.pos.z;
                    if (this.hostFriend.mesh) this.hostFriend.mesh.rotation.y = data.hostFriend.rot;

                    this.opponent.pos.x = data.guestPlayer.pos.x;
                    this.opponent.pos.z = data.guestPlayer.pos.z;
                    if (this.opponent.mesh) this.opponent.mesh.rotation.y = data.guestPlayer.rot;

                    this.guestFriend.pos.x = data.guestFriend.pos.x;
                    this.guestFriend.pos.z = data.guestFriend.pos.z;
                    if (this.guestFriend.mesh) this.guestFriend.mesh.rotation.y = data.guestFriend.rot;

                    // Sync Team 1 Bots
                    data.bots1.forEach((bData, idx) => {
                        const bot = this.team1Bots[idx];
                        if (bot) {
                            bot.pos.x = bData.pos.x;
                            bot.pos.z = bData.pos.z;
                            if (bot.mesh) bot.mesh.rotation.y = bData.rot;
                        }
                    });

                    // Sync Team 2 Bots
                    data.bots2.forEach((bData, idx) => {
                        const bot = this.team2Bots[idx];
                        if (bot) {
                            bot.pos.x = bData.pos.x;
                            bot.pos.z = bData.pos.z;
                            if (bot.mesh) bot.mesh.rotation.y = bData.rot;
                        }
                    });
                }
                break;

            // Game over / quit messages
            case 'game_event':
                if (data.event === 'goal') {
                    this.triggerMatchGoal(data.scorer);
                } else if (data.event === 'whistle') {
                    this.timer = data.timer;
                    this.scores = data.scores;
                    document.getElementById('score-player').innerText = this.scores.player;
                    document.getElementById('score-opponent').innerText = this.scores.opponent;
                } else if (data.event === 'kick') {
                    AudioEngine.playKick(0.8);
                }
                break;

            case 'opponent_disconnected':
                this.showToast(data.message || "O'YINCHI TARMOQDAN UZILDI!", 2500);
                setTimeout(() => {
                    this.quitToMenu();
                }, 2000);
                break;

            case 'error':
                alert(data.message);
                break;
        }
    },

    // Renders active lobby connections (e.g. Ali va Botir serveriga ulanish)
    renderActiveLobbies(lobbies) {
        const container = document.getElementById('active-servers-container');
        container.innerHTML = '';

        const activeLobbies = lobbies.filter(l => l.status === 'waiting' || l.status === 'playing');

        if (activeLobbies.length === 0) {
            container.innerHTML = '<div class="no-servers">Hozircha faol serverlar yo\'q. Birinchi bo\'lib yarating!</div>';
            return;
        }

        activeLobbies.forEach(lobby => {
            const row = document.createElement('div');
            row.className = 'server-row';

            let desc = `${lobby.hostName} ning serveriga ulanish`;
            if (lobby.status === 'playing') {
                desc = `${lobby.hostName} vs ${lobby.guestName} serveriga ulanish`;
            }

            row.innerHTML = `
                <div class="server-info">
                    <span class="server-name">${desc}</span>
                    <span class="server-status ${lobby.status === 'playing' ? 'full' : ''}">${lobby.status === 'playing' ? 'O\'yin ketmoqda' : 'Kutish zali'}</span>
                </div>
                <button class="server-connect-btn" ${lobby.status === 'playing' ? 'disabled' : ''} data-lobby="${lobby.roomId}">Ulanish</button>
            `;

            const btn = row.querySelector('.server-connect-btn');
            if (btn) {
                btn.addEventListener('click', (e) => {
                    const id = e.target.getAttribute('data-lobby');
                    const nick = document.getElementById('player-nickname').value.trim() || 'Raqib';
                    
                    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                        this.ws.send(JSON.stringify({
                            type: 'join_lobby',
                            roomId: id,
                            name: nick
                        }));
                    }
                });
            }

            container.appendChild(row);
        });
    },

    // Simulated 2v2 Match offline entry
    startMatch2v2Simulated(p1, p2, p3, p4) {
        AudioEngine.init();
        this.isOnline = false;
        
        this.player.name = p1;
        this.hostFriend.name = p2;
        this.opponent.name = p3;
        this.guestFriend.name = p4;

        document.querySelectorAll('.menu-card').forEach(m => m.classList.add('hidden'));
        document.getElementById('game-hud').classList.remove('hidden');
        document.getElementById('connection-status-text').innerText = "Simulyatsiya (2 vs 2)";

        this.selectedPlayerTeam = 'uzb';
        this.selectedOpponentTeam = 'bra';
        
        this.buildPlayers();
        this.resetBall();

        document.getElementById('hud-player-name').innerText = `${this.player.name.toUpperCase()} & ${this.hostFriend.name.toUpperCase()}`;
        document.getElementById('hud-opponent-name').innerText = `${this.opponent.name.toUpperCase()} & ${this.guestFriend.name.toUpperCase()}`;
        document.getElementById('score-player').innerText = '0';
        document.getElementById('score-opponent').innerText = '0';
        this.scores = { player: 0, opponent: 0 };

        this.timer = this.matchDuration;
        document.getElementById('hud-time').innerText = this.formatTime(this.timer);
        document.getElementById('hud-period').innerText = "1-TAYM";

        this.camera.position.set(0, 8, 22);
        this.camera.lookAt(0, 1.2, 0);

        this.gameState = 'MATCH_KICKOFF';
        this.showToast('2 VS 2 KICK OFF', 2000);

        setTimeout(() => {
            AudioEngine.playWhistle(false);
            this.gameState = 'MATCH_PLAYING';
        }, 1500);
    },

    // Renders custom mail/inbox items in Pochta Panel
    renderPochtaInbox(items) {
        const container = document.getElementById('pochta-list-container');
        if (!container) return;
        
        container.innerHTML = '';
        if (items.length === 0) {
            container.innerHTML = '<div class="pochta-item empty">Pochta qutisi bo\'sh.</div>';
            return;
        }

        items.forEach(item => {
            const div = document.createElement('div');
            div.className = 'pochta-item';
            div.innerHTML = `
                <div class="pochta-title">📩 ${item.title}</div>
                <div class="pochta-desc">${item.desc}</div>
                ${item.action ? `<button class="pochta-connect-btn" id="btn-pochta-${item.id}">${item.actionText}</button>` : ''}
            `;
            container.appendChild(div);

            if (item.action) {
                const btn = div.querySelector(`#btn-pochta-${item.id}`);
                if (btn) {
                    btn.addEventListener('click', () => {
                        item.action();
                    });
                }
            }
        });
    },

    // Setup UI button triggers
    setupMenuHandlers() {
        // Friend Birlashish button handler
        document.getElementById('btn-add-friend').addEventListener('click', () => {
            const pName = document.getElementById('player-nickname').value.trim() || 'Ali';
            const fName = document.getElementById('friend-nickname').value.trim() || 'Sardor';
            
            document.getElementById('player-nickname').value = pName;
            document.getElementById('friend-nickname').value = fName;

            const teamDisplay = document.getElementById('team-info-display');
            if (teamDisplay) {
                teamDisplay.innerText = `Jamoangiz: ${pName} + ${fName} (Birlashtirildi)`;
            }

            this.showToast("JAMOA TUZILDI! 2 SECUNDDAN SO'NG TAKLIF KELADI...", 2500);

            // Generate Pochta invites
            setTimeout(() => {
                const mailItems = [
                    {
                        id: 1,
                        title: "Jamoa muvaffaqiyatli tuzildi",
                        desc: `Siz (${pName}) va do'stingiz (${fName}) bitta jamoa bo'ldingiz.`,
                        action: null
                    },
                    {
                        id: 2,
                        title: "Vali & Doston Jamoasidan Taklif",
                        desc: "Raqib Vali va Doston jamoasi server yaratdi! 2 vs 2 futbol jangi boshlashga ulaning.",
                        action: () => {
                            this.startMatch2v2Simulated(pName, fName, "Vali", "Doston");
                        },
                        actionText: "Serverga ulanish (2 vs 2)"
                    }
                ];
                this.renderPochtaInbox(mailItems);
            }, 1200);
        });

        // Create Lobby Button
        document.getElementById('btn-create-lobby').addEventListener('click', () => {
            const nick = document.getElementById('player-nickname').value.trim() || 'Ali';
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({
                    type: 'create_lobby',
                    name: nick
                }));
            } else {
                alert("Serverga ulanib bo'lmadi! Iltimos, server.js ni ishga tushiring.");
            }
        });

        // Cancel waiting lobby
        document.getElementById('btn-cancel-lobby').addEventListener('click', () => {
            this.quitToMenu();
        });

        // Telegram Share link logic (Clipboard fallback copy)
        document.getElementById('btn-invite-friend').addEventListener('click', () => {
            if (!this.roomId) return;
            
            // Invite link format: launches bot with lobby code and guest friend role
            const inviteLink = `${window.location.origin}/?lobby=${this.roomId}&role=host_friend&name=Do'stingiz`;

            navigator.clipboard.writeText(inviteLink).then(() => {
                this.showToast("DO'STNI CHAQIRISH HAVOLASI KO'CHIRILDI! UNI TELEGRAMDA ULASHING.", 2500);
            }).catch(err => {
                alert(`Ulanish Havolasi: ${inviteLink}`);
            });
            
            // If running inside Telegram, use share link menu
            const tg = window.Telegram?.WebApp;
            if (tg) {
                try {
                    const shareText = "Men bilan FC Mobile 3D o'yinida 2 vs 2 jang qil! ⚽";
                    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(shareText)}`);
                } catch(e) {}
            }
        });

        // 11v11 Offline mode
        document.getElementById('btn-offline-mode').addEventListener('click', () => {
            AudioEngine.init();
            this.isOnline = false;
            this.startMatchOffline();
        });

        // Shootout mini game
        document.getElementById('btn-shootout-mode').addEventListener('click', () => {
            AudioEngine.init();
            this.isOnline = false;
            this.startPenaltyShootout();
        });

        // Settings / Instructions handlers
        document.getElementById('btn-settings').addEventListener('click', () => {
            this.showScreen('settings-menu');
        });
        document.getElementById('btn-instructions').addEventListener('click', () => {
            this.showScreen('instructions-menu');
        });
        document.getElementById('btn-settings-back').addEventListener('click', () => {
            this.showScreen('main-menu');
        });
        document.getElementById('btn-instructions-back').addEventListener('click', () => {
            this.showScreen('main-menu');
        });

        // HUD pause button
        document.getElementById('btn-hud-pause').addEventListener('click', () => {
            if (this.gameState === 'MATCH_PLAYING' && !this.isOnline) {
                this.gameState = 'PAUSE';
                this.showScreen('pause-menu');
            }
        });
        document.getElementById('btn-resume').addEventListener('click', () => {
            this.gameState = 'MATCH_PLAYING';
            this.hideScreen('pause-menu');
        });
        document.getElementById('btn-restart').addEventListener('click', () => {
            this.hideScreen('pause-menu');
            this.startMatchOffline();
        });
        document.getElementById('btn-quit').addEventListener('click', () => {
            this.hideScreen('pause-menu');
            this.quitToMenu();
        });

        // Game over menu back buttons
        document.getElementById('btn-go-replay').addEventListener('click', () => {
            this.hideScreen('gameover-menu');
            if (this.gameState === 'PENALTY_END') {
                this.startPenaltyShootout();
            } else {
                if (this.isOnline) {
                    this.quitToMenu();
                } else {
                    this.startMatchOffline();
                }
            }
        });
        document.getElementById('btn-go-menu').addEventListener('click', () => {
            this.hideScreen('gameover-menu');
            this.quitToMenu();
        });

        // Audio options settings
        document.getElementById('setting-sound').addEventListener('change', (e) => {
            this.soundEnabled = e.target.checked;
            AudioEngine.toggleSound(this.soundEnabled);
        });
        document.getElementById('setting-crowd').addEventListener('change', (e) => {
            this.crowdEnabled = e.target.checked;
            AudioEngine.toggleCrowd(this.crowdEnabled);
        });
        document.getElementById('setting-duration').addEventListener('change', (e) => {
            this.matchDuration = parseInt(e.target.value);
        });
    },

    showScreen(id) {
        document.querySelectorAll('.menu-card').forEach(m => m.classList.add('hidden'));
        document.getElementById('game-hud').classList.add('hidden');
        document.getElementById('penalty-hud').classList.add('hidden');
        document.getElementById(id).classList.remove('hidden');
    },

    hideScreen(id) {
        document.getElementById(id).classList.add('hidden');
    },

    quitToMenu() {
        this.gameState = 'MENU';
        this.roomId = null;
        this.isOnline = false;
        this.role = 'host';
        
        // Re-connect / close rooms
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            // Close old connection, rebuild socket to list rooms clean
            this.ws.close();
            setTimeout(() => this.connectSocketServer(), 800);
        }

        this.showScreen('main-menu');
        this.camera.position.set(0, 8, 26);
        this.camera.lookAt(0, 1.2, 0);
    },

    // 11v11 OFFLINE MATCH START
    startMatchOffline() {
        document.querySelectorAll('.menu-card').forEach(m => m.classList.add('hidden'));
        document.getElementById('game-hud').classList.remove('hidden');

        document.getElementById('connection-status-text').innerText = "Lokal (AI-Bots)";
        
        // Spawn players
        this.selectedPlayerTeam = 'uzb';
        this.selectedOpponentTeam = 'bra';
        this.buildPlayers();
        this.resetBall();

        document.getElementById('hud-player-name').innerText = "UZBEKISTAN";
        document.getElementById('hud-opponent-name').innerText = "BRAZILIYA";
        document.getElementById('score-player').innerText = '0';
        document.getElementById('score-opponent').innerText = '0';
        this.scores = { player: 0, opponent: 0 };

        this.timer = this.matchDuration;
        document.getElementById('hud-time').innerText = this.formatTime(this.timer);
        document.getElementById('hud-period').innerText = "1-TAYM";

        this.camera.position.set(0, 8, 22);
        this.camera.lookAt(0, 1.2, 0);

        this.gameState = 'MATCH_KICKOFF';
        this.showToast('KICK OFF', 1500);

        setTimeout(() => {
            AudioEngine.playWhistle(false);
            this.gameState = 'MATCH_PLAYING';
        }, 1500);
    },

    // 11v11 ONLINE MULTIPLAYER MATCH START
    startMatchOnline() {
        document.querySelectorAll('.menu-card').forEach(m => m.classList.add('hidden'));
        document.getElementById('game-hud').classList.remove('hidden');

        document.getElementById('connection-status-text').innerText = `Online (${this.role.toUpperCase()})`;

        this.selectedPlayerTeam = 'uzb';
        this.selectedOpponentTeam = 'bra';
        this.buildPlayers();
        this.resetBall();

        this.scores = { player: 0, opponent: 0 };
        this.timer = this.matchDuration;

        this.camera.position.set(0, 8, 22);
        this.camera.lookAt(0, 1.2, 0);

        this.gameState = 'MATCH_KICKOFF';
        this.showToast('KICK OFF', 1500);

        setTimeout(() => {
            AudioEngine.playWhistle(false);
            this.gameState = 'MATCH_PLAYING';
        }, 1500);
    },

    // 3D PENALTY SHOOTOUT START
    startPenaltyShootout() {
        this.gameState = 'PENALTY';
        this.showScreen('penalty-hud');
        document.getElementById('penalty-hud').classList.remove('hidden');

        this.scores = { player: 0, opponent: 0 };
        this.selectedPlayerTeam = 'uzb';
        this.selectedOpponentTeam = 'bra';
        this.buildPlayers();
        this.resetBall();

        this.penaltyScores = { player: [], opponent: [] };
        this.penaltyTurn = 0;
        this.penaltyKicker = 'player';
        this.penaltyState = 'AIMING';
        this.penaltyDiveDirection = '';

        this.buildPenaltyStatusDots();
        this.setupPenaltyRound();
    },

    buildPenaltyStatusDots() {
        const pContainer = document.getElementById('penalty-shots-player');
        const oContainer = document.getElementById('penalty-shots-opponent');
        pContainer.innerHTML = '';
        oContainer.innerHTML = '';
        for (let i = 0; i < 5; i++) {
            const p = document.createElement('div'); p.className = 'shot-dot'; pContainer.appendChild(p);
            const o = document.createElement('div'); o.className = 'shot-dot'; oContainer.appendChild(o);
        }
    },

    updatePenaltyStatusDots() {
        const pDots = document.querySelectorAll('#penalty-shots-player .shot-dot');
        const oDots = document.querySelectorAll('#penalty-shots-opponent .shot-dot');
        this.penaltyScores.player.forEach((res, idx) => { if (pDots[idx]) pDots[idx].className = `shot-dot ${res}`; });
        this.penaltyScores.opponent.forEach((res, idx) => { if (oDots[idx]) oDots[idx].className = `shot-dot ${res}`; });
        document.getElementById('penalty-score-display').innerText = `Penaltilar: ${this.scores.player} - ${this.scores.opponent}`;
    },

    setupPenaltyRound() {
        this.resetBall();
        this.ball.vel = { x: 0, y: 0, z: 0 };
        this.penaltyDiveDirection = '';

        if (this.penaltyKicker === 'player') {
            document.getElementById('penalty-title').innerText = "Sizning zarbangiz";
            document.getElementById('penalty-action-prompt').innerText = "Darvozani mo'ljallab, sichqoncha bilan bosing...";
            this.ball.pos = { x: FIELD_LENGTH/2 - 12, y: this.ball.radius, z: 0 };
            this.player.pos = { x: FIELD_LENGTH/2 - 14, y: 0, z: 0 };
            this.opponent.pos = { x: FIELD_LENGTH/2 - 0.5, y: 0, z: 0 };
            this.player.facingDir = { x: -1, z: 0 };
            this.opponent.facingDir = { x: 1, z: 0 };
            this.penaltyState = 'AIMING';

            this.player.mesh.position.set(this.player.pos.x, 0, this.player.pos.z);
            this.opponent.mesh.position.set(this.opponent.pos.x, 0, this.opponent.pos.z);
            this.camera.position.set(FIELD_LENGTH/2 - 19, 3.5, 0);
            this.camera.lookAt(FIELD_LENGTH/2, 2, 0);
        } else {
            document.getElementById('penalty-title').innerText = "Raqib zarbasi";
            document.getElementById('penalty-action-prompt').innerText = "Darvozani mudofaa qiling!";
            this.ball.pos = { x: -FIELD_LENGTH/2 + 12, y: this.ball.radius, z: 0 };
            this.opponent.pos = { x: -FIELD_LENGTH/2 + 14, y: 0, z: 0 };
            this.player.pos = { x: -FIELD_LENGTH/2 + 0.5, y: 0, z: 0 };
            this.opponent.facingDir = { x: -1, z: 0 };
            this.player.facingDir = { x: 1, z: 0 };
            this.penaltyState = 'GOALIE_WAIT';

            this.player.mesh.position.set(this.player.pos.x, 0, this.player.pos.z);
            this.opponent.mesh.position.set(this.opponent.pos.x, 0, this.opponent.pos.z);
            this.camera.position.set(-FIELD_LENGTH/2 - 4, 3.8, 0);
            this.camera.lookAt(-FIELD_LENGTH/2 + 15, 1.5, 0);

            setTimeout(() => {
                if (this.penaltyState === 'GOALIE_WAIT') {
                    const tz = (Math.random() - 0.5) * (GOAL_WIDTH - 0.8);
                    const ty = Math.random() * (GOAL_HEIGHT - 0.8) + 0.4;
                    this.performAIPenaltyKick(new THREE.Vector3(-FIELD_LENGTH/2, ty, tz));
                }
            }, 2000);
        }

        this.player.mesh.rotation.y = Math.PI/2;
        this.opponent.mesh.rotation.y = -Math.PI/2;
        this.ball.mesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    },

    performAIPenaltyKick(target) {
        this.penaltyState = 'SHOT_TAKEN';
        AudioEngine.playKick(0.7);
        const dx = target.x - this.ball.pos.x;
        const dy = target.y - this.ball.pos.y;
        const dz = target.z - this.ball.pos.z;
        const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        const speed = 25;
        this.ball.vel.x = (dx/dist)*speed;
        this.ball.vel.y = (dy/dist)*speed + 1.2;
        this.ball.vel.z = (dz/dist)*speed;
        
        // Random player dive
        this.triggerGoalieDive(['left', 'center', 'right'][Math.floor(Math.random()*3)]);
    },

    triggerGoalieDive(dir, kicker = 'opponent') {
        this.penaltyDiveDirection = dir;
        this.penaltyState = 'GOALIE_DIVING';
        const goalieObj = (kicker === 'player') ? this.opponent : this.player;
        this.animateGoalieDive(goalieObj, dir);
        setTimeout(() => this.evaluatePenaltyResult(kicker, dir), 2000);
    },

    animateGoalieDive(goalieObj, dir) {
        const mesh = goalieObj.mesh;
        let targetZ = goalieObj.pos.z;
        let targetRot = 0;
        if (dir === 'left') { targetZ = -4.5; targetRot = Math.PI * 0.4; }
        else if (dir === 'right') { targetZ = 4.5; targetRot = -Math.PI * 0.4; }
        else { mesh.position.y = 0.8; setTimeout(() => mesh.position.y = 0, 300); }

        let step = 0;
        const anim = () => {
            step += 0.08;
            mesh.position.z += (targetZ - mesh.position.z) * 0.2;
            mesh.rotation.z += (targetRot - mesh.rotation.z) * 0.2;
            if (step < 1.0) requestAnimationFrame(anim);
        };
        anim();
    },

    evaluatePenaltyResult(kicker, diveDir) {
        let isGoal = false;
        const ballPos = this.ball.pos;
        const insideGoalPlane = ballPos.y < GOAL_HEIGHT && Math.abs(ballPos.z) < GOAL_WIDTH/2;

        if (kicker === 'player') {
            if (ballPos.x > FIELD_LENGTH/2 && insideGoalPlane) {
                const shotZone = Math.abs(ballPos.z) < 2.0 ? 'center' : (ballPos.z < 0 ? 'left' : 'right');
                isGoal = shotZone !== diveDir;
            }
        } else {
            if (ballPos.x < -FIELD_LENGTH/2 && insideGoalPlane) {
                const shotZone = Math.abs(ballPos.z) < 2.0 ? 'center' : (ballPos.z < 0 ? 'left' : 'right');
                isGoal = shotZone !== diveDir;
            }
        }

        if (isGoal) {
            AudioEngine.playGoalCheer();
            this.showToast('GOL!!!', 1200);
            this.spawnConfetti();
            if (kicker === 'player') { this.scores.player++; this.penaltyScores.player.push('goal'); }
            else { this.scores.opponent++; this.penaltyScores.opponent.push('goal'); }
        } else {
            this.showToast('SEYV!', 1200);
            if (kicker === 'player') this.penaltyScores.player.push('miss');
            else this.penaltyScores.opponent.push('miss');
        }

        this.player.mesh.rotation.set(0, Math.PI/2, 0);
        this.opponent.mesh.rotation.set(0, -Math.PI/2, 0);
        this.updatePenaltyStatusDots();

        setTimeout(() => {
            this.penaltyTurn++;
            this.penaltyKicker = (this.penaltyKicker === 'player') ? 'opponent' : 'player';
            if (this.penaltyTurn < 10) {
                this.setupPenaltyRound();
            } else {
                this.endPenaltyShootout();
            }
        }, 1500);
    },

    endPenaltyShootout() {
        this.showScreen('gameover-menu');
        this.gameState = 'PENALTY_END';
        const isWin = this.scores.player > this.scores.opponent;
        document.getElementById('gameover-title').innerText = isWin ? "G'ALABA!" : "MAG'LUBIYAT";
        document.getElementById('gameover-result').innerText = `Penaltilar: ${this.scores.player} - ${this.scores.opponent}`;
        document.getElementById('match-stats').classList.add('hidden');
    },

    // Generalized player kick logic
    performPlayerKick(playerObj, colorHex) {
        const dist = this.getDist2D(this.ball.pos, playerObj.pos);
        const limit = this.ball.radius + playerObj.radius;

        if (dist < limit + 0.65 && this.ball.pos.y < playerObj.height) {
            let dir = new THREE.Vector3(1, 0, 0);
            if (playerObj.facingDir) {
                dir.set(playerObj.facingDir.x, 0, playerObj.facingDir.z).normalize();
            }

            this.ball.vel.x = dir.x * 25;
            this.ball.vel.z = dir.z * 25;
            this.ball.vel.y = 3.8;

            this.ball.pos.x = playerObj.pos.x + dir.x * (limit + 0.1);
            this.ball.pos.z = playerObj.pos.z + dir.z * (limit + 0.1);

            if (playerObj.team === this.player.team) {
                this.stats.shotsPlayer++;
            } else {
                this.stats.shotsOpponent++;
            }

            this.spawnKickParticles(this.ball.pos, colorHex);
            AudioEngine.playKick(0.8);
            
            // Inform client online if host
            if (this.role === 'host') {
                this.sendGameEvent({ event: 'kick', playerRole: playerObj.number });
            }
        }
    },

    // Simple player AI logic (for missing player slots or offline AI)
    runSimplePlayerAI(playerObj, teamSide, dt) {
        const ball = this.ball;
        const distToBall = this.getDist2D(playerObj.pos, ball.pos);
        const limit = ball.radius + playerObj.radius;
        const isTeam1 = (teamSide === 'player');

        // Move towards ball
        const dx = ball.pos.x - playerObj.pos.x;
        const dz = ball.pos.z - playerObj.pos.z;
        const dist = Math.sqrt(dx*dx + dz*dz) || 1;

        playerObj.vel.x = (dx/dist) * playerObj.speed * 0.7;
        playerObj.vel.z = (dz/dist) * playerObj.speed * 0.7;
        
        playerObj.pos.x += playerObj.vel.x * dt;
        playerObj.pos.z += playerObj.vel.z * dt;
        Physics.constrainPlayerToField(playerObj, FIELD_LENGTH, FIELD_WIDTH);
        if (playerObj.mesh) {
            playerObj.mesh.position.set(playerObj.pos.x, 0, playerObj.pos.z);
            playerObj.mesh.rotation.y = Math.atan2(dx, dz);
        }
        playerObj.facingDir.x = dx/dist;
        playerObj.facingDir.z = dz/dist;

        // Kick ball if close
        if (distToBall < limit + 0.65) {
            this.performPlayerKick(playerObj, isTeam1 ? 0x00f3ff : 0xff0055);
        }
    },

    // Relays score and kickoff whistle events to guest
    sendGameEvent(payload) {
        if (this.isOnline && this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'game_event',
                ...payload
            }));
        }
    },

    showToast(text, duration = 1500) {
        const toast = document.getElementById('game-toast');
        toast.innerText = text;
        toast.className = 'toast-visible';
        setTimeout(() => toast.className = 'toast-hidden', duration);
    },

    // MAIN MATCH UPDATE LOOP
    updateMatch(dt) {
        // --- 1. HARAKATLAR (MOVEMENT CONTROLS) ---
        let controlledPlayer = null;
        if (this.role === 'host') controlledPlayer = this.player;
        else if (this.role === 'host_friend') controlledPlayer = this.hostFriend;
        else if (this.role === 'guest') controlledPlayer = this.opponent;
        else if (this.role === 'guest_friend') controlledPlayer = this.guestFriend;

        if (controlledPlayer) {
            let dx = 0, dz = 0;
            if (this.keys['w']) dz = -1;
            if (this.keys['s']) dz = 1;
            if (this.keys['a']) dx = -1;
            if (this.keys['d']) dx = 1;

            if (dx !== 0 || dz !== 0) {
                const mag = Math.sqrt(dx * dx + dz * dz);
                controlledPlayer.vel.x = (dx / mag) * controlledPlayer.speed;
                controlledPlayer.vel.z = (dz / mag) * controlledPlayer.speed;
                if (controlledPlayer.mesh) {
                    controlledPlayer.mesh.rotation.y = Math.atan2(dx, dz);
                }
                controlledPlayer.facingDir.x = dx / mag;
                controlledPlayer.facingDir.z = dz / mag;
            } else {
                controlledPlayer.vel.x = 0;
                controlledPlayer.vel.z = 0;
            }

            controlledPlayer.pos.x += controlledPlayer.vel.x * dt;
            controlledPlayer.pos.z += controlledPlayer.vel.z * dt;
            Physics.constrainPlayerToField(controlledPlayer, FIELD_LENGTH, FIELD_WIDTH);
            if (controlledPlayer.mesh) {
                controlledPlayer.mesh.position.set(controlledPlayer.pos.x, 0, controlledPlayer.pos.z);
            }

            // Non-host sends sync_input to host
            if (this.isOnline && this.role !== 'host') {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({
                        type: 'sync_input',
                        playerPos: controlledPlayer.pos,
                        playerRot: controlledPlayer.mesh ? controlledPlayer.mesh.rotation.y : 0,
                        kickEvent: false
                    }));
                }
            }
        }

        // If offline: control other players via alternate keys OR simple AI
        if (!this.isOnline) {
            // Player 2 (Host Friend) - TFGH keys
            let dx_hf = 0, dz_hf = 0;
            if (this.keys['t']) dz_hf = -1;
            if (this.keys['g']) dz_hf = 1;
            if (this.keys['f']) dx_hf = -1;
            if (this.keys['h']) dx_hf = 1;

            if (dx_hf !== 0 || dz_hf !== 0) {
                const mag = Math.sqrt(dx_hf * dx_hf + dz_hf * dz_hf);
                this.hostFriend.vel.x = (dx_hf / mag) * this.hostFriend.speed;
                this.hostFriend.vel.z = (dz_hf / mag) * this.hostFriend.speed;
                if (this.hostFriend.mesh) this.hostFriend.mesh.rotation.y = Math.atan2(dx_hf, dz_hf);
                this.hostFriend.facingDir.x = dx_hf / mag;
                this.hostFriend.facingDir.z = dz_hf / mag;
                this.hostFriend.pos.x += this.hostFriend.vel.x * dt;
                this.hostFriend.pos.z += this.hostFriend.vel.z * dt;
                Physics.constrainPlayerToField(this.hostFriend, FIELD_LENGTH, FIELD_WIDTH);
                if (this.hostFriend.mesh) this.hostFriend.mesh.position.set(this.hostFriend.pos.x, 0, this.hostFriend.pos.z);
            } else {
                this.runSimplePlayerAI(this.hostFriend, 'player', dt);
            }

            // Player 3 (Guest) - Arrow keys
            let dx_g = 0, dz_g = 0;
            if (this.keys['arrowup']) dz_g = -1;
            if (this.keys['arrowdown']) dz_g = 1;
            if (this.keys['arrowleft']) dx_g = -1;
            if (this.keys['arrowright']) dx_g = 1;

            if (dx_g !== 0 || dz_g !== 0) {
                const mag = Math.sqrt(dx_g * dx_g + dz_g * dz_g);
                this.opponent.vel.x = (dx_g / mag) * this.opponent.speed;
                this.opponent.vel.z = (dz_g / mag) * this.opponent.speed;
                if (this.opponent.mesh) this.opponent.mesh.rotation.y = Math.atan2(dx_g, dz_g);
                this.opponent.facingDir.x = dx_g / mag;
                this.opponent.facingDir.z = dz_g / mag;
                this.opponent.pos.x += this.opponent.vel.x * dt;
                this.opponent.pos.z += this.opponent.vel.z * dt;
                Physics.constrainPlayerToField(this.opponent, FIELD_LENGTH, FIELD_WIDTH);
                if (this.opponent.mesh) this.opponent.mesh.position.set(this.opponent.pos.x, 0, this.opponent.pos.z);
            } else {
                this.runSimplePlayerAI(this.opponent, 'opponent', dt);
            }

            // Player 4 (Guest Friend) - IJKL keys
            let dx_gf = 0, dz_gf = 0;
            if (this.keys['i']) dz_gf = -1;
            if (this.keys['k']) dz_gf = 1;
            if (this.keys['j']) dx_gf = -1;
            if (this.keys['l']) dx_gf = 1;

            if (dx_gf !== 0 || dz_gf !== 0) {
                const mag = Math.sqrt(dx_gf * dx_gf + dz_gf * dz_gf);
                this.guestFriend.vel.x = (dx_gf / mag) * this.guestFriend.speed;
                this.guestFriend.vel.z = (dz_gf / mag) * this.guestFriend.speed;
                if (this.guestFriend.mesh) this.guestFriend.mesh.rotation.y = Math.atan2(dx_gf, dz_gf);
                this.guestFriend.facingDir.x = dx_gf / mag;
                this.guestFriend.facingDir.z = dz_gf / mag;
                this.guestFriend.pos.x += this.guestFriend.vel.x * dt;
                this.guestFriend.pos.z += this.guestFriend.vel.z * dt;
                Physics.constrainPlayerToField(this.guestFriend, FIELD_LENGTH, FIELD_WIDTH);
                if (this.guestFriend.mesh) this.guestFriend.mesh.position.set(this.guestFriend.pos.x, 0, this.guestFriend.pos.z);
            } else {
                this.runSimplePlayerAI(this.guestFriend, 'opponent', dt);
            }
        }

        // --- 2. BOTS & EMPTY-SLOT AI UPDATE (Only calculated on Host side) ---
        if (this.role === 'host') {
            this.updateTeamBotsAI(this.team1Bots, 'player', dt);
            this.updateTeamBotsAI(this.team2Bots, 'opponent', dt);
            
            // If online and slots are empty, run AI for missing humans
            if (this.isOnline) {
                const params = new URLSearchParams(window.location.search);
                // Check if lobbyState names are populated (otherwise run AI)
                const hostFriendEl = document.getElementById('slot-host-friend-name');
                if (hostFriendEl && hostFriendEl.classList.contains('waiting')) {
                    this.runSimplePlayerAI(this.hostFriend, 'player', dt);
                }
                const guestEl = document.getElementById('slot-guest-name');
                if (guestEl && guestEl.classList.contains('waiting')) {
                    this.runSimplePlayerAI(this.opponent, 'opponent', dt);
                }
                const guestFriendEl = document.getElementById('slot-guest-friend-name');
                if (guestFriendEl && guestFriendEl.classList.contains('waiting')) {
                    this.runSimplePlayerAI(this.guestFriend, 'opponent', dt);
                }
            }

            // Resolve player-player & player-bot pushback collisions
            this.resolveCrowdCollisions();

            // Ball Physics
            Physics.updateBall(this.ball, dt);

            if (this.isThrowIn) {
                const halfW = FIELD_WIDTH / 2;
                if (Math.abs(this.ball.pos.z) < halfW - 2.5) {
                    this.isThrowIn = false;
                    this.throwInSide = '';
                }
            }

            // Contact dribble collisions
            Physics.resolveBallPlayerCollision(this.ball, this.player, false);
            Physics.resolveBallPlayerCollision(this.ball, this.hostFriend, false);
            Physics.resolveBallPlayerCollision(this.ball, this.opponent, false);
            Physics.resolveBallPlayerCollision(this.ball, this.guestFriend, false);
            this.team1Bots.forEach(bot => Physics.resolveBallPlayerCollision(this.ball, bot, false));
            this.team2Bots.forEach(bot => Physics.resolveBallPlayerCollision(this.ball, bot, false));

            // Goal checks
            Physics.checkBallBoundaries(
                this.ball, 
                FIELD_LENGTH, 
                FIELD_WIDTH, 
                GOAL_WIDTH, 
                GOAL_HEIGHT,
                (scorer) => this.onMatchGoalScored(scorer),
                () => {
                    AudioEngine.playPostHit();
                    this.spawnKickParticles(this.ball.pos, 0xffffff);
                },
                (type) => this.onBallOut(type)
            );
        }

        // Update ball visuals
        this.ball.mesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
        if (Math.abs(this.ball.vel.x) + Math.abs(this.ball.vel.z) > 0.1) {
            this.ball.mesh.rotation.z -= this.ball.vel.x * dt * 1.5;
            this.ball.mesh.rotation.x += this.ball.vel.z * dt * 1.5;
        }

        // --- 3. DYNAMIC CAMERA FOLLOW (Centers on both players and the ball) ---
        const centerX = (this.player.pos.x + this.opponent.pos.x + this.ball.pos.x) / 3;
        const centerZ = (this.player.pos.z + this.opponent.pos.z + this.ball.pos.z) / 3;
        
        const targetCamX = centerX * 0.85;
        const targetCamZ = centerZ + 16.5;
        const targetCamY = 8.0;
        
        this.camera.position.x += (targetCamX - this.camera.position.x) * 0.08;
        this.camera.position.y += (targetCamY - this.camera.position.y) * 0.08;
        this.camera.position.z += (targetCamZ - this.camera.position.z) * 0.08;
        this.camera.lookAt(centerX, 1.0, centerZ);

        // Update Timer (only host ticks timer, relays to guest)
        if (this.role === 'host') {
            this.timer -= dt;
            if (this.timer <= 0) {
                this.timer = 0;
                this.endMatch();
            }
            // Send tick update online
            this.syncTimer += dt;
            if (this.syncTimer > 0.8) {
                this.syncTimer = 0;
                this.sendGameEvent({ event: 'whistle', timer: this.timer, scores: this.scores });
            }
        }
        document.getElementById('hud-time').innerText = this.formatTime(this.timer);
    },

    // 20 OUTFIELD BOTS STATE MACHINE
    updateTeamBotsAI(botsArray, teamSide, dt) {
        const ball = this.ball;
        const isTeam1 = (teamSide === 'player');
        
        botsArray.forEach(bot => {
            const distToBall = this.getDist2D(bot.pos, ball.pos);

            // A. GOALKEEPER AI BEHAVIOR
            if (bot.role === 'gk') {
                const goalLineX = isTeam1 ? -FIELD_LENGTH/2 + 2 : FIELD_LENGTH/2 - 2;
                
                // Track ball Z position on the line
                bot.pos.x = goalLineX;
                // Clamp within goalkeeper boundary
                const targetZ = Math.max(-5, Math.min(5, ball.pos.z));
                bot.pos.z += (targetZ - bot.pos.z) * 0.12;

                // Clear ball if it enters the goal box
                const inGoalBoxX = isTeam1 ? (ball.pos.x < -FIELD_LENGTH/2 + 10) : (ball.pos.x > FIELD_LENGTH/2 - 10);
                if (inGoalBoxX && Math.abs(ball.pos.z) < 8.0 && distToBall < 5.0) {
                    // Charge and kick it away
                    const direction = isTeam1 ? 1 : -1;
                    const clearDir = new THREE.Vector3(direction, 0, (Math.random() - 0.5) * 0.5).normalize();
                    
                    if (distToBall < 1.4) {
                        const kicked = Physics.resolveBallPlayerCollision(ball, bot, true, clearDir, 0.7);
                        if (kicked) {
                            AudioEngine.playKick(0.7);
                            this.spawnKickParticles(ball.pos, 0xffffff);
                        }
                    } else {
                        // Move to ball
                        const dx = ball.pos.x - bot.pos.x;
                        const dz = ball.pos.z - bot.pos.z;
                        const dist = Math.sqrt(dx*dx + dz*dz) || 1;
                        bot.pos.x += (dx/dist) * bot.speed * 0.8 * dt;
                        bot.pos.z += (dz/dist) * bot.speed * 0.8 * dt;
                    }
                }
                bot.mesh.position.set(bot.pos.x, 0, bot.pos.z);
                bot.mesh.rotation.y = isTeam1 ? Math.PI/2 : -Math.PI/2;
                return;
            }

            // B. OUTFIELD BOTS AI BEHAVIOR
            // Outfield bots run state machine based on ball proximity and tactical Home Zone
            // Home Zone is a sphere of radius 18 around their base positions
            const distFromHome = this.getDist2D(ball.pos, bot.basePos);
            const isBallInZone = distFromHome < 18.0;

            if (isBallInZone) {
                // State 1: Chase the ball
                const dx = ball.pos.x - bot.pos.x;
                const dz = ball.pos.z - bot.pos.z;
                const dist = Math.sqrt(dx*dx + dz*dz) || 1;
                const halfW = FIELD_WIDTH / 2;
                const ballNearSideline = Math.abs(ball.pos.z) > halfW - 4.0;

                if (ballNearSideline && distToBall < 10.0) {
                    // When ball is dangerously close to the side, approach more carefully
                    const safeZ = Math.sign(ball.pos.z) * (halfW - 3.5);
                    const safeDx = ball.pos.x - bot.pos.x;
                    const safeDz = safeZ - bot.pos.z;
                    const safeDist = Math.sqrt(safeDx*safeDx + safeDz*safeDz) || 1;
                    bot.pos.x += (safeDx/safeDist) * bot.speed * 0.55 * dt;
                    bot.pos.z += (safeDz/safeDist) * bot.speed * 0.55 * dt;
                } else {
                    bot.pos.x += (dx/dist) * bot.speed * 0.75 * dt;
                    bot.pos.z += (dz/dist) * bot.speed * 0.75 * dt;
                }
                bot.mesh.rotation.y = Math.atan2(dx, dz);

                // State 2: Reach ball -> Kick (Pass or Shoot)
                if (distToBall < 1.25) {
                    // Check if close to goal -> Shoot
                    const attackingGoalX = isTeam1 ? FIELD_LENGTH/2 : -FIELD_LENGTH/2;
                    const distToGoal = Math.abs(bot.pos.x - attackingGoalX);
                    
                    let kickDir = new THREE.Vector3(isTeam1 ? 1 : -1, 0.2, (Math.random() - 0.5)*0.3).normalize();
                    let kickPower = 0.5 + Math.random()*0.3;

                    if (ballNearSideline) {
                        // Prefer a safer throw-in style pass back toward the center
                        const targetX = bot.pos.x + (isTeam1 ? 8 : -8);
                        const targetZ = 0;
                        kickDir.set(targetX - bot.pos.x, 0, targetZ - bot.pos.z).normalize();
                        kickPower = 0.35;
                    } else if (distToGoal > 24.0) {
                        // Pass forward to teammate
                        const targetX = bot.pos.x + (isTeam1 ? 12 : -12);
                        const targetZ = bot.pos.z + (Math.random() - 0.5)*10;
                        kickDir.set(targetX - bot.pos.x, 0, targetZ - bot.pos.z).normalize();
                        kickPower = 0.45;
                    }

                    // Perform kick
                    const kicked = Physics.resolveBallPlayerCollision(ball, bot, true, kickDir, kickPower);
                    if (kicked) {
                        AudioEngine.playKick(kickPower);
                        this.spawnKickParticles(ball.pos, isTeam1 ? 0x00f3ff : 0xff0055);
                    }
                }
            } else {
                // State 3: Retreat to base position to maintain formation
                const dx = bot.basePos.x - bot.pos.x;
                const dz = bot.basePos.z - bot.pos.z;
                const dist = Math.sqrt(dx*dx + dz*dz) || 1;

                if (dist > 1.0) {
                    bot.pos.x += (dx/dist) * bot.speed * 0.65 * dt;
                    bot.pos.z += (dz/dist) * bot.speed * 0.65 * dt;
                    bot.mesh.rotation.y = Math.atan2(dx, dz);
                } else {
                    bot.mesh.rotation.y = isTeam1 ? Math.PI/2 : -Math.PI/2;
                }
            }

            // Constrain and set mesh coordinates
            Physics.constrainPlayerToField(bot, FIELD_LENGTH, FIELD_WIDTH);
            bot.mesh.position.set(bot.pos.x, 0, bot.pos.z);
        });
    },

    resolveCrowdCollisions() {
        const resolvePairs = (p1, p2) => Physics.resolvePlayerPlayerCollision(p1, p2);

        // Collide all 4 human players among themselves
        resolvePairs(this.player, this.opponent);
        resolvePairs(this.player, this.hostFriend);
        resolvePairs(this.player, this.guestFriend);
        resolvePairs(this.opponent, this.hostFriend);
        resolvePairs(this.opponent, this.guestFriend);
        resolvePairs(this.hostFriend, this.guestFriend);

        // Collide humans vs Team 1 bots
        this.team1Bots.forEach(bot => {
            resolvePairs(this.player, bot);
            resolvePairs(this.hostFriend, bot);
            resolvePairs(this.opponent, bot);
            resolvePairs(this.guestFriend, bot);
        });

        // Collide humans vs Team 2 bots
        this.team2Bots.forEach(bot => {
            resolvePairs(this.player, bot);
            resolvePairs(this.hostFriend, bot);
            resolvePairs(this.opponent, bot);
            resolvePairs(this.guestFriend, bot);
        });

        // Collide all bots among themselves
        for (let i = 0; i < this.team1Bots.length; i++) {
            for (let j = i + 1; j < this.team1Bots.length; j++) {
                resolvePairs(this.team1Bots[i], this.team1Bots[j]);
            }
        }
        for (let i = 0; i < this.team2Bots.length; i++) {
            for (let j = i + 1; j < this.team2Bots.length; j++) {
                resolvePairs(this.team2Bots[i], this.team2Bots[j]);
            }
        }
    },

    onBallOut(type) {
        if (this.gameState !== 'MATCH_PLAYING') return;

        if (type === 'side') {
            const side = this.ball.pos.z < 0 ? 'chap' : 'o‘ng';
            this.showToast(`SIDELINE OUT (${side}) — KARSI TOSHLANADI!`, 2200);
            this.isThrowIn = true;
            this.throwInSide = side;
            this.ball.vel = { x: 0, y: 0, z: 0 };
            const halfW = FIELD_WIDTH / 2;
            this.ball.pos.z = Math.sign(this.ball.pos.z || 1) * (halfW - this.ball.radius - 0.1);
            this.ball.pos.x = Math.max(-FIELD_LENGTH/2 + 3, Math.min(FIELD_LENGTH/2 - 3, this.ball.pos.x));
            this.ball.pos.y = this.ball.radius;
            if (this.ball.mesh) {
                this.ball.mesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
            }
            return;
        }

        const message = "TO'P ENDLINE DA!";
        this.showToast(message, 1800);
        this.ball.vel = { x: 0, y: 0, z: 0 };
        this.resetBall();
    },

    onMatchGoalScored(scorer) {
        if (this.role === 'host') {
            this.triggerMatchGoal(scorer);
            // Broadcast online
            this.sendGameEvent({ event: 'goal', scorer: scorer });
        }
    },

    triggerMatchGoal(scorer) {
        this.gameState = 'MATCH_GOAL';
        AudioEngine.playGoalCheer();
        this.spawnConfetti();

        if (scorer === 'player') {
            this.scores.player++;
            document.getElementById('score-player').innerText = this.scores.player;
            this.showToast('GOOOL!!!', 2000);
        } else {
            this.scores.opponent++;
            document.getElementById('score-opponent').innerText = this.scores.opponent;
            this.showToast('RAQIB GOL URDI!', 2000);
        }

        AudioEngine.playWhistle(true);

        setTimeout(() => {
            if (this.gameState === 'MATCH_GOAL') {
                this.resetBall();
                this.resetPlayers();
                this.gameState = 'MATCH_PLAYING';
                this.showToast('KICK OFF', 1000);
                AudioEngine.playWhistle(false);
            }
        }, 3000);
    },

    endMatch() {
        this.gameState = 'MATCH_END';
        AudioEngine.playWhistle(true);

        this.showScreen('gameover-menu');

        const isWin = this.scores.player > this.scores.opponent;
        const isDraw = this.scores.player === this.scores.opponent;

        const title = document.getElementById('gameover-title');
        if (isWin) { title.innerText = "G'ALABA!"; title.className = "neon-text"; }
        else if (isDraw) { title.innerText = "DURANG"; title.className = "neon-text-cyan"; }
        else { title.innerText = "MAG'LUBIYAT"; title.className = "neon-text-red"; }

        document.getElementById('gameover-result').innerText = `Hisob: ${this.scores.player} - ${this.scores.opponent}`;

        // Match Stats
        document.getElementById('match-stats').classList.remove('hidden');
        const total = this.stats.possessionTicksPlayer + this.stats.possessionTicksOpponent || 1;
        const pPoss = Math.round((this.stats.possessionTicksPlayer / total) * 100);
        document.getElementById('stat-possession').innerText = `${pPoss}% / ${100 - pPoss}%`;
        document.getElementById('stat-shots').innerText = `${this.stats.shotsPlayer} / ${this.stats.shotsOpponent}`;
    },

    // Particle FX
    spawnKickParticles(pos, colorHex) {
        const count = 16;
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const velocities = [];
        for (let i = 0; i < count; i++) {
            positions.push(pos.x, pos.y, pos.z);
            velocities.push((Math.random() - 0.5)*8, Math.random()*4 + 1.5, (Math.random() - 0.5)*8);
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({ color: colorHex, size: 0.15, transparent: true, opacity: 1.0 });
        const pSystem = new THREE.Points(geo, mat);
        pSystem.userData = { velocities, age: 0, maxAge: 0.6 };
        this.scene.add(pSystem);
        this.particles.push(pSystem);
    },

    spawnConfetti() {
        const count = 90;
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const velocities = [];
        const colors = [];
        const options = [0xffea00, 0x00f3ff, 0x39ff14, 0xff0055, 0xffffff];

        for (let i = 0; i < count; i++) {
            positions.push((Math.random() - 0.5)*FIELD_LENGTH, 14 + Math.random()*6, (Math.random() - 0.5)*FIELD_WIDTH);
            velocities.push((Math.random() - 0.5)*3, -1.8 - Math.random()*2, (Math.random() - 0.5)*3);
            const c = new THREE.Color(options[Math.floor(Math.random()*options.length)]);
            colors.push(c.r, c.g, c.b);
        }

        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const mat = new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 1.0 });
        const pSystem = new THREE.Points(geo, mat);
        pSystem.userData = { velocities, age: 0, maxAge: 2.2 };
        this.scene.add(pSystem);
        this.particles.push(pSystem);
    },

    updateParticles(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            const data = p.userData;
            data.age += dt;

            if (data.age >= data.maxAge) {
                this.scene.remove(p);
                this.particles.splice(i, 1);
                continue;
            }

            p.material.opacity = 1.0 - (data.age / data.maxAge);
            const posAttr = p.geometry.attributes.position;
            for (let j = 0; j < posAttr.count; j++) {
                let px = posAttr.getX(j) + data.velocities[j * 3] * dt;
                let py = posAttr.getY(j) + data.velocities[j * 3 + 1] * dt;
                let pz = posAttr.getZ(j) + data.velocities[j * 3 + 2] * dt;
                posAttr.setXYZ(j, px, py, pz);
            }
            posAttr.needsUpdate = true;
        }
    },

    animatePlayers(dt) {
        const swing = (pObj) => {
            const mesh = pObj.mesh;
            if (!mesh || !mesh.userData.leftLeg) return;
            const uData = mesh.userData;
            const isMoving = Math.abs(pObj.vel.x) + Math.abs(pObj.vel.z) > 0.15;

            if (isMoving) {
                const speed = Math.sqrt(pObj.vel.x*pObj.vel.x + pObj.vel.z*pObj.vel.z);
                uData.animTimer += dt * speed * 1.1;
                const angle = Math.sin(uData.animTimer) * 0.75;
                uData.leftLeg.rotation.x = angle;
                uData.rightLeg.rotation.x = -angle;
                uData.leftArm.rotation.x = -angle * 0.7;
                uData.rightArm.rotation.x = angle * 0.7;
                mesh.position.y = Math.abs(Math.sin(uData.animTimer * 2)) * 0.12;
            } else {
                uData.leftLeg.rotation.x *= 0.85;
                uData.rightLeg.rotation.x *= 0.85;
                uData.leftArm.rotation.x *= 0.85;
                uData.rightArm.rotation.x *= 0.85;
                mesh.position.y *= 0.85;
            }
        };

        // Swing Captains and Friends
        swing(this.player);
        swing(this.hostFriend);
        swing(this.opponent);
        swing(this.guestFriend);

        // Swing bots
        this.team1Bots.forEach(bot => swing(bot));
        this.team2Bots.forEach(bot => swing(bot));
    },

    animate() {
        requestAnimationFrame(() => this.animate());

        const dt = Math.min(this.clock.getDelta(), 0.1);

        if (this.gameState === 'MATCH_PLAYING' || this.gameState === 'MATCH_GOAL') {
            this.updateMatch(dt);
            this.animatePlayers(dt);

            // Host broadcasts state to Guest and Friends at 30Hz (every 33ms)
            if (this.role === 'host' && this.isOnline) {
                this.syncTimer += dt;
                if (this.syncTimer > 0.033) {
                    this.syncTimer = 0;
                    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                        this.ws.send(JSON.stringify({
                            type: 'sync_state',
                            ball: { pos: this.ball.pos, vel: this.ball.vel },
                            hostPlayer: { pos: this.player.pos, rot: this.player.mesh ? this.player.mesh.rotation.y : 0 },
                            hostFriend: { pos: this.hostFriend.pos, rot: this.hostFriend.mesh ? this.hostFriend.mesh.rotation.y : 0 },
                            guestPlayer: { pos: this.opponent.pos, rot: this.opponent.mesh ? this.opponent.mesh.rotation.y : 0 },
                            guestFriend: { pos: this.guestFriend.pos, rot: this.guestFriend.mesh ? this.guestFriend.mesh.rotation.y : 0 },
                            bots1: this.team1Bots.map(b => ({ pos: b.pos, rot: b.mesh ? b.mesh.rotation.y : 0 })),
                            bots2: this.team2Bots.map(b => ({ pos: b.pos, rot: b.mesh ? b.mesh.rotation.y : 0 }))
                        }));
                    }
                }
            }
        } else if (this.gameState === 'PENALTY') {
            Physics.updateBall(this.ball, dt);
            Physics.checkBallBoundaries(this.ball, FIELD_LENGTH, FIELD_WIDTH, GOAL_WIDTH, GOAL_HEIGHT);
            this.ball.mesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
            if (Math.abs(this.ball.vel.x) + Math.abs(this.ball.vel.z) > 0.1) {
                this.ball.mesh.rotation.z -= this.ball.vel.x * dt * 1.5;
                this.ball.mesh.rotation.x += this.ball.vel.z * dt * 1.5;
            }
            this.animatePlayers(dt);
        }

        this.updateParticles(dt);

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    },

    onWindowResize() {
        if (!this.camera || !this.renderer) return;
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    },

    formatTime(sec) {
        const m = Math.floor(sec / 60).toString().padStart(2, '0');
        const s = Math.floor(sec % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    },

    getDist2D(p1, p2) {
        return Math.sqrt((p2.x - p1.x)*(p2.x - p1.x) + (p2.z - p1.z)*(p2.z - p1.z));
    }
};

window.addEventListener('load', () => {
    Game.init();
});
