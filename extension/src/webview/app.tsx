import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VSCodeButton, VSCodePanels, VSCodePanelTab, VSCodePanelView } from '@vscode/webview-ui-toolkit/react';
import { vscodeApi } from './vscode-api';
import type {
    ImageData,
    PixelInfo,
    ParsonsProblem,
    ParsonsProblemSet,
    StudentAnswer,
    DraggableBlock,
    ExtensionToWebviewMessage,
    SyntaxExercise,
    SyntaxExerciseSet,
    SyntaxStudentAnswer
} from '../types';
import { SpatialTab } from './spatial';
import './app.css';

// ============ Media Viewer Tab ============

function MediaViewerTab() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [hasImage, setHasImage] = useState(false);
    const [pixelInfo, setPixelInfo] = useState<PixelInfo | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [flashKey, setFlashKey] = useState(0);
    const [title, setTitle] = useState<string | null>(null);

    const handleRun = useCallback(() => {
        vscodeApi.postMessage({ command: 'run' });
    }, []);

    const handleClear = useCallback(() => {
        setHasImage(false);
        setPixelInfo(null);
        setLastUpdated(null);
        setTitle(null);
        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }
    }, []);

    const renderImage = useCallback((data: ImageData) => {
        const canvas = canvasRef.current;
        if (!canvas) {
            console.error('Canvas ref is null');
            return;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            console.error('Could not get 2d context');
            return;
        }

        console.log('Rendering image:', data.width, 'x', data.height);

        canvas.width = data.width;
        canvas.height = data.height;

        const pixels = Uint8Array.from(atob(data.pixels), c => c.charCodeAt(0));
        const imageData = new ImageData(
            new Uint8ClampedArray(pixels),
            data.width,
            data.height
        );

        ctx.putImageData(imageData, 0, 0);
        setHasImage(true);
        setLastUpdated(new Date());
        setFlashKey(k => k + 1);
        setTitle(data.title ?? null);
    }, []);

    const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        const x = Math.floor((e.clientX - rect.left) * scaleX);
        const y = Math.floor((e.clientY - rect.top) * scaleY);

        if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) {
            setPixelInfo(null);
            return;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const pixel = ctx.getImageData(x, y, 1, 1).data;
        setPixelInfo({
            x,
            y,
            r: pixel[0],
            g: pixel[1],
            b: pixel[2],
            a: pixel[3],
        });
    }, []);

    const handleMouseLeave = useCallback(() => {
        setPixelInfo(null);
    }, []);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;

            if (message.type === 'image') {
                renderImage(message.data);
            } else if (message.type === 'clear') {
                handleClear();
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [renderImage, handleClear]);

    return (
        <div className="tab-content">
            <div className="toolbar">
                <VSCodeButton onClick={handleRun}>Run</VSCodeButton>
                <span style={{ width: '8px', display: 'inline-block' }}></span>
                <VSCodeButton appearance="secondary" onClick={handleClear}>Clear</VSCodeButton>
            </div>

            {title && <div className="image-title">{title}</div>}

            <div className="canvas-container">
                {!hasImage && (
                    <div className="empty-state">
                        Run your Python code to display images here.
                    </div>
                )}
                <canvas
                    ref={canvasRef}
                    className={hasImage ? '' : 'hidden'}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={handleMouseLeave}
                />
                {hasImage && <div key={flashKey} className="canvas-flash-overlay" />}
            </div>

            <div className="status-bar">
                <div className="pixel-info">
                    {pixelInfo && (
                        <>
                            <span>({String(pixelInfo.x).padStart(3)}, {String(pixelInfo.y).padStart(3)})</span>
                            <span
                                className="color-swatch"
                                style={{
                                    backgroundColor: `rgba(${pixelInfo.r}, ${pixelInfo.g}, ${pixelInfo.b}, ${pixelInfo.a / 255})`
                                }}
                            />
                            <span>R:{String(pixelInfo.r).padStart(3)} G:{String(pixelInfo.g).padStart(3)} B:{String(pixelInfo.b).padStart(3)}</span>
                        </>
                    )}
                </div>
                <div className="last-updated">
                    {lastUpdated && `Updated ${lastUpdated.toLocaleTimeString()}`}
                </div>
            </div>
        </div>
    );
}

// ============ Parsons Tab ============

function shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

type ProblemBlocksState = {
    sourceBlocks: DraggableBlock[];
    solutionBlocks: DraggableBlock[];
};

function ParsonsTab() {
    const [problemSet, setProblemSet] = useState<ParsonsProblemSet | null>(null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answers, setAnswers] = useState<Map<string, StudentAnswer>>(new Map());
    const [problemStates, setProblemStates] = useState<Map<string, ProblemBlocksState>>(new Map());
    const [sourceBlocks, setSourceBlocks] = useState<DraggableBlock[]>([]);
    const [solutionBlocks, setSolutionBlocks] = useState<DraggableBlock[]>([]);
    const [draggedBlock, setDraggedBlock] = useState<DraggableBlock | null>(null);
    const [dragSource, setDragSource] = useState<'source' | 'solution' | null>(null);
    const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

    const currentProblem = problemSet?.problems[currentIndex] ?? null;

    const initializeProblem = useCallback((prob: ParsonsProblem, savedStates: Map<string, ProblemBlocksState>) => {
        const savedState = savedStates.get(prob.id);
        if (savedState) {
            setSourceBlocks(savedState.sourceBlocks);
            setSolutionBlocks(savedState.solutionBlocks);
            return;
        }

        const blocks: DraggableBlock[] = prob.codeLines.map((line, index) => ({
            id: index,
            code: line.code,
            indent: line.indent,
        }));

        setSolutionBlocks([]);
        if (prob.shuffle !== false) {
            setSourceBlocks(shuffleArray(blocks));
        } else {
            setSourceBlocks(blocks);
        }
    }, []);

    const initializeProblemSet = useCallback((ps: ParsonsProblemSet) => {
        setProblemSet(ps);
        setCurrentIndex(0);
        setAnswers(new Map());
        setProblemStates(new Map());
        setDraggedBlock(null);
        setDragSource(null);
        setDropTargetIndex(null);
        if (ps.problems.length > 0) {
            initializeProblem(ps.problems[0], new Map());
        }
    }, [initializeProblem]);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;

            if (message.type === 'loadParsonsSet') {
                initializeProblemSet(message.problemSet);
            } else if (message.type === 'loadParsons') {
                const singleProblem = message.problem as ParsonsProblem;
                initializeProblemSet({
                    id: singleProblem.id,
                    title: singleProblem.title,
                    problems: [singleProblem]
                });
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [initializeProblemSet]);

    useEffect(() => {
        if (currentProblem && solutionBlocks.length > 0) {
            setAnswers(prev => {
                const newAnswers = new Map(prev);
                newAnswers.set(currentProblem.id, {
                    problemId: currentProblem.id,
                    order: solutionBlocks.map(b => b.id),
                });
                return newAnswers;
            });
        }
    }, [currentProblem, solutionBlocks]);

    const goToProblem = useCallback((index: number) => {
        if (!problemSet || index < 0 || index >= problemSet.problems.length) return;

        if (currentProblem) {
            setProblemStates(prev => {
                const newStates = new Map(prev);
                newStates.set(currentProblem.id, {
                    sourceBlocks: [...sourceBlocks],
                    solutionBlocks: [...solutionBlocks]
                });
                setCurrentIndex(index);
                initializeProblem(problemSet.problems[index], newStates);
                return newStates;
            });
        } else {
            setCurrentIndex(index);
            initializeProblem(problemSet.problems[index], problemStates);
        }

        setDraggedBlock(null);
        setDragSource(null);
        setDropTargetIndex(null);
    }, [problemSet, currentProblem, sourceBlocks, solutionBlocks, initializeProblem, problemStates]);

    const handleDragStart = (block: DraggableBlock, source: 'source' | 'solution') => {
        setDraggedBlock(block);
        setDragSource(source);
    };

    const handleDropOnSolution = (e: React.DragEvent, dropIndex?: number) => {
        e.preventDefault();
        e.stopPropagation();
        if (!draggedBlock) return;

        const blockToMove = draggedBlock;
        const source = dragSource;

        setDraggedBlock(null);
        setDragSource(null);
        setDropTargetIndex(null);

        if (source === 'source') {
            setSourceBlocks(prev => prev.filter(b => b.id !== blockToMove.id));
            setSolutionBlocks(prev => {
                if (prev.some(b => b.id === blockToMove.id)) return prev;
                if (dropIndex !== undefined) {
                    const newBlocks = [...prev];
                    newBlocks.splice(dropIndex, 0, blockToMove);
                    return newBlocks;
                }
                return [...prev, blockToMove];
            });
        } else if (source === 'solution' && dropIndex !== undefined) {
            setSolutionBlocks(prev => {
                const filtered = prev.filter(b => b.id !== blockToMove.id);
                filtered.splice(dropIndex, 0, blockToMove);
                return filtered;
            });
        }
    };

    const handleDropOnSource = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!draggedBlock || dragSource !== 'solution') return;

        const blockToMove = draggedBlock;

        setDraggedBlock(null);
        setDragSource(null);
        setDropTargetIndex(null);

        setSolutionBlocks(prev => prev.filter(b => b.id !== blockToMove.id));
        setSourceBlocks(prev => {
            if (prev.some(b => b.id === blockToMove.id)) return prev;
            return [...prev, blockToMove];
        });
    };

    const handleDragEnd = () => {
        setDraggedBlock(null);
        setDragSource(null);
        setDropTargetIndex(null);
    };

    const handleReset = () => {
        if (currentProblem) {
            setProblemStates(prev => {
                const newStates = new Map(prev);
                newStates.delete(currentProblem.id);
                return newStates;
            });
            initializeProblem(currentProblem, new Map());
            setAnswers(prev => {
                const newAnswers = new Map(prev);
                newAnswers.delete(currentProblem.id);
                return newAnswers;
            });
        }
    };

    const handleLoad = () => {
        vscodeApi.postMessage({ command: 'loadParsonsFile' });
    };

    const handleExport = () => {
        if (!problemSet) return;
        const exportData = {
            problemSetId: problemSet.id,
            problemSetTitle: problemSet.title,
            exportedAt: new Date().toISOString(),
            answers: Array.from(answers.values())
        };
        vscodeApi.postMessage({ command: 'exportParsonsAnswers', data: exportData });
    };

    if (!problemSet) {
        return (
            <div className="tab-content">
                <div className="empty-state">
                    <p>No problem set loaded.</p>
                    <VSCodeButton onClick={handleLoad}>Load Problem Set</VSCodeButton>
                </div>
            </div>
        );
    }

    const attemptedCount = answers.size;

    return (
        <div className="tab-content">
            <div className="problem-header">
                <div className="problem-nav">
                    <VSCodeButton
                        appearance="icon"
                        onClick={() => goToProblem(currentIndex - 1)}
                        disabled={currentIndex === 0}
                    >
                        ←
                    </VSCodeButton>
                    <span className="problem-counter">
                        {currentIndex + 1} / {problemSet.problems.length}
                    </span>
                    <VSCodeButton
                        appearance="icon"
                        onClick={() => goToProblem(currentIndex + 1)}
                        disabled={currentIndex === problemSet.problems.length - 1}
                    >
                        →
                    </VSCodeButton>
                    <span className="problem-progress">
                        ({attemptedCount} attempted)
                    </span>
                </div>
                <h3>{currentProblem?.title}</h3>
                <p>{currentProblem?.description}</p>
            </div>

            <div className="parsons-container">
                <div className="blocks-column">
                    <div className="column-header">Available Blocks</div>
                    <div
                        className="blocks-area source-area"
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={handleDropOnSource}
                    >
                        {sourceBlocks.map(block => (
                            <div
                                key={block.id}
                                className={`code-block ${draggedBlock?.id === block.id ? 'dragging' : ''}`}
                                draggable
                                onDragStart={() => handleDragStart(block, 'source')}
                                onDragEnd={handleDragEnd}
                            >
                                <code>{block.code}</code>
                            </div>
                        ))}
                        {sourceBlocks.length === 0 && (
                            <div className="drop-hint">All blocks used! Drag here to remove.</div>
                        )}
                    </div>
                </div>

                <div className="parsons-arrow">→</div>

                <div className="blocks-column">
                    <div className="column-header">Your Solution</div>
                    <div
                        className={`blocks-area solution-area ${draggedBlock ? 'drag-active' : ''}`}
                        onDragOver={(e) => {
                            e.preventDefault();
                            if (solutionBlocks.length === 0) {
                                setDropTargetIndex(0);
                            }
                        }}
                        onDragLeave={() => setDropTargetIndex(null)}
                        onDrop={(e) => handleDropOnSolution(e, solutionBlocks.length)}
                    >
                        {solutionBlocks.map((block, index) => (
                            <div key={block.id}>
                                {dropTargetIndex === index && (
                                    <div className="drop-indicator" />
                                )}
                                <div
                                    className={`code-block ${draggedBlock?.id === block.id ? 'dragging' : ''}`}
                                    style={{ marginLeft: `${block.indent * 24}px` }}
                                    draggable
                                    onDragStart={() => handleDragStart(block, 'solution')}
                                    onDragEnd={handleDragEnd}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setDropTargetIndex(index);
                                    }}
                                    onDrop={(e) => {
                                        e.stopPropagation();
                                        handleDropOnSolution(e, index);
                                    }}
                                >
                                    <code>{block.code}</code>
                                </div>
                            </div>
                        ))}
                        {solutionBlocks.length > 0 && (
                            <div
                                className="drop-zone-end"
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setDropTargetIndex(solutionBlocks.length);
                                }}
                                onDrop={(e) => handleDropOnSolution(e, solutionBlocks.length)}
                            >
                                {dropTargetIndex === solutionBlocks.length && (
                                    <div className="drop-indicator" />
                                )}
                            </div>
                        )}
                        {solutionBlocks.length === 0 && (
                            <div className={`drop-hint ${dropTargetIndex === 0 ? 'drag-over' : ''}`}>
                                Drag blocks here in correct order
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="toolbar">
                <VSCodeButton onClick={handleExport} disabled={answers.size === 0}>
                    Export Answers
                </VSCodeButton>
                <VSCodeButton appearance="secondary" onClick={handleReset}>
                    Reset Problem
                </VSCodeButton>
                <VSCodeButton appearance="secondary" onClick={handleLoad}>
                    Load New Set
                </VSCodeButton>
            </div>

            {answers.size > 0 && (
                <div className="answer-status">
                    {answers.size} of {problemSet.problems.length} problems attempted
                </div>
            )}
        </div>
    );
}

// ============ Syntax Tab ============

function SyntaxTab() {
    const [exerciseSet, setExerciseSet] = useState<SyntaxExerciseSet | null>(null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answers, setAnswers] = useState<Map<string, SyntaxStudentAnswer>>(new Map());
    const [currentInputs, setCurrentInputs] = useState<string[]>([]);
    const [feedback, setFeedback] = useState<{ isCorrect: boolean; message: string } | null>(null);

    const currentExercise = exerciseSet?.exercises[currentIndex] ?? null;

    const initializeExercise = useCallback((exercise: SyntaxExercise) => {
        if (exercise.type === 'fill-blank' && exercise.blanks) {
            setCurrentInputs(new Array(exercise.blanks.length).fill(''));
        } else if (exercise.errors) {
            setCurrentInputs(new Array(exercise.errors.length).fill(''));
        } else {
            setCurrentInputs([]);
        }
        setFeedback(null);
    }, []);

    const initializeExerciseSet = useCallback((es: SyntaxExerciseSet) => {
        setExerciseSet(es);
        setCurrentIndex(0);
        setAnswers(new Map());
        if (es.exercises.length > 0) {
            initializeExercise(es.exercises[0]);
        }
    }, [initializeExercise]);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;

            if (message.type === 'loadSyntaxSet') {
                initializeExerciseSet(message.exerciseSet);
            } else if (message.type === 'syntaxResult') {
                setFeedback({
                    isCorrect: message.isCorrect,
                    message: message.feedback || ''
                });

                if (message.isCorrect && currentExercise) {
                    setAnswers(prev => {
                        const newAnswers = new Map(prev);
                        newAnswers.set(currentExercise.id, {
                            exerciseId: currentExercise.id,
                            answers: currentInputs,
                            isCorrect: true
                        });
                        return newAnswers;
                    });
                }
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [initializeExerciseSet, currentExercise, currentInputs]);

    const goToExercise = useCallback((index: number) => {
        if (!exerciseSet || index < 0 || index >= exerciseSet.exercises.length) return;
        setCurrentIndex(index);
        initializeExercise(exerciseSet.exercises[index]);
    }, [exerciseSet, initializeExercise]);

    const handleInputChange = (index: number, value: string) => {
        setCurrentInputs(prev => {
            const newInputs = [...prev];
            newInputs[index] = value;
            return newInputs;
        });
        setFeedback(null);
    };

    const handleCheck = () => {
        if (!currentExercise) return;
        vscodeApi.postMessage({
            command: 'checkSyntaxAnswer',
            exerciseId: currentExercise.id,
            answers: currentInputs
        });
    };

    const handleReset = () => {
        if (currentExercise) {
            initializeExercise(currentExercise);
        }
    };

    const handleLoad = () => {
        vscodeApi.postMessage({ command: 'loadSyntaxFile' });
    };

    const handleExport = () => {
        if (!exerciseSet) return;
        const exportData = {
            exerciseSetId: exerciseSet.id,
            exerciseSetTitle: exerciseSet.title,
            exportedAt: new Date().toISOString(),
            answers: Array.from(answers.values())
        };
        vscodeApi.postMessage({ command: 'exportSyntaxAnswers', data: exportData });
    };

    const renderCodeWithBlanks = () => {
        if (!currentExercise || currentExercise.type !== 'fill-blank' || !currentExercise.blanks) {
            return null;
        }

        const code = currentExercise.code;
        const blanks = [...currentExercise.blanks].sort((a, b) => a.position - b.position);
        const parts: React.ReactNode[] = [];
        let lastIndex = 0;

        blanks.forEach((blank, index) => {
            // Add code before this blank
            if (blank.position > lastIndex) {
                parts.push(
                    <span key={`code-${index}`}>{code.substring(lastIndex, blank.position)}</span>
                );
            }

            // Add the input field for the blank
            parts.push(
                <input
                    key={`blank-${index}`}
                    type="text"
                    className="syntax-blank-input"
                    value={currentInputs[index] || ''}
                    onChange={(e) => handleInputChange(index, e.target.value)}
                    placeholder={blank.placeholder || '___'}
                    style={{ width: `${Math.max(blank.length * 10, 60)}px` }}
                />
            );

            lastIndex = blank.position + blank.length;
        });

        // Add remaining code after last blank
        if (lastIndex < code.length) {
            parts.push(<span key="code-end">{code.substring(lastIndex)}</span>);
        }

        return <pre className="syntax-code-block"><code>{parts}</code></pre>;
    };

    const renderFixError = () => {
        if (!currentExercise || !currentExercise.errors) return null;

        return (
            <div className="syntax-fix-error">
                <pre className="syntax-code-block">
                    <code>{currentExercise.code}</code>
                </pre>
                <div className="error-inputs">
                    {currentExercise.errors.map((error, index) => (
                        <div key={index} className="error-input-group">
                            <div className="error-location">
                                Line {error.line}, Column {error.column}: {error.message}
                            </div>
                            <input
                                type="text"
                                className="syntax-fix-input"
                                value={currentInputs[index] || ''}
                                onChange={(e) => handleInputChange(index, e.target.value)}
                                placeholder="Enter the fix..."
                            />
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    if (!exerciseSet) {
        return (
            <div className="tab-content">
                <div className="empty-state">
                    <p>No exercise set loaded.</p>
                    <VSCodeButton onClick={handleLoad}>Load Exercise Set</VSCodeButton>
                </div>
            </div>
        );
    }

    const completedCount = Array.from(answers.values()).filter(a => a.isCorrect).length;

    return (
        <div className="tab-content">
            <div className="problem-header">
                <div className="problem-nav">
                    <VSCodeButton
                        appearance="icon"
                        onClick={() => goToExercise(currentIndex - 1)}
                        disabled={currentIndex === 0}
                    >
                        ←
                    </VSCodeButton>
                    <span className="problem-counter">
                        {currentIndex + 1} / {exerciseSet.exercises.length}
                    </span>
                    <VSCodeButton
                        appearance="icon"
                        onClick={() => goToExercise(currentIndex + 1)}
                        disabled={currentIndex === exerciseSet.exercises.length - 1}
                    >
                        →
                    </VSCodeButton>
                    <span className="problem-progress">
                        ({completedCount} completed)
                    </span>
                </div>
                <h3>{currentExercise?.title}</h3>
                <p>{currentExercise?.description}</p>
            </div>

            <div className="syntax-exercise-area">
                {currentExercise?.type === 'fill-blank' && renderCodeWithBlanks()}
                {(currentExercise?.type === 'find-error' || currentExercise?.type === 'fix-error') && renderFixError()}
            </div>

            {currentExercise?.hints && currentExercise.hints.length > 0 && (
                <details className="syntax-hints">
                    <summary>Hints</summary>
                    <ul>
                        {currentExercise.hints.map((hint, index) => (
                            <li key={index}>{hint}</li>
                        ))}
                    </ul>
                </details>
            )}

            {feedback && (
                <div className={`result-message ${feedback.isCorrect ? 'correct' : 'incorrect'}`}>
                    {feedback.message}
                </div>
            )}

            <div className="toolbar">
                <VSCodeButton onClick={handleCheck}>Check Answer</VSCodeButton>
                <VSCodeButton appearance="secondary" onClick={handleReset}>Reset</VSCodeButton>
                <VSCodeButton appearance="secondary" onClick={handleExport} disabled={completedCount === 0}>
                    Export Answers
                </VSCodeButton>
                <VSCodeButton appearance="secondary" onClick={handleLoad}>
                    Load New Set
                </VSCodeButton>
            </div>

            {completedCount > 0 && (
                <div className="answer-status">
                    {completedCount} of {exerciseSet.exercises.length} exercises completed
                </div>
            )}
        </div>
    );
}

// ============ Main App ============

function App() {
    return (
        <div className="app">
            <VSCodePanels>
                <VSCodePanelTab id="tab-media">Media</VSCodePanelTab>
                <VSCodePanelTab id="tab-parsons">Parsons</VSCodePanelTab>
                <VSCodePanelTab id="tab-spatial">Spatial</VSCodePanelTab>
                <VSCodePanelTab id="tab-syntax">Syntax</VSCodePanelTab>

                <VSCodePanelView id="view-media">
                    <MediaViewerTab />
                </VSCodePanelView>
                <VSCodePanelView id="view-parsons">
                    <ParsonsTab />
                </VSCodePanelView>
                <VSCodePanelView id="view-spatial">
                    <SpatialTab />
                </VSCodePanelView>
                <VSCodePanelView id="view-syntax">
                    <SyntaxTab />
                </VSCodePanelView>
            </VSCodePanels>
        </div>
    );
}

const root = document.getElementById('root');
if (root) {
    createRoot(root).render(<App />);
}
