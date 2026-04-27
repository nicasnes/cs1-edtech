import * as vscode from 'vscode';
import { CS1PanelProvider } from './panels/CS1PanelProvider';
import { MediaServer } from './python/MediaServer';
import { PythonRunner } from './python/PythonRunner';
import { PythonEnvironment } from './services/PythonEnvironment';
import { packageSubmission } from './services/SubmissionPackager';

export async function activate(context: vscode.ExtensionContext) {
    console.log('CS1 Assistant extension is now active');

    // Provision Python environment
    const pythonEnv = new PythonEnvironment(context);
    try {
        await pythonEnv.provision();
    } catch (error) {
        vscode.window.showErrorMessage(`Failed to set up Python environment: ${error}`);
        return;
    }

    const panelProvider = new CS1PanelProvider(context.extensionUri);

    const mediaServer = new MediaServer((type, data) => {
        if (type === 'image') {
            panelProvider.displayImage(data);
        }
    });

    const port = await mediaServer.start();
    console.log(`CS1 Media Server started on port ${port}`);

    const pythonRunner = new PythonRunner(pythonEnv.getPythonPath(), port);

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('cs1.panel', panelProvider)
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.showMediaViewer', () => {
            vscode.commands.executeCommand('cs1.panel.focus');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.runCode', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('No active Python file to run');
                return;
            }

            if (editor.document.languageId !== 'python') {
                vscode.window.showWarningMessage('Active file is not a Python file');
                return;
            }

            await editor.document.save();
            pythonRunner.runFile(editor.document.uri.fsPath);
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.clearDisplay', () => {
            panelProvider.clearDisplay();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.packageSubmission', packageSubmission)
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.openDocs', () => {
            const config = vscode.workspace.getConfiguration('cs1');
            const docsUrl = config.get<string>('docsUrl') || 'https://cs1-course.example.edu/docs/';
            vscode.env.openExternal(vscode.Uri.parse(docsUrl));
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.openParsons', async () => {
            await vscode.commands.executeCommand('cs1.panel.focus');
            // The webview handles file selection via the "Load Problem" button
            vscode.window.showInformationMessage('Switch to the Parsons tab and click "Load Problem"');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.openSyntaxExercise', () => {
            vscode.window.showInformationMessage('Syntax Exercises coming soon!');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('cs1.openSpatial', async () => {
            await vscode.commands.executeCommand('cs1.panel.focus');
            vscode.window.showInformationMessage('Switch to the Spatial tab to work on spatial challenges');
        })
    );

    context.subscriptions.push({
        dispose: () => {
            mediaServer.stop();
            pythonRunner.dispose();
            panelProvider.dispose();
        }
    });
}

export function deactivate() {
    // Cleanup handled by subscriptions
}
