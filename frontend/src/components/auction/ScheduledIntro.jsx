import React from 'react';
import useCountdown from '../../hooks/useCountdown';
import { formatNumber, formatStartCountdown, formatStartTime, splitCountdown } from '../../lib/format';
import GiftIllustration from '../landing/GiftIllustration';
import Icon from '../common/Icon';

/** What people see on the auction screen until the organizers open the event. */
export default function ScheduledIntro({ eventTitle, startTime, clockOffset }) {
    const remaining = useCountdown(startTime, clockOffset);
    const startLabel = formatStartTime(startTime);
    const { hours, minutes, seconds } = splitCountdown(remaining);
    const parts = [
        [hours < 10 ? `0${hours}` : formatNumber(hours), '시간'],
        [String(minutes).padStart(2, '0'), '분'],
        [String(seconds).padStart(2, '0'), '초'],
    ];

    return (
        <div className="invitation">
            <div>
                <span className="badge bg-white text-primary"><Icon name="calendar" size={14} />경매 시작 전</span>
                <h1 className="text-[22px] md:text-[30px] font-bold leading-snug mt-2 md:mt-3 mb-3.5 md:mb-[22px]">{eventTitle},<br />곧 시작돼요</h1>
                {!startLabel ? <p className="font-semibold">시작 시간을 준비하고 있어요</p> : remaining > 0 ? (
                    <div className="flex flex-wrap items-baseline justify-center md:justify-start gap-x-2 md:gap-x-5" role="timer" aria-label={`바자회 시작까지 총 ${formatStartCountdown(remaining)} 남음`}>
                        {parts.map(([value, unit]) => (
                            <span key={unit} className="inline-flex items-baseline gap-0.5 md:gap-1.5 whitespace-nowrap text-sm md:text-xl font-semibold" aria-hidden="true">
                                <span className="countdown-value text-primary">{value}</span>
                                {unit}
                            </span>
                        ))}
                    </div>
                ) : (
                    <div>
                        <p className="text-2xl font-bold">곧 시작합니다</p>
                        <p className="text-sm text-gray-600 mt-2">운영진이 바자회를 열면 경매가 시작돼요.</p>
                    </div>
                )}
                {startLabel && <p className="text-sm md:text-base text-gray-600 mt-2.5 md:mt-3.5"><time dateTime={startTime}>{startLabel}</time> 시작 예정</p>}
            </div>
            <GiftIllustration className="invitation-art" />
        </div>
    );
}
