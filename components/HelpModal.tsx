import React from 'react';
import { CloseIcon } from './Icons';

interface HelpModalProps {
    onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50" onClick={onClose}>
            <div className="bg-slate-800 border border-white/20 rounded-2xl w-full max-w-md p-6 m-4 text-white shadow-lg" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-bold text-cyan-400">How to Use</h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-white/10">
                        <CloseIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="space-y-4 text-slate-300">
                    <p>Welcome to ReeliveVoice AI!</p>
                    <ul className="list-disc list-inside space-y-2">
                        <li>Tap the <span className="font-semibold text-cyan-300">microphone button</span> to start the conversation.</li>
                        <li>Your browser will ask for <span className="font-semibold text-cyan-300">microphone permission</span>. Please allow it.</li>
                        <li>Simply start speaking. The AI is always listening while the session is active.</li>
                        <li>The AI will respond with voice and text when you pause.</li>
                        <li>You can interrupt the AI at any time by just speaking again.</li>
                        <li>Tap the button again to end the conversation.</li>
                    </ul>
                    <p>This demo uses the Google Gemini Live API for real-time, low-latency conversational AI.</p>
                </div>
            </div>
        </div>
    );
};