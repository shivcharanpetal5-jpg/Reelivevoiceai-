import React from 'react';
import { AppStatus } from '../types';
import { MicIcon, ConnectingIcon, ErrorIcon, StopIcon } from './Icons';

interface MicButtonProps {
    onClick: () => void;
    status: AppStatus;
}

export const MicButton: React.FC<MicButtonProps> = ({ onClick, status }) => {
    const getButtonContent = () => {
        switch (status) {
            case AppStatus.CONNECTING:
                return <ConnectingIcon className="w-10 h-10 animate-spin" />;
            case AppStatus.LISTENING:
            case AppStatus.SPEAKING:
                return <StopIcon className="w-10 h-10" />;
            case AppStatus.ERROR:
                return <ErrorIcon className="w-10 h-10 text-red-500" />;
            case AppStatus.IDLE:
            default:
                return <MicIcon className="w-10 h-10" />;
        }
    };

    const getPulseClass = () => {
        if (status === AppStatus.IDLE) return 'mic-pulse';
        if (status === AppStatus.LISTENING || status === AppStatus.SPEAKING) return 'bg-red-500/30 border-red-400 text-red-300';
        return '';
    };

    return (
        <button
            onClick={onClick}
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ease-in-out focus:outline-none focus:ring-4 focus:ring-cyan-400/50 transform active:scale-95 bg-cyan-500/20 border-2 border-cyan-400 text-cyan-300 mic-glow ${getPulseClass()}`}
            aria-label="Toggle microphone"
        >
            {getButtonContent()}
        </button>
    );
};
