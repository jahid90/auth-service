import { NextFunction, Request, Response } from 'express';
import logger from '../shared/logger';
import ClientError, {
    UserNotAuthorizedError,
    UserNotFoundError,
    UserNotLoggedInError,
} from '../errors/client-error';
import ServerError from '../errors/server-error';
import { Token } from '../models/Token';
import { validateRefreshToken } from '../services/token';
import User from '../models/User';

const middleware = () => {
    return (req: Request, res: Response, next: NextFunction) => {
        (async () => {
            try {
                const refreshToken = req.cookies?.token as string | undefined;
                const payload = validateRefreshToken(refreshToken as string) as Token;

                logger.debug(`Refresh token validated for user: ${payload.username}`);

                const user = await User.findOneByUsername(payload.username);

                if (!user) {
                    // This can happen when the renewal request comes after the user has been deleted
                    const error = new UserNotFoundError();
                    error.code = 4003;
                    throw error;
                }

                // Ensure token version matches with that in db
                if (payload.tokenVersion !== user.tokenVersion) {
                    const error = new UserNotLoggedInError();
                    error.code = 4001;
                    throw error;
                }

                req.user = user;

                next();
            } catch (err: unknown) {
                if (err instanceof ServerError) {
                    next(err);
                    return;
                }

                if (err instanceof ClientError) {
                    const clientError = new UserNotAuthorizedError();
                    clientError.push(err.message);
                    next(clientError);
                    return;
                }

                logger.error(err);
                next(new ServerError());
            }
        })();
    };
};

export default middleware;
