// ============ Spatial Types ============

// Basic vector types
export interface Vec3 {
    x: number;
    y: number;
    z: number;
}

export interface Quaternion {
    x: number;
    y: number;
    z: number;
    w: number;
}

// Grid challenge types
export type CardinalDirection = 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';

export type CellType = 'empty' | 'obstacle' | 'start' | 'goal';

export interface Cell {
    type: CellType;
    position: Vec3;
}

export interface GridState {
    position: Vec3;
    facing: CardinalDirection;
}

export interface GridChallenge {
    type: 'grid';
    id: number;
    grid: Cell[][][]; // [x][y][z] - 5x5x3 grid
    start: GridState;
    goal: Vec3;
}

// Polyhedra challenge types
export type PolyhedraShape = 'cube' | 'tetrahedron' | 'octahedron';

export interface Face {
    id: number;
    color: string;
    vertices: number[]; // indices into shape vertex array
}

export interface PolyhedraChallenge {
    type: 'polyhedra';
    id: number;
    shape: PolyhedraShape;
    faces: Face[];
    startOrientation: Quaternion;
    targetOrientation: Quaternion;
}

export type Challenge = GridChallenge | PolyhedraChallenge;

// DSL Token types
export type TokenType =
    | 'CHALLENGE'
    | 'MOVE'
    | 'TURN'
    | 'ROTATE'
    | 'REPEAT'
    | 'DIRECTION' // FORWARD, BACK, UP, DOWN
    | 'TURN_DIRECTION' // LEFT, RIGHT
    | 'AXIS' // X, Y, Z
    | 'NUMBER'
    | 'LBRACE'
    | 'RBRACE'
    | 'COMMENT'
    | 'NEWLINE'
    | 'EOF';

export interface Token {
    type: TokenType;
    value: string;
    line: number;
    column: number;
}

// DSL AST types
export type MoveDirection = 'FORWARD' | 'BACK' | 'UP' | 'DOWN';
export type TurnDirection = 'LEFT' | 'RIGHT';
export type RotationAxis = 'X' | 'Y' | 'Z';

export interface MoveCommand {
    type: 'MOVE';
    direction: MoveDirection;
    distance: number;
}

export interface TurnCommand {
    type: 'TURN';
    direction: TurnDirection;
}

export interface RotateCommand {
    type: 'ROTATE';
    axis: RotationAxis;
    degrees: number; // 90, -90, or 180
}

export interface RepeatCommand {
    type: 'REPEAT';
    count: number;
    body: Command[];
}

export type Command = MoveCommand | TurnCommand | RotateCommand | RepeatCommand;

export interface ChallengeBlock {
    challengeId: number;
    commands: Command[];
}

export interface ParsedFile {
    email: string;
    challenges: ChallengeBlock[];
}

// Execution result types
export interface GridExecutionResult {
    success: boolean;
    finalState: GridState;
    reachedGoal: boolean;
    path: Vec3[]; // For visualization
    error?: string;
}

export interface PolyhedraExecutionResult {
    success: boolean;
    finalOrientation: Quaternion;
    matchesTarget: boolean;
    error?: string;
}

export type ExecutionResult = GridExecutionResult | PolyhedraExecutionResult;

// Parse error type
export interface ParseError {
    message: string;
    line: number;
    column: number;
}

// Grading types
export interface ChallengeGrade {
    challengeId: number;
    passed: boolean;
    score: number; // 0-100
    feedback: string;
}

export interface SubmissionGrade {
    email: string;
    totalScore: number;
    maxScore: number;
    challenges: ChallengeGrade[];
    gradedAt: string;
}
