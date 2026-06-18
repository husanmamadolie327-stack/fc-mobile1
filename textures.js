// Dynamic Canvas Texture Generator for Three.js
// Generates football pitch, ball panels, and jerseys without loading external files

const TextureGenerator = {
    // 1. Generate Football Pitch (Grass with Stripes and White Lines)
    generatePitch(width = 1024, height = 512) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Draw grass stripes (dark green and light green)
        const stripeWidth = width / 15;
        for (let i = 0; i < 15; i++) {
            ctx.fillStyle = (i % 2 === 0) ? '#1b4d22' : '#225e29';
            ctx.fillRect(i * stripeWidth, 0, stripeWidth, height);
        }

        // Apply a subtle grass noise overlay to make it look organic
        ctx.fillStyle = 'rgba(255,255,255,0.015)';
        for (let i = 0; i < 1000; i++) {
            const rx = Math.random() * width;
            const ry = Math.random() * height;
            const size = Math.random() * 2 + 1;
            ctx.fillRect(rx, ry, size, size);
        }

        // Draw white lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 4;
        ctx.shadowColor = 'rgba(255, 255, 255, 0.2)';
        ctx.shadowBlur = 4;

        // Outer boundary (with a margin)
        const margin = 10;
        ctx.strokeRect(margin, margin, width - 2 * margin, height - 2 * margin);

        // Center line
        const centerX = width / 2;
        ctx.beginPath();
        ctx.moveTo(centerX, margin);
        ctx.lineTo(centerX, height - margin);
        ctx.stroke();

        // Center circle
        ctx.beginPath();
        ctx.arc(centerX, height / 2, 70, 0, Math.PI * 2);
        ctx.stroke();

        // Center spot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(centerX, height / 2, 4, 0, Math.PI * 2);
        ctx.fill();

        // Goal/Penalty Area Left
        const penAreaW = 90;
        const penAreaH = 220;
        const goalAreaW = 30;
        const goalAreaH = 100;
        
        // Left Penalty Area
        ctx.strokeRect(margin, (height - penAreaH) / 2, penAreaW, penAreaH);
        // Left Goal Area
        ctx.strokeRect(margin, (height - goalAreaH) / 2, goalAreaW, goalAreaH);
        // Left Penalty Spot
        ctx.beginPath();
        ctx.arc(margin + 70, height / 2, 3, 0, Math.PI * 2);
        ctx.fill();
        // Left Penalty Arc
        ctx.beginPath();
        ctx.arc(margin + 70, height / 2, 40, -Math.PI * 0.3, Math.PI * 0.3);
        ctx.stroke();

        // Right Penalty Area
        ctx.strokeRect(width - margin - penAreaW, (height - penAreaH) / 2, penAreaW, penAreaH);
        // Right Goal Area
        ctx.strokeRect(width - margin - goalAreaW, (height - goalAreaH) / 2, goalAreaW, goalAreaH);
        // Right Penalty Spot
        ctx.beginPath();
        ctx.arc(width - margin - 70, height / 2, 3, 0, Math.PI * 2);
        ctx.fill();
        // Right Penalty Arc
        ctx.beginPath();
        ctx.arc(width - margin - 70, height / 2, 40, Math.PI * 0.7, Math.PI * 1.3);
        ctx.stroke();

        // Corner Arcs
        const cornerR = 15;
        // Top Left
        ctx.beginPath();
        ctx.arc(margin, margin, cornerR, 0, Math.PI * 0.5);
        ctx.stroke();
        // Bottom Left
        ctx.beginPath();
        ctx.arc(margin, height - margin, cornerR, Math.PI * 1.5, 0);
        ctx.stroke();
        // Top Right
        ctx.beginPath();
        ctx.arc(width - margin, margin, cornerR, Math.PI * 0.5, Math.PI);
        ctx.stroke();
        // Bottom Right
        ctx.beginPath();
        ctx.arc(width - margin, height - margin, cornerR, Math.PI, Math.PI * 1.5);
        ctx.stroke();

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.minFilter = THREE.LinearFilter;
        return texture;
    },

    // 2. Generate Classic Soccer Ball Pattern Texture
    generateBallTexture(size = 512) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // White background
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, size, size);

        // Draw geometric panels (pentagonal nodes)
        ctx.fillStyle = '#0f172a'; // dark panel color
        const rowSpacing = size / 4;
        const colSpacing = size / 4;

        // Function to draw a filled pentagon
        const drawPentagon = (cx, cy, r) => {
            ctx.beginPath();
            for (let i = 0; i < 5; i++) {
                const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
                const x = cx + Math.cos(angle) * r;
                const y = cy + Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
        };

        // Draw multiple panels in grid for UV mapping wrap
        for (let row = 0; row <= 4; row++) {
            for (let col = 0; col <= 4; col++) {
                const cx = col * colSpacing;
                // Offset rows slightly for soccer grid pattern
                const cy = row * rowSpacing + (col % 2 === 0 ? 0 : rowSpacing / 2);
                drawPentagon(cx, cy, size * 0.045);
            }
        }

        // Draw stitching lines
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let row = 0; row <= 4; row++) {
            ctx.moveTo(0, row * rowSpacing);
            ctx.lineTo(size, row * rowSpacing);
            ctx.moveTo(row * colSpacing, 0);
            ctx.lineTo(row * colSpacing, size);
        }
        ctx.stroke();

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        return texture;
    },

    // 3. Generate Custom Jersey Texture for player/opponent entities
    generateJerseyTexture(primaryColor = '#ffffff', secondaryColor = '#0000ff', pattern = 'solid', numberText = '10') {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');

        // Fill background (Primary Color)
        ctx.fillStyle = primaryColor;
        ctx.fillRect(0, 0, 256, 256);

        // Apply Patterns
        ctx.fillStyle = secondaryColor;
        if (pattern === 'stripes') {
            // Vertical stripes
            const stripeW = 256 / 7;
            for (let i = 1; i < 7; i += 2) {
                ctx.fillRect(i * stripeW, 0, stripeW, 256);
            }
        } else if (pattern === 'sash') {
            // Diagonal sash
            ctx.beginPath();
            ctx.moveTo(0, 50);
            ctx.lineTo(206, 256);
            ctx.lineTo(256, 256);
            ctx.lineTo(50, 0);
            ctx.closePath();
            ctx.fill();
        } else if (pattern === 'hoops') {
            // Horizontal stripes
            const hoopH = 256 / 6;
            for (let i = 1; i < 6; i += 2) {
                ctx.fillRect(0, i * hoopH, 256, hoopH);
            }
        } else if (pattern === 'collar') {
            // Collar and sleeves highlight
            ctx.fillRect(0, 0, 256, 30);
            ctx.fillRect(0, 226, 256, 30);
        }

        // Draw Player Number (Bold center back)
        ctx.fillStyle = '#ffffff';
        // If primary color is white, make number dark
        if (primaryColor.toLowerCase() === '#ffffff' || primaryColor.toLowerCase() === '#f8fafc') {
            ctx.fillStyle = '#0f172a';
        }
        
        ctx.font = 'bold 80px "Orbitron", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Offset to center it nicely
        ctx.fillText(numberText, 128, 128);

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }
};
