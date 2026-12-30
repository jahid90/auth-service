import { NextFunction, Request, Response } from 'express';

import { UserNotLoggedInError } from '../../../src/errors/client-error';
import ServerError from '../../../src/errors/server-error';
import authenticate from '../../../src/middlewares/authenticate';
import User, { UserDocument } from '../../../src/models/User';
import tokenService from '../../../src/services/token';
import logger from '../../../src/shared/logger';

const collectLogs = (): unknown[] => [
    ...(logger.debug as jest.Mock).mock.calls,
    ...(logger.info as jest.Mock).mock.calls,
    ...(logger.warn as jest.Mock).mock.calls,
    ...(logger.error as jest.Mock).mock.calls,
] as unknown[];

const runMiddleware = async (req: Partial<Request>): Promise<unknown[]> => {
    const next = jest.fn();
    authenticate()(req as Request, {} as Response, next as NextFunction);
    await new Promise((resolve) => setImmediate(resolve));
    return next.mock.calls[0] as unknown[];
};

describe('authenticate middleware tests', () => {
    beforeEach(() => {
        logger.debug = jest.fn();
        logger.info = jest.fn();
        logger.warn = jest.fn();
        logger.error = jest.fn();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('should reject invalid Authorization headers without logging them', async () => {
        for (const rawHeader of ['Basic c2VjcmV0OnBhc3M=', 'Token raw-secret-value']) {
            const args = await runMiddleware({ headers: { authorization: rawHeader } });
            expect(args[0]).toBeInstanceOf(UserNotLoggedInError);
            for (const call of collectLogs()) {
                expect(JSON.stringify(call)).not.toContain(rawHeader);
            }
        }
    });

    it('should not log raw Bearer tokens on valid or invalid requests', async () => {
        const validSecret = 'valid-bearer-secret-jwt';
        jest.spyOn(tokenService, 'validateAccessToken').mockReturnValueOnce({ username: 'alice' });
        jest.spyOn(User, 'findOneByUsername').mockResolvedValueOnce({ username: 'alice' } as unknown as UserDocument);

        const okArgs = await runMiddleware({ headers: { authorization: `Bearer ${validSecret}` } });
        expect(okArgs).toEqual([]);
        for (const call of collectLogs()) {
            expect(JSON.stringify(call)).not.toContain(validSecret);
        }

        const invalidSecret = 'invalid-bearer-secret-jwt';
        jest.spyOn(tokenService, 'validateAccessToken').mockImplementationOnce(() => {
            throw new Error('jwt malformed');
        });

        const errArgs = await runMiddleware({ headers: { authorization: `Bearer ${invalidSecret}` } });
        expect(errArgs[0]).toBeInstanceOf(ServerError);
        for (const call of collectLogs()) {
            expect(JSON.stringify(call)).not.toContain(invalidSecret);
        }
    });

    it('should pass ServerError without leaking unexpected DB errors', async () => {
        const dbMessage = 'db://admin:supersecret@mongo:27017 connection lost';
        jest.spyOn(tokenService, 'validateAccessToken').mockReturnValueOnce({ username: 'alice' });
        jest.spyOn(User, 'findOneByUsername').mockRejectedValueOnce(new Error(dbMessage));

        const args = await runMiddleware({ headers: { authorization: 'Bearer valid-token' } });
        expect(args[0]).toBeInstanceOf(ServerError);
        expect((args[0] as ServerError).message).toBe('Internal Server Error');
        expect(JSON.stringify(args[0])).not.toContain(dbMessage);
    });

    it('should forward ServerError thrown by validateAccessToken directly', async () => {
        const configErr = new ServerError('ACCESS_TOKEN_SECRET must be set in production');
        jest.spyOn(tokenService, 'validateAccessToken').mockImplementationOnce(() => {
            throw configErr;
        });

        const args = await runMiddleware({ headers: { authorization: 'Bearer valid-token' } });
        expect(args[0]).toBe(configErr);
    });
});
