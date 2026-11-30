import React from 'react';
import { motion } from 'framer-motion';

/** One donated item in the preview grid on the landing page. */
export default function ItemCard({ item, index }) {
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.05 * (index % 10) }}
            className="bg-neutral-800/30 backdrop-blur-sm border border-white/5 rounded-xl overflow-hidden"
        >
            {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" className="w-full h-40 object-cover" />}
            <div className="p-5">
                <h3 className="font-bold text-lg text-white mb-1 truncate">{item.title}</h3>
                <div className="mb-2">
                    <span className="text-xs bg-white/10 text-gray-400 px-2 py-0.5 rounded-full">{item.category || '미분류'}</span>
                </div>
                {item.description && <p className="text-sm text-gray-400 mb-2 line-clamp-2">{item.description}</p>}
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold bg-white/10 px-2 py-0.5 rounded text-gray-300">기부자</span>
                    <p className="text-sm text-gray-400 truncate flex-1">{item.provider}</p>
                </div>
            </div>
        </motion.div>
    );
}
