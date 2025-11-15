
import React from 'react';
import { ChatMessage, MessageSender } from '../types';
import { UserIcon, BotIcon } from './Icons';

interface ChatBubbleProps {
    message: ChatMessage;
    isStreaming?: boolean;
}

export const ChatBubble: React.FC<ChatBubbleProps> = ({ message, isStreaming = false }) => {
    const isUser = message.sender === MessageSender.USER;
    const isAI = message.sender === MessageSender.AI;

    return (
        <div className={`flex items-start gap-3 animate-fade-in ${isUser ? 'justify-end' : 'justify-start'}`}>
            {isAI && (
                <div className="w-8 h-8 rounded-full bg-purple-500/30 flex items-center justify-center shrink-0">
                    <BotIcon className="w-5 h-5 text-purple-300" />
                </div>
            )}
            <div className={`max-w-xs md:max-w-md px-4 py-2 rounded-2xl ${isUser ? 'bg-cyan-500/80 rounded-br-lg' : 'bg-slate-700/50 rounded-bl-lg'}`}>
                <p className="text-white whitespace-pre-wrap break-words">
                    {message.text}
                    {isStreaming && <span className="inline-block w-2 h-4 bg-white ml-1 animate-pulse" />}
                </p>
            </div>
             {isUser && (
                <div className="w-8 h-8 rounded-full bg-cyan-500/30 flex items-center justify-center shrink-0">
                    <UserIcon className="w-5 h-5 text-cyan-200" />
                </div>
            )}
        </div>
    );
};
