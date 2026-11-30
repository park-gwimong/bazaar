import React from 'react';
import { motion } from 'framer-motion';
import { formatWon } from '../../lib/format';
import Centered from './Centered';

/** Shown while no auction is running. Previews the item on standby, if any. */
export default function WaitingView({ standbyItem }) {
    return (
        <Centered>
            <div className="w-12 h-12 mb-6 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xl text-gray-400 mb-6">다음 경매를 준비하고 있습니다</p>

            {standbyItem && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-neutral-800 rounded-xl border border-neutral-700 max-w-sm w-full overflow-hidden text-left">
                    {standbyItem.imageUrl && <img src={standbyItem.imageUrl} alt="" className="w-full h-44 object-cover" />}
                    <div className="p-6">
                        <p className="text-gray-500 text-sm font-bold mb-1">다음 물품</p>
                        <h2 className="text-2xl font-bold text-white mb-2 break-words">{standbyItem.title}</h2>
                        <span className="text-xs bg-white/10 text-gray-400 px-2 py-0.5 rounded-full">{standbyItem.category || '미분류'}</span>
                        {standbyItem.description && <p className="text-gray-400 text-sm mt-3">{standbyItem.description}</p>}
                        <p className="text-primary mt-3">기부자: {standbyItem.provider}</p>
                        <p className="text-gray-400 text-sm mt-1">시작가: {formatWon(standbyItem.startPrice)}</p>
                    </div>
                </motion.div>
            )}
        </Centered>
    );
}
