import type { WebviewApi } from 'vscode-webview';

class VSCodeAPIWrapper {
    private readonly api: WebviewApi<unknown> | undefined;

    constructor() {
        if (typeof acquireVsCodeApi === 'function') {
            this.api = acquireVsCodeApi();
        }
    }

    postMessage(message: unknown): void {
        this.api?.postMessage(message);
    }

    getState<T>(): T | undefined {
        return this.api?.getState() as T | undefined;
    }

    setState<T>(state: T): T {
        return this.api?.setState(state) as T;
    }
}

export const vscodeApi = new VSCodeAPIWrapper();
