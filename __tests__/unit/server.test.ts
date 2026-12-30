import request from 'supertest';

import ClientError from '../../src/errors/client-error';
import ServerError from '../../src/errors/server-error';
import logger from '../../src/shared/logger';
import loginService from '../../src/services/login';

import app, { ExtendedError } from '../../src/server';

describe('Server tests', () => {
    beforeEach(() => {
        logger.debug = jest.fn();
        logger.info = jest.fn();
        logger.warn = jest.fn();
        logger.error = jest.fn();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('should sanitize errors before sending them to', async () => {
        jest.spyOn(loginService, 'validate').mockImplementation(() => {
            const err: ExtendedError = new ClientError('Bad Input', 400);
            err.level = 'error';
            err.requestId = 'a-request-id';
            err.timestamp = 'a time stamp';

            throw err;
        });

        const res = await request(app).post('/login').send({});

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
            error: {
                message: 'Bad Input',
                status: 400,
            },
        });
    });

    it('should not leak ServerError messages, data, or env names', async () => {
        jest.spyOn(loginService, 'validate').mockImplementation(() => {
            const err = new ServerError('ACCESS_TOKEN_SECRET must be set in production');
            err.data = { secret: 'top-secret' };
            throw err;
        });

        const res = await request(app).post('/login').send({});

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
            error: {
                message: 'Internal Server Error',
                status: 500,
            },
        });
        expect(res.text).not.toContain('ACCESS_TOKEN_SECRET');
        expect(res.text).not.toContain('top-secret');
    });

    it('should not leak unexpected Error messages or stack traces', async () => {
        jest.spyOn(loginService, 'validate').mockImplementation(() => {
            throw new Error('mongodb://admin:supersecret@db:27017 failed');
        });

        const res = await request(app).post('/login').send({});

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
            error: {
                message: 'Internal Server Error',
                status: 500,
            },
        });
        expect(res.text).not.toContain('supersecret');
        expect(res.text).not.toContain('mongodb://');
        expect(res.text).not.toContain('at ');
    });

    it('should return 400 without logging or echoing malformed JSON body', async () => {
        const res = await request(app)
            .post('/login')
            .set('Content-Type', 'application/json')
            .send('{"password":"super-secret-password"');

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
            error: {
                message: 'Bad Input',
                status: 400,
            },
        });
        expect(res.text).not.toContain('super-secret-password');

        const allLogs = [
            ...(logger.debug as jest.Mock).mock.calls,
            ...(logger.info as jest.Mock).mock.calls,
            ...(logger.warn as jest.Mock).mock.calls,
            ...(logger.error as jest.Mock).mock.calls,
        ];
        for (const call of allLogs) {
            expect(JSON.stringify(call)).not.toContain('super-secret-password');
        }
    });
});
