import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import JSZip from 'jszip';

const ASSIGNMENT_FILES: Record<number, string[]> = {
    1: ['*.py', '*.txt'],
    2: ['*.py', '*.jpg', '*.png', '*.txt'],
    3: ['*.py', '*.jpg', '*.png', '*.txt'],
};

function isValidEduEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.edu$/i.test(email);
}

async function getStudentEmail(): Promise<string | undefined> {
    const config = vscode.workspace.getConfiguration('cs1');
    const savedEmail = config.get<string>('studentEmail');

    if (savedEmail && isValidEduEmail(savedEmail)) {
        return savedEmail;
    }

    const email = await vscode.window.showInputBox({
        prompt: 'Enter your school email address',
        placeHolder: 'student@school.edu',
        validateInput: (value) => {
            if (!isValidEduEmail(value)) {
                return 'Please enter a valid .edu email address';
            }
            return null;
        }
    });

    if (email) {
        await config.update('studentEmail', email, vscode.ConfigurationTarget.Global);
    }

    return email;
}

async function selectAssignment(): Promise<number | undefined> {
    const choice = await vscode.window.showQuickPick(
        ['Assignment 1', 'Assignment 2', 'Assignment 3'],
        { placeHolder: 'Select assignment to submit' }
    );

    if (!choice) return undefined;
    return parseInt(choice.replace('Assignment ', ''), 10);
}

async function collectFiles(workspaceRoot: string, patterns: string[]): Promise<Map<string, Buffer>> {
    const files = new Map<string, Buffer>();

    for (const pattern of patterns) {
        const uris = await vscode.workspace.findFiles(
            new vscode.RelativePattern(workspaceRoot, pattern)
        );

        for (const uri of uris) {
            const relativePath = path.relative(workspaceRoot, uri.fsPath);
            const content = fs.readFileSync(uri.fsPath);
            files.set(relativePath, content);
        }
    }

    return files;
}

export async function packageSubmission(): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        vscode.window.showErrorMessage('No workspace folder open');
        return;
    }

    const email = await getStudentEmail();
    if (!email) return;

    const assignment = await selectAssignment();
    if (!assignment) return;

    const patterns = ASSIGNMENT_FILES[assignment];
    const files = await collectFiles(workspaceFolder.uri.fsPath, patterns);

    if (files.size === 0) {
        vscode.window.showWarningMessage('No files found matching the assignment criteria');
        return;
    }

    const zip = new JSZip();
    for (const [filename, content] of files) {
        zip.file(filename, content);
    }

    const zipContent = await zip.generateAsync({ type: 'nodebuffer' });
    const emailPrefix = email.split('@')[0];
    const zipFilename = `${emailPrefix}_assignment${assignment}_submission.zip`;
    const zipPath = path.join(workspaceFolder.uri.fsPath, zipFilename);

    fs.writeFileSync(zipPath, zipContent);

    const openFolder = await vscode.window.showInformationMessage(
        `Submission package created: ${zipFilename}`,
        'Open Folder'
    );

    if (openFolder) {
        vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(zipPath));
    }
}
