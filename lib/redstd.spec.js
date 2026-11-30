import {EventEmitter} from 'node:events';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {test, stub} from 'supertape';
import {tryToCatch} from 'try-to-catch';
import {readStdin} from './redstd.js';

const {assign} = Object;
const noop = () => {};

const createStdin = ({chunks, isTTY = false}) => {
    const stdin = new EventEmitter();
    
    stdin.isTTY = isTTY;
    stdin.setEncoding = noop;
    
    if (!isTTY)
        queueMicrotask(() => {
            for (const chunk of chunks) {
                stdin.emit('data', chunk);
            }
            
            stdin.emit('end');
        });
    
    return stdin;
};

test('redlint: read-stdout', async (t) => {
    const stdin = new EventEmitter();
    const setEncoding = stub();
    
    assign(stdin, {
        setEncoding,
    });
    
    const emit = stdin.emit.bind(stdin, ['data']);
    const end = stdin.emit.bind(stdin, ['end']);
    
    const [result] = await Promise.all([
        readStdin({
            stdin,
        }),
        emit(Buffer.from('hello')),
        end(),
    ]);
    
    const expected = 'hello';
    
    t.equal(result, expected);
    t.end();
});

test('redlint: read-stdout: no setEncoding', async (t) => {
    const stdin = new EventEmitter();
    const setEncoding = stub();
    
    assign(stdin, {
        setEncoding,
    });
    
    const emit = stdin.emit.bind(stdin, ['data']);
    const end = stdin.emit.bind(stdin, ['end']);
    
    await Promise.all([
        readStdin({
            stdin,
        }),
        emit(Buffer.from('hello')),
        end(),
    ]);
    
    t.notCalled(setEncoding);
    t.end();
});

test('redlint: read-stdout: isTTY', async (t) => {
    const stdin = new EventEmitter();
    const setEncoding = stub();
    
    assign(stdin, {
        setEncoding,
        isTTY: true,
    });
    
    const emit = stdin.emit.bind(stdin, ['data']);
    const end = stdin.emit.bind(stdin, ['end']);
    
    const [result] = await Promise.all([
        readStdin({
            stdin,
        }),
        emit('hello'),
        end(),
    ]);
    
    t.notOk(result);
    t.end();
});

test('redstd: readStdin: plain text: returns a string', async (t) => {
    const stdin = createStdin({
        chunks: [
            Buffer.from('hello world'),
        ],
    });
    
    const result = await readStdin({
        stdin,
    });
    
    t.equal(result, 'hello world');
    t.end();
});

test('redstd: readStdin: multi-byte utf8 text: returns decoded string', async (t) => {
    const stdin = createStdin({
        chunks: [
            Buffer.from('héllo wörld — ✓', 'utf8'),
        ],
    });
    
    const result = await readStdin({
        stdin,
    });
    
    t.equal(result, 'héllo wörld — ✓');
    t.end();
});

test('redstd: readStdin: binary data with null byte: auto-detects and returns a Buffer', async (t) => {
    const binary = Buffer.from([
        0x00,
        0x01,
        0x02,
        0xff,
        0xfe,
    ]);
    
    const stdin = createStdin({
        chunks: [binary],
    });
    
    const result = await readStdin({
        stdin,
    });
    
    t.deepEqual(result, binary, 'expected byte-exact Buffer');
    t.end();
});

test('redstd: readStdin: invalid utf8 bytes: auto-detects and returns a Buffer', async (t) => {
    const binary = Buffer.from([
        0x68,
        0x69,
        0xc3,
        0x28,
    ]);
    
    const stdin = createStdin({
        chunks: [binary],
    });
    
    const result = await readStdin({
        stdin,
    });
    
    t.deepEqual(result, binary, 'expected byte-exact Buffer');
    t.end();
});

test('redstd: readStdin: type "string": forces string even for binary-looking input', async (t) => {
    const binary = Buffer.from([0x00, 0x01, 0x02]);
    const stdin = createStdin({
        chunks: [binary],
    });
    
    const result = await readStdin({
        stdin,
        type: 'string',
    });
    
    t.equal(typeof result, 'string');
    t.end();
});

test('redstd: readStdin: type "buffer": forces Buffer even for plain text', async (t) => {
    const stdin = createStdin({
        chunks: [
            Buffer.from('hello'),
        ],
    });
    
    const result = await readStdin({
        stdin,
        type: 'buffer',
    });
    
    t.deepEqual(result, Buffer.from('hello'), 'expected byte-exact Buffer');
    t.end();
});

test('redstd: readStdin: invalid type option: rejects', async (t) => {
    const stdin = createStdin({
        chunks: [
            Buffer.from('hello'),
        ],
    });
    
    const [error] = await tryToCatch(readStdin, {
        stdin,
        type: 'banana',
    });
    
    t.match(error.message, 'type should be "string" or "buffer"');
    t.end();
});

test('redstd: readStdin: TTY with no type: returns empty string', async (t) => {
    const stdin = createStdin({
        chunks: [],
        isTTY: true,
    });
    
    const result = await readStdin({
        stdin,
    });
    
    t.equal(result, '');
    t.end();
});

test('redstd: readStdin: TTY with type "buffer": returns empty Buffer', async (t) => {
    const stdin = createStdin({
        chunks: [],
        isTTY: true,
    });
    
    const result = await readStdin({
        stdin,
        type: 'buffer',
    });
    
    t.deepEqual(result, Buffer.alloc(0), 'expected empty Buffer');
    t.end();
});

test('redstd: readStdin: no args: reads process.stdin', async (t) => {
    const descriptor = Object.getOwnPropertyDescriptor(process, 'stdin');
    const stdin = createStdin({
        isTTY: true,
    });
    
    Object.defineProperty(process, 'stdin', {
        configurable: true,
        get: () => stdin,
    });
    
    const result = await readStdin();
    
    Object.defineProperty(process, 'stdin', descriptor);
    
    t.equal(result, '');
    t.end();
});
