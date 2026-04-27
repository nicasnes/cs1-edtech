import {
    Vec3,
    Quaternion,
    CardinalDirection,
    GridState,
    GridChallenge,
    PolyhedraChallenge,
    Challenge,
    Command,
    ChallengeBlock,
    GridExecutionResult,
    PolyhedraExecutionResult,
    ExecutionResult,
} from './types.js';

// Direction vectors for movement
const DIRECTION_DELTAS: Record<CardinalDirection, Vec3> = {
    NORTH: { x: 0, y: 0, z: -1 },
    SOUTH: { x: 0, y: 0, z: 1 },
    EAST: { x: 1, y: 0, z: 0 },
    WEST: { x: -1, y: 0, z: 0 },
};

// Turn mappings
const LEFT_TURN: Record<CardinalDirection, CardinalDirection> = {
    NORTH: 'WEST',
    WEST: 'SOUTH',
    SOUTH: 'EAST',
    EAST: 'NORTH',
};

const RIGHT_TURN: Record<CardinalDirection, CardinalDirection> = {
    NORTH: 'EAST',
    EAST: 'SOUTH',
    SOUTH: 'WEST',
    WEST: 'NORTH',
};

// Vector helpers
function addVec3(a: Vec3, b: Vec3): Vec3 {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scaleVec3(v: Vec3, s: number): Vec3 {
    return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function equalsVec3(a: Vec3, b: Vec3): boolean {
    return a.x === b.x && a.y === b.y && a.z === b.z;
}

// Quaternion helpers
function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
    return {
        w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
        x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
        y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    };
}

function normalizeQuaternion(q: Quaternion): Quaternion {
    const len = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
    if (len === 0) return { x: 0, y: 0, z: 0, w: 1 };
    return {
        x: q.x / len,
        y: q.y / len,
        z: q.z / len,
        w: q.w / len,
    };
}

function createRotationQuaternion(axis: 'X' | 'Y' | 'Z', degrees: number): Quaternion {
    const rad = (degrees * Math.PI) / 180;
    const halfAngle = rad / 2;
    const sinHalf = Math.sin(halfAngle);
    const cosHalf = Math.cos(halfAngle);

    switch (axis) {
        case 'X':
            return { x: sinHalf, y: 0, z: 0, w: cosHalf };
        case 'Y':
            return { x: 0, y: sinHalf, z: 0, w: cosHalf };
        case 'Z':
            return { x: 0, y: 0, z: sinHalf, w: cosHalf };
    }
}

function quaternionsEqual(a: Quaternion, b: Quaternion, tolerance: number = 0.001): boolean {
    // Quaternions q and -q represent the same rotation
    const dotPos = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
    const dotNeg = -a.x * b.x - a.y * b.y - a.z * b.z - a.w * b.w;

    // Check if either the same or negated quaternion matches
    return Math.abs(1 - Math.abs(dotPos)) < tolerance || Math.abs(1 - Math.abs(dotNeg)) < tolerance;
}

// Grid executor
class GridExecutor {
    private challenge: GridChallenge;
    private state: GridState;
    private path: Vec3[];

    constructor(challenge: GridChallenge) {
        this.challenge = challenge;
        this.state = {
            position: { ...challenge.start.position },
            facing: challenge.start.facing,
        };
        this.path = [{ ...this.state.position }];
    }

    execute(commands: Command[]): GridExecutionResult {
        try {
            for (const command of commands) {
                this.executeCommand(command);
            }

            const reachedGoal = equalsVec3(this.state.position, this.challenge.goal);

            return {
                success: true,
                finalState: { ...this.state },
                reachedGoal,
                path: [...this.path],
            };
        } catch (e) {
            return {
                success: false,
                finalState: { ...this.state },
                reachedGoal: false,
                path: [...this.path],
                error: e instanceof Error ? e.message : 'Unknown error',
            };
        }
    }

    private executeCommand(command: Command): void {
        switch (command.type) {
            case 'MOVE':
                this.executeMove(command.direction, command.distance);
                break;
            case 'TURN':
                this.executeTurn(command.direction);
                break;
            case 'REPEAT':
                for (let i = 0; i < command.count; i++) {
                    for (const cmd of command.body) {
                        this.executeCommand(cmd);
                    }
                }
                break;
            case 'ROTATE':
                throw new Error('ROTATE command not allowed in grid challenges');
        }
    }

    private executeMove(direction: string, distance: number): void {
        for (let i = 0; i < distance; i++) {
            const delta = this.getMoveDelta(direction);
            const newPos = addVec3(this.state.position, delta);

            // Check bounds
            if (!this.isInBounds(newPos)) {
                throw new Error(`Move out of bounds at (${newPos.x}, ${newPos.y}, ${newPos.z})`);
            }

            // Check collision
            if (this.isObstacle(newPos)) {
                throw new Error(`Collision with obstacle at (${newPos.x}, ${newPos.y}, ${newPos.z})`);
            }

            this.state.position = newPos;
            this.path.push({ ...newPos });
        }
    }

    private getMoveDelta(direction: string): Vec3 {
        switch (direction) {
            case 'FORWARD':
                return DIRECTION_DELTAS[this.state.facing];
            case 'BACK':
                return scaleVec3(DIRECTION_DELTAS[this.state.facing], -1);
            case 'UP':
                return { x: 0, y: 1, z: 0 };
            case 'DOWN':
                return { x: 0, y: -1, z: 0 };
            default:
                throw new Error(`Unknown direction: ${direction}`);
        }
    }

    private executeTurn(direction: string): void {
        if (direction === 'LEFT') {
            this.state.facing = LEFT_TURN[this.state.facing];
        } else if (direction === 'RIGHT') {
            this.state.facing = RIGHT_TURN[this.state.facing];
        }
    }

    private isInBounds(pos: Vec3): boolean {
        const grid = this.challenge.grid;
        return (
            pos.x >= 0 &&
            pos.x < grid.length &&
            pos.y >= 0 &&
            pos.y < grid[0].length &&
            pos.z >= 0 &&
            pos.z < grid[0][0].length
        );
    }

    private isObstacle(pos: Vec3): boolean {
        return this.challenge.grid[pos.x][pos.y][pos.z].type === 'obstacle';
    }
}

// Polyhedra executor
class PolyhedraExecutor {
    private challenge: PolyhedraChallenge;
    private orientation: Quaternion;

    constructor(challenge: PolyhedraChallenge) {
        this.challenge = challenge;
        this.orientation = { ...challenge.startOrientation };
    }

    execute(commands: Command[]): PolyhedraExecutionResult {
        try {
            for (const command of commands) {
                this.executeCommand(command);
            }

            const matchesTarget = quaternionsEqual(
                normalizeQuaternion(this.orientation),
                normalizeQuaternion(this.challenge.targetOrientation)
            );

            return {
                success: true,
                finalOrientation: normalizeQuaternion(this.orientation),
                matchesTarget,
            };
        } catch (e) {
            return {
                success: false,
                finalOrientation: normalizeQuaternion(this.orientation),
                matchesTarget: false,
                error: e instanceof Error ? e.message : 'Unknown error',
            };
        }
    }

    private executeCommand(command: Command): void {
        switch (command.type) {
            case 'ROTATE':
                this.executeRotate(command.axis, command.degrees);
                break;
            case 'REPEAT':
                for (let i = 0; i < command.count; i++) {
                    for (const cmd of command.body) {
                        this.executeCommand(cmd);
                    }
                }
                break;
            case 'MOVE':
            case 'TURN':
                throw new Error('MOVE/TURN commands not allowed in polyhedra challenges');
        }
    }

    private executeRotate(axis: 'X' | 'Y' | 'Z', degrees: number): void {
        const rotQ = createRotationQuaternion(axis, degrees);
        this.orientation = multiplyQuaternions(rotQ, this.orientation);
    }
}

// Main execution function
export function executeChallenge(challenge: Challenge, block: ChallengeBlock): ExecutionResult {
    // Validate challenge type matches commands
    if (challenge.type === 'grid') {
        const executor = new GridExecutor(challenge);
        return executor.execute(block.commands);
    } else {
        const executor = new PolyhedraExecutor(challenge);
        return executor.execute(block.commands);
    }
}

// Execute all challenges from a parsed file
export function executeAllChallenges(
    challenges: Challenge[],
    blocks: ChallengeBlock[]
): Map<number, ExecutionResult> {
    const results = new Map<number, ExecutionResult>();

    for (const block of blocks) {
        const challenge = challenges.find(c => c.id === block.challengeId);
        if (challenge) {
            const result = executeChallenge(challenge, block);
            results.set(block.challengeId, result);
        }
    }

    return results;
}

// Export helpers for testing
export { multiplyQuaternions, normalizeQuaternion, quaternionsEqual, createRotationQuaternion };
