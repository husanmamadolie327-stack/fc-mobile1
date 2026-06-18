// Web server and WebSocket multiplayer relayer for FC Mobile 3D Arcade
// Runs both the game website and WebSocket server on a single port!

require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = process.env.PORT || 3000;

// 1. Create HTTP server to serve static frontend files
const server = http.createServer((req, res) => {
    // Parse request URL and strip query parameters
    let requestPath = req.url;
    if (requestPath.includes('?')) {
        requestPath = requestPath.split('?')[0];
    }
    
    // Route root to index.html
    if (requestPath === '/') {
        requestPath = '/index.html';
    }

    const filePath = path.join(__dirname, requestPath);
    const extname = String(path.extname(filePath)).toLowerCase();

    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.wav': 'audio/wav',
        '.mp3': 'audio/mpeg'
    };

    const contentType = mimeTypes[extname] || 'application/octet-stream';

    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Fayl topilmadi: ' + requestPath);
            } else {
                res.writeHead(500);
                res.end('Server xatosi: ' + error.code);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

// 2. Attach WebSocket Server
const wss = new WebSocket.Server({ server });

// Room state storage
const rooms = {};

// Broadcast active lobbies to all connected clients who are still in the menu
function broadcastActiveLobbies() {
    const list = Object.keys(rooms).map(roomId => {
        const room = rooms[roomId];
        return {
            roomId: room.id,
            hostName: room.hostName,
            guestName: room.guestName,
            status: room.guestSocket ? 'playing' : 'waiting'
        };
    });

    const msg = JSON.stringify({ type: 'lobby_list', lobbies: list });
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(msg);
        }
    });
}

wss.on('connection', (ws) => {
    ws.roomId = null;
    ws.playerName = "Noma'lum";
    ws.role = null; // 'host' or 'guest'

    console.log("Yangi mijoz ulandi...");

    // Send initial lobby list
    const initialList = Object.keys(rooms).map(roomId => {
        const room = rooms[roomId];
        return {
            roomId: room.id,
            hostName: room.hostName,
            guestName: room.guestName,
            status: room.guestSocket ? 'playing' : 'waiting'
        };
    });
    ws.send(JSON.stringify({ type: 'lobby_list', lobbies: initialList }));

    // Message handler
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            
            switch (data.type) {
                // Client requests lobby creation
                case 'create_lobby':
                    ws.playerName = data.name || 'Ali';
                    // Generate unique 6-character ID
                    const roomId = Math.random().toString(36).substr(2, 6).toUpperCase();
                    
                    ws.roomId = roomId;
                    ws.role = 'host';

                    rooms[roomId] = {
                        id: roomId,
                        hostName: ws.playerName,
                        guestName: '',
                        hostFriendName: '',
                        guestFriendName: '',
                        hostSocket: ws,
                        guestSocket: null,
                        hostFriendSocket: null,
                        guestFriendSocket: null
                    };

                    ws.send(JSON.stringify({
                        type: 'lobby_created',
                        roomId: roomId,
                        hostName: ws.playerName
                    }));

                    console.log(`Lobby yaratildi: ${roomId} (Egasi: ${ws.playerName})`);
                    broadcastActiveLobbies();
                    break;

                // Client wants to join a specific lobby
                case 'join_lobby':
                    const targetRoomId = data.roomId.toUpperCase();
                    ws.playerName = data.name || 'Botir';
                    const requestedRole = data.role; // e.g. 'host_friend', 'guest_friend', 'guest'

                    const room = rooms[targetRoomId];
                    if (!room) {
                        ws.send(JSON.stringify({ type: 'error', message: 'Lobby topilmadi!' }));
                        return;
                    }

                    // Determine assigned role
                    let assignedRole = '';
                    if (requestedRole === 'host_friend' && !room.hostFriendSocket) {
                        assignedRole = 'host_friend';
                        room.hostFriendSocket = ws;
                        room.hostFriendName = ws.playerName;
                    } else if (requestedRole === 'guest_friend' && !room.guestFriendSocket) {
                        assignedRole = 'guest_friend';
                        room.guestFriendSocket = ws;
                        room.guestFriendName = ws.playerName;
                    } else if ((requestedRole === 'guest' || !requestedRole) && !room.guestSocket) {
                        assignedRole = 'guest';
                        room.guestSocket = ws;
                        room.guestName = ws.playerName;
                    } else {
                        // Fallback: assign first free slot
                        if (!room.guestSocket) {
                            assignedRole = 'guest';
                            room.guestSocket = ws;
                            room.guestName = ws.playerName;
                        } else if (!room.hostFriendSocket) {
                            assignedRole = 'host_friend';
                            room.hostFriendSocket = ws;
                            room.hostFriendName = ws.playerName;
                        } else if (!room.guestFriendSocket) {
                            assignedRole = 'guest_friend';
                            room.guestFriendSocket = ws;
                            room.guestFriendName = ws.playerName;
                        } else {
                            ws.send(JSON.stringify({ type: 'error', message: 'Lobby to\'la!' }));
                            return;
                        }
                    }

                    ws.roomId = targetRoomId;
                    ws.role = assignedRole;

                    // Send player_joined to EVERYONE in the lobby
                    const joinNotification = JSON.stringify({
                        type: 'player_joined',
                        roomId: targetRoomId,
                        assignedRole: assignedRole,
                        playerName: ws.playerName,
                        lobbyState: {
                            hostName: room.hostName,
                            hostFriendName: room.hostFriendName || '',
                            guestName: room.guestName || '',
                            guestFriendName: room.guestFriendName || ''
                        }
                    });

                    // Broadcast joining to all active connections in room
                    const sockets = [room.hostSocket, room.hostFriendSocket, room.guestSocket, room.guestFriendSocket];
                    sockets.forEach(s => {
                        if (s && s.readyState === WebSocket.OPEN) {
                            s.send(joinNotification);
                        }
                    });

                    console.log(`Mijoz ulandi lobbyga: ${targetRoomId} (Raqib: ${ws.playerName}, Roli: ${assignedRole})`);
                    broadcastActiveLobbies();
                    break;

                // Host relays coordinates (Ball + Players + Bots) to other 3 players
                case 'sync_state':
                    if (ws.roomId && ws.role === 'host') {
                        const targetRoom = rooms[ws.roomId];
                        if (targetRoom) {
                            const recipients = [targetRoom.guestSocket, targetRoom.hostFriendSocket, targetRoom.guestFriendSocket];
                            recipients.forEach(client => {
                                if (client && client.readyState === WebSocket.OPEN) {
                                    client.send(message);
                                }
                            });
                        }
                    }
                    break;

                // Guest/Friends relay position and kicks to Host
                case 'sync_input':
                    if (ws.roomId && ws.role !== 'host') {
                        const targetRoom = rooms[ws.roomId];
                        if (targetRoom && targetRoom.hostSocket && targetRoom.hostSocket.readyState === WebSocket.OPEN) {
                            data.senderRole = ws.role;
                            targetRoom.hostSocket.send(JSON.stringify(data)); // relay directly to Host with senderRole injected
                        }
                    }
                    break;

                // Chat / Score announcements inside lobby
                case 'game_event':
                    if (ws.roomId) {
                        const targetRoom = rooms[ws.roomId];
                        if (targetRoom) {
                            const sockets = [targetRoom.hostSocket, targetRoom.hostFriendSocket, targetRoom.guestSocket, targetRoom.guestFriendSocket];
                            sockets.forEach(s => {
                                if (s && s !== ws && s.readyState === WebSocket.OPEN) {
                                    s.send(message);
                                }
                            });
                        }
                    }
                    break;
            }
        } catch (e) {
            console.error("WebSocket xabar xatoligi:", e);
        }
    });

    // Handle client disconnect
    ws.on('close', () => {
        console.log("Mijoz tarmoqdan uzildi...");
        if (ws.roomId) {
            const room = rooms[ws.roomId];
            if (room) {
                // Notify other players
                const sockets = [room.hostSocket, room.hostFriendSocket, room.guestSocket, room.guestFriendSocket];
                sockets.forEach(s => {
                    if (s && s !== ws && s.readyState === WebSocket.OPEN) {
                        s.send(JSON.stringify({
                            type: 'opponent_disconnected',
                            message: `O'yinchi (${ws.playerName}) tarmoqdan uzildi!`
                        }));
                    }
                });

                // Delete room if host leaves, otherwise just clear the slot
                if (ws.role === 'host') {
                    delete rooms[ws.roomId];
                    console.log(`Lobby yopildi (Egasi chiqdi): ${ws.roomId}`);
                } else {
                    if (ws.role === 'guest') { room.guestSocket = null; room.guestName = ''; }
                    else if (ws.role === 'host_friend') { room.hostFriendSocket = null; room.hostFriendName = ''; }
                    else if (ws.role === 'guest_friend') { room.guestFriendSocket = null; room.guestFriendName = ''; }
                    console.log(`Lobby yangilandi (Rol tark etdi: ${ws.role}): ${ws.roomId}`);
                }
                broadcastActiveLobbies();
            }
        }
    });
});

// Start listening
server.listen(PORT, () => {
    console.log(`Server faol! Havola: http://localhost:${PORT}`);
});
