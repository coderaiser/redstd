import {promisify} from 'node:util';
import process from 'node:process';
import {Buffer} from 'node:buffer';

const isBinary = (buffer) => {
    const sample = buffer.subarray(0, 8000);
    
    if (sample.includes(0))
        return true;
    
    const decoded = sample.toString('utf8');
    const reencoded = Buffer.from(decoded, 'utf8');
    
    return !reencoded.equals(sample);
};

export const readStdin = promisify((overrides, fn) => {
    const {stdin, type} = fn ? overrides : process;
    
    fn = fn || overrides;
    
    if (type && type !== 'string' && type !== 'buffer')
        return fn(Error(`type should be "string" or "buffer", not "${type}"`));
    
    if (stdin.isTTY)
        return fn(null, type === 'buffer' ? Buffer.alloc(0) : '');
    
    const chunks = [];
    
    stdin.on('data', (chunk) => {
        chunks.push(chunk);
    });
    
    stdin.on('end', () => {
        const buffer = Buffer.concat(chunks);
        
        if (type === 'buffer')
            return fn(null, buffer);
        
        if (type === 'string')
            return fn(null, buffer.toString('utf8'));
        
        if (isBinary(buffer))
            return fn(null, buffer);
        
        fn(null, buffer.toString('utf8'));
    });
});
