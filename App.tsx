import React, { useState, useRef, useCallback, useEffect } from 'react';
// FIX: Removed non-exported type 'LiveSession'. The 'LiveSession' type is not exported from the '@google/genai' package.
import { GoogleGenAI, LiveServerMessage, Modality, Chat } from '@google/genai';
import { AppStatus, MessageSender, ChatMessage } from './types';
import { encode, decode, decodeAudioData } from './utils/audioUtils';
import { MicButton } from './components/MicButton';
import { StatusDisplay } from './components/StatusDisplay';
import { Visualizer } from './components/Visualizer';
import { ChatBubble } from './components/ChatBubble';
import { HelpModal } from './components/HelpModal';
import { InfoIcon, BotIcon, SendIcon } from './components/Icons';
import AdBanner from './components/AdBanner';

// Main App Component
const App: React.FC = () => {
    const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
    const [isHelpVisible, setHelpVisible] = useState(false);
    const [textInput, setTextInput] = useState('');

    const currentInputTranscriptionRef = useRef<string>('');
    const currentOutputTranscriptionRef = useRef<string>('');
    const [streamingOutput, setStreamingOutput] = useState<string>('');
    
    const chatRef = useRef<Chat | null>(null);

    // Refs for Web Audio API and media stream
    const inputAudioContextRef = useRef<AudioContext | null>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);
    const micStreamRef = useRef<MediaStream | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const analyserNodeRef = useRef<AnalyserNode | null>(null);
    // FIX: Replaced 'LiveSession' with 'any' as it's not an exported type. This resolves the type error.
    const sessionPromiseRef = useRef<Promise<any> | null>(null);
    const playbackQueueRef = useRef<Set<AudioBufferSourceNode>>(new Set());
    const nextPlaybackTimeRef = useRef<number>(0);
    const chatContainerRef = useRef<HTMLDivElement>(null);
    const isStoppingRef = useRef(false);

    // Effect to scroll chat to the bottom
    useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
    }, [chatHistory, streamingOutput]);

    const stopSession = useCallback(async (finalStatus: AppStatus = AppStatus.IDLE) => {
        if (isStoppingRef.current) return;
        isStoppingRef.current = true;
    
        if (sessionPromiseRef.current) {
            try {
                const session = await sessionPromiseRef.current;
                session.close();
            } catch (e) {
                console.warn("Error closing session:", e);
            } finally {
                sessionPromiseRef.current = null;
            }
        }
    
        micStreamRef.current?.getTracks().forEach(track => track.stop());
        micStreamRef.current = null;
    
        try {
            scriptProcessorRef.current?.disconnect();
        } catch (e) { /* Ignore errors if context is already closing */ }
        scriptProcessorRef.current = null;
        
        playbackQueueRef.current.forEach(source => { try { source.stop(); } catch(e) {} });
        playbackQueueRef.current.clear();
        nextPlaybackTimeRef.current = 0;
    
        const closeAudioContext = async (contextRef: React.MutableRefObject<AudioContext | null>) => {
            if (contextRef.current && contextRef.current.state !== 'closed') {
                try {
                    await contextRef.current.close();
                } catch (e) {
                    console.warn("Error closing AudioContext:", e);
                }
            }
            contextRef.current = null;
        };
        
        await closeAudioContext(inputAudioContextRef);
        await closeAudioContext(outputAudioContextRef);
    
        analyserNodeRef.current = null;
    
        setStreamingOutput('');
        setStatus(finalStatus);
    
        isStoppingRef.current = false;
    }, []);

    // Cleanup function on component unmount
    useEffect(() => {
        return () => {
            stopSession();
        };
    }, [stopSession]);

    const handleLiveMessage = useCallback(async (message: LiveServerMessage) => {
        try {
            if (message.serverContent?.outputTranscription) {
                const text = message.serverContent.outputTranscription.text;
                currentOutputTranscriptionRef.current += text;
                setStreamingOutput(currentOutputTranscriptionRef.current);
                if (status !== AppStatus.SPEAKING) {
                    setStatus(AppStatus.SPEAKING);
                }
            }
            
            if (message.serverContent?.inputTranscription) {
                const text = message.serverContent.inputTranscription.text;
                currentInputTranscriptionRef.current += text;
            }
            
            if (message.serverContent?.turnComplete) {
                const fullInput = currentInputTranscriptionRef.current.trim();
                const fullOutput = currentOutputTranscriptionRef.current.trim();
                
                setChatHistory(prev => {
                    const newHistory = [...prev];
                    if (fullInput) {
                        newHistory.push({ sender: MessageSender.USER, text: fullInput });
                    }
                    if (fullOutput) {
                         newHistory.push({ sender: MessageSender.AI, text: fullOutput });
                    }
                    return newHistory;
                });
                
                currentInputTranscriptionRef.current = '';
                currentOutputTranscriptionRef.current = '';
                setStreamingOutput('');
                setStatus(AppStatus.LISTENING);
            }

            const audioDataB64 = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioDataB64 && outputAudioContextRef.current && outputAudioContextRef.current.state === 'running') {
                const audioContext = outputAudioContextRef.current;
                nextPlaybackTimeRef.current = Math.max(nextPlaybackTimeRef.current, audioContext.currentTime);
                
                const decodedAudio = decode(audioDataB64);
                const audioBuffer = await decodeAudioData(decodedAudio, audioContext, 24000, 1);
                
                const source = audioContext.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(audioContext.destination);
                
                source.addEventListener('ended', () => {
                    playbackQueueRef.current.delete(source);
                });
                
                source.start(nextPlaybackTimeRef.current);
                nextPlaybackTimeRef.current += audioBuffer.duration;
                playbackQueueRef.current.add(source);
            }

            if (message.serverContent?.interrupted) {
                playbackQueueRef.current.forEach(source => source.stop());
                playbackQueueRef.current.clear();
                nextPlaybackTimeRef.current = 0;
                currentOutputTranscriptionRef.current = '';
                setStreamingOutput('');
            }
        } catch (error) {
            console.error("Error processing server message:", error);
            stopSession(AppStatus.ERROR);
        }
    }, [status, stopSession]);

    const startSession = useCallback(async () => {
        if (!process.env.API_KEY) {
            alert("Gemini API Key is not configured. Please follow the setup instructions.");
            setStatus(AppStatus.ERROR);
            return;
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            alert("Your browser does not support the MediaDevices API. Please use a modern browser.");
            return;
        }

        setStatus(AppStatus.CONNECTING);

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            micStreamRef.current = stream;

            // --- Initialize GoogleGenAI and start a live session ---
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

            sessionPromiseRef.current = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        console.log('Session opened.');
                        setStatus(AppStatus.LISTENING);
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        handleLiveMessage(message);
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error('Session error:', e.message || 'A network error occurred.');
                        stopSession(AppStatus.ERROR);
                    },
                    onclose: (e: CloseEvent) => {
                        console.log(`Session closed. Code: ${e.code}, Reason: "${e.reason}", Clean: ${e.wasClean}`);
                        // A non-clean close (e.g., code 1006) often indicates a network issue or server-side termination.
                        if (!e.wasClean) {
                            console.warn("Connection closed abnormally. This could be due to a network issue or server error.");
                        }
                        stopSession(AppStatus.IDLE);
                    },
                },
                config: {
                    responseModalities: [Modality.AUDIO],
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
                    },
                },
            });

            // --- Setup audio processing ---
            const inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            inputAudioContextRef.current = inputAudioContext;
            
            const outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            // Resume context if it's suspended, which can happen in some browsers.
            if (outputAudioContext.state === 'suspended') {
                await outputAudioContext.resume();
            }
            outputAudioContextRef.current = outputAudioContext;
            nextPlaybackTimeRef.current = outputAudioContext.currentTime;

            const source = inputAudioContext.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContext.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;

            const analyser = inputAudioContext.createAnalyser();
            analyser.fftSize = 512;
            analyserNodeRef.current = analyser;

            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                const pcmBlob = {
                    data: encode(new Uint8Array(new Int16Array(inputData.map(f => f * 32768)).buffer)),
                    mimeType: 'audio/pcm;rate=16000',
                };
                sessionPromiseRef.current?.then(session => {
                    session.sendRealtimeInput({ media: pcmBlob });
                });
            };

            source.connect(analyser);
            analyser.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContext.destination);

        } catch (error) {
            console.error("Failed to get microphone access or start session:", error);
            setStatus(AppStatus.ERROR);
        }
    }, [stopSession, handleLiveMessage]);
    
    const handleMicClick = useCallback(() => {
        if (status === AppStatus.IDLE || status === AppStatus.ERROR) {
            startSession();
        } else {
            stopSession();
        }
    }, [status, startSession, stopSession]);

    const handleTextSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const message = textInput.trim();
        if (!message || (status !== AppStatus.IDLE && status !== AppStatus.ERROR)) {
            return;
        }

        if (!chatRef.current) {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            chatRef.current = ai.chats.create({ model: 'gemini-2.5-flash' });
        }

        setStatus(AppStatus.SPEAKING);
        setTextInput('');
        setChatHistory(prev => [...prev, { sender: MessageSender.USER, text: message }]);

        let hadError = false;
        try {
            // FIX: The `sendMessageStream` method expects an object with a `message` property, not a plain string.
            const stream = await chatRef.current.sendMessageStream({ message });

            let fullResponse = '';
            for await (const chunk of stream) {
                const chunkText = chunk.text;
                fullResponse += chunkText;
                setStreamingOutput(fullResponse);
            }
            
            if (fullResponse) {
                setChatHistory(prev => [...prev, { sender: MessageSender.AI, text: fullResponse }]);
            }

        } catch (error) {
            console.error("Text chat error:", error);
            setChatHistory(prev => [...prev, { sender: MessageSender.AI, text: "Sorry, something went wrong with the text chat." }]);
            setStatus(AppStatus.ERROR);
            hadError = true;
        } finally {
            setStreamingOutput('');
            if (!hadError) {
                 setStatus(AppStatus.IDLE);
            }
        }
    };
    
    const placeholderText: { [key in AppStatus]: string } = {
        [AppStatus.IDLE]: "Type a message...",
        [AppStatus.CONNECTING]: "Connecting to voice...",
        [AppStatus.LISTENING]: "Listening via microphone...",
        [AppStatus.SPEAKING]: "AI is replying...",
        [AppStatus.ERROR]: "An error occurred. Try again."
    };

    return (
        <div className="bg-slate-900 text-white min-h-screen w-full flex flex-col items-center justify-center p-4 font-sans relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-900/50 via-slate-900 to-cyan-900/50"></div>
            
            <div className="w-full max-w-2xl h-full max-h-[90vh] md:max-h-[700px] bg-black/30 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/10 flex flex-col z-10">
                <header className="flex items-center justify-between p-4 border-b border-white/10 shrink-0">
                    <div className="flex items-center space-x-3">
                        <BotIcon className="w-8 h-8 text-cyan-400"/>
                        <h1 className="text-xl font-bold text-glow">ReeliveVoice AI</h1>
                    </div>
                    <button onClick={() => setHelpVisible(true)} className="p-2 rounded-full hover:bg-white/10 transition-colors">
                        <InfoIcon className="w-6 h-6"/>
                    </button>
                </header>

                <main ref={chatContainerRef} className="flex-grow p-4 overflow-y-auto flex flex-col space-y-4">
                    {chatHistory.map((msg, index) => (
                        <ChatBubble key={index} message={msg} />
                    ))}
                    {streamingOutput && (
                        <ChatBubble message={{ sender: MessageSender.AI, text: streamingOutput }} isStreaming={true} />
                    )}
                </main>

                <footer className="p-4 border-t border-white/10 shrink-0 flex flex-col items-center justify-center space-y-3">
                    <StatusDisplay status={status} />
                    <div className="relative w-20 h-20 flex items-center justify-center">
                        {(status === AppStatus.LISTENING || status === AppStatus.SPEAKING) && analyserNodeRef.current && (
                           <div className="absolute inset-0 flex items-center justify-center">
                             <Visualizer analyserNode={analyserNodeRef.current} status={status} />
                           </div>
                        )}
                        <MicButton onClick={handleMicClick} status={status} />
                    </div>
                    
                    <form onSubmit={handleTextSubmit} className="w-full max-w-lg flex items-center gap-2">
                        <input
                            type="text"
                            value={textInput}
                            onChange={(e) => setTextInput(e.target.value)}
                            placeholder={placeholderText[status]}
                            className="flex-grow bg-slate-800/50 border border-white/20 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50 transition-all w-full"
                            disabled={status !== AppStatus.IDLE && status !== AppStatus.ERROR}
                        />
                        <button
                            type="submit"
                            className="bg-cyan-500/80 rounded-lg p-2 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
                            disabled={!textInput || (status !== AppStatus.IDLE && status !== AppStatus.ERROR)}
                            aria-label="Send message"
                        >
                            <SendIcon className="w-6 h-6" />
                        </button>
                    </form>
                    <AdBanner />
                    <p className="text-xs text-white/40">Powered by Google Gemini Live API.</p>
                </footer>
            </div>
            {isHelpVisible && <HelpModal onClose={() => setHelpVisible(false)} />}
        </div>
    );
};

export default App;