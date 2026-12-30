import { NextFunction, Request, Response } from 'express';

import { UserNotAuthorizedError } from '../../../src/errors/client-error';
import authorize from '../../../src/middlewares/authorize';

describe('authorize middleware tests', () => {
    it('should call next once with no args when user has all required roles', () => {
        const next = jest.fn();
        const req = { user: { roles: ['users:list', 'admin'] } } as unknown as Request;

        authorize(['users:list'])(req, {} as Response, next as NextFunction);

        expect(next).toHaveBeenCalledTimes(1);
        expect(next).toHaveBeenCalledWith();
    });

    it('should call next exactly once with UserNotAuthorizedError when roles are missing', () => {
        const next = jest.fn();
        const req = { user: { roles: ['viewer'] } } as unknown as Request;

        authorize(['users:list', 'admin'])(req, {} as Response, next as NextFunction);

        expect(next).toHaveBeenCalledTimes(1);
        const err = next.mock.calls[0][0] as UserNotAuthorizedError;
        expect(err).toBeInstanceOf(UserNotAuthorizedError);
        expect(err.data).toEqual([
            'user is missing a required role: [users:list]',
            'user is missing a required role: [admin]',
        ]);
    });

    it('should call next once with UserNotAuthorizedError when user or roles are missing', () => {
        for (const req of [{} as Request, { user: {} } as unknown as Request]) {
            const next = jest.fn();
            authorize(['users:list'])(req, {} as Response, next as NextFunction);

            expect(next).toHaveBeenCalledTimes(1);
            expect(next.mock.calls[0][0]).toBeInstanceOf(UserNotAuthorizedError);
        }
    });
});
