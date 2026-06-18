// 3D Physics Engine for FC Mobile 3D Arcade

const Physics = {
    gravity: -9.8,
    airResistance: 0.993,
    groundFriction: 0.965,
    bounceElasticity: 0.65,
    postElasticity: 0.8,
    playerPushForce: 0.1,

    // Update ball position, velocities, gravity, and grass friction
    updateBall(ball, dt) {
        // Apply gravity if the ball is in the air
        if (ball.pos.y > ball.radius + 0.01) {
            ball.vel.y += this.gravity * dt;
            // Air resistance
            ball.vel.x *= this.airResistance;
            ball.vel.y *= this.airResistance;
            ball.vel.z *= this.airResistance;
        } else {
            // Ball is rolling on the grass
            ball.pos.y = ball.radius;
            ball.vel.y = 0;
            // Ground friction
            ball.vel.x *= this.groundFriction;
            ball.vel.z *= this.groundFriction;
        }

        // Update position
        ball.pos.x += ball.vel.x * dt;
        ball.pos.y += ball.vel.y * dt;
        ball.pos.z += ball.vel.z * dt;

        // Ground collision bounce
        if (ball.pos.y < ball.radius) {
            ball.pos.y = ball.radius;
            if (Math.abs(ball.vel.y) > 0.5) {
                ball.vel.y = -ball.vel.y * this.bounceElasticity;
            } else {
                ball.vel.y = 0;
            }
        }
    },

    // Check bounds and score triggers
    checkBallBoundaries(ball, fieldL, fieldW, goalW, goalH, onGoal, onPostHit, onOut) {
        const halfL = fieldL / 2;
        const halfW = fieldW / 2;
        const halfGoalW = goalW / 2;

        // Side walls (touch lines)
        if (ball.pos.z < -halfW) {
            if (onOut) onOut('side');
            ball.pos.z = -halfW + ball.radius;
            ball.vel.z = 0;
            return;
        } else if (ball.pos.z > halfW) {
            if (onOut) onOut('side');
            ball.pos.z = halfW - ball.radius;
            ball.vel.z = 0;
            return;
        }

        // Goalpost collisions (Cylinder Colliders)
        // Posts located at: x = -halfL, z = -halfGoalW; x = -halfL, z = halfGoalW
        // and x = halfL, z = -halfGoalW; x = halfL, z = halfGoalW
        const postsList = [
            { x: -halfL, z: -halfGoalW }, // Left goal, post 1
            { x: -halfL, z: halfGoalW },  // Left goal, post 2
            { x: halfL, z: -halfGoalW },  // Right goal, post 1
            { x: halfL, z: halfGoalW }   // Right goal, post 2
        ];

        const postRadius = 0.25;

        for (const post of postsList) {
            const dx = ball.pos.x - post.x;
            const dz = ball.pos.z - post.z;
            const dist2D = Math.sqrt(dx * dx + dz * dz);
            const limit = ball.radius + postRadius;

            // Only check vertical post collision up to goal height
            if (dist2D < limit && ball.pos.y < goalH) {
                // Bounce ball off cylindrical post
                const nx = dx / dist2D;
                const nz = dz / dist2D;
                
                // Reposition ball
                ball.pos.x = post.x + nx * limit;
                ball.pos.z = post.z + nz * limit;

                // Reflect ball velocity vector off normal
                const dotProduct = ball.vel.x * nx + ball.vel.z * nz;
                ball.vel.x -= 2 * dotProduct * nx * this.postElasticity;
                ball.vel.z -= 2 * dotProduct * nz * this.postElasticity;

                // Play metal sound
                if (onPostHit) onPostHit();
                return;
            }
        }

        // Crossbar collision (Horizontal line at x = -halfL or x = halfL, from -halfGoalW to +halfGoalW, y = goalH)
        const checkCrossbar = (gx) => {
            if (Math.abs(ball.pos.x - gx) < ball.radius + postRadius) {
                if (ball.pos.z >= -halfGoalW && ball.pos.z <= halfGoalW) {
                    if (Math.abs(ball.pos.y - goalH) < ball.radius + postRadius) {
                        // Collision! Reflect y/x
                        ball.pos.y = goalH + (ball.pos.y > goalH ? 1 : -1) * (ball.radius + postRadius);
                        ball.vel.y = -ball.vel.y * this.postElasticity;
                        ball.vel.x = -ball.vel.x * this.postElasticity;
                        if (onPostHit) onPostHit();
                    }
                }
            }
        };
        checkCrossbar(-halfL);
        checkCrossbar(halfL);

        // Endlines
        if (ball.pos.x < -halfL) {
            // Check if ball is inside the goal
            if (ball.pos.z >= -halfGoalW && ball.pos.z <= halfGoalW && ball.pos.y < goalH) {
                // Goal scored by Opponent (Left goal)
                if (ball.pos.x < -halfL - ball.radius * 2) {
                    onGoal('opponent');
                }
            } else {
                if (onOut) onOut('end');
                ball.pos.x = -halfL + ball.radius;
                ball.vel.x = 0;
            }
        } else if (ball.pos.x > halfL) {
            // Check if ball is inside the goal
            if (ball.pos.z >= -halfGoalW && ball.pos.z <= halfGoalW && ball.pos.y < goalH) {
                // Goal scored by Player (Right goal)
                if (ball.pos.x > halfL + ball.radius * 2) {
                    onGoal('player');
                }
            } else {
                if (onOut) onOut('end');
                ball.pos.x = halfL - ball.radius;
                ball.vel.x = 0;
            }
        }
    },

    // Collision check between two player models (Cylinders)
    resolvePlayerPlayerCollision(p1, p2) {
        const dx = p2.pos.x - p1.pos.x;
        const dz = p2.pos.z - p1.pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        const minDist = p1.radius + p2.radius;

        if (dist < minDist) {
            const overlap = minDist - dist;
            const nx = dx / dist;
            const nz = dz / dist;

            // Push players away equally
            p1.pos.x -= nx * overlap * 0.5;
            p1.pos.z -= nz * overlap * 0.5;
            p2.pos.x += nx * overlap * 0.5;
            p2.pos.z += nz * overlap * 0.5;
        }
    },

    // Collision check and reaction between Player and Ball
    resolveBallPlayerCollision(ball, player, isKicking, kickDir, kickForcePower = 1.0) {
        const dx = ball.pos.x - player.pos.x;
        const dz = ball.pos.z - player.pos.z;
        const dist2D = Math.sqrt(dx * dx + dz * dz);
        
        // Player height ranges from y = 0 to y = player.height (around 2.5)
        const combinedRadius = ball.radius + player.radius;

        if (dist2D < combinedRadius && ball.pos.y < player.height) {
            // Ball normal
            const nx = dx / dist2D;
            const nz = dz / dist2D;

            if (isKicking) {
                // Apply structured kick force in the given direction
                const angleRad = Math.atan2(kickDir.z, kickDir.x);
                
                // Add vertical loft to make high shots
                const lift = 2.5 + kickForcePower * 5;
                
                ball.vel.x = Math.cos(angleRad) * (15 + kickForcePower * 18);
                ball.vel.z = Math.sin(angleRad) * (15 + kickForcePower * 18);
                ball.vel.y = lift;
                
                // Displace ball slightly outwards to prevent double collision
                ball.pos.x = player.pos.x + Math.cos(angleRad) * (combinedRadius + 0.1);
                ball.pos.z = player.pos.z + Math.sin(angleRad) * (combinedRadius + 0.1);
                
                return true; // Kick registered
            } else {
                // Standard contact: push the ball away gently (dribble)
                ball.pos.x = player.pos.x + nx * (combinedRadius + 0.05);
                ball.pos.z = player.pos.z + nz * (combinedRadius + 0.05);

                // Transfer some player velocity to the ball
                ball.vel.x = player.vel.x * 1.1 + nx * 3;
                ball.vel.z = player.vel.z * 1.1 + nz * 3;
                
                // Keep the ball roll grounded/slight bounce on contact
                if (ball.pos.y <= ball.radius + 0.05) {
                    ball.vel.y = Math.random() * 1.5;
                }
            }
        }
        return false;
    },

    // Limit player's movement inside the pitch bounds
    constrainPlayerToField(player, fieldL, fieldW) {
        const halfL = fieldL / 2;
        const halfW = fieldW / 2;

        if (player.pos.x < -halfL + player.radius) {
            player.pos.x = -halfL + player.radius;
            player.vel.x = 0;
        } else if (player.pos.x > halfL - player.radius) {
            player.pos.x = halfL - player.radius;
            player.vel.x = 0;
        }

        if (player.pos.z < -halfW + player.radius) {
            player.pos.z = -halfW + player.radius;
            player.vel.z = 0;
        } else if (player.pos.z > halfW - player.radius) {
            player.pos.z = halfW - player.radius;
            player.vel.z = 0;
        }
    }
};
