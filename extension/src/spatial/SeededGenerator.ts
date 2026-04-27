import {
    Vec3,
    Quaternion,
    CardinalDirection,
    Cell,
    CellType,
    GridChallenge,
    PolyhedraChallenge,
    PolyhedraShape,
    Face,
    Challenge,
} from './types';

// Mulberry32 PRNG - deterministic random number generator
class SeededRandom {
    private state: number;

    constructor(seed: number) {
        this.state = seed;
    }

    // Returns a number between 0 and 1
    next(): number {
        let t = (this.state += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    // Returns an integer in [min, max] inclusive
    nextInt(min: number, max: number): number {
        return Math.floor(this.next() * (max - min + 1)) + min;
    }

    // Returns a random element from an array
    pick<T>(arr: T[]): T {
        return arr[Math.floor(this.next() * arr.length)];
    }

    // Shuffles an array in place
    shuffle<T>(arr: T[]): T[] {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(this.next() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }
}

// Simple hash function for email -> seed
function hashEmail(email: string): number {
    const normalized = email.toLowerCase().trim();
    let hash = 0;
    for (let i = 0; i < normalized.length; i++) {
        const char = normalized.charCodeAt(i);
        hash = ((hash << 5) - hash + char) | 0;
    }
    // Ensure positive seed
    return Math.abs(hash);
}

// Face colors for polyhedra
const FACE_COLORS = [
    '#e74c3c', // red
    '#3498db', // blue
    '#2ecc71', // green
    '#f39c12', // orange
    '#9b59b6', // purple
    '#1abc9c', // teal
    '#e91e63', // pink
    '#00bcd4', // cyan
];

// Cardinal direction helpers
const DIRECTION_VECTORS: Record<CardinalDirection, Vec3> = {
    NORTH: { x: 0, y: 0, z: -1 },
    SOUTH: { x: 0, y: 0, z: 1 },
    EAST: { x: 1, y: 0, z: 0 },
    WEST: { x: -1, y: 0, z: 0 },
};

const ALL_DIRECTIONS: CardinalDirection[] = ['NORTH', 'SOUTH', 'EAST', 'WEST'];

export class SeededGenerator {
    private rng: SeededRandom;
    private email: string;

    constructor(email: string) {
        this.email = email;
        const seed = hashEmail(email);
        this.rng = new SeededRandom(seed);
    }

    // Generate all 6 challenges
    generateAllChallenges(): Challenge[] {
        return [
            this.generateGridChallenge(1),
            this.generateGridChallenge(2),
            this.generateGridChallenge(3),
            this.generatePolyhedraChallenge(4),
            this.generatePolyhedraChallenge(5),
            this.generatePolyhedraChallenge(6),
        ];
    }

    // Generate a single grid challenge
    private generateGridChallenge(id: number): GridChallenge {
        // Difficulty scaling: Challenge 1 is easiest, Challenge 3 is hardest
        // Challenge 1: 4x2x4 grid, goal on y=1, 4 obstacles, start faces goal
        // Challenge 2: 5x2x5 grid, goal on y=1, 8 obstacles, start faces sideways
        // Challenge 3: 5x3x5 grid, goal on y=2, 12 obstacles, start faces away

        const difficulty = id; // 1, 2, or 3
        const gridSize = difficulty === 1
            ? { x: 4, y: 2, z: 4 }
            : difficulty === 2
                ? { x: 5, y: 2, z: 5 }
                : { x: 5, y: 3, z: 5 };

        // Initialize empty grid
        const grid: Cell[][][] = [];
        for (let x = 0; x < gridSize.x; x++) {
            grid[x] = [];
            for (let y = 0; y < gridSize.y; y++) {
                grid[x][y] = [];
                for (let z = 0; z < gridSize.z; z++) {
                    grid[x][y][z] = {
                        type: 'empty',
                        position: { x, y, z },
                    };
                }
            }
        }

        // Place start in a corner on bottom layer
        const corners = [
            { x: 0, z: 0 },
            { x: 0, z: gridSize.z - 1 },
            { x: gridSize.x - 1, z: 0 },
            { x: gridSize.x - 1, z: gridSize.z - 1 },
        ];
        const startCorner = this.rng.pick(corners);
        const start: Vec3 = { x: startCorner.x, y: 0, z: startCorner.z };
        grid[start.x][0][start.z].type = 'start';

        // Goal placement based on difficulty
        // Challenge 1: y=1 (one level up), close-ish (min distance 2)
        // Challenge 2: y=1, farther (min distance 4)
        // Challenge 3: y=2 (top level), opposite corner area (min distance 5)
        const goalY = difficulty === 3 ? 2 : 1;
        const minDistance = difficulty === 1 ? 2 : difficulty === 2 ? 4 : 5;

        let goalX: number, goalZ: number;
        let goalAttempts = 0;
        do {
            goalX = this.rng.nextInt(0, gridSize.x - 1);
            goalZ = this.rng.nextInt(0, gridSize.z - 1);
            goalAttempts++;
        } while (Math.abs(goalX - start.x) + Math.abs(goalZ - start.z) < minDistance && goalAttempts < 50);

        const goal: Vec3 = { x: goalX, y: goalY, z: goalZ };
        grid[goalX][goalY][goalZ].type = 'goal';

        // Obstacle count scales with difficulty
        // Challenge 1: 4 obstacles
        // Challenge 2: 8 obstacles
        // Challenge 3: 12 obstacles
        const obstacleCount = difficulty * 4;
        let placed = 0;
        let attempts = 0;
        const maxAttempts = 200;

        // For harder difficulties, block direct paths more aggressively
        const midX = Math.floor((start.x + goalX) / 2);
        const midZ = Math.floor((start.z + goalZ) / 2);

        // Number of path-blocking obstacles increases with difficulty
        const pathBlockers = difficulty;
        for (let pathBlock = 0; pathBlock < pathBlockers && placed < obstacleCount; pathBlock++) {
            const bx = midX + this.rng.nextInt(-1, 1);
            const bz = midZ + this.rng.nextInt(-1, 1);
            const by = this.rng.nextInt(0, goalY);
            if (bx >= 0 && bx < gridSize.x && bz >= 0 && bz < gridSize.z &&
                by >= 0 && by < gridSize.y && grid[bx][by][bz].type === 'empty') {
                grid[bx][by][bz].type = 'obstacle';
                placed++;
            }
        }

        // For challenge 3, also block vertical paths
        if (difficulty === 3) {
            // Block some cells directly above start
            for (let y = 1; y < gridSize.y && placed < obstacleCount; y++) {
                if (this.rng.next() < 0.5 && grid[start.x][y][start.z].type === 'empty') {
                    grid[start.x][y][start.z].type = 'obstacle';
                    placed++;
                }
            }
            // Block some cells directly below goal
            for (let y = 0; y < goalY && placed < obstacleCount; y++) {
                if (this.rng.next() < 0.5 && grid[goalX][y][goalZ].type === 'empty') {
                    grid[goalX][y][goalZ].type = 'obstacle';
                    placed++;
                }
            }
        }

        // Fill remaining obstacles randomly
        while (placed < obstacleCount && attempts < maxAttempts) {
            const ox = this.rng.nextInt(0, gridSize.x - 1);
            const oy = this.rng.nextInt(0, gridSize.y - 1);
            const oz = this.rng.nextInt(0, gridSize.z - 1);

            if (grid[ox][oy][oz].type === 'empty') {
                grid[ox][oy][oz].type = 'obstacle';
                placed++;
            }
            attempts++;
        }

        // Starting direction based on difficulty
        const dx = goalX - start.x;
        const dz = goalZ - start.z;
        let facing: CardinalDirection;

        if (difficulty === 1) {
            // Challenge 1: Start facing TOWARD goal (easiest)
            if (Math.abs(dx) > Math.abs(dz)) {
                facing = dx > 0 ? 'EAST' : 'WEST';
            } else {
                facing = dz > 0 ? 'SOUTH' : 'NORTH';
            }
        } else if (difficulty === 2) {
            // Challenge 2: Start facing PERPENDICULAR to goal
            if (Math.abs(dx) > Math.abs(dz)) {
                facing = this.rng.pick(['NORTH', 'SOUTH']);
            } else {
                facing = this.rng.pick(['EAST', 'WEST']);
            }
        } else {
            // Challenge 3: Start facing AWAY from goal (hardest)
            if (Math.abs(dx) > Math.abs(dz)) {
                facing = dx > 0 ? 'WEST' : 'EAST';
            } else {
                facing = dz > 0 ? 'NORTH' : 'SOUTH';
            }
        }

        return {
            type: 'grid',
            id,
            grid,
            start: { position: start, facing },
            goal,
        };
    }

    // Generate a polyhedra challenge
    private generatePolyhedraChallenge(id: number): PolyhedraChallenge {
        // Select shape based on challenge id
        const shapes: PolyhedraShape[] = ['cube', 'tetrahedron', 'octahedron'];
        const shape = shapes[(id - 4) % 3]; // 4->cube, 5->tetra, 6->octa

        // Generate faces with colors based on shape
        const faces = this.generateFaces(shape);

        // Generate random start orientation (identity or simple rotation)
        const startOrientation = this.generateRandomOrientation(id);

        // Generate target orientation (different from start)
        const targetOrientation = this.generateTargetOrientation(id, startOrientation);

        return {
            type: 'polyhedra',
            id,
            shape,
            faces,
            startOrientation,
            targetOrientation,
        };
    }

    private generateFaces(shape: PolyhedraShape): Face[] {
        const faces: Face[] = [];
        const colors = this.rng.shuffle([...FACE_COLORS]);

        switch (shape) {
            case 'cube':
                // Cube has 6 faces
                for (let i = 0; i < 6; i++) {
                    faces.push({
                        id: i,
                        color: colors[i],
                        vertices: this.getCubeFaceVertices(i),
                    });
                }
                break;
            case 'tetrahedron':
                // Tetrahedron has 4 faces
                for (let i = 0; i < 4; i++) {
                    faces.push({
                        id: i,
                        color: colors[i],
                        vertices: this.getTetrahedronFaceVertices(i),
                    });
                }
                break;
            case 'octahedron':
                // Octahedron has 8 faces
                for (let i = 0; i < 8; i++) {
                    faces.push({
                        id: i,
                        color: colors[i % 8],
                        vertices: this.getOctahedronFaceVertices(i),
                    });
                }
                break;
        }

        return faces;
    }

    private getCubeFaceVertices(faceIndex: number): number[] {
        // Standard cube face vertex indices
        const faceVertices = [
            [0, 1, 2, 3], // front
            [4, 5, 6, 7], // back
            [0, 4, 5, 1], // top
            [2, 6, 7, 3], // bottom
            [0, 4, 6, 2], // left
            [1, 5, 7, 3], // right
        ];
        return faceVertices[faceIndex];
    }

    private getTetrahedronFaceVertices(faceIndex: number): number[] {
        const faceVertices = [
            [0, 1, 2],
            [0, 1, 3],
            [1, 2, 3],
            [0, 2, 3],
        ];
        return faceVertices[faceIndex];
    }

    private getOctahedronFaceVertices(faceIndex: number): number[] {
        const faceVertices = [
            [0, 1, 2],
            [0, 2, 3],
            [0, 3, 4],
            [0, 4, 1],
            [5, 2, 1],
            [5, 3, 2],
            [5, 4, 3],
            [5, 1, 4],
        ];
        return faceVertices[faceIndex];
    }

    private generateRandomOrientation(challengeId: number): Quaternion {
        // Start with identity quaternion
        let q: Quaternion = { x: 0, y: 0, z: 0, w: 1 };

        // Apply 0-2 random 90-degree rotations based on challenge difficulty
        const numRotations = challengeId - 4; // 0, 1, or 2
        for (let i = 0; i < numRotations; i++) {
            const axis = this.rng.pick(['X', 'Y', 'Z']);
            const angle = this.rng.pick([90, -90, 180]);
            q = this.applyRotation(q, axis, angle);
        }

        return q;
    }

    private generateTargetOrientation(challengeId: number, start: Quaternion): Quaternion {
        // Generate a target that requires 2-4 rotations based on difficulty
        let q = start;
        const numRotations = 2 + (challengeId - 4); // 2, 3, or 4 rotations

        for (let i = 0; i < numRotations; i++) {
            const axis = this.rng.pick(['X', 'Y', 'Z']);
            const angle = this.rng.pick([90, -90]);
            q = this.applyRotation(q, axis, angle);
        }

        return q;
    }

    private applyRotation(q: Quaternion, axis: string, degrees: number): Quaternion {
        const rad = (degrees * Math.PI) / 180;
        const halfAngle = rad / 2;
        const sinHalf = Math.sin(halfAngle);
        const cosHalf = Math.cos(halfAngle);

        // Rotation quaternion for given axis
        let rotQ: Quaternion;
        switch (axis) {
            case 'X':
                rotQ = { x: sinHalf, y: 0, z: 0, w: cosHalf };
                break;
            case 'Y':
                rotQ = { x: 0, y: sinHalf, z: 0, w: cosHalf };
                break;
            case 'Z':
            default:
                rotQ = { x: 0, y: 0, z: sinHalf, w: cosHalf };
                break;
        }

        // Quaternion multiplication: rotQ * q
        return this.multiplyQuaternions(rotQ, q);
    }

    private multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
        return {
            w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
            x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
            y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
            z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
        };
    }
}

// Export the hash function for testing determinism
export function generateSeed(email: string): number {
    return hashEmail(email);
}
