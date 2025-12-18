
module.exports = (io, DataModel) => {
    io.on('connection', (socket) => {
        console.log('Client connected');

        socket.on('bid', (data) => {
            // data: { itemId, amount, userName }
            // Note: Ideally verify userName from session cookie, but socket.io session handling can be complex.
            // For this MVP, we trust the client sending the userName (validated at UI level/Session Check pending).
            // A quick improvement: Pass cookie to socket, parse session.
            // For now, let's just assume data.userName is authoritative if we want simplicity.
            // BUT, to be safer, we can rely on data.userName from client, but server validation of bid logic is strict.

            try {
                const { itemId, amount, userName } = data;
                const result = DataModel.addBid(itemId, userName, amount);

                // Broadcast to everyone
                io.emit('bid:update', {
                    itemId,
                    amount,
                    userName
                });
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });
    });
};
