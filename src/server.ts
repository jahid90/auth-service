import cookieParser from 'cookie-parser';
import express, { NextFunction, Request, RequestHandler, Response } from 'express';
import 'express-async-errors';
import helmet from 'helmet';
import { StatusCodes } from 'http-status-codes';
import morgan from 'morgan';

import BaseRouter from './routes';
import ClientError from './errors/client-error';
import ServerError from './errors/server-error';
import logger from './shared/logger';
import requestIdGenerator from './middlewares/generate-request-id';
import loggerMetadataAdder from './middlewares/add-logger-metadata';
import requestIdHeaderAdder from './middlewares/add-request-id-to-response';
import poweredByHeaderRemover from './middlewares/remove-powered-by-header';

const app = express();

// Add middlewares
app.use(express.json() as RequestHandler);
app.use(express.urlencoded({ extended: true }) as RequestHandler);
app.use(cookieParser());
app.use(requestIdGenerator());
app.use(loggerMetadataAdder());
app.use(requestIdHeaderAdder());
app.use(poweredByHeaderRemover());
app.use(morgan(':method :url :status :http-version :res[content-length] (:response-time ms)',
        { stream: { write: (msg) => logger.info(msg.trim()) } }) as RequestHandler);

// Security
if (process.env.NODE_ENV === 'production') {
    app.use(helmet() as RequestHandler);
}

// Add APIs
app.use('/', BaseRouter);

export type ExtendedError = (ClientError | ServerError) & {
    level?: string,
    timestamp?: string,
    requestId?: string
}

const isMalformedJsonError = (err: unknown): boolean => {
    if (!(err instanceof SyntaxError)) {
        return false;
    }

    const syntaxErr = err as SyntaxError & { status?: number; type?: string };
    return syntaxErr.type === 'entity.parse.failed' || syntaxErr.status === StatusCodes.BAD_REQUEST;
};

// Build an allowlisted error payload so logger metadata, stack traces, and secrets never leak
const sanitizeClientError = (err: ClientError) => {
    const payload: {
        message: string;
        status: number;
        code?: number;
        data?: Array<string>;
    } = {
        message: err.message,
        status: err.status,
    };

    if (err.code !== undefined) {
        payload.code = err.code;
    }

    if (err.data !== undefined) {
        payload.data = err.data;
    }

    return payload;
};

// Print API errors
app.use(
    (
        err: unknown,
        _req: Request,
        res: Response,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        _next: NextFunction
    ) => {
        if (isMalformedJsonError(err)) {
            logger.warn('Malformed JSON request body');
            return res.status(StatusCodes.BAD_REQUEST).json({
                error: {
                    message: 'Bad Input',
                    status: StatusCodes.BAD_REQUEST,
                },
            });
        }

        logger.error(err);

        if (err instanceof ClientError) {
            return res.status(err.status).json({ error: sanitizeClientError(err) });
        }

        const status =
            err instanceof ServerError && err.status >= 500 && err.status < 600
                ? err.status
                : StatusCodes.INTERNAL_SERVER_ERROR;

        return res.status(status).json({
            error: {
                message: 'Internal Server Error',
                status,
            },
        });
    }
);

// Export express instance
export default app;
