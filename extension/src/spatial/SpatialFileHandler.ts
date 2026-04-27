import * as vscode from 'vscode';
import { parseSpatialFile } from './DSLParser';
import { SeededGenerator } from './SeededGenerator';
import { executeAllChallenges } from './DSLExecutor';
import { Challenge, ExecutionResult, ParseError } from './types';

export interface SpatialFileState {
    email: string | null;
    challenges: Challenge[];
    results: Map<number, ExecutionResult>;
    errors: ParseError[];
    filePath: string;
}

export class SpatialFileHandler {
    private fileWatcher: vscode.FileSystemWatcher | undefined;
    private currentState: SpatialFileState | null = null;
    private onStateChange: ((state: SpatialFileState | null) => void) | null = null;

    constructor() {}

    setOnStateChange(callback: (state: SpatialFileState | null) => void): void {
        this.onStateChange = callback;
    }

    getCurrentState(): SpatialFileState | null {
        return this.currentState;
    }

    async startWatching(): Promise<void> {
        // Watch for .spatial files in the workspace
        this.fileWatcher = vscode.workspace.createFileSystemWatcher('**/*.spatial');

        this.fileWatcher.onDidChange(uri => this.handleFileChange(uri));
        this.fileWatcher.onDidCreate(uri => this.handleFileChange(uri));
        this.fileWatcher.onDidDelete(uri => this.handleFileDelete(uri));
    }

    async processFile(uri: vscode.Uri): Promise<SpatialFileState> {
        const content = await vscode.workspace.fs.readFile(uri);
        const source = Buffer.from(content).toString('utf-8');

        const { file, errors } = parseSpatialFile(source);

        if (!file || errors.length > 0) {
            const state: SpatialFileState = {
                email: null,
                challenges: [],
                results: new Map(),
                errors,
                filePath: uri.fsPath,
            };
            this.currentState = state;
            this.notifyStateChange();
            return state;
        }

        // Generate challenges from email
        const generator = new SeededGenerator(file.email);
        const challenges = generator.generateAllChallenges();

        // Execute student solutions
        const results = executeAllChallenges(challenges, file.challenges);

        const state: SpatialFileState = {
            email: file.email,
            challenges,
            results,
            errors: [],
            filePath: uri.fsPath,
        };

        this.currentState = state;
        this.notifyStateChange();
        return state;
    }

    private async handleFileChange(uri: vscode.Uri): Promise<void> {
        // Only process if it's the currently active spatial file or no file is active
        if (this.currentState === null || this.currentState.filePath === uri.fsPath) {
            await this.processFile(uri);
        }
    }

    private handleFileDelete(uri: vscode.Uri): void {
        if (this.currentState?.filePath === uri.fsPath) {
            this.currentState = null;
            this.notifyStateChange();
        }
    }

    private notifyStateChange(): void {
        if (this.onStateChange) {
            this.onStateChange(this.currentState);
        }
    }

    dispose(): void {
        this.fileWatcher?.dispose();
    }
}

// Helper to extract email from filename
export function extractEmailFromFilename(filename: string): string | null {
    // Expected format: student@university.edu.spatial
    if (!filename.endsWith('.spatial')) {
        return null;
    }
    const email = filename.slice(0, -'.spatial'.length);
    if (email.includes('@')) {
        return email;
    }
    return null;
}
