
import React, { useRef, useEffect } from 'react';
import { AppStatus } from '../types';

interface VisualizerProps {
    analyserNode: AnalyserNode | null;
    status: AppStatus;
}

export const Visualizer: React.FC<VisualizerProps> = ({ analyserNode, status }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !analyserNode) return;

        const canvasCtx = canvas.getContext('2d');
        if (!canvasCtx) return;

        let animationFrameId: number;
        const bufferLength = analyserNode.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const draw = () => {
            animationFrameId = requestAnimationFrame(draw);

            analyserNode.getByteTimeDomainData(dataArray);
            
            canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
            
            const gradient = canvasCtx.createLinearGradient(0, 0, canvas.width, 0);
            gradient.addColorStop(0, '#a855f7'); // purple
            gradient.addColorStop(1, '#00f5ff'); // cyan

            canvasCtx.lineWidth = 3;
            canvasCtx.strokeStyle = gradient;
            canvasCtx.beginPath();

            const sliceWidth = canvas.width * 1.0 / bufferLength;
            let x = 0;

            for (let i = 0; i < bufferLength; i++) {
                const v = dataArray[i] / 128.0;
                const y = v * canvas.height / 2;

                if (i === 0) {
                    canvasCtx.moveTo(x, y);
                } else {
                    canvasCtx.lineTo(x, y);
                }
                x += sliceWidth;
            }

            canvasCtx.lineTo(canvas.width, canvas.height / 2);
            canvasCtx.stroke();
        };

        draw();

        return () => {
            cancelAnimationFrame(animationFrameId);
        };
    }, [analyserNode]);

    return (
        <canvas ref={canvasRef} className="w-full h-full" width="300" height="80" />
    );
};
