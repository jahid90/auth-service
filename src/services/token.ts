import jsonwebtoken from 'jsonwebtoken';
import { Request } from 'express';

import logger from '../shared/logger';
import { BadAuthenticationTokenError, BadAuthorizationHeaderError } from '../errors/client-error';
import ServerError from '../errors/server-error';
import { Token } from '../models/Token';

const DEV_ACCESS_TOKEN_SECRET = 'dev_a';
const DEV_REFRESH_TOKEN_SECRET = 'dev_s';

const resolveSecret = (envName: 'ACCESS_TOKEN_SECRET' | 'REFRESH_TOKEN_SECRET', fallback: string): string => {
    const configured = process.env[envName]?.trim();
    if (configured) {
        return configured;
    }

    if (process.env.NODE_ENV === 'production') {
        throw new ServerError(`${envName} must be set in production`);
    }

    return fallback;
};

export const assertTokenSecretsConfigured = (): void => {
    resolveSecret('ACCESS_TOKEN_SECRET', DEV_ACCESS_TOKEN_SECRET);
    resolveSecret('REFRESH_TOKEN_SECRET', DEV_REFRESH_TOKEN_SECRET);
};

export const generateAccessToken = (payload: Token): string => {
    const secret = resolveSecret('ACCESS_TOKEN_SECRET', DEV_ACCESS_TOKEN_SECRET);
    const validity = (process.env.ACCESS_TOKEN_VALIDITY || '10m') as jsonwebtoken.SignOptions['expiresIn'];
    return jsonwebtoken.sign(payload, secret, { expiresIn: validity });
};

export const validateAccessToken = (token: string): string | Token => {
    const secret = resolveSecret('ACCESS_TOKEN_SECRET', DEV_ACCESS_TOKEN_SECRET);
    try {
        logger.debug('Validating access token');
        return jsonwebtoken.verify(token, secret) as Token;
    } catch (err: any) {
        logger.warn(`Access token validation failed: ${err.message as string}`);
        throw new BadAuthenticationTokenError();
    }
};

export const generateRefreshToken = (payload: Token): string => {
    const secret = resolveSecret('REFRESH_TOKEN_SECRET', DEV_REFRESH_TOKEN_SECRET);
    const validity = (process.env.REFRESH_TOKEN_VALIDITY || '7d') as jsonwebtoken.SignOptions['expiresIn'];
    return jsonwebtoken.sign(payload, secret, { expiresIn: validity });
};

export const validateRefreshToken = (token: string): string | Token => {
    const secret = resolveSecret('REFRESH_TOKEN_SECRET', DEV_REFRESH_TOKEN_SECRET);
    try {
        logger.debug('Validating refresh token');
        return jsonwebtoken.verify(token, secret) as Token;
    } catch (err: any) {
        logger.warn(`Refresh token validation failed: ${err.message as string}`);
        // domain shouldn't know about how it is being used!
        // Also, not sent as a header, but as a cookie!
        throw new BadAuthorizationHeaderError();
    }
};

const renew = async (req: Request): Promise<string> => {
    const user = req.user;

    const generatedToken = generateAccessToken({
        username: user.username,
        email: user.email,
        roles: user.roles,
    });

    return new Promise((resolve) => {
        resolve(generatedToken);
    });
};

export default {
    renew,
    validateAccessToken,
    validateRefreshToken,
};
