import { NextFunction, Request, Response, Router } from 'express';
import { StatusCodes } from 'http-status-codes';

import service, { LoginRequest } from '../services/login';
import { getRefreshTokenCookieOptions, REFRESH_TOKEN_COOKIE_NAME } from '../shared/cookies';

const router: Router = Router();

router.post('/', (req: Request, res: Response, next: NextFunction): void => {
    (async () => {
        try {
            await service.validate(req.body as LoginRequest);
            const response = await service.login(req.body as LoginRequest);

            // Set refresh token as an http-only cookie and send the access token
            res.cookie(REFRESH_TOKEN_COOKIE_NAME, response.refreshToken, getRefreshTokenCookieOptions());
            res.status(StatusCodes.OK).json({ accessToken: response.accessToken });
        } catch (err) {
            next(err);
        }
    })();
});

export default router;
