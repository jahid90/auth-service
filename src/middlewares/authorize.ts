import { NextFunction, Request, Response } from 'express';

import { UserNotAuthorizedError } from '../errors/client-error';
import { UserDocument } from '../models/User';

const middleware = (requiredRoles: string[]) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    return (req: Request, _res: Response, next: NextFunction) => {
        const user: UserDocument | undefined = req.user;
        if (!user || !Array.isArray(user.roles)) {
            next(new UserNotAuthorizedError());
            return;
        }

        const missingRoles = requiredRoles.filter((r) => user.roles.indexOf(r) === -1);
        if (missingRoles.length > 0) {
            const error = new UserNotAuthorizedError();
            missingRoles.forEach((r) => error.push(`user is missing a required role: [${r}]`));
            next(error);
            return;
        }

        next();
    };
};

export default middleware;
