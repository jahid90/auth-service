import jwt from 'jsonwebtoken';
import request from 'supertest';

import app from '../../src/server';
import logger from '../../src/shared/logger';
import User from '../../src/models/User';

describe('Test /renew', () => {
    const TOKEN_RENEWAL_ROUTE = '/renew';
    const SAMPLE_USER = {
        username: 'foo',
        email: 'foo@email.com',
        password: 'secret',
        roles: [],
        token: 'valid',
        tokenVersion: 4,
        save: jest.fn(),
    };

    beforeAll(() => {
        // disbale all logs
        logger.debug = jest.fn();
        logger.info = jest.fn();
        logger.warn = jest.fn();
        logger.error = jest.fn();
    });

    it('should not allow request without refresh token', async () => {
        const res = await request(app).post(TOKEN_RENEWAL_ROUTE);

        expect(res.status).toBe(403);
        expect(res.body).toEqual({
            error: {
                status: 403,
                message: 'Not Authorized',
                data: [
                    'Bad authorization header',
                ],
            },
        });
    });

    it('should not allow request with invalid token', async () => {
        const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', 'token=invalid').send();

        expect(res.status).toBe(403);
        expect(res.body).toEqual({
            error: {
                message: 'Not Authorized',
                status: 403,
                data: [
                    'Bad authorization header',
                ],
            },
        });
    });

    it('should not allow request when encoded user does not exist', async () => {
        jwt.verify = jest.fn().mockReturnValue({ username: 'foo' });
        User.findOne = jest.fn().mockResolvedValue(null);

        const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', 'token=valid').send();

        expect(res.status).toBe(403);
        expect(res.body).toEqual({
            error: {
                status: 403,
                message: 'Not Authorized',
                data: [
                    'Could not find user'
                ]
            },
        });
    });

    it('should not allow request when encoded token version is invalid', async () => {
        jwt.verify = jest.fn().mockReturnValue({ username: 'foo', tokenVersion: 2 });
        User.findOne = jest.fn().mockResolvedValue(SAMPLE_USER);

        const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', 'token=valid').send();

        expect(res.status).toBe(403);
        expect(res.body).toEqual({
            error: {
                status: 403,
                message: 'Not Authorized',
                data: [
                    'Are you logged in?'
                ]
            },
        });
    });

    it('should allow request with valid token', async () => {
        jwt.verify = jest.fn().mockReturnValue({ username: 'foo', tokenVersion: 4 });
        jwt.sign = jest.fn().mockReturnValue('new valid token');
        User.findOne = jest.fn().mockResolvedValue(SAMPLE_USER);

        const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', 'token=valid').send();

        expect(res.status).toBe(201);
        expect(res.body).toEqual({
            accessToken: 'new valid token',
        });
    });

    it('should never log raw cookie values on valid or invalid renewal requests', async () => {
        const cookieHeader = 'token=super-secret-refresh-token; other=secret-cookie';

        for (const mockValid of [false, true]) {
            (logger.debug as jest.Mock).mockClear();
            (logger.info as jest.Mock).mockClear();
            (logger.warn as jest.Mock).mockClear();
            (logger.error as jest.Mock).mockClear();

            if (mockValid) {
                jwt.verify = jest.fn().mockReturnValue({ username: 'foo', tokenVersion: 4 });
                jwt.sign = jest.fn().mockReturnValue('new valid token');
                User.findOne = jest.fn().mockResolvedValue(SAMPLE_USER);
            } else {
                jwt.verify = jest.fn().mockImplementation(() => {
                    throw new Error('invalid token');
                });
            }

            const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', cookieHeader).send();
            expect(res.status).toBe(mockValid ? 201 : 403);

            const allLogs = [
                ...(logger.debug as jest.Mock).mock.calls,
                ...(logger.info as jest.Mock).mock.calls,
                ...(logger.warn as jest.Mock).mock.calls,
                ...(logger.error as jest.Mock).mock.calls,
            ];
            for (const call of allLogs) {
                const serialized = JSON.stringify(call);
                expect(serialized).not.toContain('super-secret-refresh-token');
                expect(serialized).not.toContain('secret-cookie');
            }
        }
    });

    it('should return generic 500 when validateRefreshToken hits an unexpected DB error', async () => {
        jwt.verify = jest.fn().mockReturnValue({ username: 'foo', tokenVersion: 4 });
        User.findOne = jest.fn().mockRejectedValueOnce(new Error('db-refresh-secret-error'));

        const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', 'token=valid').send();

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
            error: {
                status: 500,
                message: 'Internal Server Error',
            },
        });
        expect(res.text).not.toContain('db-refresh-secret-error');
    });

    it('should return generic 500 when renew token signing throws', async () => {
        jwt.verify = jest.fn().mockReturnValue({ username: 'foo', tokenVersion: 4 });
        jwt.sign = jest.fn().mockImplementationOnce(() => {
            throw new Error('sign-secret-failure');
        });
        User.findOne = jest.fn().mockResolvedValue(SAMPLE_USER);

        const res = await request(app).post(TOKEN_RENEWAL_ROUTE).set('Cookie', 'token=valid').send();

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
            error: {
                status: 500,
                message: 'Internal Server Error',
            },
        });
        expect(res.text).not.toContain('sign-secret-failure');
    });
});
