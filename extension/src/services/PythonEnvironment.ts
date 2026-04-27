import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const VENV_DIR = '.cs1-venv';
const CS1_SDK_DIR = 'python-sdk';

interface PythonPaths {
    python: string;
    venvDir: string;
    sitePackages: string;
}

function getPlatformPaths(venvDir: string): PythonPaths {
    const isWindows = process.platform === 'win32';
    return {
        venvDir,
        python: isWindows
            ? path.join(venvDir, 'Scripts', 'python.exe')
            : path.join(venvDir, 'bin', 'python'),
        sitePackages: isWindows
            ? path.join(venvDir, 'Lib', 'site-packages')
            : path.join(venvDir, 'lib', 'python3.*', 'site-packages'),
    };
}

async function commandExists(command: string): Promise<boolean> {
    try {
        const checkCmd = process.platform === 'win32' ? 'where' : 'which';
        await execAsync(`${checkCmd} ${command}`);
        return true;
    } catch {
        return false;
    }
}

async function runCommand(
    command: string,
    cwd: string,
    progress?: vscode.Progress<{ message?: string }>
): Promise<{ stdout: string; stderr: string }> {
    progress?.report({ message: command.split(' ')[0] + '...' });
    return execAsync(command, { cwd });
}

export class PythonEnvironment {
    private readonly extensionPath: string;
    private readonly globalStoragePath: string;
    private pythonPath: string | null = null;
    private venvPath: string | null = null;

    constructor(context: vscode.ExtensionContext) {
        this.extensionPath = context.extensionPath;
        this.globalStoragePath = context.globalStorageUri.fsPath;
    }

    async provision(): Promise<void> {
        await vscode.window.withProgress(
            {
                location: vscode.ProgressLocation.Notification,
                title: 'CS1 Assistant',
                cancellable: false,
            },
            async (progress) => {
                progress.report({ message: 'Setting up Python environment...' });

                // Ensure global storage exists
                if (!fs.existsSync(this.globalStoragePath)) {
                    fs.mkdirSync(this.globalStoragePath, { recursive: true });
                }

                const venvDir = path.join(this.globalStoragePath, VENV_DIR);
                const paths = getPlatformPaths(venvDir);

                // Check if venv already exists and is valid
                if (fs.existsSync(paths.python)) {
                    this.pythonPath = paths.python;
                    this.venvPath = venvDir;
                    progress.report({ message: 'Environment ready' });
                    return;
                }

                // Check for uv
                const hasUv = await commandExists('uv');
                if (!hasUv) {
                    const install = await vscode.window.showErrorMessage(
                        'CS1 Assistant requires uv (Python package manager). Install it?',
                        'Install uv',
                        'Cancel'
                    );
                    if (install === 'Install uv') {
                        await this.installUv(progress);
                    } else {
                        throw new Error('uv is required for CS1 Assistant');
                    }
                }

                // Create venv with uv
                progress.report({ message: 'Creating virtual environment...' });
                await runCommand(`uv venv "${venvDir}"`, this.globalStoragePath, progress);

                // Install dependencies
                progress.report({ message: 'Installing Pillow...' });
                await runCommand(
                    `uv pip install --python "${paths.python}" pillow`,
                    this.globalStoragePath,
                    progress
                );

                // Install cs1 package from extension
                progress.report({ message: 'Installing CS1 SDK...' });
                const cs1SdkPath = path.join(this.extensionPath, CS1_SDK_DIR);
                await runCommand(
                    `uv pip install --python "${paths.python}" -e "${cs1SdkPath}"`,
                    this.globalStoragePath,
                    progress
                );

                this.pythonPath = paths.python;
                this.venvPath = venvDir;

                progress.report({ message: 'Environment ready!' });
            }
        );
    }

    private async installUv(
        progress: vscode.Progress<{ message?: string }>
    ): Promise<void> {
        progress.report({ message: 'Installing uv...' });

        const isWindows = process.platform === 'win32';
        const command = isWindows
            ? 'powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"'
            : 'curl -LsSf https://astral.sh/uv/install.sh | sh';

        try {
            await execAsync(command);
        } catch (error) {
            throw new Error(
                'Failed to install uv. Please install manually: https://docs.astral.sh/uv/getting-started/installation/'
            );
        }
    }

    getPythonPath(): string {
        if (!this.pythonPath) {
            throw new Error('Python environment not provisioned');
        }
        return this.pythonPath;
    }

    getVenvPath(): string {
        if (!this.venvPath) {
            throw new Error('Python environment not provisioned');
        }
        return this.venvPath;
    }

    isProvisioned(): boolean {
        return this.pythonPath !== null;
    }
}
