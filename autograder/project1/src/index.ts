#!/usr/bin/env node
import * as fs from 'fs';
import * as path from 'path';
import { gradeSubmission, gradeBatch, GradeOptions } from './grader.js';

function printUsage(): void {
    console.log(`
Spatial Reasoning Autograder
============================

Usage:
  node dist/index.js <file.spatial>           Grade a single submission
  node dist/index.js batch <directory>        Grade all .spatial files in directory

Options:
  --verbose, -v     Show detailed output
  --json           Output results as JSON
  --output, -o     Write results to file

Examples:
  node dist/index.js student@university.edu.spatial
  node dist/index.js batch ./submissions --json -o results.json
  node dist/index.js batch ./submissions --verbose
`);
}

function parseArgs(args: string[]): {
    command: 'single' | 'batch' | 'help';
    target: string;
    options: GradeOptions & { json?: boolean; output?: string };
} {
    const options: GradeOptions & { json?: boolean; output?: string } = {};
    let command: 'single' | 'batch' | 'help' = 'help';
    let target = '';

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];

        if (arg === '--help' || arg === '-h') {
            return { command: 'help', target: '', options };
        }

        if (arg === '--verbose' || arg === '-v') {
            options.verbose = true;
            continue;
        }

        if (arg === '--json') {
            options.json = true;
            continue;
        }

        if (arg === '--output' || arg === '-o') {
            options.output = args[++i];
            continue;
        }

        if (arg === 'batch') {
            command = 'batch';
            target = args[++i] || '';
            continue;
        }

        // Assume it's a file path
        if (!target && arg.endsWith('.spatial')) {
            command = 'single';
            target = arg;
        }
    }

    return { command, target, options };
}

function formatGrade(grade: any): string {
    const lines: string[] = [];
    lines.push(`\nEmail: ${grade.email}`);
    lines.push(`Total Score: ${grade.totalScore}/${grade.maxScore} (${((grade.totalScore / grade.maxScore) * 100).toFixed(1)}%)`);
    lines.push('\nChallenges:');

    for (const challenge of grade.challenges) {
        const status = challenge.passed ? '[PASS]' : '[FAIL]';
        lines.push(`  ${status} Challenge ${challenge.challengeId}: ${challenge.score}/100`);
        lines.push(`         ${challenge.feedback}`);
    }

    return lines.join('\n');
}

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    const { command, target, options } = parseArgs(args);

    if (command === 'help' || !target) {
        printUsage();
        process.exit(0);
    }

    if (command === 'single') {
        if (!fs.existsSync(target)) {
            console.error(`Error: File not found: ${target}`);
            process.exit(1);
        }

        const result = gradeSubmission(target, options);
        if (!result) {
            console.error('Error: Failed to grade submission');
            process.exit(1);
        }

        if (options.json) {
            const output = JSON.stringify(result, null, 2);
            if (options.output) {
                fs.writeFileSync(options.output, output);
                console.log(`Results written to ${options.output}`);
            } else {
                console.log(output);
            }
        } else {
            console.log(formatGrade(result));
        }
    }

    if (command === 'batch') {
        if (!fs.existsSync(target)) {
            console.error(`Error: Directory not found: ${target}`);
            process.exit(1);
        }

        const stats = fs.statSync(target);
        if (!stats.isDirectory()) {
            console.error(`Error: Not a directory: ${target}`);
            process.exit(1);
        }

        const results = gradeBatch(target, options);

        if (options.json) {
            const output = JSON.stringify(results, null, 2);
            if (options.output) {
                fs.writeFileSync(options.output, output);
                console.log(`Results written to ${options.output}`);
            } else {
                console.log(output);
            }
        } else {
            console.log(`\nGraded ${results.length} submissions:`);
            console.log('='.repeat(50));

            // Sort by score
            results.sort((a, b) => b.totalScore - a.totalScore);

            for (const result of results) {
                console.log(formatGrade(result));
                console.log('-'.repeat(50));
            }

            // Summary
            const avgScore = results.reduce((sum, r) => sum + r.totalScore, 0) / results.length;
            const passCount = results.filter((r) => r.totalScore >= 400).length; // 4/6 challenges

            console.log('\nSummary:');
            console.log(`  Total submissions: ${results.length}`);
            console.log(`  Average score: ${avgScore.toFixed(1)}/600`);
            console.log(`  Passing (>=400): ${passCount}/${results.length}`);
        }
    }
}

main().catch((err) => {
    console.error('Error:', err);
    process.exit(1);
});
