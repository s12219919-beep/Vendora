const { destroySession } = require('../services/sessionService');

const logout = async (req, res) => {
    try {
        const sessionId = req.sessionId;

        if (!sessionId) {
            return res.status(401).json({
                success: false,
                message: 'Authentication session is required'
            });
        }

        await destroySession(sessionId);

        return res.json({
            success: true,
            message: 'Logged out successfully'
        });

    } catch (error) {
        console.error('Logout error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to logout'
        });
    }
};

module.exports = {
    logout
};