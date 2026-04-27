import {
    Token,
    TokenType,
    Command,
    MoveCommand,
    TurnCommand,
    RotateCommand,
    RepeatCommand,
    ChallengeBlock,
    ParsedFile,
    ParseError,
    MoveDirection,
    TurnDirection,
    RotationAxis,
} from './types.js';

// Keywords and their token types
const KEYWORDS: Record<string, TokenType> = {
    CHALLENGE: 'CHALLENGE',
    MOVE: 'MOVE',
    TURN: 'TURN',
    ROTATE: 'ROTATE',
    REPEAT: 'REPEAT',
    FORWARD: 'DIRECTION',
    BACK: 'DIRECTION',
    UP: 'DIRECTION',
    DOWN: 'DIRECTION',
    LEFT: 'TURN_DIRECTION',
    RIGHT: 'TURN_DIRECTION',
    X: 'AXIS',
    Y: 'AXIS',
    Z: 'AXIS',
};

// Tokenizer class
class Tokenizer {
    private source: string;
    private pos: number = 0;
    private line: number = 1;
    private column: number = 1;
    private tokens: Token[] = [];

    constructor(source: string) {
        this.source = source;
    }

    tokenize(): Token[] {
        while (this.pos < this.source.length) {
            this.skipWhitespace();
            if (this.pos >= this.source.length) break;

            const char = this.source[this.pos];

            // Comments
            if (char === '#') {
                this.readComment();
                continue;
            }

            // Newlines
            if (char === '\n') {
                this.tokens.push({
                    type: 'NEWLINE',
                    value: '\n',
                    line: this.line,
                    column: this.column,
                });
                this.pos++;
                this.line++;
                this.column = 1;
                continue;
            }

            // Braces
            if (char === '{') {
                this.tokens.push({
                    type: 'LBRACE',
                    value: '{',
                    line: this.line,
                    column: this.column,
                });
                this.pos++;
                this.column++;
                continue;
            }

            if (char === '}') {
                this.tokens.push({
                    type: 'RBRACE',
                    value: '}',
                    line: this.line,
                    column: this.column,
                });
                this.pos++;
                this.column++;
                continue;
            }

            // Numbers (including negative)
            if (this.isDigit(char) || (char === '-' && this.isDigit(this.peek(1)))) {
                this.readNumber();
                continue;
            }

            // Keywords/identifiers
            if (this.isAlpha(char)) {
                this.readKeyword();
                continue;
            }

            // Unknown character - skip
            this.pos++;
            this.column++;
        }

        this.tokens.push({
            type: 'EOF',
            value: '',
            line: this.line,
            column: this.column,
        });

        return this.tokens;
    }

    private skipWhitespace(): void {
        while (this.pos < this.source.length) {
            const char = this.source[this.pos];
            if (char === ' ' || char === '\t' || char === '\r') {
                this.pos++;
                this.column++;
            } else {
                break;
            }
        }
    }

    private readComment(): void {
        const startColumn = this.column;
        let value = '';
        while (this.pos < this.source.length && this.source[this.pos] !== '\n') {
            value += this.source[this.pos];
            this.pos++;
            this.column++;
        }
        this.tokens.push({
            type: 'COMMENT',
            value,
            line: this.line,
            column: startColumn,
        });
    }

    private readNumber(): void {
        const startColumn = this.column;
        let value = '';

        if (this.source[this.pos] === '-') {
            value += '-';
            this.pos++;
            this.column++;
        }

        while (this.pos < this.source.length && this.isDigit(this.source[this.pos])) {
            value += this.source[this.pos];
            this.pos++;
            this.column++;
        }

        this.tokens.push({
            type: 'NUMBER',
            value,
            line: this.line,
            column: startColumn,
        });
    }

    private readKeyword(): void {
        const startColumn = this.column;
        let value = '';

        while (this.pos < this.source.length && this.isAlphaNumeric(this.source[this.pos])) {
            value += this.source[this.pos];
            this.pos++;
            this.column++;
        }

        const upper = value.toUpperCase();
        const tokenType = KEYWORDS[upper] || 'DIRECTION'; // Default to DIRECTION for unknown

        this.tokens.push({
            type: tokenType,
            value: upper,
            line: this.line,
            column: startColumn,
        });
    }

    private peek(offset: number = 0): string {
        const idx = this.pos + offset;
        return idx < this.source.length ? this.source[idx] : '';
    }

    private isDigit(char: string): boolean {
        return char >= '0' && char <= '9';
    }

    private isAlpha(char: string): boolean {
        return (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || char === '_';
    }

    private isAlphaNumeric(char: string): boolean {
        return this.isAlpha(char) || this.isDigit(char);
    }
}

// Parser class
class Parser {
    private tokens: Token[];
    private pos: number = 0;
    private errors: ParseError[] = [];

    constructor(tokens: Token[]) {
        this.tokens = tokens.filter(t => t.type !== 'NEWLINE' && t.type !== 'COMMENT');
    }

    parse(): { challenges: ChallengeBlock[]; errors: ParseError[] } {
        const challenges: ChallengeBlock[] = [];

        while (!this.isAtEnd()) {
            try {
                const challenge = this.parseChallenge();
                if (challenge) {
                    challenges.push(challenge);
                }
            } catch (e) {
                // Sync to next CHALLENGE or EOF
                this.synchronize();
            }
        }

        return { challenges, errors: this.errors };
    }

    private parseChallenge(): ChallengeBlock | null {
        if (!this.match('CHALLENGE')) {
            return null;
        }

        const idToken = this.consume('NUMBER', 'Expected challenge number after CHALLENGE');
        const challengeId = parseInt(idToken.value, 10);

        if (challengeId < 1 || challengeId > 6) {
            this.error(idToken, 'Challenge ID must be between 1 and 6');
        }

        this.consume('LBRACE', 'Expected { after challenge number');
        const commands = this.parseCommands();
        this.consume('RBRACE', 'Expected } to close challenge block');

        return {
            challengeId,
            commands,
        };
    }

    private parseCommands(): Command[] {
        const commands: Command[] = [];

        while (!this.check('RBRACE') && !this.isAtEnd()) {
            const command = this.parseCommand();
            if (command) {
                commands.push(command);
            }
        }

        return commands;
    }

    private parseCommand(): Command | null {
        if (this.match('MOVE')) {
            return this.parseMoveCommand();
        }
        if (this.match('TURN')) {
            return this.parseTurnCommand();
        }
        if (this.match('ROTATE')) {
            return this.parseRotateCommand();
        }
        if (this.match('REPEAT')) {
            return this.parseRepeatCommand();
        }

        // Unknown command
        const token = this.current();
        this.error(token, `Unexpected token: ${token.value}`);
        this.advance();
        return null;
    }

    private parseMoveCommand(): MoveCommand {
        const dirToken = this.consume('DIRECTION', 'Expected direction (FORWARD, BACK, UP, DOWN) after MOVE');
        const direction = dirToken.value as MoveDirection;

        const distToken = this.consume('NUMBER', 'Expected distance number after direction');
        const distance = parseInt(distToken.value, 10);

        if (distance < 1) {
            this.error(distToken, 'Move distance must be at least 1');
        }

        return {
            type: 'MOVE',
            direction,
            distance,
        };
    }

    private parseTurnCommand(): TurnCommand {
        const dirToken = this.consume('TURN_DIRECTION', 'Expected direction (LEFT, RIGHT) after TURN');
        const direction = dirToken.value as TurnDirection;

        return {
            type: 'TURN',
            direction,
        };
    }

    private parseRotateCommand(): RotateCommand {
        const axisToken = this.consume('AXIS', 'Expected axis (X, Y, Z) after ROTATE');
        const axis = axisToken.value as RotationAxis;

        const degreesToken = this.consume('NUMBER', 'Expected degrees after axis');
        const degrees = parseInt(degreesToken.value, 10);

        if (degrees !== 90 && degrees !== -90 && degrees !== 180) {
            this.error(degreesToken, 'Rotation degrees must be 90, -90, or 180');
        }

        return {
            type: 'ROTATE',
            axis,
            degrees,
        };
    }

    private parseRepeatCommand(): RepeatCommand {
        const countToken = this.consume('NUMBER', 'Expected repeat count after REPEAT');
        const count = parseInt(countToken.value, 10);

        if (count < 1) {
            this.error(countToken, 'Repeat count must be at least 1');
        }

        this.consume('LBRACE', 'Expected { after repeat count');
        const body = this.parseCommands();
        this.consume('RBRACE', 'Expected } to close repeat block');

        return {
            type: 'REPEAT',
            count,
            body,
        };
    }

    // Helper methods
    private match(type: TokenType): boolean {
        if (this.check(type)) {
            this.advance();
            return true;
        }
        return false;
    }

    private check(type: TokenType): boolean {
        if (this.isAtEnd()) return false;
        return this.current().type === type;
    }

    private advance(): Token {
        if (!this.isAtEnd()) this.pos++;
        return this.previous();
    }

    private consume(type: TokenType, message: string): Token {
        if (this.check(type)) {
            return this.advance();
        }
        const token = this.current();
        this.error(token, message);
        throw new Error(message);
    }

    private current(): Token {
        return this.tokens[this.pos];
    }

    private previous(): Token {
        return this.tokens[this.pos - 1];
    }

    private isAtEnd(): boolean {
        return this.current().type === 'EOF';
    }

    private error(token: Token, message: string): void {
        this.errors.push({
            message,
            line: token.line,
            column: token.column,
        });
    }

    private synchronize(): void {
        this.advance();
        while (!this.isAtEnd()) {
            if (this.current().type === 'CHALLENGE') {
                return;
            }
            this.advance();
        }
    }
}

// Extract email from first comment line
function extractEmail(source: string): string | null {
    const lines = source.split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('#')) {
            const email = trimmed.slice(1).trim();
            if (email.includes('@')) {
                return email;
            }
        }
    }
    return null;
}

// Main parse function
export function parseSpatialFile(source: string): { file: ParsedFile | null; errors: ParseError[] } {
    const email = extractEmail(source);
    if (!email) {
        return {
            file: null,
            errors: [
                {
                    message: 'No email found. First line should be: # student@university.edu',
                    line: 1,
                    column: 1,
                },
            ],
        };
    }

    const tokenizer = new Tokenizer(source);
    const tokens = tokenizer.tokenize();

    const parser = new Parser(tokens);
    const { challenges, errors } = parser.parse();

    if (errors.length > 0) {
        return { file: null, errors };
    }

    return {
        file: {
            email,
            challenges,
        },
        errors: [],
    };
}

// Export for testing
export { Tokenizer, Parser };
