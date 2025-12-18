
module.exports = (io, DataModel) => {
    io.on('connection', (socket) => {
        console.log('Client connected');

        socket.on('bid', (data) => {
            // data: { auctionId, amount, userId }
            try {
                const { auctionId, amount, userId } = data;

                // Security: In PROD, verify userId matches session.
                // Here, we trust frontend given the context.

                const result = DataModel.addBid(auctionId, userId, amount);

                // Broadcast to everyone
                io.emit('bid:update', {
                    auctionId,
                    amount,
                    userName: result.userName,
                    userId
                });
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });
    });
};
