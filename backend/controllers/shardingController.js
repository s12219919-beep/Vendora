const shardRouter = require('../services/shardRouter');

function checkEnabled(res) {
    if (!shardRouter.isEnabled()) {
        res.status(503).json({
            success: false,
            message: 'Sharding is not enabled'
        });

        return false;
    }

    return true;
}

function hasScopeOverride(req) {
    return ['tenant_id', 'store_id', 'shard_id']
        .some(key => req.query[key] !== undefined);
}

const getShardedSellerCatalog = async (req, res) => {
    if (!checkEnabled(res)) return;

    if (hasScopeOverride(req)) {
        return res.status(403).json({
            success: false,
            message: 'Seller scope cannot be overridden'
        });
    }

    try {
        const data = await shardRouter.getSellerCatalog(
            req.seller.tenant_id,
            req.seller.store_id
        );

        res.json({
            success: true,
            ...data
        });
    } catch (error) {
        console.error('Shard catalog error:', error.message);

        res.status(503).json({
            success: false,
            message: 'Shard unavailable'
        });
    }
};

const getShardedSellerProduct = async (req, res) => {
    if (!checkEnabled(res)) return;

    if (hasScopeOverride(req)) {
        return res.status(403).json({
            success: false,
            message: 'Seller scope cannot be overridden'
        });
    }

    if (!shardRouter.isValidProductId(req.params.id)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid product ID'
        });
    }

    try {
        const data = await shardRouter.getSellerProduct(
            req.seller.tenant_id,
            req.seller.store_id,
            req.params.id
        );

        if (!data.product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        res.json({
            success: true,
            ...data
        });
    } catch (error) {
        console.error('Shard product error:', error.message);

        res.status(503).json({
            success: false,
            message: 'Shard unavailable'
        });
    }
};

const getShardedCatalogSummary = async (req, res) => {
    if (!checkEnabled(res)) return;

    try {
        const data =
            await shardRouter.getGlobalCatalogSummary();

        res.json({
            success: true,
            ...data
        });
    } catch (error) {
        console.error('Shard summary error:', error.message);

        res.status(503).json({
            success: false,
            message: 'One or more shards are unavailable'
        });
    }
};

module.exports = {
    getShardedSellerCatalog,
    getShardedSellerProduct,
    getShardedCatalogSummary
};
