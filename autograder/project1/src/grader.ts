import * as fs from 'fs';
import * as path from 'path';
import {
    SeededGenerator,
    parseSpatialFile,
    executeChallenge,
    Challenge,
    ChallengeBlock,
    ChallengeGrade,
    SubmissionGrade,
    ExecutionResult,
} from './shared/index.js';

export interface GradeOptions {
    verbose?: boolean;
}

export function gradeSubmission(filePath: string, options: GradeOptions = {}): SubmissionGrade | null {
    const { verbose = false } = options;

    // Read file
    let content: string;
    try {
        content = fs.readFileSync(filePath, 'utf-8');
    } catch (err) {
        console.error(`Error reading file ${filePath}:`, err);
        return null;
    }

    // Parse file
    const { file, errors } = parseSpatialFile(content);
    if (!file || errors.length > 0) {
        if (verbose) {
            console.error(`Parse errors in ${filePath}:`);
            errors.forEach((e) => console.error(`  Line ${e.line}: ${e.message}`));
        }
        return {
            email: extractEmailFromFilename(filePath) || 'unknown',
            totalScore: 0,
            maxScore: 600,
            challenges: [],
            gradedAt: new Date().toISOString(),
        };
    }

    // Generate expected challenges from email
    const generator = new SeededGenerator(file.email);
    const expectedChallenges = generator.generateAllChallenges();

    // Grade each challenge
    const challengeGrades: ChallengeGrade[] = [];
    let totalScore = 0;

    for (let i = 1; i <= 6; i++) {
        const block = file.challenges.find((c) => c.challengeId === i);
        const challenge = expectedChallenges.find((c) => c.id === i);

        if (!block || !challenge) {
            challengeGrades.push({
                challengeId: i,
                passed: false,
                score: 0,
                feedback: block ? 'Challenge not found in generated set' : 'No solution provided',
            });
            continue;
        }

        // Validate command types match challenge type
        const typeError = validateCommandTypes(challenge, block);
        if (typeError) {
            challengeGrades.push({
                challengeId: i,
                passed: false,
                score: 0,
                feedback: typeError,
            });
            continue;
        }

        // Execute and grade
        const result = executeChallenge(challenge, block);
        const grade = calculateGrade(challenge, result, verbose);
        challengeGrades.push(grade);
        totalScore += grade.score;
    }

    return {
        email: file.email,
        totalScore,
        maxScore: 600,
        challenges: challengeGrades,
        gradedAt: new Date().toISOString(),
    };
}

function validateCommandTypes(challenge: Challenge, block: ChallengeBlock): string | null {
    const hasGridCommands = block.commands.some(
        (c) => c.type === 'MOVE' || c.type === 'TURN' || (c.type === 'REPEAT' && hasGridCommandsInBody(c.body))
    );
    const hasRotateCommands = block.commands.some(
        (c) => c.type === 'ROTATE' || (c.type === 'REPEAT' && hasRotateCommandsInBody(c.body))
    );

    if (challenge.type === 'grid' && hasRotateCommands) {
        return 'ROTATE commands not allowed in grid challenges (1-3)';
    }
    if (challenge.type === 'polyhedra' && hasGridCommands) {
        return 'MOVE/TURN commands not allowed in polyhedra challenges (4-6)';
    }
    return null;
}

function hasGridCommandsInBody(commands: any[]): boolean {
    return commands.some(
        (c) => c.type === 'MOVE' || c.type === 'TURN' || (c.type === 'REPEAT' && hasGridCommandsInBody(c.body))
    );
}

function hasRotateCommandsInBody(commands: any[]): boolean {
    return commands.some((c) => c.type === 'ROTATE' || (c.type === 'REPEAT' && hasRotateCommandsInBody(c.body)));
}

function calculateGrade(challenge: Challenge, result: ExecutionResult, verbose: boolean): ChallengeGrade {
    const challengeId = challenge.id;

    if (!result.success) {
        return {
            challengeId,
            passed: false,
            score: 0,
            feedback: result.error || 'Execution failed',
        };
    }

    if (challenge.type === 'grid') {
        const gridResult = result as { reachedGoal: boolean; finalState: any };
        if (gridResult.reachedGoal) {
            return {
                challengeId,
                passed: true,
                score: 100,
                feedback: 'Goal reached successfully!',
            };
        } else {
            // Partial credit based on how close they got
            const partialScore = 25; // Basic attempt credit
            return {
                challengeId,
                passed: false,
                score: partialScore,
                feedback: `Did not reach goal. Final position: (${gridResult.finalState.position.x}, ${gridResult.finalState.position.y}, ${gridResult.finalState.position.z})`,
            };
        }
    } else {
        const polyResult = result as { matchesTarget: boolean };
        if (polyResult.matchesTarget) {
            return {
                challengeId,
                passed: true,
                score: 100,
                feedback: 'Target orientation achieved!',
            };
        } else {
            return {
                challengeId,
                passed: false,
                score: 25, // Partial credit for valid attempt
                feedback: 'Final orientation does not match target',
            };
        }
    }
}

function extractEmailFromFilename(filePath: string): string | null {
    const basename = path.basename(filePath);
    if (basename.endsWith('.spatial')) {
        const email = basename.slice(0, -'.spatial'.length);
        if (email.includes('@')) {
            return email;
        }
    }
    return null;
}

export function gradeBatch(directory: string, options: GradeOptions = {}): SubmissionGrade[] {
    const results: SubmissionGrade[] = [];

    // Find all .spatial files
    const files = fs.readdirSync(directory).filter((f) => f.endsWith('.spatial'));

    for (const file of files) {
        const filePath = path.join(directory, file);
        const grade = gradeSubmission(filePath, options);
        if (grade) {
            results.push(grade);
        }
    }

    return results;
}
