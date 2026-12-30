import { NextFunction, Request, Response, Router } from 'express';
import { StatusCodes } from 'http-status-codes';

import authenticate from '../middlewares/authenticate';
import service from '../services/logout';
import { getRefreshTokenCookieOptions, REFRESH_TOKEN_COOKIE_NAME } from '../shared/cookies';

const router: Router = Router();

router.delete('/', authenticate(), (req: Request, res: Response, next: NextFunction): void => {
    (async () => {
        try {
            await service.logout(req);

            res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getRefreshTokenCookieOptions());
            res.status(StatusCodes.NO_CONTENT).send();
        } catch (err) {
            next(err);
        }
    })();
});

export default router;
