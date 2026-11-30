import io from 'socket.io-client';

/**
 * One shared connection. It is receive-only: the server pushes state snapshots,
 * and every action goes through the REST API.
 */
export const socket = io('/', { path: '/socket.io' });
