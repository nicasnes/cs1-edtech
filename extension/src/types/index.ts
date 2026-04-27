// ============ Media Types ============

export interface ImageData {
    width: number;
    height: number;
    format: 'rgba';
    pixels: string;
    title?: string;
}

export interface PixelInfo {
    x: number;
    y: number;
    r: number;
    g: number;
    b: number;
    a: number;
}

// ============ Parsons Types ============

export interface CodeLine {
    code: string;
    indent: number;
    distractor?: boolean;
}

export interface ParsonsProblem {
    id: string;
    title: string;
    description: string;
    codeLines: CodeLine[];
    solution?: number[]; // Only used by autograder, stripped before sending to client
    shuffle?: boolean;
}

export interface ParsonsProblemSet {
    id: string;
    title: string;
    problems: ParsonsProblem[];
}

export interface StudentAnswer {
    problemId: string;
    order: number[];
}

export interface DraggableBlock {
    id: number;
    code: string;
    indent: number;
}

// ============ Syntax Exercise Types ============

export interface SyntaxExercise {
    id: string;
    title: string;
    description: string;
    code: string;           // Code with errors or blanks
    blanks?: SyntaxBlank[]; // For fill-in-the-blank exercises
    errors?: SyntaxError[]; // For error identification exercises
    type: 'fill-blank' | 'find-error' | 'fix-error';
    hints?: string[];
}

export interface SyntaxBlank {
    id: number;
    position: number;       // Character position in code
    length: number;         // Length of the blank placeholder
    answer: string;         // Correct answer
    placeholder?: string;   // Display placeholder (e.g., "___")
}

export interface SyntaxError {
    line: number;
    column: number;
    message: string;
    fix: string;           // The corrected version
}

export interface SyntaxExerciseSet {
    id: string;
    title: string;
    exercises: SyntaxExercise[];
}

export interface SyntaxStudentAnswer {
    exerciseId: string;
    answers: string[];     // Filled blanks or identified errors
    isCorrect?: boolean;
}

// ============ Message Types ============

// Messages from webview to extension
export type WebviewToExtensionMessage =
    | { command: 'run' }
    | { command: 'clear' }
    | { command: 'loadParsonsFile' }
    | { command: 'exportParsonsAnswers'; data: ParsonsExportData }
    | { command: 'initSpatial' }
    | { command: 'runSpatialChallenge'; challengeId: number }
    | { command: 'createSpatialFile' }
    | { command: 'openExistingSpatialFile' }
    | { command: 'openSpatialFile'; challengeId: number }
    | { command: 'loadSyntaxFile' }
    | { command: 'checkSyntaxAnswer'; exerciseId: string; answers: string[] }
    | { command: 'exportSyntaxAnswers'; data: SyntaxExportData };

// Messages from extension to webview
export type ExtensionToWebviewMessage =
    | { type: 'image'; data: ImageData }
    | { type: 'clear' }
    | { type: 'loadParsonsSet'; problemSet: ParsonsProblemSet }
    | { type: 'loadParsons'; problem: ParsonsProblem } // Legacy single problem
    | { type: 'spatialState'; state: SpatialWebviewState }
    | { type: 'spatialExecutionResult'; challengeId: number; result: SpatialExecutionResult }
    | { type: 'spatialParseError'; errors: SpatialParseError[] }
    | { type: 'loadSyntaxSet'; exerciseSet: SyntaxExerciseSet }
    | { type: 'syntaxResult'; exerciseId: string; isCorrect: boolean; feedback?: string };

// Spatial types for webview messaging
export interface SpatialParseError {
    message: string;
    line: number;
    column: number;
}

export interface SpatialExecutionResult {
    success: boolean;
    error?: string;
    // Grid results
    finalState?: { position: { x: number; y: number; z: number }; facing: string };
    reachedGoal?: boolean;
    path?: { x: number; y: number; z: number }[];
    // Polyhedra results
    finalOrientation?: { x: number; y: number; z: number; w: number };
    matchesTarget?: boolean;
}

export interface SpatialWebviewState {
    email: string | null;
    challenges: SpatialChallengeData[];
    results: Array<[number, SpatialExecutionResult]>;
    errors: SpatialParseError[];
    filePath: string;
    fileExists: boolean;
}

export interface SpatialChallengeData {
    type: 'grid' | 'polyhedra';
    id: number;
    code?: string; // Current code from file
    // Grid-specific
    grid?: { type: string; position: { x: number; y: number; z: number } }[][][];
    start?: { position: { x: number; y: number; z: number }; facing: string };
    goal?: { x: number; y: number; z: number };
    // Polyhedra-specific
    shape?: string;
    faces?: { id: number; color: string; vertices: number[] }[];
    startOrientation?: { x: number; y: number; z: number; w: number };
    targetOrientation?: { x: number; y: number; z: number; w: number };
}

export interface ParsonsExportData {
    problemSetId: string;
    problemSetTitle: string;
    exportedAt: string;
    answers: StudentAnswer[];
}

export interface SyntaxExportData {
    exerciseSetId: string;
    exerciseSetTitle: string;
    exportedAt: string;
    answers: SyntaxStudentAnswer[];
}
