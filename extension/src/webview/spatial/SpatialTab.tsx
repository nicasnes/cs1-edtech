import { useState, useCallback, useEffect } from 'react';
import { VSCodeButton } from '@vscode/webview-ui-toolkit/react';
import { vscodeApi } from '../vscode-api';
import { GridRenderer } from './GridRenderer';
import { PolyhedraRenderer } from './PolyhedraRenderer';

// Re-define types here to avoid circular imports from extension
interface Vec3 {
    x: number;
    y: number;
    z: number;
}

interface Quaternion {
    x: number;
    y: number;
    z: number;
    w: number;
}

type CardinalDirection = 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';

interface GridState {
    position: Vec3;
    facing: CardinalDirection;
}

interface Cell {
    type: 'empty' | 'obstacle' | 'start' | 'goal';
    position: Vec3;
}

interface Face {
    id: number;
    color: string;
    vertices: number[];
}

interface GridChallenge {
    type: 'grid';
    id: number;
    code?: string;
    grid: Cell[][][];
    start: GridState;
    goal: Vec3;
}

interface PolyhedraChallenge {
    type: 'polyhedra';
    id: number;
    code?: string;
    shape: 'cube' | 'tetrahedron' | 'octahedron';
    faces: Face[];
    startOrientation: Quaternion;
    targetOrientation: Quaternion;
}

type Challenge = GridChallenge | PolyhedraChallenge;

interface GridExecutionResult {
    success: boolean;
    finalState: GridState;
    reachedGoal: boolean;
    path: Vec3[];
    error?: string;
}

interface PolyhedraExecutionResult {
    success: boolean;
    finalOrientation: Quaternion;
    matchesTarget: boolean;
    error?: string;
}

type ExecutionResult = GridExecutionResult | PolyhedraExecutionResult;

interface ParseError {
    message: string;
    line: number;
    column: number;
}

interface SpatialState {
    email: string | null;
    challenges: Challenge[];
    results: Map<number, ExecutionResult>;
    errors: ParseError[];
    filePath: string;
    fileExists: boolean;
}

export function SpatialTab() {
    const [state, setState] = useState<SpatialState | null>(null);
    const [selectedChallenge, setSelectedChallenge] = useState<number>(1);
    const [isRunning, setIsRunning] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Initialize on mount
    useEffect(() => {
        vscodeApi.postMessage({ command: 'initSpatial' });
    }, []);

    // Handle messages from extension
    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;

            if (message.type === 'spatialState') {
                setIsLoading(false);
                if (!message.state) {
                    setState(null);
                    return;
                }
                // Convert results Map if it comes as array
                const results = new Map<number, ExecutionResult>();
                if (message.state?.results) {
                    if (Array.isArray(message.state.results)) {
                        message.state.results.forEach(([key, value]: [number, ExecutionResult]) => {
                            results.set(key, value);
                        });
                    } else if (message.state.results instanceof Map) {
                        message.state.results.forEach((value: ExecutionResult, key: number) => {
                            results.set(key, value);
                        });
                    }
                }
                setState({
                    ...message.state,
                    results,
                });
            } else if (message.type === 'spatialExecutionResult') {
                setState((prev) => {
                    if (!prev) return prev;
                    const newResults = new Map(prev.results);
                    newResults.set(message.challengeId, message.result);
                    return { ...prev, results: newResults };
                });
                setIsRunning(false);
            } else if (message.type === 'spatialParseError') {
                setState((prev) => {
                    if (!prev) return prev;
                    return { ...prev, errors: message.errors };
                });
                setIsRunning(false);
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    const handleRun = useCallback(() => {
        setIsRunning(true);
        setState(prev => prev ? { ...prev, errors: [] } : prev);
        vscodeApi.postMessage({
            command: 'runSpatialChallenge',
            challengeId: selectedChallenge,
        });
    }, [selectedChallenge]);

    const handleCreateFile = useCallback(() => {
        vscodeApi.postMessage({ command: 'createSpatialFile' });
    }, []);

    const handleOpenExisting = useCallback(() => {
        vscodeApi.postMessage({ command: 'openExistingSpatialFile' });
    }, []);

    const handleOpenFile = useCallback(() => {
        vscodeApi.postMessage({
            command: 'openSpatialFile',
            challengeId: selectedChallenge,
        });
    }, [selectedChallenge]);

    const currentChallenge = state?.challenges.find((c) => c.id === selectedChallenge);
    const currentResult = state?.results.get(selectedChallenge);

    // Get result status
    const getResultStatus = (result: ExecutionResult | undefined) => {
        if (!result) return null;
        if (!result.success) return 'error';
        if ('reachedGoal' in result) {
            return result.reachedGoal ? 'success' : 'incomplete';
        }
        if ('matchesTarget' in result) {
            return result.matchesTarget ? 'success' : 'incomplete';
        }
        return null;
    };

    const resultStatus = getResultStatus(currentResult);

    // Loading state
    if (isLoading) {
        return (
            <div className="tab-content">
                <div className="empty-state">
                    <p>Loading challenges...</p>
                </div>
            </div>
        );
    }

    // No email state
    if (!state) {
        return (
            <div className="tab-content">
                <div className="empty-state">
                    <p>No email configured.</p>
                    <p>Click below to set your student email and generate challenges.</p>
                    <VSCodeButton onClick={() => vscodeApi.postMessage({ command: 'initSpatial' })}>
                        Set Email
                    </VSCodeButton>
                </div>
            </div>
        );
    }

    // Parse errors shown inline below

    return (
        <div className="tab-content spatial-tab">
            <div className="spatial-header">
                <span className="spatial-email">{state.email}</span>
                <div className="challenge-selector">
                    {[1, 2, 3, 4, 5, 6].map((id) => {
                        const result = state.results.get(id);
                        const status = getResultStatus(result);
                        return (
                            <button
                                key={id}
                                className={`challenge-btn ${selectedChallenge === id ? 'selected' : ''} ${status || ''}`}
                                onClick={() => {
                                    setSelectedChallenge(id);
                                    setState(prev => prev ? { ...prev, errors: [] } : prev);
                                }}
                            >
                                {id}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="spatial-main">
                <div className="spatial-viewer">
                    {currentChallenge?.type === 'grid' && (
                        <GridRenderer
                            grid={currentChallenge.grid}
                            start={currentChallenge.start}
                            goal={currentChallenge.goal}
                            currentPosition={
                                currentResult && 'finalState' in currentResult
                                    ? currentResult.finalState
                                    : undefined
                            }
                            path={
                                currentResult && 'path' in currentResult ? currentResult.path : undefined
                            }
                        />
                    )}
                    {currentChallenge?.type === 'polyhedra' && (
                        <PolyhedraRenderer
                            shape={currentChallenge.shape}
                            faces={currentChallenge.faces}
                            currentOrientation={
                                currentResult && 'finalOrientation' in currentResult
                                    ? currentResult.finalOrientation
                                    : currentChallenge.startOrientation
                            }
                            targetOrientation={currentChallenge.targetOrientation}
                        />
                    )}
                </div>

                <div className="spatial-editor">
                    <div className="editor-header">
                        <span>
                            Challenge {selectedChallenge} ({currentChallenge?.type === 'grid' ? 'Grid' : 'Rotation'})
                        </span>
                        {resultStatus && (
                            <span className={`result-badge ${resultStatus}`}>
                                {resultStatus === 'success'
                                    ? 'Solved!'
                                    : resultStatus === 'error'
                                      ? 'Error'
                                      : 'Not quite...'}
                            </span>
                        )}
                    </div>

                    {!state.fileExists ? (
                        <div className="file-prompt">
                            <p>Create or open your spatial file to get started.</p>
                            <p className="file-hint">File: <code>{state.email?.replace('@', '_at_')}.spatial</code></p>
                            <div className="file-actions">
                                <VSCodeButton onClick={handleCreateFile}>
                                    Create New File
                                </VSCodeButton>
                                <VSCodeButton appearance="secondary" onClick={handleOpenExisting}>
                                    Open Existing
                                </VSCodeButton>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="code-preview">
                                {currentChallenge?.code ? (
                                    <pre className="code-display"><code>{currentChallenge.code}</code></pre>
                                ) : (
                                    <div className="code-empty">
                                        No code yet. Click "Open File" to add commands.
                                    </div>
                                )}
                            </div>

                            {state.errors.length > 0 && (
                                <div className="execution-error">
                                    {state.errors.map((e, i) => (
                                        <div key={i}>Line {e.line}: {e.message}</div>
                                    ))}
                                </div>
                            )}

                            {currentResult && !currentResult.success && currentResult.error && (
                                <div className="execution-error">{currentResult.error}</div>
                            )}
                        </>
                    )}

                    {state.fileExists && (
                        <div className="editor-actions">
                            <VSCodeButton onClick={handleOpenFile}>
                                Open File
                            </VSCodeButton>
                            <VSCodeButton onClick={handleRun} disabled={isRunning || !currentChallenge?.code?.trim()}>
                                {isRunning ? 'Running...' : 'Run'}
                            </VSCodeButton>
                        </div>
                    )}

                    <div className="command-reference">
                        <details>
                            <summary>Command Reference</summary>
                            {currentChallenge?.type === 'grid' ? (
                                <ul>
                                    <li>
                                        <code>MOVE FORWARD</code> - Move forward 1 cell
                                    </li>
                                    <li>
                                        <code>MOVE BACK</code> - Move backward 1 cell
                                    </li>
                                    <li>
                                        <code>MOVE UP</code> - Move up 1 cell
                                    </li>
                                    <li>
                                        <code>MOVE DOWN</code> - Move down 1 cell
                                    </li>
                                    <li>
                                        <code>TURN LEFT</code> - Turn 90 degrees left
                                    </li>
                                    <li>
                                        <code>TURN RIGHT</code> - Turn 90 degrees right
                                    </li>
                                    <li>
                                        <code>REPEAT n {'{ ... }'}</code> - Repeat commands n times
                                    </li>
                                </ul>
                            ) : (
                                <ul>
                                    <li>
                                        <code>ROTATE X 90</code> - Rotate 90 degrees around X axis
                                    </li>
                                    <li>
                                        <code>ROTATE Y -90</code> - Rotate -90 degrees around Y axis
                                    </li>
                                    <li>
                                        <code>ROTATE Z 180</code> - Rotate 180 degrees around Z axis
                                    </li>
                                    <li>
                                        <code>REPEAT n {'{ ... }'}</code> - Repeat commands n times
                                    </li>
                                </ul>
                            )}
                        </details>
                    </div>
                </div>
            </div>
        </div>
    );
}
