/**
 * Remove old files
 */

import fs from 'fs-extra';
import winston from 'winston';
import childProcess from 'child_process';

// Setup logger
export const logger = winston.createLogger({
    transports: [
        new winston.transports.Console()
    ]
});

export async function build(): Promise<void> {
    // Remove current build
    await remove('./dist/');
    // Copy production env file
    await copy('./src/pre-start/env/production.env', './dist/src/pre-start/env/production.env');
    // Copy back-end files
    await exec('tsc --build tsconfig.prod.json', './');
}

export async function main(): Promise<void> {
    try {
        await build();
    } catch (err) {
        logger.error(err);
        process.exitCode = 1;
    }
}

export function remove(loc: string): Promise<void> {
    return new Promise((res, rej) => {
        return fs.remove(loc, (err) => {
            return !!err ? rej(err) : res();
        });
    });
}

export function copy(src: string, dest: string): Promise<void> {
    return new Promise((res, rej) => {
        return fs.copy(src, dest, (err) => {
            return !!err ? rej(err) : res();
        });
    });
}

export function exec(cmd: string, loc: string): Promise<void> {
    return new Promise((res, rej) => {
        return childProcess.exec(cmd, { cwd: loc }, (err, stdout, stderr) => {
            if (!!stdout) {
                logger.info(stdout);
            }
            if (!!stderr) {
                logger.warn(stderr);
            }
            return !!err ? rej(err) : res();
        });
    });
}

if (require.main === module) {
    void main();
}
