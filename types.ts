
export enum AppStatus {
    IDLE = 'IDLE',
    CONNECTING = 'CONNECTING',
    LISTENING = 'LISTENING',
    SPEAKING = 'SPEAKING',
    ERROR = 'ERROR'
}

export enum MessageSender {
    USER = 'USER',
    AI = 'AI'
}

export interface ChatMessage {
    sender: MessageSender;
    text: string;
}
