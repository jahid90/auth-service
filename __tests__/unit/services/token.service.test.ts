import jwt from 'jsonwebtoken';

import logger from '../../../src/shared/logger';
import ServerError from '../../../src/errors/server-error';

import {
    assertTokenSecretsConfigured,
    generateAccessToken,
    generateRefreshToken,
    validateAccessToken,
    validateRefreshToken,
} from '../../../src/services/token';

describe('Token service tests', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        process.env = { ...originalEnv };
        delete process.env.ACCESS_TOKEN_SECRET;
        delete process.env.REFRESH_TOKEN_SECRET;
        process.env.NODE_ENV = 'test';

        logger.debug = jest.fn();
        logger.info = jest.fn();
        logger.warn = jest.fn();
        logger.error = jest.fn();

        jwt.sign = jest.fn().mockReturnValue('encoded token');
        jwt.verify = jest.fn().mockReturnValue({ username: 'foo' });
    });

    afterEach(() => {
        process.env = originalEnv;
    });

    it('should generate an access token', () => {
        const result = generateAccessToken({
            username: 'foo',
            email: 'foo@email.com',
        });

        expect(result).toEqual('encoded token');
    });

    it('should generate a refresh token', () => {
        const result = generateRefreshToken({
            username: 'foo',
            email: 'foo@email.com',
        });

        expect(result).toEqual('encoded token');
    });

    it('should verify a valid access token without logging the raw token', () => {
        const secretToken = 'sensitive-access-jwt-value';
        const result = validateAccessToken(secretToken);

        expect(result).toEqual({ username: 'foo' });
        for (const call of (logger.debug as jest.Mock).mock.calls) {
            expect(String(call[0])).not.toContain(secretToken);
        }
    });

    it('should verify a valid refresh token without logging the raw token', () => {
        const secretToken = 'sensitive-refresh-jwt-value';
        const result = validateRefreshToken(secretToken);

        expect(result).toEqual({ username: 'foo' });
        for (const call of (logger.debug as jest.Mock).mock.calls) {
            expect(String(call[0])).not.toContain(secretToken);
        }
    });

    it('should throw when verifying an invalid access token without logging the raw token', () => {
        const secretToken = 'invalid-access-jwt-value';
        jwt.verify = jest.fn().mockImplementation(() => {
            throw new Error('invalid');
        });

        expect(() => validateAccessToken(secretToken)).toThrowError();
        for (const call of [
            ...(logger.debug as jest.Mock).mock.calls,
            ...(logger.warn as jest.Mock).mock.calls,
        ]) {
            expect(String(call[0])).not.toContain(secretToken);
        }
    });

    it('should throw when verifying an invalid refresh token without logging the raw token', () => {
        const secretToken = 'invalid-refresh-jwt-value';
        jwt.verify = jest.fn().mockImplementation(() => {
            throw new Error('invalid');
        });

        expect(() => validateRefreshToken(secretToken)).toThrowError();
        for (const call of [
            ...(logger.debug as jest.Mock).mock.calls,
            ...(logger.warn as jest.Mock).mock.calls,
        ]) {
            expect(String(call[0])).not.toContain(secretToken);
        }
    });

    it('should fail fast in production when JWT secrets are missing or blank', () => {
        process.env.NODE_ENV = 'production';
        process.env.ACCESS_TOKEN_SECRET = '   ';

        const expectServerError = (fn: () => unknown, expectedMessage: string) => {
            let caught: unknown;
            try {
                fn();
            } catch (err) {
                caught = err;
            }
            expect(caught).toBeInstanceOf(ServerError);
            expect((caught as ServerError).status).toEqual(500);
            expect((caught as ServerError).message).toEqual(expectedMessage);
        };

        expectServerError(() => assertTokenSecretsConfigured(), 'ACCESS_TOKEN_SECRET must be set in production');
        expectServerError(
            () => generateAccessToken({ username: 'foo', email: 'foo@email.com' }),
            'ACCESS_TOKEN_SECRET must be set in production'
        );
        expectServerError(
            () => generateRefreshToken({ username: 'foo', email: 'foo@email.com' }),
            'REFRESH_TOKEN_SECRET must be set in production'
        );
        expectServerError(() => validateAccessToken('some-token'), 'ACCESS_TOKEN_SECRET must be set in production');
        expectServerError(() => validateRefreshToken('some-token'), 'REFRESH_TOKEN_SECRET must be set in production');
        expect((jwt.verify as jest.Mock).mock.calls.length).toEqual(0);
    });

    it('should use configured secrets in production when provided', () => {
        process.env.NODE_ENV = 'production';
        process.env.ACCESS_TOKEN_SECRET = 'prod-access-secret';
        process.env.REFRESH_TOKEN_SECRET = 'prod-refresh-secret';

        expect(() => assertTokenSecretsConfigured()).not.toThrow();
        generateAccessToken({ username: 'foo', email: 'foo@email.com' });
        generateRefreshToken({ username: 'foo', email: 'foo@email.com' });

        expect((jwt.sign as jest.Mock).mock.calls).toEqual([
            [
                { username: 'foo', email: 'foo@email.com' },
                'prod-access-secret',
                { expiresIn: '10m' },
            ],
            [
                { username: 'foo', email: 'foo@email.com' },
                'prod-refresh-secret',
                { expiresIn: '7d' },
            ],
        ]);
    });
});
