const isRetryableTransactionError = error =>
    error.code === 'ER_LOCK_DEADLOCK' ||
    error.code === 'ER_LOCK_WAIT_TIMEOUT';

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

const retryTransaction = async (operation, label, maxAttempts = 3) => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await operation(attempt);
        } catch (error) {
            const retryable =
                isRetryableTransactionError(error) &&
                error.transactionRolledBack === true;

            if (!retryable || attempt === maxAttempts) {
                throw error;
            }

            const delay =
                50 * (2 ** (attempt - 1)) +
                Math.floor(Math.random() * 50);

            console.warn(
                `[Transaction Retry] ${label}: ${error.code}, ` +
                `attempt ${attempt + 1}/${maxAttempts}, ` +
                `backoff ${delay}ms`
            );

            await sleep(delay);
        }
    }
};

const withTransactionRetry = (label, handler) =>
    async (req, res, next) => {
        try {
            return await retryTransaction(
                () => handler(req, res),
                label
            );
        } catch (error) {
            if (res.headersSent) {
                return next(error);
            }

            if (
                isRetryableTransactionError(error) &&
                error.transactionRolledBack === true
            ) {
                res.set('Retry-After', '1');

                return res.status(503).json({
                    success: false,
                    message: 'Database is busy. Please try again.'
                });
            }

            return next(error);
        }
    };

module.exports = {
    isRetryableTransactionError,
    retryTransaction,
    withTransactionRetry
};
