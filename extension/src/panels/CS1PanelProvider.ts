import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import type {
    ImageData,
    ParsonsProblem,
    ParsonsProblemSet,
    ParsonsExportData,
    WebviewToExtensionMessage,
    SpatialWebviewState,
    SpatialChallengeData,
    SpatialExecutionResult,
    SyntaxExerciseSet,
    SyntaxExportData,
} from '../types';
import { parseSpatialFile } from '../spatial/DSLParser';
import { SeededGenerator } from '../spatial/SeededGenerator';
import { executeChallenge } from '../spatial/DSLExecutor';
import { Challenge, ChallengeBlock } from '../spatial/types';

const NONCE_LENGTH = 32;

function generateNonce(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from({ length: NONCE_LENGTH }, () =>
        chars.charAt(Math.floor(Math.random() * chars.length))
    ).join('');
}

export class CS1PanelProvider implements vscode.WebviewViewProvider {
    private view: vscode.WebviewView | null = null;
    private currentProblemSet: ParsonsProblemSet | null = null;
    private currentSyntaxSet: SyntaxExerciseSet | null = null;
    private currentEmail: string | null = null;
    private currentChallenges: Challenge[] = [];
    private spatialFilePath: string | null = null;
    private spatialFileWatcher: vscode.FileSystemWatcher | null = null;
    private challengeCodeCache: Map<number, string> = new Map();
    private challengeLineNumbers: Map<number, number> = new Map();
    private executionResults: Map<number, SpatialExecutionResult> = new Map();

    constructor(private readonly extensionUri: vscode.Uri) {}

    resolveWebviewView(webviewView: vscode.WebviewView): void {
        this.view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this.extensionUri]
        };

        webviewView.webview.html = this.buildHtml(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async (message: WebviewToExtensionMessage) => {
            switch (message.command) {
                case 'run':
                    vscode.commands.executeCommand('cs1.runCode');
                    break;
                case 'clear':
                    vscode.commands.executeCommand('cs1.clearDisplay');
                    break;
                case 'loadParsonsFile':
                    await this.loadParsonsFile();
                    break;
                case 'exportParsonsAnswers':
                    await this.exportParsonsAnswers(message.data);
                    break;
                case 'initSpatial':
                    await this.initSpatial();
                    break;
                case 'runSpatialChallenge':
                    await this.runSpatialChallenge(message.challengeId);
                    break;
                case 'createSpatialFile':
                    await this.createSpatialFile();
                    break;
                case 'openExistingSpatialFile':
                    await this.openExistingSpatialFile();
                    break;
                case 'openSpatialFile':
                    await this.openSpatialFileAtChallenge((message as any).challengeId);
                    break;
                case 'loadSyntaxFile':
                    await this.loadSyntaxFile();
                    break;
                case 'checkSyntaxAnswer':
                    this.checkSyntaxAnswer((message as any).exerciseId, (message as any).answers);
                    break;
                case 'exportSyntaxAnswers':
                    await this.exportSyntaxAnswers((message as any).data);
                    break;
            }
        });
    }

    displayImage(data: ImageData): void {
        this.view?.webview.postMessage({ type: 'image', data });
    }

    clearDisplay(): void {
        this.view?.webview.postMessage({ type: 'clear' });
    }

    loadProblemSet(problemSet: ParsonsProblemSet): void {
        // Strip solutions before sending to client
        const clientSafe: ParsonsProblemSet = {
            ...problemSet,
            problems: problemSet.problems.map(p => {
                const { solution, ...rest } = p;
                return rest as ParsonsProblem;
            })
        };
        this.currentProblemSet = problemSet;
        this.view?.webview.postMessage({ type: 'loadParsonsSet', problemSet: clientSafe });
    }

    private async loadParsonsFile(): Promise<void> {
        const fileUri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            filters: {
                'Parsons Problem Set': ['json']
            },
            title: 'Select a Parsons Problem Set'
        });

        if (!fileUri || fileUri.length === 0) {
            return;
        }

        try {
            const content = fs.readFileSync(fileUri[0].fsPath, 'utf-8');
            const data = JSON.parse(content);

            // Check if it's a problem set or single problem
            if (data.problems && Array.isArray(data.problems)) {
                this.loadProblemSet(data as ParsonsProblemSet);
            } else if (data.codeLines) {
                // Legacy single problem format - wrap in a set
                const problem = data as ParsonsProblem;
                this.loadProblemSet({
                    id: problem.id,
                    title: problem.title,
                    problems: [problem]
                });
            } else {
                vscode.window.showErrorMessage('Invalid Parsons problem format');
            }
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to load Parsons problems: ${error}`);
        }
    }

    private async exportParsonsAnswers(data: ParsonsExportData): Promise<void> {
        const saveUri = await vscode.window.showSaveDialog({
            filters: {
                'JSON': ['json']
            },
            defaultUri: vscode.Uri.file('parsons-answers.json')
        });

        if (!saveUri) {
            return;
        }

        try {
            fs.writeFileSync(saveUri.fsPath, JSON.stringify(data, null, 2));
            vscode.window.showInformationMessage(`Answers exported to ${saveUri.fsPath}`);
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to export answers: ${error}`);
        }
    }

    // ============ Syntax Methods ============

    loadSyntaxSet(exerciseSet: SyntaxExerciseSet): void {
        this.currentSyntaxSet = exerciseSet;
        this.view?.webview.postMessage({ type: 'loadSyntaxSet', exerciseSet });
    }

    private async loadSyntaxFile(): Promise<void> {
        const fileUri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            filters: {
                'Syntax Exercise Set': ['json']
            },
            title: 'Select a Syntax Exercise Set'
        });

        if (!fileUri || fileUri.length === 0) {
            return;
        }

        try {
            const content = fs.readFileSync(fileUri[0].fsPath, 'utf-8');
            const data = JSON.parse(content);

            if (data.exercises && Array.isArray(data.exercises)) {
                this.loadSyntaxSet(data as SyntaxExerciseSet);
            } else {
                vscode.window.showErrorMessage('Invalid syntax exercise format');
            }
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to load syntax exercises: ${error}`);
        }
    }

    private checkSyntaxAnswer(exerciseId: string, answers: string[]): void {
        if (!this.currentSyntaxSet) {
            return;
        }

        const exercise = this.currentSyntaxSet.exercises.find(e => e.id === exerciseId);
        if (!exercise) {
            return;
        }

        let isCorrect = false;
        let feedback = '';

        if (exercise.type === 'fill-blank' && exercise.blanks) {
            // Check if all blanks are filled correctly
            isCorrect = exercise.blanks.every((blank, index) => {
                const studentAnswer = answers[index]?.trim();
                const correctAnswer = blank.answer.trim();
                return this.answersMatch(studentAnswer, correctAnswer);
            });

            if (!isCorrect) {
                const wrongCount = exercise.blanks.filter((blank, index) => {
                    const studentAnswer = answers[index]?.trim();
                    const correctAnswer = blank.answer.trim();
                    return !this.answersMatch(studentAnswer, correctAnswer);
                }).length;
                feedback = `${wrongCount} blank(s) incorrect. Try again!`;
            } else {
                feedback = 'All blanks filled correctly!';
            }
        } else if (exercise.type === 'find-error' || exercise.type === 'fix-error') {
            // For error exercises, check if the fix matches
            if (exercise.errors && exercise.errors.length > 0) {
                isCorrect = exercise.errors.every((error, index) => {
                    const studentAnswer = answers[index]?.trim();
                    const correctFix = error.fix.trim();
                    return this.answersMatch(studentAnswer, correctFix);
                });

                if (!isCorrect) {
                    feedback = 'Not quite right. Check the error location and try again.';
                } else {
                    feedback = 'Correct! You found and fixed the error.';
                }
            }
        }

        this.view?.webview.postMessage({
            type: 'syntaxResult',
            exerciseId,
            isCorrect,
            feedback
        });
    }

    private answersMatch(student: string, correct: string): boolean {
        if (!student) return false;

        // Normalize both answers
        const normalizedStudent = student.toLowerCase().replace(/\s+/g, ' ').trim();
        const normalizedCorrect = correct.toLowerCase().replace(/\s+/g, ' ').trim();

        // Exact match
        if (normalizedStudent === normalizedCorrect) {
            return true;
        }

        // Strip type hints from student answer and compare base identifier
        // e.g., "name: str" -> "name", "name:Any" -> "name"
        const studentBase = normalizedStudent.split(':')[0].trim();
        if (studentBase === normalizedCorrect) {
            return true;
        }

        return false;
    }

    private async exportSyntaxAnswers(data: SyntaxExportData): Promise<void> {
        const saveUri = await vscode.window.showSaveDialog({
            filters: {
                'JSON': ['json']
            },
            defaultUri: vscode.Uri.file('syntax-answers.json')
        });

        if (!saveUri) {
            return;
        }

        try {
            fs.writeFileSync(saveUri.fsPath, JSON.stringify(data, null, 2));
            vscode.window.showInformationMessage(`Answers exported to ${saveUri.fsPath}`);
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to export answers: ${error}`);
        }
    }

    // ============ Spatial Methods ============

    private async initSpatial(): Promise<void> {
        // Get email from settings
        const config = vscode.workspace.getConfiguration('cs1');
        let email = config.get<string>('studentEmail');

        if (!email || !email.includes('@')) {
            // Prompt user for email
            email = await vscode.window.showInputBox({
                prompt: 'Enter your student email address',
                placeHolder: 'student@university.edu',
                validateInput: (value) => {
                    if (!value.includes('@')) {
                        return 'Please enter a valid email address';
                    }
                    return null;
                }
            });

            if (!email) {
                this.view?.webview.postMessage({
                    type: 'spatialState',
                    state: null
                });
                return;
            }

            // Save to settings
            await config.update('studentEmail', email, vscode.ConfigurationTarget.Global);
        }

        this.currentEmail = email;

        // Generate challenges from email
        const generator = new SeededGenerator(email);
        this.currentChallenges = generator.generateAllChallenges();

        // Check for existing .spatial file
        this.checkForSpatialFile(email);

        // Set up file watcher if file exists
        if (this.spatialFilePath && fs.existsSync(this.spatialFilePath)) {
            this.setupSpatialFileWatcher();
            this.parseSpatialFileContent();
        }

        // Send state to webview
        this.sendSpatialStateToWebview();
    }

    private checkForSpatialFile(email: string): void {
        // Check workspace folder for existing file
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders && workspaceFolders.length > 0) {
            const workspaceRoot = workspaceFolders[0].uri.fsPath;
            const safeEmail = email.replace('@', '_at_').replace(/[^a-zA-Z0-9._-]/g, '_');
            const filename = `${safeEmail}.spatial`;
            const workspacePath = path.join(workspaceRoot, filename);

            if (fs.existsSync(workspacePath)) {
                this.spatialFilePath = workspacePath;
                return;
            }
        }

        // No file found
        this.spatialFilePath = null;
    }

    private async createSpatialFile(): Promise<void> {
        if (!this.currentEmail) {
            vscode.window.showErrorMessage('Please set your email first.');
            return;
        }

        // Sanitize email for filename (replace @ and other problematic chars)
        const safeEmail = this.currentEmail.replace('@', '_at_').replace(/[^a-zA-Z0-9._-]/g, '_');
        const filename = `${safeEmail}.spatial`;

        // Let user choose where to save
        const saveUri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(filename),
            filters: { 'Spatial Files': ['spatial'] },
            title: 'Save Spatial Challenge File'
        });

        if (!saveUri) {
            return; // User cancelled
        }

        try {
            this.spatialFilePath = saveUri.fsPath;

            // Create file with template
            const template = this.generateSpatialTemplate(this.currentEmail);
            fs.writeFileSync(this.spatialFilePath, template, 'utf-8');

            // Open the file in editor
            const doc = await vscode.workspace.openTextDocument(this.spatialFilePath);
            await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.One });

            // Set up file watcher
            this.setupSpatialFileWatcher();
            this.parseSpatialFileContent();

            // Update webview
            this.sendSpatialStateToWebview();
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to create spatial file: ${error}`);
            console.error('createSpatialFile error:', error);
        }
    }

    private async openExistingSpatialFile(): Promise<void> {
        const fileUri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            filters: { 'Spatial Files': ['spatial'] },
            title: 'Open Spatial Challenge File'
        });

        if (!fileUri || fileUri.length === 0) {
            return;
        }

        try {
            this.spatialFilePath = fileUri[0].fsPath;

            // Read file content to extract email from header
            const content = fs.readFileSync(this.spatialFilePath, 'utf-8');
            const emailMatch = content.match(/^#\s*(\S+@\S+)/m);
            console.log('openExistingSpatialFile: emailMatch =', emailMatch);
            if (emailMatch) {
                const email = emailMatch[1];
                this.currentEmail = email;
                console.log('openExistingSpatialFile: extracted email =', email);

                // Save to settings
                const config = vscode.workspace.getConfiguration('cs1');
                await config.update('studentEmail', email, vscode.ConfigurationTarget.Global);

                // Generate challenges from email
                const generator = new SeededGenerator(email);
                this.currentChallenges = generator.generateAllChallenges();
                console.log('openExistingSpatialFile: generated', this.currentChallenges.length, 'challenges');
            } else {
                console.log('openExistingSpatialFile: no email found in file header');
            }

            // Open the file in editor
            const doc = await vscode.workspace.openTextDocument(this.spatialFilePath);
            await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.One });

            // Set up file watcher
            this.setupSpatialFileWatcher();
            this.parseSpatialFileContent();

            // Update webview
            console.log('openExistingSpatialFile: sending state to webview, fileExists =', fs.existsSync(this.spatialFilePath));
            this.sendSpatialStateToWebview();
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to open spatial file: ${error}`);
            console.error('openExistingSpatialFile error:', error);
        }
    }

    private generateSpatialTemplate(email: string): string {
        let content = `# ${email}\n\n`;

        for (let i = 1; i <= 6; i++) {
            const challenge = this.currentChallenges.find(c => c.id === i);
            const type = challenge?.type === 'grid' ? 'Grid Navigation' : 'Rotation';
            content += `# Challenge ${i}: ${type}\n`;
            content += `CHALLENGE ${i} {\n`;
            content += `    # Write your commands here\n`;
            content += `}\n\n`;
        }

        return content;
    }

    private setupSpatialFileWatcher(): void {
        // Clean up existing watcher
        if (this.spatialFileWatcher) {
            this.spatialFileWatcher.dispose();
        }

        if (!this.spatialFilePath) return;

        // Watch the specific file
        const pattern = new vscode.RelativePattern(
            path.dirname(this.spatialFilePath),
            path.basename(this.spatialFilePath)
        );

        this.spatialFileWatcher = vscode.workspace.createFileSystemWatcher(pattern);

        this.spatialFileWatcher.onDidChange(() => {
            this.parseSpatialFileContent();
            this.sendSpatialStateToWebview();
        });
    }

    private parseSpatialFileContent(): void {
        if (!this.spatialFilePath || !fs.existsSync(this.spatialFilePath)) {
            return;
        }

        const content = fs.readFileSync(this.spatialFilePath, 'utf-8');
        const { file, errors } = parseSpatialFile(content);

        // Clear caches
        this.challengeCodeCache.clear();
        this.challengeLineNumbers.clear();

        if (file) {
            // Extract code for each challenge
            const lines = content.split('\n');
            for (const block of file.challenges) {
                // Find the line number for this challenge
                const challengeRegex = new RegExp(`^\\s*CHALLENGE\\s+${block.challengeId}\\s*\\{`, 'i');
                for (let i = 0; i < lines.length; i++) {
                    if (challengeRegex.test(lines[i])) {
                        this.challengeLineNumbers.set(block.challengeId, i + 1); // 1-indexed
                        break;
                    }
                }

                // Extract the code inside the challenge block
                const code = this.extractChallengeCode(block, content);
                this.challengeCodeCache.set(block.challengeId, code);
            }
        }
    }

    private extractChallengeCode(block: ChallengeBlock, content: string): string {
        // Find challenge block in content and extract just the commands
        const lines = content.split('\n');
        const startRegex = new RegExp(`^\\s*CHALLENGE\\s+${block.challengeId}\\s*\\{`, 'i');

        let inBlock = false;
        let braceCount = 0;
        const codeLines: string[] = [];

        for (const line of lines) {
            if (!inBlock && startRegex.test(line)) {
                inBlock = true;
                braceCount = 1;
                continue;
            }

            if (inBlock) {
                // Count braces
                for (const char of line) {
                    if (char === '{') braceCount++;
                    if (char === '}') braceCount--;
                }

                if (braceCount <= 0) {
                    break;
                }

                // Add line (remove leading indent of 4 spaces if present)
                const trimmedLine = line.replace(/^    /, '');
                codeLines.push(trimmedLine);
            }
        }

        return codeLines.join('\n').trim();
    }

    private async openSpatialFileAtChallenge(challengeId: number): Promise<void> {
        if (!this.spatialFilePath) {
            vscode.window.showWarningMessage('No spatial file found. Please initialize first.');
            return;
        }

        if (!fs.existsSync(this.spatialFilePath)) {
            vscode.window.showWarningMessage('Spatial file not found. It may have been deleted.');
            return;
        }

        const lineNumber = this.challengeLineNumbers.get(challengeId) || 1;

        const doc = await vscode.workspace.openTextDocument(this.spatialFilePath);
        const editor = await vscode.window.showTextDocument(doc, {
            preview: false,
            viewColumn: vscode.ViewColumn.One
        });

        // Move cursor to the challenge block (line after CHALLENGE { to start writing)
        const position = new vscode.Position(lineNumber, 0);
        editor.selection = new vscode.Selection(position, position);
        editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
    }

    private async runSpatialChallenge(challengeId: number): Promise<void> {
        if (!this.currentEmail || this.currentChallenges.length === 0) {
            this.view?.webview.postMessage({
                type: 'spatialParseError',
                errors: [{ message: 'No challenges loaded. Please set your email.', line: 1, column: 1 }]
            });
            return;
        }

        if (!this.spatialFilePath || !fs.existsSync(this.spatialFilePath)) {
            this.view?.webview.postMessage({
                type: 'spatialParseError',
                errors: [{ message: 'Spatial file not found. Please initialize.', line: 1, column: 1 }]
            });
            return;
        }

        // Re-parse the file to get latest content
        this.parseSpatialFileContent();

        const content = fs.readFileSync(this.spatialFilePath, 'utf-8');
        const { file, errors } = parseSpatialFile(content);

        if (errors.length > 0) {
            this.view?.webview.postMessage({
                type: 'spatialParseError',
                errors
            });
            return;
        }

        if (!file) {
            this.view?.webview.postMessage({
                type: 'spatialParseError',
                errors: [{ message: 'Failed to parse spatial file', line: 1, column: 1 }]
            });
            return;
        }

        // Find the challenge block
        const block = file.challenges.find(c => c.challengeId === challengeId);
        if (!block) {
            this.view?.webview.postMessage({
                type: 'spatialParseError',
                errors: [{ message: `Challenge ${challengeId} not found in file. Add a CHALLENGE ${challengeId} { } block.`, line: 1, column: 1 }]
            });
            return;
        }

        // Get the generated challenge
        const challenge = this.currentChallenges.find(c => c.id === challengeId);
        if (!challenge) {
            this.view?.webview.postMessage({
                type: 'spatialParseError',
                errors: [{ message: `Challenge ${challengeId} not generated`, line: 1, column: 1 }]
            });
            return;
        }

        // Execute the challenge
        const result = executeChallenge(challenge, block);

        // Convert to webview result type
        const webviewResult: SpatialExecutionResult = {
            success: result.success,
            error: 'error' in result ? result.error : undefined,
        };

        if ('finalState' in result) {
            webviewResult.finalState = {
                position: result.finalState.position,
                facing: result.finalState.facing
            };
            webviewResult.reachedGoal = result.reachedGoal;
            webviewResult.path = result.path;
        }

        if ('finalOrientation' in result) {
            webviewResult.finalOrientation = result.finalOrientation;
            webviewResult.matchesTarget = result.matchesTarget;
        }

        // Store the result
        this.executionResults.set(challengeId, webviewResult);

        this.view?.webview.postMessage({
            type: 'spatialExecutionResult',
            challengeId,
            result: webviewResult
        });

        // Send updated state with code
        this.sendSpatialStateToWebview();
    }

    private sendSpatialStateToWebview(): void {
        console.log('sendSpatialStateToWebview: email =', this.currentEmail, 'challenges =', this.currentChallenges.length);
        if (!this.currentEmail || this.currentChallenges.length === 0) {
            console.log('sendSpatialStateToWebview: sending null state');
            this.view?.webview.postMessage({
                type: 'spatialState',
                state: null
            });
            return;
        }

        // Convert challenges to webview format
        const challengeData: SpatialChallengeData[] = this.currentChallenges.map(c => {
            const code = this.challengeCodeCache.get(c.id) || '';
            if (c.type === 'grid') {
                return {
                    type: 'grid' as const,
                    id: c.id,
                    grid: c.grid,
                    start: c.start,
                    goal: c.goal,
                    code
                };
            } else {
                return {
                    type: 'polyhedra' as const,
                    id: c.id,
                    shape: c.shape,
                    faces: c.faces,
                    startOrientation: c.startOrientation,
                    targetOrientation: c.targetOrientation,
                    code
                };
            }
        });

        // Convert results to array format
        const resultsArray: Array<[number, SpatialExecutionResult]> = [];
        this.executionResults.forEach((result, id) => {
            resultsArray.push([id, result]);
        });

        const fileExists = this.spatialFilePath ? fs.existsSync(this.spatialFilePath) : false;

        const webviewState: SpatialWebviewState = {
            email: this.currentEmail,
            challenges: challengeData,
            results: resultsArray,
            errors: [],
            filePath: this.spatialFilePath || '',
            fileExists
        };

        this.view?.webview.postMessage({
            type: 'spatialState',
            state: webviewState
        });
    }

    dispose(): void {
        if (this.spatialFileWatcher) {
            this.spatialFileWatcher.dispose();
        }
    }

    private buildHtml(webview: vscode.Webview): string {
        const scriptUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'app.js')
        );
        const nonce = generateNonce();

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data: blob:;">
    <title>CS1 Assistant</title>
    <style>
        body { margin: 0; padding: 0; background-color: var(--vscode-editor-background); color: var(--vscode-foreground); font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); }
        .app { min-height: 100%; padding-left: 12px; }
        .tab-content { display: flex; flex-direction: column; padding: 12px; padding-left: 16px; gap: 12px; box-sizing: border-box; }
        .toolbar { display: flex; gap: 8px; align-items: center; }
        .canvas-container { position: relative; min-height: 150px; max-height: 400px; overflow: auto; background-color: rgba(128, 128, 128, 0.15); border: 1px solid rgba(128, 128, 128, 0.3); border-radius: 4px; text-align: center; }
        .canvas-container canvas { display: inline-block; max-width: 100%; image-rendering: pixelated; cursor: crosshair; }
        .canvas-container canvas.hidden { display: none; }
        .empty-state { color: var(--vscode-descriptionForeground); text-align: center; padding: 24px; }
        .image-title { font-weight: 600; }
        .status-bar { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: var(--vscode-descriptionForeground); }
        .pixel-info { display: flex; align-items: center; gap: 8px; font-family: var(--vscode-editor-font-family), monospace; min-width: 200px; }
        .color-swatch { width: 14px; height: 14px; border: 1px solid var(--vscode-contrastBorder); border-radius: 2px; }
        .canvas-flash-overlay { position: absolute; inset: 0; pointer-events: none; animation: flash 0.4s ease-out forwards; border-radius: 4px; }
        @keyframes flash { 0% { background-color: rgba(255, 255, 255, 0.25); } 100% { background-color: transparent; } }
        .problem-header h3 { margin: 0 0 4px 0; font-size: 1.1em; }
        .problem-header p { margin: 0; color: var(--vscode-descriptionForeground); }
        .problem-nav { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
        .problem-counter { font-weight: 600; min-width: 50px; text-align: center; }
        .problem-progress { color: var(--vscode-descriptionForeground); font-size: 12px; }
        .answer-status { font-size: 12px; color: var(--vscode-descriptionForeground); padding: 8px; background-color: rgba(128, 128, 128, 0.1); border-radius: 4px; }
        .parsons-container { display: flex; gap: 8px; flex: 1; min-height: 150px; align-items: stretch; }
        .parsons-arrow { display: flex; align-items: center; justify-content: center; color: var(--vscode-descriptionForeground); font-size: 20px; padding: 0 4px; }
        .blocks-column { flex: 1; display: flex; flex-direction: column; }
        .column-header { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: var(--vscode-descriptionForeground); margin-bottom: 6px; }
        .blocks-area { flex: 1; display: flex; flex-direction: column; background-color: var(--vscode-editor-inactiveSelectionBackground); border-radius: 4px; padding: 8px; min-height: 100px; overflow-y: auto; }
        .solution-area { border: 2px dashed var(--vscode-focusBorder); background-color: rgba(0, 100, 200, 0.05); }
        .solution-area.correct { border-color: var(--vscode-testing-iconPassed); background-color: rgba(35, 134, 54, 0.1); }
        .solution-area.incorrect { border-color: var(--vscode-testing-iconFailed); background-color: rgba(248, 81, 73, 0.1); }
        .code-block { background-color: var(--vscode-editor-background); border: 1px solid var(--vscode-contrastBorder); border-radius: 4px; padding: 8px 12px; margin-bottom: 6px; cursor: grab; user-select: none; }
        .code-block:last-child { margin-bottom: 0; }
        .code-block:hover { background-color: var(--vscode-list-hoverBackground); }
        .code-block:active { cursor: grabbing; }
        .code-block code { font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); white-space: pre; }
        .drop-hint { color: var(--vscode-descriptionForeground); text-align: center; padding: 20px; font-style: italic; border-radius: 4px; transition: background-color 0.15s; }
        .drop-hint.drag-over { background-color: var(--vscode-list-hoverBackground); border: 2px dashed var(--vscode-focusBorder); }
        .drop-indicator { height: 3px; background-color: var(--vscode-focusBorder); border-radius: 2px; margin: 4px 0; }
        .drop-zone-end { min-height: 30px; flex: 1; }
        .code-block.dragging { opacity: 0.5; }
        .solution-area.drag-active { background-color: var(--vscode-list-hoverBackground); }
        .result-message { padding: 8px 12px; border-radius: 4px; font-weight: 500; }
        .result-message.correct { background-color: rgba(35, 134, 54, 0.2); color: var(--vscode-testing-iconPassed); }
        .result-message.incorrect { background-color: rgba(248, 81, 73, 0.2); color: var(--vscode-testing-iconFailed); }
        /* Spatial */
        .spatial-tab { display: flex; flex-direction: column; gap: 12px; }
        .spatial-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid var(--vscode-panel-border); }
        .spatial-email { font-size: 12px; color: var(--vscode-descriptionForeground); }
        .challenge-selector { display: flex; gap: 4px; }
        .challenge-btn { width: 32px; height: 32px; border: 1px solid var(--vscode-contrastBorder); border-radius: 4px; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); cursor: pointer; font-weight: 600; }
        .challenge-btn:hover { background: var(--vscode-button-secondaryHoverBackground); }
        .challenge-btn.selected { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-focusBorder); }
        .challenge-btn.success { border-color: var(--vscode-testing-iconPassed); box-shadow: inset 0 0 0 2px rgba(35, 134, 54, 0.3); }
        .challenge-btn.incomplete { border-color: var(--vscode-editorWarning-foreground); box-shadow: inset 0 0 0 2px rgba(255, 193, 7, 0.3); }
        .challenge-btn.error { border-color: var(--vscode-testing-iconFailed); box-shadow: inset 0 0 0 2px rgba(248, 81, 73, 0.3); }
        .spatial-main { display: flex; gap: 16px; flex: 1; min-height: 0; }
        .spatial-viewer { flex: 1; display: flex; flex-direction: column; }
        .spatial-editor { flex: 1; display: flex; flex-direction: column; gap: 8px; }
        .editor-header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
        .result-badge { font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 600; }
        .result-badge.success { background: rgba(35, 134, 54, 0.2); color: var(--vscode-testing-iconPassed); }
        .result-badge.incomplete { background: rgba(255, 193, 7, 0.2); color: var(--vscode-editorWarning-foreground); }
        .result-badge.error { background: rgba(248, 81, 73, 0.2); color: var(--vscode-testing-iconFailed); }
        .code-editor { flex: 1; min-height: 150px; }
        .code-preview { flex: 1; min-height: 100px; max-height: 200px; overflow: auto; background: var(--vscode-editor-background); border: 1px solid var(--vscode-panel-border); border-radius: 4px; }
        .code-display { margin: 0; padding: 12px; font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); white-space: pre-wrap; }
        .code-empty { padding: 20px; text-align: center; color: var(--vscode-descriptionForeground); font-style: italic; }
        .file-prompt { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 24px; background: var(--vscode-editor-background); border: 1px dashed var(--vscode-panel-border); border-radius: 4px; text-align: center; }
        .file-prompt p { margin: 0; }
        .file-hint { font-size: 12px; color: var(--vscode-descriptionForeground); }
        .file-hint code { background: var(--vscode-textCodeBlock-background); padding: 2px 6px; border-radius: 3px; }
        .file-actions { display: flex; gap: 8px; }
        .execution-error { padding: 8px 12px; background: rgba(248, 81, 73, 0.1); border: 1px solid var(--vscode-testing-iconFailed); border-radius: 4px; color: var(--vscode-testing-iconFailed); font-size: 12px; }
        .editor-actions { display: flex; gap: 8px; }
        .command-reference { font-size: 12px; }
        .command-reference summary { cursor: pointer; color: var(--vscode-descriptionForeground); }
        .command-reference ul { margin: 8px 0; padding-left: 20px; }
        .command-reference li { margin: 4px 0; }
        .command-reference code { background: var(--vscode-textCodeBlock-background); padding: 1px 4px; border-radius: 3px; }
        .three-canvas { border-radius: 4px; overflow: hidden; background: #1e1e1e; }
        .three-canvas canvas { display: block; }
        .grid-renderer, .polyhedra-renderer { display: flex; flex-direction: column; gap: 8px; }
        .grid-legend { display: flex; gap: 16px; justify-content: center; font-size: 11px; }
        .legend-item { display: flex; align-items: center; gap: 4px; }
        .legend-color { width: 12px; height: 12px; border-radius: 2px; }
        .polyhedra-info { display: flex; justify-content: space-between; font-size: 11px; color: var(--vscode-descriptionForeground); }
        .axis-legend { display: flex; gap: 8px; }
        .spatial-errors { background: rgba(248, 81, 73, 0.1); border: 1px solid var(--vscode-testing-iconFailed); border-radius: 4px; padding: 12px; }
        .spatial-errors h3 { margin: 0 0 8px 0; color: var(--vscode-testing-iconFailed); }
        .error-item { margin: 4px 0; font-size: 12px; }
        .error-location { font-weight: 600; margin-right: 8px; }
        .error-message { color: var(--vscode-errorForeground); }
        /* Syntax exercises */
        .syntax-exercise-area { margin: 12px 0; }
        .syntax-code-block { background: var(--vscode-editor-background); border: 1px solid var(--vscode-panel-border); border-radius: 4px; padding: 12px; margin: 0; font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); white-space: pre-wrap; overflow-x: auto; }
        .syntax-blank-input { font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border); border-radius: 3px; padding: 2px 6px; margin: 0 2px; color: var(--vscode-input-foreground); }
        .syntax-blank-input:focus { outline: 1px solid var(--vscode-focusBorder); border-color: var(--vscode-focusBorder); }
        .syntax-fix-error { display: flex; flex-direction: column; gap: 12px; }
        .error-inputs { display: flex; flex-direction: column; gap: 8px; }
        .error-input-group { display: flex; flex-direction: column; gap: 4px; }
        .error-input-group .error-location { font-size: 12px; color: var(--vscode-editorWarning-foreground); font-weight: 500; }
        .syntax-fix-input { font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border); border-radius: 4px; padding: 8px; color: var(--vscode-input-foreground); width: 100%; box-sizing: border-box; }
        .syntax-fix-input:focus { outline: 1px solid var(--vscode-focusBorder); border-color: var(--vscode-focusBorder); }
        .syntax-hints { font-size: 12px; margin: 8px 0; }
        .syntax-hints summary { cursor: pointer; color: var(--vscode-descriptionForeground); }
        .syntax-hints ul { margin: 8px 0; padding-left: 20px; }
        .syntax-hints li { margin: 4px 0; color: var(--vscode-descriptionForeground); }
    </style>
</head>
<body>
    <div id="root"></div>
    <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
    }
}
