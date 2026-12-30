import axios from 'axios';

const http = axios.create({ baseURL: '/api' });
const data = (response) => response.data;

/** The server's user-facing message for a failed request, or a fallback. */
export const errorMessage = (err, fallback = '요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.') =>
    err?.response?.data?.error || (err?.response ? fallback : '서버에 연결할 수 없습니다. 네트워크를 확인해주세요.');

export const errorCode = (err) => err?.response?.data?.code || null;

export const api = {
    // Public
    getState: () => http.get('/public/state').then(data),
    getItems: (params) => http.get('/public/items', { params }).then(data),
    getItem: (id) => http.get(`/public/items/${id}`).then(data),
    getItemLikers: (id) => http.get(`/public/items/${id}/likers`).then(data),
    getRanking: () => http.get('/public/ranking').then(data),
    enter: (name, pin) => http.post('/public/enter', { name, pin }).then(data),
    login: (name, pin) => http.post('/public/login', { name, pin }).then(data),
    register: (registration) => http.post('/public/register', registration).then(data),
    logout: () => http.post('/public/logout').then(data),

    // Participant
    rename: (name) => http.put('/user/name', { name }).then(data),
    getSettlement: () => http.get('/user/settlement').then(data),
    reportPayments: (auctionIds, reported) => http.put('/user/settlement/reports', { auctionIds, reported }).then(data),
    confirmPayments: (auctionIds, paid) => http.put('/user/settlement/paid', { auctionIds, paid }).then(data),
    returnPayments: (auctionIds) => http.put('/user/settlement/returns', { auctionIds }).then(data),
    getMyDonor: () => http.get('/user/donor').then(data),
    createMyDonor: (donor) => http.post('/user/donor', donor).then(data),
    updateMyDonor: (donor) => http.put('/user/donor', donor).then(data),
    getMyItems: (params) => http.get('/user/items', { params }).then(data),
    createMyItem: (item) => http.post('/user/items', item).then(data),
    updateMyItem: (id, item) => http.put(`/user/items/${id}`, item).then(data),
    deleteMyItem: (id) => http.delete(`/user/items/${id}`).then(data),
    getLikedItems: (params) => http.get('/user/items/liked', { params }).then(data),
    likeItem: (id) => http.put(`/user/items/${id}/like`).then(data),
    unlikeItem: (id) => http.delete(`/user/items/${id}/like`).then(data),
    placeBid: (auctionId, amount) => http.post('/user/bids', { auctionId, amount }).then(data),

    // Admin
    admin: {
        login: (password) => http.post('/admin/login', { password }).then(data),
        logout: () => http.post('/admin/logout').then(data),
        setStatus: (status) => http.put('/admin/bazaar/status', { status }).then(data),
        getSettings: () => http.get('/admin/settings').then(data),
        updateSettings: (settings) => http.put('/admin/settings', settings).then(data),
        getDonors: () => http.get('/admin/donors').then(data),
        createDonor: (donor) => http.post('/admin/donors', donor).then(data),
        updateDonor: (id, donor) => http.put(`/admin/donors/${id}`, donor).then(data),
        setDonorOwner: (id, userId) => http.put(`/admin/donors/${id}/owner`, { userId }).then(data),
        deleteDonor: (id) => http.delete(`/admin/donors/${id}`).then(data),
        getItems: () => http.get('/admin/items').then(data),
        createItem: (item) => http.post('/admin/items', item).then(data),
        importItems: (items) => http.post('/admin/items/bulk', { items }).then(data),
        updateItem: (id, item) => http.put(`/admin/items/${id}`, item).then(data),
        deleteItem: (id) => http.delete(`/admin/items/${id}`).then(data),
        toggleStandby: (itemId) => http.post('/admin/auction/standby', { itemId }).then(data),
        startAuction: (itemId) => http.post('/admin/auction/start', { itemId }).then(data),
        closeAuction: (itemId) => http.post('/admin/auction/close', { itemId }).then(data),
        extendAuction: (auctionId) => http.post('/admin/auction/extend', { auctionId }).then(data),
        getUsers: () => http.get('/admin/users').then(data),
        getBeneficiaryReport: () => http.get('/admin/beneficiary').then(data),
        setUserPaid: (id, paid, auctionIds) => http.put(`/admin/users/${id}/paid`, { paid, auctionIds }).then(data),
        setAuctionPaid: (id, paid) => http.put(`/admin/settlement/${id}/paid`, { paid }).then(data),
        returnPayment: (auctionId) => http.put(`/admin/settlement/${auctionId}/return`).then(data),
        resetUserPin: (id) => http.post(`/admin/users/${id}/reset-pin`).then(data),
        settlementCsvUrl: '/api/admin/export/settlement.csv',
        beneficiaryCsvUrl: '/api/admin/export/beneficiary.csv',
    },
};
