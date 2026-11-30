
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

const drones = [
    '/drones/drone1.svg',
    '/drones/drone2.svg',
];

export default function DroneBackground() {
    const [elements, setElements] = useState([]);

    useEffect(() => {
        // Generate random initial positions for drones
        const count = typeof window !== 'undefined' && window.innerWidth < 768 ? 3 : 6;
        const newElements = Array.from({ length: count }).map((_, i) => ({
            id: i,
            src: drones[i % drones.length],
            // Random start position
            x: Math.random() * 100, // vw
            y: Math.random() * 100, // vh
            // Random scale
            scale: 0.5 + Math.random() * 0.5,
            // Random duration
            duration: 15 + Math.random() * 20,
            // Random delay
            delay: Math.random() * -20,
        }));
        setElements(newElements);
    }, []);

    return (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
            {elements.map((el) => (
                <motion.img
                    key={el.id}
                    src={el.src}
                    alt="drone"
                    className="absolute opacity-20"
                    initial={{
                        x: `${el.x}vw`,
                        y: `${el.y}vh`,
                        scale: el.scale,
                    }}
                    animate={{
                        x: [`${el.x}vw`, `${(el.x + 50) % 100}vw`, `${(el.x + 100) % 150}vw`], // Drifting
                        y: [`${el.y}vh`, `${(el.y + 20) % 100}vh`, `${el.y}vh`], // Bobbing
                        rotate: [0, 5, -5, 0],
                    }}
                    transition={{
                        duration: el.duration,
                        repeat: Infinity,
                        repeatType: "reverse",
                        ease: "linear",
                    }}
                    style={{
                        width: '80px',
                        height: 'auto',
                        filter: 'blur(1px) drop-shadow(0 0 5px rgba(255,255,255,0.3))'
                    }}
                />
            ))}

            {/* Additional simple glowing particles */}
            {[...Array(10)].map((_, i) => (
                <motion.div
                    key={`particle-${i}`}
                    className="absolute bg-white rounded-full opacity-10"
                    initial={{
                        x: Math.random() * 100 + "vw",
                        y: Math.random() * 100 + "vh",
                        width: Math.random() * 4 + "px",
                        height: Math.random() * 4 + "px",
                    }}
                    animate={{
                        y: [null, Math.random() * 100 + "vh"],
                        opacity: [0.1, 0.3, 0.1],
                    }}
                    transition={{
                        duration: 10 + Math.random() * 10,
                        repeat: Infinity,
                        ease: "linear",
                    }}
                />
            ))}
        </div>
    );
}
