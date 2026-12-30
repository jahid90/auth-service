import { CookieOptions } from 'express';

export const REFRESH_TOKEN_COOKIE_NAME = 'token';

export const getRefreshTokenCookieOptions = (): CookieOptions => ({
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/renew',
});
