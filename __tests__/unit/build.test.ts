import childProcess from 'child_process';
import fs from 'fs-extra';

import { logger, main } from '../../build';

type RemoveSpy = jest.Mock<void, [string, (err: Error | null) => void]>;
type CopySpy = jest.Mock<void, [string, string, (err: Error | null) => void]>;
type ExecFn = (
    cmd: string,
    options: { cwd: string },
    callback: (err: Error | null, stdout: string, stderr: string) => void
) => void;

describe('build script', () => {
    let originalExitCode: typeof process.exitCode;
    let infoSpy: jest.SpyInstance;
    let warnSpy: jest.SpyInstance;
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        originalExitCode = process.exitCode;
        process.exitCode = undefined;

        infoSpy = jest.spyOn(logger, 'info').mockReturnValue(logger);
        warnSpy = jest.spyOn(logger, 'warn').mockReturnValue(logger);
        errorSpy = jest.spyOn(logger, 'error').mockReturnValue(logger);
    });

    afterEach(() => {
        process.exitCode = originalExitCode;
        jest.restoreAllMocks();
    });

    it('completes build without setting a non-zero exit code on success', async () => {
        const removeSpy = jest.spyOn(fs, 'remove') as unknown as RemoveSpy;
        removeSpy.mockImplementation((_dir, callback) => {
            callback(null);
        });
        const copySpy = jest.spyOn(fs, 'copy') as unknown as CopySpy;
        copySpy.mockImplementation((_src, _dest, callback) => {
            callback(null);
        });
        const execSpy = jest.spyOn(childProcess, 'exec').mockImplementation(((_cmd, _options, callback) => {
            callback(null, 'compiled ok', 'minor warning');
        }) as ExecFn as unknown as typeof childProcess.exec);

        await main();

        expect(removeSpy).toHaveBeenCalledTimes(1);
        expect(removeSpy.mock.calls[0][0]).toBe('./dist/');
        expect(typeof removeSpy.mock.calls[0][1]).toBe('function');

        expect(copySpy).toHaveBeenCalledTimes(1);
        expect(copySpy.mock.calls[0][0]).toBe('./src/pre-start/env/production.env');
        expect(copySpy.mock.calls[0][1]).toBe('./dist/src/pre-start/env/production.env');
        expect(typeof copySpy.mock.calls[0][2]).toBe('function');

        expect(execSpy).toHaveBeenCalledTimes(1);
        expect(execSpy.mock.calls[0][0]).toBe('tsc --build tsconfig.prod.json');
        expect(execSpy.mock.calls[0][1]).toEqual({ cwd: './' });
        expect(typeof execSpy.mock.calls[0][2]).toBe('function');

        expect(infoSpy).toHaveBeenCalledWith('compiled ok');
        expect(warnSpy).toHaveBeenCalledWith('minor warning');
        expect(errorSpy).not.toHaveBeenCalled();
        expect(process.exitCode).toBeUndefined();
    });

    it('logs output and sets exitCode to 1 when tsc fails', async () => {
        const buildError = new Error('tsc exited with code 2');
        const removeSpy = jest.spyOn(fs, 'remove') as unknown as RemoveSpy;
        removeSpy.mockImplementation((_dir, callback) => {
            callback(null);
        });
        const copySpy = jest.spyOn(fs, 'copy') as unknown as CopySpy;
        copySpy.mockImplementation((_src, _dest, callback) => {
            callback(null);
        });
        jest.spyOn(childProcess, 'exec').mockImplementation(((_cmd, _options, callback) => {
            callback(buildError, 'error TS2688: missing type definition', '');
        }) as ExecFn as unknown as typeof childProcess.exec);

        await main();

        expect(infoSpy).toHaveBeenCalledWith('error TS2688: missing type definition');
        expect(errorSpy).toHaveBeenCalledWith(buildError);
        expect(process.exitCode).toBe(1);
    });

    it('logs error and sets exitCode to 1 when remove fails', async () => {
        const removeError = new Error('remove failed');
        const removeSpy = jest.spyOn(fs, 'remove') as unknown as RemoveSpy;
        removeSpy.mockImplementation((_dir, callback) => {
            callback(removeError);
        });
        const copySpy = jest.spyOn(fs, 'copy');
        const execSpy = jest.spyOn(childProcess, 'exec');

        await main();

        expect(errorSpy).toHaveBeenCalledWith(removeError);
        expect(copySpy).not.toHaveBeenCalled();
        expect(execSpy).not.toHaveBeenCalled();
        expect(process.exitCode).toBe(1);
    });

    it('logs error and sets exitCode to 1 when copy fails', async () => {
        const copyError = new Error('copy failed');
        const removeSpy = jest.spyOn(fs, 'remove') as unknown as RemoveSpy;
        removeSpy.mockImplementation((_dir, callback) => {
            callback(null);
        });
        const copySpy = jest.spyOn(fs, 'copy') as unknown as CopySpy;
        copySpy.mockImplementation((_src, _dest, callback) => {
            callback(copyError);
        });
        const execSpy = jest.spyOn(childProcess, 'exec');

        await main();

        expect(errorSpy).toHaveBeenCalledWith(copyError);
        expect(execSpy).not.toHaveBeenCalled();
        expect(process.exitCode).toBe(1);
    });
});
