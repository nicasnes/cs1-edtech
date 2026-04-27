import * as vscode from 'vscode';

export class PythonRunner {
    private readonly pythonPath: string;
    private readonly port: number;
    private terminal: vscode.Terminal | null = null;

    constructor(pythonPath: string, port: number) {
        this.pythonPath = pythonPath;
        this.port = port;
    }

    runFile(filePath: string): void {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

        // Reuse or create terminal
        if (!this.terminal || this.terminal.exitStatus !== undefined) {
            this.terminal = vscode.window.createTerminal({
                name: 'CS1 Python',
                env: {
                    CS1_PORT: String(this.port)
                },
                cwd: workspaceFolder
            });
        }

        this.terminal.show();
        this.terminal.sendText(`"${this.pythonPath}" "${filePath}"`);
    }

    dispose(): void {
        this.terminal?.dispose();
    }
}
