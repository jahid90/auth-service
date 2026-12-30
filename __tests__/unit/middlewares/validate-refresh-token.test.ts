import { NextFunction, Request, Response } from 'express';

import { UserNotAuthorizedError } from '../../../src/errors/client-error';
import ServerError from '../../../src/errors/server-error';
import validateRefreshTokenMiddleware from '../../../src/middlewares/validate-refresh-token';
import { Token } from '../../../src/models/Token';
import User, { UserDocument } from '../../../src/models/User';
import * as tokenService from '../../../src/services/token';
import logger from '../../../src/shared/logger';

const collectLogs = (): unknown[] => [
    ...(logger.debug as jest.Mock).mock.calls,
    ...(logger.info as jest.Mock).mock.calls,
    ...(logger.warn as jest.Mock).mock.calls,
    ...(logger.error as jest.Mock).mock.calls,
] as unknown[];

const runMiddleware = async (req: Partial<Request>): Promise<unknown[]> => {
    const next = jest.fn();
    validateRefreshTokenMiddleware()(req as Request, {} as Response, next as NextFunction);
    await new Promise((resolve) => setImmediate(resolve));
    return next.mock.calls[0] as unknown[];
};

describe('validate-refresh-token middleware tests', () => {
    beforeEach(() => {
        logger.debug = jest.fn();
        logger.info = jest.fn();
        logger.warn = jest.fn();
        logger.error = jest.fn();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('should not log raw cookies or decoded token payload JSON', async () => {
        const refreshCookie = 'secret-refresh-jwt';
        const sessionCookie = 'secret-session-cookie';
        const payload = { username: 'alice', tokenVersion: 2, secretClaim: 'sensitive-claim-value' };

        jest.spyOn(tokenService, 'validateRefreshToken').mockReturnValueOnce(payload as unknown as Token);
        jest.spyOn(User, 'findOneByUsername').mockResolvedValueOnce(
            { username: 'alice', tokenVersion: 2 } as unknown as UserDocument
        );

        const okArgs = await runMiddleware({
            cookies: { token: refreshCookie, session: sessionCookie },
        });

        expect(okArgs).toEqual([]);
        for (const call of collectLogs()) {
            const serialized = JSON.stringify(call);
            expect(serialized).not.toContain(refreshCookie);
            expect(serialized).not.toContain(sessionCookie);
            expect(serialized).not.toContain('sensitive-claim-value');
            expect(serialized).not.toContain(JSON.stringify(payload));
        }

        jest.spyOn(tokenService, 'validateRefreshToken').mockImplementationOnce(() => {
            throw new UserNotAuthorizedError();
        });

        const errArgs = await runMiddleware({
            cookies: { token: refreshCookie, session: sessionCookie },
        });

        expect(errArgs[0]).toBeInstanceOf(UserNotAuthorizedError);
        for (const call of collectLogs()) {
            const serialized = JSON.stringify(call);
            expect(serialized).not.toContain(refreshCookie);
            expect(serialized).not.toContain(sessionCookie);
        }
    });

    it('should handle missing req.cookies safely', async () => {
        const args = await runMiddleware({ cookies: undefined });
        expect(args[0]).toBeInstanceOf(UserNotAuthorizedError);
    });

    it('should pass ServerError without leaking unexpected DB errors', async () => {
        const dbMessage = 'db://admin:supersecret@mongo:27017 timeout';
        jest.spyOn(tokenService, 'validateRefreshToken').mockReturnValueOnce({ username: 'alice', tokenVersion: 1 });
        jest.spyOn(User, 'findOneByUsername').mockRejectedValueOnce(new Error(dbMessage));

        const args = await runMiddleware({ cookies: { token: 'valid-refresh' } });
        expect(args[0]).toBeInstanceOf(ServerError);
        expect((args[0] as ServerError).message).toBe('Internal Server Error');
        expect(JSON.stringify(args[0])).not.toContain(dbMessage);
    });

    it('should forward ServerError thrown by validateRefreshToken directly', async () => {
        const configErr = new ServerError('REFRESH_TOKEN_SECRET must be set in production');
        jest.spyOn(tokenService, 'validateRefreshToken').mockImplementationOnce(() => {
            throw configErr;
        });

        const args = await runMiddleware({ cookies: { token: 'valid-refresh' } });
        expect(args[0]).toBe(configErr);
    });
});
