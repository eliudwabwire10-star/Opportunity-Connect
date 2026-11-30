
function errorHandler(err, req, res, next) {
    console.error('APPLICATION ERROR:', {
        message: err.message,
        method: req.method,
        path: req.originalUrl,
        timestamp: new Date().toISOString()
    });

    if (res.headersSent) {
        return next(err);
    }

    const statusCode = err.statusCode || err.status || 500;

    const safeStatusCode =
        Number.isInteger(statusCode) &&
        statusCode >= 400 &&
        statusCode <= 599
            ? statusCode
            : 500;

    const message =
        safeStatusCode === 500
            ? 'An unexpected server error occurred.'
            : err.message || 'Request failed.';

    res.status(safeStatusCode).json({
        success: false,
        message,
        ...(process.env.NODE_ENV === 'development' && {
            error: err.message,
            stack: err.stack
        })
    });
}

module.exports = errorHandler;
