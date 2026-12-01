import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { socket } from '../lib/socket';

export default function useMyDonor() {
    const [donor, setDonor] = useState(undefined);
    const [beneficiaryName, setBeneficiaryName] = useState('');
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const retry = () => setAttempt((value) => value + 1);
    useEffect(() => {
        let active = true;
        setError('');
        api.getMyDonor().then((data) => {
            if (active) { setDonor(data.donor); setBeneficiaryName(data.designatedBeneficiaryName); }
        }).catch((err) => { if (active) setError(errorMessage(err)); });
        return () => { active = false; };
    }, [attempt]);
    useEffect(() => {
        const visible = () => { if (document.visibilityState === 'visible') retry(); };
        socket.on('settlement:update', retry);
        socket.on('connect', retry);
        document.addEventListener('visibilitychange', visible);
        return () => {
            socket.off('settlement:update', retry);
            socket.off('connect', retry);
            document.removeEventListener('visibilitychange', visible);
        };
    }, []);
    return { donor, setDonor, beneficiaryName, error, retry };
}
