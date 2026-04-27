import * as http from 'http';
import type { ImageData } from '../types';

export type { ImageData };

export type MediaMessageHandler = (type: 'image', data: ImageData) => void;

export class MediaServer {
    private server: http.Server | null = null;
    private port: number | null = null;
    private readonly handler: MediaMessageHandler;

    constructor(handler: MediaMessageHandler) {
        this.handler = handler;
    }

    async start(): Promise<number> {
        return new Promise((resolve, reject) => {
            this.server = http.createServer(async (req, res) => {
                await this.handleRequest(req, res);
            });

            this.server.on('error', reject);

            this.server.listen(0, '127.0.0.1', () => {
                const address = this.server?.address();
                if (address && typeof address === 'object') {
                    this.port = address.port;
                    resolve(this.port);
                } else {
                    reject(new Error('Failed to get server address'));
                }
            });
        });
    }

    stop(): void {
        this.server?.close();
        this.server = null;
        this.port = null;
    }

    private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
        if (req.method !== 'POST') {
            res.writeHead(405).end();
            return;
        }

        if (req.url !== '/image') {
            res.writeHead(404).end();
            return;
        }

        try {
            const body = await this.readBody(req);
            const data = JSON.parse(body);

            if (this.isValidImageData(data)) {
                this.handler('image', data);
                res.writeHead(200).end();
            } else {
                res.writeHead(400).end();
            }
        } catch {
            res.writeHead(400).end();
        }
    }

    private readBody(req: http.IncomingMessage): Promise<string> {
        return new Promise((resolve, reject) => {
            let body = '';
            req.setEncoding('utf-8');
            req.on('data', (chunk) => { body += chunk; });
            req.on('end', () => resolve(body));
            req.on('error', reject);
        });
    }

    private isValidImageData(data: unknown): data is ImageData {
        if (typeof data !== 'object' || data === null) {
            return false;
        }

        const obj = data as Record<string, unknown>;
        return (
            typeof obj.width === 'number' &&
            typeof obj.height === 'number' &&
            obj.format === 'rgba' &&
            typeof obj.pixels === 'string'
        );
    }
}
