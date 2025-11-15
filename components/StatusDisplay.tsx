
import React from 'react';
import { AppStatus } from '../types';

interface StatusDisplayProps {
    status: AppStatus;
}

export const StatusDisplay: React.FC<StatusDisplayProps> = ({ status }) => {
    const statusText: { [key in AppStatus]: string } = {
        [AppStatus.IDLE]: "Tap the mic to start",
        [AppStatus.CONNECTING]: "Connecting...",
        [AppStatus.LISTENING]: "Listening...",
        [AppStatus.SPEAKING]: "Replying...",
        [AppStatus.ERROR]: "An error occurred. Please try again."
    };

    const statusColor: { [key in AppStatus]: string } = {
        [AppStatus.IDLE]: "text-white/60",
        [AppStatus.CONNECTING]: "text-cyan-400",
        [AppStatus.LISTENING]: "text-purple-400",
        [AppStatus.SPEAKING]: "text-cyan-300",
        [AppStatus.ERROR]: "text-red-500"
    };

    return (
        <div className="h-6 flex items-center justify-center">
            <p className={`text-center font-semibold transition-colors duration-300 ${statusColor[status]}`}>
                {statusText[status]}
            </p>
        </div>
    );
};
